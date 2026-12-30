import React from 'react';
import { X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'Space', desc: 'Phát / Tạm dừng bản nhạc' },
  { keys: '← / →', desc: 'Tua lùi / Tua tới 5 giây' },
  { keys: '↑ / ↓', desc: 'Dịch giọng lên / xuống 1 nửa cung' },
  { keys: '- / =', desc: 'Giảm / Tăng tốc độ 5%' },
  { keys: '[ / ]', desc: 'Đặt điểm lặp A / điểm lặp B tại vị trí hiện tại' },
  { keys: 'L', desc: 'Bật / Tắt chế độ lặp đoạn A-B' },
  { keys: 'T', desc: 'Bật / Tắt chế độ mở rộng dạy từng câu' },
  { keys: '1 – 9', desc: 'Bấm phát nhanh câu/mốc thứ 1 đến 9' },
  { keys: 'R', desc: 'Đặt lại cao độ (0) và tốc độ (1.00x)' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xl space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id="shortcuts-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Phím tắt giảng dạy nhanh
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="flex items-center justify-between gap-4 py-2.5">
              <span className="text-xs text-slate-700 dark:text-slate-300">{s.desc}</span>
              <kbd className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono-tabular text-[11px] font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
