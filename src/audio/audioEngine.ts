import { PITCH_SHIFT_WORKLET_CODE } from './pitchShiftWorklet';
import { PitchEngineMode } from '../types/music';

class MusicStudioAudioEngine {
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private connectedElement: HTMLMediaElement | null = null;
  private pitchNode: AudioWorkletNode | null = null;
  private gainNode: GainNode | null = null;
  private compressorNode: DynamicsCompressorNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private workletLoaded = false;
  private workletLoadingPromise: Promise<void> | null = null;
  private workletError: string | null = null;

  public async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if (!this.workletLoaded && !this.workletLoadingPromise) {
      this.workletLoadingPromise = this._loadWorklet();
    }
    if (this.workletLoadingPromise) {
      await this.workletLoadingPromise;
    }
    return this.ctx;
  }

  private async _loadWorklet(): Promise<void> {
    if (!this.ctx || !this.ctx.audioWorklet) {
      this.workletError = 'Trình duyệt không hỗ trợ AudioWorklet.';
      return;
    }
    try {
      const blob = new Blob([PITCH_SHIFT_WORKLET_CODE], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      await this.ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      this.workletLoaded = true;
      this.workletError = null;
    } catch (err) {
      this.workletError = err instanceof Error ? err.message : 'Không thể khởi tạo bộ dịch giọng.';
    }
  }

  public async attachMediaElement(element: HTMLMediaElement): Promise<{ workletReady: boolean; error: string | null }> {
    const ctx = await this.ensureContext();

    if (this.connectedElement === element && this.gainNode) {
      return { workletReady: this.workletLoaded, error: this.workletError };
    }

    // Clean up previous graph nodes (Note: a media element can only have one MediaElementSourceNode)
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
    }

    this.connectedElement = element;
    this.sourceNode = ctx.createMediaElementSource(element);

    this.gainNode = ctx.createGain();
    this.gainNode.gain.value = 1.0;

    // Gentle classroom limiter so gain boost or pitch shifting never clips speakers
    this.compressorNode = ctx.createDynamicsCompressor();
    this.compressorNode.threshold.value = -3;
    this.compressorNode.knee.value = 6;
    this.compressorNode.ratio.value = 6;
    this.compressorNode.attack.value = 0.003;
    this.compressorNode.release.value = 0.12;

    this.analyserNode = ctx.createAnalyser();
    this.analyserNode.fftSize = 256;
    this.analyserNode.smoothingTimeConstant = 0.8;

    if (this.workletLoaded) {
      this.pitchNode = new AudioWorkletNode(ctx, 'pitch-shift-processor', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      });
      this.sourceNode.connect(this.pitchNode);
      this.pitchNode.connect(this.gainNode);
    } else {
      this.pitchNode = null;
      this.sourceNode.connect(this.gainNode);
    }

    this.gainNode.connect(this.compressorNode);
    this.compressorNode.connect(this.analyserNode);
    this.analyserNode.connect(ctx.destination);

    return { workletReady: this.workletLoaded, error: this.workletError };
  }

  public setPitch(semitones: number, cents: number, mode: PitchEngineMode): void {
    if (!this.pitchNode || !this.ctx) return;
    const totalSemitones = Math.max(-12, Math.min(12, semitones + cents / 100));
    const semitoneParam = this.pitchNode.parameters.get('semitones');
    const modeParam = this.pitchNode.parameters.get('mode');
    if (semitoneParam) {
      semitoneParam.setValueAtTime(totalSemitones, this.ctx.currentTime);
    }
    if (modeParam) {
      modeParam.setValueAtTime(mode === 'granular' ? 1 : 0, this.ctx.currentTime);
    }
  }

  public setGain(gain: number): void {
    if (!this.gainNode || !this.ctx) return;
    this.gainNode.gain.setTargetAtTime(Math.max(0, Math.min(2, gain)), this.ctx.currentTime, 0.015);
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyserNode;
  }

  /**
   * Plays a clean warm electric-piano reference note for pitch checking in class.
   */
  public async playReferenceNote(midiNote: number, centsOffset = 0): Promise<void> {
    const ctx = await this.ensureContext();
    const freq = 440 * Math.pow(2, (midiNote - 69 + centsOffset / 100) / 12);
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.18, now);
    osc2Gain.gain.exponentialRampToValueAtTime(0.02, now + 0.6);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(4500, freq * 5), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(600, freq * 1.5), now + 1.1);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.28, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, now + 1.4);

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(env);
    env.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.45);
    osc2.stop(now + 1.45);
  }

  /**
   * Plays a crisp woodblock/metronome click for classroom phrase count-in.
   */
  public async playMetronomeClick(accent = false): Promise<void> {
    const ctx = await this.ensureContext();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1120 : 780, now);
    osc.frequency.exponentialRampToValueAtTime(accent ? 680 : 480, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(accent ? 0.36 : 0.22, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.075);
  }
}

