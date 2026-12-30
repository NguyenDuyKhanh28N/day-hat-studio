import React, { useEffect, useRef } from 'react';
import { audioEngine } from '../audio/audioEngine';

interface LiveSpectrumMeterProps {
  isPlaying: boolean;
  isDark: boolean;
  trackName: string;
  semitones: number;
  speed: number;
}

export const LiveSpectrumMeter: React.FC<LiveSpectrumMeterProps> = ({
  isPlaying,
  isDark,
  trackName,
  semitones,
  speed,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let rafId = 0;
    const dataArray = new Uint8Array(64);

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width > 0 && height > 0) {
        if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
          canvas.width = Math.floor(width * dpr);
          canvas.height = Math.floor(height * dpr);
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, width, height);

          const analyser = audioEngine.getAnalyser();
          if (analyser && isPlaying) {
            analyser.getByteFrequencyData(dataArray);
          } else {
            dataArray.fill(0);
          }

          const bars = 48;
          const gap = 4;
          const barW = Math.max(2, (width - gap * (bars - 1)) / bars);

          for (let i = 0; i < bars; i++) {
            const val = dataArray[i] / 255;
            const barH = Math.max(4, val * (height - 16));
            const x = i * (barW + gap);
            const y = height - barH;

            ctx.fillStyle =
              val > 0.78
                ? isDark
                  ? '#f59e0b'
                  : '#d97706'
                : isDark
                  ? `rgba(59, 130, 246, ${0.35 + val * 0.65})`
                  : `rgba(37, 99, 235, ${0.28 + val * 0.72})`;

            ctx.beginPath();
            ctx.roundRect(x, y, barW, barH, 2);
            ctx.fill();
          }

          ctx.restore();
        }
      }

      if (isPlaying) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isDark]);

  const semitoneText =
    semitones === 0 ? 'Giọng gốc' : `${semitones > 0 ? `+${semitones}` : semitones} nửa cung`;

  return (
    <div className="relative flex flex-col justify-between h-52 md:h-64 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/70 p-5 overflow-hidden">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Bản thu âm đang phát
          </p>
          <h2 className="mt-1 text-lg md:text-xl font-semibold text-slate-900 dark:text-slate-100 truncate">
            {trackName}
          </h2>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono-tabular text-slate-600 dark:text-slate-300 shrink-0">
          <span>{semitoneText}</span>
          <span aria-hidden="true">·</span>
          <span>{speed.toFixed(2)}x</span>
        </div>
      </div>

      <div className="h-28 md:h-36 w-full mt-3">
        <canvas ref={canvasRef} className="block w-full h-full" />
      </div>
    </div>
  );
};
