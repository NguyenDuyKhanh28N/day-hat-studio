/**
 * Real-time Stereo WSOLA + 4-point Cubic Hermite Pitch Shifter AudioWorklet.
 * Loaded via Blob URL so it works reliably in Vite dev & production bundles.
 */
export const PITCH_SHIFT_WORKLET_CODE = `
class PitchShiftProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: 'semitones',
        defaultValue: 0,
        minValue: -12,
        maxValue: 12,
        automationRate: 'k-rate',
      },
      {
        name: 'mode',
        defaultValue: 0, // 0 = WSOLA natural, 1 = Granular low-latency
        minValue: 0,
        maxValue: 1,
        automationRate: 'k-rate',
      },
    ];
  }

  constructor() {
    super();
    this.RING_SIZE = 32768;
    this.RING_MASK = this.RING_SIZE - 1;
    this.ringL = new Float32Array(this.RING_SIZE);
    this.ringR = new Float32Array(this.RING_SIZE);
    this.writePos = 0;

    this.OUT_SIZE = 8192;
    this.OUT_MASK = this.OUT_SIZE - 1;
    this.outL = new Float32Array(this.OUT_SIZE);
    this.outR = new Float32Array(this.OUT_SIZE);
    this.outReadPos = 0;
    this.nextGrainOutPos = 0;

    this.nominalInPos = 0;
    this.initialized = false;
    this.wetMix = 0;

    // Precompute Hann fade curves for WSOLA (overlap=768) and Granular (overlap=256)
    this.fade768 = this._makeFade(768);
    this.fade256 = this._makeFade(256);
  }

  _makeFade(len) {
    const arr = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      arr[i] = 0.5 * (1 - Math.cos((Math.PI * i) / len));
    }
    return arr;
  }

  _cubicRead(buf, mask, pos) {
    const i0 = Math.floor(pos);
    const t = pos - i0;
    const xm1 = buf[(i0 - 1) & mask];
    const x0 = buf[i0 & mask];
    const x1 = buf[(i0 + 1) & mask];
    const x2 = buf[(i0 + 2) & mask];

    const c0 = x0;
    const c1 = 0.5 * (x1 - xm1);
    const c2 = xm1 - 2.5 * x0 + 2.0 * x1 - 0.5 * x2;
    const c3 = 0.5 * (x2 - xm1) + 1.5 * (x0 - x1);
    return ((c3 * t + c2) * t + c1) * t + c0;
  }

  _synthesizeGrain(pitchFactor, isLowLatency) {
    const hop = isLowLatency ? 512 : 1536;
    const overlap = isLowLatency ? 256 : 768;
    const grainLen = hop + overlap;
    const searchRadius = isLowLatency ? 128 : 384;
    const fade = isLowLatency ? this.fade256 : this.fade768;

    const minNeededAhead = Math.ceil(grainLen * pitchFactor) + searchRadius + 64;
    const targetLag = Math.max(isLowLatency ? 1280 : 3072, minNeededAhead + 256);

    if (!this.initialized) {
      this.nominalInPos = this.writePos - targetLag;
      this.initialized = true;
    }

    // Gently keep nominalInPos locked at targetLag behind writePos
    const idealInPos = this.writePos - targetLag;
    const drift = idealInPos - this.nominalInPos;
    if (Math.abs(drift) > 512) {
      this.nominalInPos = idealInPos;
    } else {
      this.nominalInPos += drift * 0.1;
    }

    // Clamp strictly within safe readable ring bounds
    const maxSafeStart = this.writePos - Math.ceil(grainLen * pitchFactor) - searchRadius - 16;
    const minSafeStart = this.writePos - this.RING_SIZE + searchRadius + 16;
    let centerStart = Math.round(this.nominalInPos);
    if (centerStart > maxSafeStart) centerStart = maxSafeStart;
    if (centerStart < minSafeStart) centerStart = minSafeStart;

    // WSOLA cross-correlation search against overlap tail already in outL/outR
    let bestOffset = 0;
    if (!isLowLatency) {
      let bestScore = -1e18;
      // Coarse search step = 4
      for (let d = -searchRadius; d <= searchRadius; d += 4) {
        let dot = 0;
        let energy = 1e-6;
        const candBase = centerStart + d;
        for (let j = 0; j < overlap; j += 8) {
          const outIdx = (this.nextGrainOutPos + j) & this.OUT_MASK;
          const refSample = 0.5 * (this.outL[outIdx] + this.outR[outIdx]);
          const inPos = candBase + j * pitchFactor;
          const candSample =
            0.5 *
            (this._cubicRead(this.ringL, this.RING_MASK, inPos) +
              this._cubicRead(this.ringR, this.RING_MASK, inPos));
          dot += refSample * candSample;
          energy += candSample * candSample;
        }
        const score = dot / Math.sqrt(energy);
        if (score > bestScore) {
          bestScore = score;
          bestOffset = d;
        }
      }
      // Fine search +/- 3 samples around bestOffset
      const coarseBest = bestOffset;
      for (let d = coarseBest - 3; d <= coarseBest + 3; d += 1) {
        if (d < -searchRadius || d > searchRadius) continue;
        let dot = 0;
        let energy = 1e-6;
        const candBase = centerStart + d;
        for (let j = 0; j < overlap; j += 4) {
          const outIdx = (this.nextGrainOutPos + j) & this.OUT_MASK;
          const refSample = 0.5 * (this.outL[outIdx] + this.outR[outIdx]);
          const inPos = candBase + j * pitchFactor;
          const candSample =
            0.5 *
            (this._cubicRead(this.ringL, this.RING_MASK, inPos) +
              this._cubicRead(this.ringR, this.RING_MASK, inPos));
          dot += refSample * candSample;
          energy += candSample * candSample;
        }
        const score = dot / Math.sqrt(energy);
        if (score > bestScore) {
          bestScore = score;
          bestOffset = d;
        }
      }
    }

    const grainStart = centerStart + bestOffset;

    // Write overlap-add region
    for (let i = 0; i < overlap; i++) {
      const inPos = grainStart + i * pitchFactor;
      const sL = this._cubicRead(this.ringL, this.RING_MASK, inPos);
      const sR = this._cubicRead(this.ringR, this.RING_MASK, inPos);
      const w = fade[i];
      const outIdx = (this.nextGrainOutPos + i) & this.OUT_MASK;
      this.outL[outIdx] = this.outL[outIdx] * (1 - w) + sL * w;
      this.outR[outIdx] = this.outR[outIdx] * (1 - w) + sR * w;
    }

    // Write non-overlapping body
    for (let i = overlap; i < grainLen; i++) {
      const inPos = grainStart + i * pitchFactor;
      const outIdx = (this.nextGrainOutPos + i) & this.OUT_MASK;
      this.outL[outIdx] = this._cubicRead(this.ringL, this.RING_MASK, inPos);
      this.outR[outIdx] = this._cubicRead(this.ringR, this.RING_MASK, inPos);
    }

    this.nextGrainOutPos += hop;
    this.nominalInPos += hop;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!output || output.length === 0) return true;

    const outChL = output[0];
    const outChR = output.length > 1 ? output[1] : output[0];
    const blockLen = outChL.length;

    const hasInput = input && input.length > 0 && input[0].length > 0;
    const inChL = hasInput ? input[0] : null;
    const inChR = hasInput ? (input.length > 1 ? input[1] : input[0]) : null;

    // 1. Always push incoming samples into input ring buffer
    for (let i = 0; i < blockLen; i++) {
      const idx = this.writePos & this.RING_MASK;
      this.ringL[idx] = inChL ? inChL[i] : 0;
      this.ringR[idx] = inChR ? inChR[i] : 0;
      this.writePos++;
    }

    const semitones = parameters.semitones[0];
    const isLowLatency = parameters.mode[0] >= 0.5;
    const isBypass = Math.abs(semitones) < 0.005;
    const pitchFactor = Math.pow(2, semitones / 12);

    // 2. Synthesize grains if needed to keep output buffer filled ahead of outReadPos
    while (this.nextGrainOutPos - this.outReadPos < blockLen + 64) {
      this._synthesizeGrain(isBypass ? 1.0 : pitchFactor, isLowLatency);
    }

    // 3. Emit block with smooth wet/dry crossfade to avoid clicks when toggling 0 <-> non-zero
    const targetWet = isBypass ? 0.0 : 1.0;
    const stepWet = (targetWet - this.wetMix) / blockLen;

    for (let i = 0; i < blockLen; i++) {
      this.wetMix += stepWet;
      const w = this.wetMix;
      const outIdx = (this.outReadPos + i) & this.OUT_MASK;
      const wetL = this.outL[outIdx];
      const wetR = this.outR[outIdx];
      const dryL = inChL ? inChL[i] : 0;
      const dryR = inChR ? inChR[i] : 0;

      if (output.length > 1) {
        outChL[i] = dryL * (1 - w) + wetL * w;
        outChR[i] = dryR * (1 - w) + wetR * w;
      } else {
        outChL[i] = 0.5 * ((dryL + dryR) * (1 - w) + (wetL + wetR) * w);
      }
    }

    this.outReadPos += blockLen;
    return true;
  }
}

registerProcessor('pitch-shift-processor', PitchShiftProcessor);
`;
