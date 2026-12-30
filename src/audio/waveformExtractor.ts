/**
 * Safely extracts downsampled normalized waveform peaks from an audio/video File.
 * Uses size guarding and graceful fallback so large MP4 videos still open instantaneously.
 */
export async function extractWaveformPeaks(
  file: File,
  numBins = 2400
): Promise<Float32Array | null> {
  // Skip full decode for very large video files (> 120MB) to keep UI instant
  if (file.size > 120 * 1024 * 1024) {
    return null;
  }

  let decodeCtx: AudioContext | null = null;
  try {
    const arrayBuffer = await file.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    decodeCtx = new AudioCtx();
    const audioBuffer = await decodeCtx.decodeAudioData(arrayBuffer);

    const channel0 = audioBuffer.getChannelData(0);
    const channel1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : null;
    const totalSamples = channel0.length;
    const step = Math.max(1, Math.floor(totalSamples / numBins));
    const peaks = new Float32Array(numBins);

    let maxPeak = 0.001;
    for (let bin = 0; bin < numBins; bin++) {
      const start = bin * step;
      const end = Math.min(totalSamples, start + step);
      // Sub-sample inside large bins for speed
      const stride = Math.max(1, Math.floor((end - start) / 64));
      let peak = 0;
      for (let i = start; i < end; i += stride) {
        const s0 = Math.abs(channel0[i]);
        const s1 = channel1 ? Math.abs(channel1[i]) : s0;
        const val = s0 > s1 ? s0 : s1;
        if (val > peak) peak = val;
      }
      peaks[bin] = peak;
      if (peak > maxPeak) maxPeak = peak;
    }

    // Normalize nicely to [0.05 .. 1.0]
    for (let i = 0; i < numBins; i++) {
      peaks[i] = Math.min(1, peaks[i] / maxPeak);
    }

    return peaks;
  } catch {
    // Codec might be video-specific or unsupported by decodeAudioData; fallback gracefully
    return null;
  } finally {
    if (decodeCtx) {
      decodeCtx.close().catch(() => {});
    }
  }
}
