import React, { useRef, useState } from 'react';
import { Activity, Minus, Plus, RotateCcw } from 'lucide-react';

interface TempoPanelProps {
  speed: number;
  preservesPitch: boolean;
  detectedBpm: number | null;
  onChangeSpeed: (val: number) => void;
  onChangePreservesPitch: (val: boolean) => void;
  onChangeDetectedBpm: (bpm: number | null) => void;
}

const SPEED_PRESETS = [0.5, 0.75, 0.85, 0.9, 1.0, 1.15, 1.25];

export const TempoPanel: React.FC<TempoPanelProps> = ({
  speed,
  preservesPitch,
  detectedBpm,
  onChangeSpeed,
  onChangePreservesPitch,
  onChangeDetectedBpm,
}) => {
  const tapTimesRef = useRef<number[]>([]);
  const [tapActive, setTapActive] = useState(false);

  const handleTapBpm = () => {
    const now = performance.now();
    const taps = tapTimesRef.current;
    // Reset if more than 2 seconds elapsed since last tap
    if (taps.length > 0 && now - taps[taps.length - 1] > 2000) {
      tapTimesRef.current = [now];
    } else {
      taps.push(now);
      if (taps.length > 8) taps.shift();
    }

    setTapActive(true);
    setTimeout(() => setTapActive(false), 120);

    if (tapTimesRef.current.length >= 2) {
      const diffs: number[] = [];
      for (let i = 1; i < tapTimesRef.current.length; i++) {
        diffs.push(tapTimesRef.current[i] - tapTimesRef.current[i - 1]);
      }
      const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      const measuredBpm = Math.round(60000 / avgMs);
      if (measuredBpm >= 30 && measuredBpm <= 260) {
        // Store normalized original BPM (at 1.0x)
        const originalBpm = Math.round(measuredBpm / speed);
        onChangeDetectedBpm(originalBpm);
      }
    }
  };

  const effectiveBpm = detectedBpm ? Math.round(detectedBpm * speed) : null;
  const pct = Math.round(speed * 100);

  return (
    <section
      aria-label="Điều khiển tốc độ Tempo"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 md:p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Tốc độ bản nhạc (Tempo)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Làm chậm để tập câu khó hoặc tăng nhịp nhanh
          </p>
        </div>

        <button
          type="button"
          onClick={() => onChangeSpeed(1)}
          disabled={Math.abs(speed - 1) < 0.005}
          title="Đưa về tốc độ chuẩn 1.00x"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>1.00x</span>
        </button>
      </div>

      {/* Primary Stepper */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onChangeSpeed(Math.max(0.25, Number((speed - 0.05).toFixed(2))))}
          disabled={speed <= 0.25}
          aria-label="Giảm 5% tốc độ"
          className="flex items-center justify-center gap-1 h-12 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.98] disabled:opacity-40 transition-all whitespace-nowrap shrink-0"
        >
          <Minus className="w-4 h-4" />
          <span className="font-mono-tabular font-semibold text-sm">5%</span>
        </button>

        <div className="flex-1 text-center min-w-0">
          <div className="font-mono-tabular text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {speed.toFixed(2)}x
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {pct}% nhịp gốc
            {effectiveBpm ? ` · ${effectiveBpm} BPM` : ''}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onChangeSpeed(Math.min(2.0, Number((speed + 0.05).toFixed(2))))}
          disabled={speed >= 2.0}
          aria-label="Tăng 5% tốc độ"
          className="flex items-center justify-center gap-1 h-12 px-3.5 rounded-xl bg-blue-600 text-white hover:bg-blue-500 active:scale-[0.98] disabled:opacity-40 transition-all whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span className="font-mono-tabular font-semibold text-sm">5%</span>
        </button>
      </div>

      {/* Slider */}
      <div className="space-y-1.5">
        <input
          type="range"
          min={0.25}
          max={2.0}
          step={0.01}
          value={speed}
          onChange={(e) => onChangeSpeed(Number(e.target.value))}
          aria-label="Thanh trượt tốc độ bản nhạc"
          className="studio-slider w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5"
        />
        <div className="flex justify-between text-[11px] font-mono-tabular text-slate-400 dark:text-slate-500">
          <span>0.25x</span>
          <span>0.75x</span>
          <span>1.00x</span>
          <span>1.50x</span>
          <span>2.00x</span>
        </div>
      </div>

      {/* Speed Presets */}
      <div className="grid grid-cols-7 gap-1">
        {SPEED_PRESETS.map((preset) => {
          const active = Math.abs(speed - preset) < 0.01;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onChangeSpeed(preset)}
              className={`py-1.5 rounded-lg text-[11px] font-mono-tabular font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {preset === 1 ? '1x' : `${preset}x`}
            </button>
          );
        })}
      </div>

      {/* Preserve Pitch Toggle + Tap BPM */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
        <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Giữ cao độ gốc khi đổi tốc độ
          </span>
          <input
            type="checkbox"
            checked={preservesPitch}
            onChange={(e) => onChangePreservesPitch(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
        </label>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleTapBpm}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-all whitespace-nowrap ${
              tapActive
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 scale-[0.98]'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Chạm đo nhịp (Tap BPM)</span>
          </button>

          {detectedBpm ? (
            <div className="flex items-center gap-2 text-xs font-mono-tabular">
              <span className="text-slate-600 dark:text-slate-300">
                {detectedBpm} → <strong className="text-slate-900 dark:text-white">{effectiveBpm}</strong> BPM
              </span>
              <button
                type="button"
                onClick={() => {
                  tapTimesRef.current = [];
                  onChangeDetectedBpm(null);
                }}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                title="Xóa BPM"
              >
                ×
              </button>
            </div>
          ) : (
            <span className="text-xs text-slate-400 dark:text-slate-500">
              Nhấn theo phách bài hát
            </span>
          )}
        </div>
      </div>
    </section>
  );
};
