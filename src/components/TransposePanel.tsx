import React, { useState } from 'react';
import { Minus, Plus, RotateCcw, SlidersHorizontal } from 'lucide-react';
import {
  NOTE_NAMES_VI,
  NOTE_SHORT,
  PitchEngineMode,
  formatTransposedKey,
} from '../types/music';

interface TransposePanelProps {
  semitones: number;
  cents: number;
  originalKeyIndex: number | null;
  originalKeyMinor: boolean;
  engineMode: PitchEngineMode;
  workletSupported: boolean;
  onChangeSemitones: (val: number) => void;
  onChangeCents: (val: number) => void;
  onChangeOriginalKey: (keyIdx: number | null, isMinor: boolean) => void;
  onChangeEngineMode: (mode: PitchEngineMode) => void;
}

export const TransposePanel: React.FC<TransposePanelProps> = ({
  semitones,
  cents,
  originalKeyIndex,
  originalKeyMinor,
  engineMode,
  workletSupported,
  onChangeSemitones,
  onChangeCents,
  onChangeOriginalKey,
  onChangeEngineMode,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const shiftedKey = formatTransposedKey(originalKeyIndex, originalKeyMinor, semitones);
  const origKeyLabel =
    originalKeyIndex !== null
      ? `${NOTE_SHORT[originalKeyIndex]}${originalKeyMinor ? 'm' : ''}`
      : null;

  const isModified = semitones !== 0 || cents !== 0;

  return (
    <section
      aria-label="Điều khiển dịch giọng Transpose"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 md:p-5 space-y-4"
    >
      {/* Header row */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Dịch giọng (Transpose)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tăng giảm cao độ tức thời không đổi tốc độ
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            onChangeSemitones(0);
            onChangeCents(0);
          }}
          disabled={!isModified}
          title="Đưa về giọng gốc (0 nửa cung)"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Về gốc</span>
        </button>
      </div>

      {!workletSupported && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
          Trình duyệt hiện tại chưa hỗ trợ AudioWorklet để dịch giọng trực tiếp.
        </div>
      )}

      {/* Primary Stepper + Readout */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onChangeSemitones(Math.max(-12, semitones - 1))}
          disabled={semitones <= -12}
          aria-label="Giảm 1 nửa cung"
          className="flex items-center justify-center gap-1.5 h-12 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.98] disabled:opacity-40 transition-all whitespace-nowrap shrink-0"
        >
          <Minus className="w-4 h-4" />
          <span className="font-mono-tabular font-semibold text-sm">1</span>
        </button>

        <div className="flex-1 text-center min-w-0">
          <div className="font-mono-tabular text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {semitones > 0 ? `+${semitones}` : semitones}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {semitones === 0 ? 'Giọng gốc (0 nửa cung)' : `${Math.abs(semitones)} nửa cung`}
            {cents !== 0 && ` · ${cents > 0 ? `+${cents}` : cents} cents`}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onChangeSemitones(Math.min(12, semitones + 1))}
          disabled={semitones >= 12}
          aria-label="Tăng 1 nửa cung"
          className="flex items-center justify-center gap-1.5 h-12 px-4 rounded-xl bg-blue-600 text-white hover:bg-blue-500 active:scale-[0.98] disabled:opacity-40 transition-all whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span className="font-mono-tabular font-semibold text-sm">1</span>
        </button>
      </div>

      {/* Semitone Slider */}
      <div className="space-y-1.5">
        <input
          type="range"
          min={-12}
          max={12}
          step={1}
          value={semitones}
          onChange={(e) => onChangeSemitones(Number(e.target.value))}
          aria-label="Thanh trượt dịch giọng theo nửa cung"
          className="studio-slider w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5"
        />
        <div className="flex justify-between text-[11px] font-mono-tabular text-slate-400 dark:text-slate-500">
          <span>-12</span>
          <span>-6</span>
          <span>0</span>
          <span>+6</span>
          <span>+12</span>
        </div>
      </div>

      {/* Quick interval presets */}
      <div className="grid grid-cols-5 gap-1.5">
        {[-12, -2, 0, 2, 12].map((val) => {
          const active = semitones === val;
          return (
            <button
              key={val}
              type="button"
              onClick={() => onChangeSemitones(val)}
              className={`py-1.5 rounded-lg text-xs font-mono-tabular font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {val > 0 ? `+${val}` : val === 0 ? 'Gốc' : val}
            </button>
          );
        })}
      </div>

      {/* Key Signature Calculator for Teachers */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="original-key-select"
            className="text-xs font-medium text-slate-600 dark:text-slate-300"
          >
            Tông gốc bài hát
          </label>
          {origKeyLabel && shiftedKey && (
            <span className="text-xs font-mono-tabular font-semibold text-blue-600 dark:text-blue-400">
              {origKeyLabel} → {shiftedKey}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <select
            id="original-key-select"
            value={originalKeyIndex === null ? '' : originalKeyIndex}
            onChange={(e) => {
              const v = e.target.value;
              onChangeOriginalKey(v === '' ? null : Number(v), originalKeyMinor);
            }}
            className="flex-1 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Chưa chọn tông</option>
            {NOTE_NAMES_VI.map((label, idx) => (
              <option key={label} value={idx}>
                {label}
              </option>
            ))}
          </select>

          <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => onChangeOriginalKey(originalKeyIndex, false)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                !originalKeyMinor
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Trưởng
            </button>
            <button
              type="button"
              onClick={() => onChangeOriginalKey(originalKeyIndex, true)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                originalKeyMinor
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Thứ
            </button>
          </div>
        </div>
      </div>

      {/* Advanced: Fine Tune (Cents) & Engine Mode */}
      <div>
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>{showAdvanced ? 'Ẩn tinh chỉnh nâng cao' : 'Tinh chỉnh Cents & Bộ xử lý'}</span>
        </button>

        {showAdvanced && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">Tinh chỉnh (Cents)</span>
                <span className="font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                  {cents > 0 ? `+${cents}` : cents} cents
                </span>
              </div>
              <input
                type="range"
                min={-50}
                max={50}
                step={1}
                value={cents}
                onChange={(e) => onChangeCents(Number(e.target.value))}
                aria-label="Tinh chỉnh cao độ theo cents"
                className="studio-slider w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs text-slate-600 dark:text-slate-300">
                Thuật toán dịch giọng
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => onChangeEngineMode('wsola')}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    engineMode === 'wsola'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Tự nhiên (WSOLA)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeEngineMode('granular')}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    engineMode === 'granular'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Độ trễ thấp
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