export const audioEngine = new MusicStudioAudioEngine();

/**
 * Generates a real musical 16-second WAV file (C major progression C - G - Am - F with warm melody)
 * so music teachers can test Transpose & Tempo immediately with one click.
 */
export function createDemoLessonWavFile(): File {
  const sampleRate = 44100;
  const durationSec = 16;
  const totalSamples = sampleRate * durationSec;
  const buffer = new Float32Array(totalSamples);

  // 120 BPM => 0.5s per beat, 4 bars of 4 beats = 8s x 2 = 16s
  const beatDur = 0.5;
  const chordMidi = [
    [48, 60, 64, 67], // C major
    [43, 59, 62, 67], // G major
    [45, 57, 60, 64], // A minor
    [41, 57, 60, 65], // F major
  ];

  // Simple catchy classroom melody in C major (MIDI notes per half-beat)
  const melody = [
    64, 67, 72, 71, 69, 67, 64, 0, // Bar 1 (C)
    62, 65, 69, 67, 65, 62, 59, 0, // Bar 2 (G)
    60, 64, 69, 67, 64, 60, 64, 0, // Bar 3 (Am)
    65, 69, 72, 71, 69, 67, 65, 67, // Bar 4 (F)
  ];

  const midiToFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

  for (let rep = 0; rep < 2; rep++) {
    for (let bar = 0; bar < 4; bar++) {
      const barStartSec = (rep * 4 + bar) * 4 * beatDur;
      const chord = chordMidi[bar];

      // Render warm chord pad + plucked bass per beat
      for (let beat = 0; beat < 4; beat++) {
        const noteStart = Math.floor((barStartSec + beat * beatDur) * sampleRate);
        const noteSamples = Math.floor(beatDur * 1.15 * sampleRate);

        for (let i = 0; i < noteSamples && noteStart + i < totalSamples; i++) {
          const t = i / sampleRate;
          const env = Math.min(1, t / 0.015) * Math.exp(-t * 3.2);
          let val = 0;
          for (let n = 0; n < chord.length; n++) {
            const f = midiToFreq(chord[n]);
            const weight = n === 0 ? 0.16 : 0.08;
            val += weight * (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t));
          }
          buffer[noteStart + i] += val * env;
        }
      }

      // Render melody notes (8 eighth-notes per bar)
      for (let step = 0; step < 8; step++) {
        const mNote = melody[bar * 8 + step];
        if (!mNote) continue;
        const stepDur = beatDur * 0.5;
        const start = Math.floor((barStartSec + step * stepDur) * sampleRate);
        const len = Math.floor(stepDur * 1.4 * sampleRate);
        const f = midiToFreq(mNote);

        for (let i = 0; i < len && start + i < totalSamples; i++) {
          const t = i / sampleRate;
          const env = Math.min(1, t / 0.008) * Math.exp(-t * 4.8);
          const tone =
            0.22 * Math.sin(2 * Math.PI * f * t) +
            0.09 * Math.sin(4 * Math.PI * f * t) +
            0.03 * Math.sin(6 * Math.PI * f * t);
          buffer[start + i] += tone * env;
        }
      }
    }
  }

  // Encode 16-bit PCM mono WAV
  const wavBytes = 44 + totalSamples * 2;
  const ab = new ArrayBuffer(wavBytes);
  const view = new DataView(ab);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, totalSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const clamped = Math.max(-0.95, Math.min(0.95, buffer[i]));
    view.setInt16(offset, Math.round(clamped * 32767), true);
    offset += 2;
  }

  const blob = new Blob([ab], { type: 'audio/wav' });
  return new File([blob], 'Bai_Tap_Hoa_Am_C_Major_120BPM.wav', { type: 'audio/wav' });
}
