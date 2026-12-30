import React, { useState } from 'react';
import { audioEngine } from '../audio/audioEngine';
import { NOTE_SHORT } from '../types/music';

interface PianoReferenceBarProps {
  semitones: number;
  cents: number;
}

const KEYS = [
  { midi: 60, note: 'C4', label: 'Đô', isBlack: false },
  { midi: 61, note: 'C#4', label: 'C#', isBlack: true },
  { midi: 62, note: 'D4', label: 'Rê', isBlack: false },
  { midi: 63, note: 'D#4', label: 'Eb', isBlack: true },
  { midi: 64, note: 'E4', label: 'Mi', isBlack: false },
  { midi: 65, note: 'F4', label: 'Fa', isBlack: false },
  { midi: 66, note: 'F#4', label: 'F#', isBlack: true },
  { midi: 67, note: 'G4', label: 'Sol', isBlack: false },
  { midi: 68, note: 'G#4', label: 'Ab', isBlack: true },
  { midi: 69, note: 'A4', label: 'La', isBlack: false },
  { midi: 70, note: 'A#4', label: 'Bb', isBlack: true },
  { midi: 71, note: 'B4', label: 'Si', isBlack: false },
  { midi: 72, note: 'C5', label: 'Đô 5', isBlack: false },
];

export const PianoReferenceBar: React.FC<PianoReferenceBarProps> = ({ semitones, cents }) => {
  const [followTranspose, setFollowTranspose] = useState(true);
  const [activeMidi, setActiveMidi] = useState<number | null>(null);

  const handlePlayKey = (midi: number) => {
    const offsetMidi = followTranspose ? midi + semitones : midi;
    const offsetCents = followTranspose ? cents : 0;
    audioEngine.playReferenceNote(offsetMidi, offsetCents);
    setActiveMidi(midi);
    setTimeout(() => setActiveMidi((prev) => (prev === midi ? null : prev)), 250);
  };

  const getSoundingLabel = (midi: number) => {
    const target = followTranspose ? midi + semitones : midi;
    const idx = ((target % 12) + 12) % 12;
    const oct = Math.floor(target / 12) - 1;
    return `${NOTE_SHORT[idx]}${oct}`;
  };

  const whiteKeys = KEYS.filter((k) => !k.isBlack);
  // Black key left offsets in percentage across 8 white keys (each white key = 12.5%)
  const blackKeyPositions: Record<number, number> = {
    61: 9.2,
    63: 21.7,
    66: 46.7,
    68: 59.2,
    70: 71.7,
  };

  return (
    <section
      aria-label="Đàn lấy tông mẫu"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Đàn lấy tông mẫu (C4 – C5)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Bấm phím để phát nốt chuẩn cho học sinh bắt giọng
          </p>
        </div>

        <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setFollowTranspose(true)}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              followTranspose
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Theo giọng đã dịch ({semitones >= 0 ? `+${semitones}` : semitones})
          </button>
          <button
            type="button"
            onClick={() => setFollowTranspose(false)}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              !followTranspose
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Chuẩn 440Hz
          </button>
        </div>
      </div>

      {/* Piano Keyboard */}
      <div className="relative h-24 w-full select-none">
        <div className="grid grid-cols-8 h-full gap-1">
          {whiteKeys.map((k) => {
            const isPressed = activeMidi === k.midi;
            const sounding = getSoundingLabel(k.midi);
            return (
              <button
                key={k.midi}
                type="button"
                onPointerDown={() => handlePlayKey(k.midi)}
                className={`relative flex flex-col items-center justify-end pb-2 rounded-b-lg border transition-colors ${
                  isPressed
                    ? 'bg-blue-100 dark:bg-blue-900/60 border-blue-500 text-blue-700 dark:text-blue-200'
                    : 'bg-slate-50 dark:bg-slate-100 border-slate-300 text-slate-800 hover:bg-white'
                }`}
              >
                <span className="text-[11px] font-semibold leading-none">{k.label}</span>
                {followTranspose && semitones !== 0 && (
                  <span className="text-[10px] font-mono-tabular text-blue-600 mt-0.5 leading-none">
                    → {sounding}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Black Keys */}
        {KEYS.filter((k) => k.isBlack).map((k) => {
          const isPressed = activeMidi === k.midi;
          return (
            <button
              key={k.midi}
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                handlePlayKey(k.midi);
              }}
              style={{ left: `${blackKeyPositions[k.midi]}%` }}
              className={`absolute top-0 w-[7.5%] h-[58%] z-10 rounded-b-md border transition-colors flex flex-col items-center justify-end pb-1.5 ${
                isPressed
                  ? 'bg-blue-600 border-blue-400 text-white'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <span className="text-[10px] font-mono-tabular leading-none">{k.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
