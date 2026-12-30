import React from 'react';
import {
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CueMarker, formatTimeShort } from '../types/music';

export type PhrasePlayMode = 'continuous' | 'stopAtEnd' | 'loopPhrase';

interface PhraseCuePlayerProps {
  markers: CueMarker[];
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  activePhraseId: string | null;
  phraseMode: PhrasePlayMode;
  countInBeats: 0 | 3 | 4;
  countingBeat: number | null;
  semitones: number;
  speed: number;
  isMuted: boolean;
  hasActiveTrack: boolean;
  onChangePhraseMode: (mode: PhrasePlayMode) => void;
  onChangeCountInBeats: (beats: 0 | 3 | 4) => void;
  onPlayPhrase: (marker: CueMarker, nextMarker: CueMarker | null) => void;
  onTogglePlay: () => void;
  onQuickAddMarker: () => void;
  onChangeSemitones: (val: number) => void;
  onChangeSpeed: (val: number) => void;
  onToggleMute: () => void;
}

export const PhraseCuePlayer: React.FC<PhraseCuePlayerProps> = ({
  markers,
  currentTime,
  duration,
  isPlaying,
  activePhraseId,
  phraseMode,
  countInBeats,
  countingBeat,
  semitones,
  speed,
  isMuted,
  hasActiveTrack,
  onChangePhraseMode,
  onChangeCountInBeats,
  onPlayPhrase,
  onTogglePlay,
  onQuickAddMarker,
  onChangeSemitones,
  onChangeSpeed,
  onToggleMute,
}) => {
  const sortedMarkers = React.useMemo(
    () => [...markers].sort((a, b) => a.time - b.time),
    [markers]
  );

  // Determine which marker corresponds to currentTime when playing continuously
  const currentTimeMarkerId = React.useMemo(() => {
    if (sortedMarkers.length === 0) return null;
    let found: CueMarker | null = null;
    for (const m of sortedMarkers) {
      if (m.time <= currentTime + 0.15) {
        found = m;
      } else {
        break;
      }
    }
    return found?.id ?? null;
  }, [sortedMarkers, currentTime]);

  const highlightedId = activePhraseId || currentTimeMarkerId;
  const activeIdx = sortedMarkers.findIndex((m) => m.id === highlightedId);
  const activeMarker = activeIdx >= 0 ? sortedMarkers[activeIdx] : null;

  const handleStepPhrase = (dir: -1 | 1) => {
    if (sortedMarkers.length === 0) return;
    let nextIdx = 0;
    if (activeIdx >= 0) {
      nextIdx = Math.max(0, Math.min(sortedMarkers.length - 1, activeIdx + dir));
    } else {
      nextIdx = dir === 1 ? 0 : sortedMarkers.length - 1;
    }
    const target = sortedMarkers[nextIdx];
    const nextAfter = nextIdx < sortedMarkers.length - 1 ? sortedMarkers[nextIdx + 1] : null;
    onPlayPhrase(target, nextAfter);
  };

  return (
    <section
      aria-label="Bảng bấm phát từng câu"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
    >
      {/* Top Transport + Phrase Mode + Quick Pitch/Tempo Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleStepPhrase(-1)}
            disabled={!hasActiveTrack || sortedMarkers.length === 0}
            title="Phát câu trước"
            aria-label="Phát câu trước"
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!hasActiveTrack}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>
              {countingBeat !== null
                ? `Đếm ${countingBeat}/${countInBeats}`
                : isPlaying
                  ? 'Tạm dừng'
                  : 'Phát'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleStepPhrase(1)}
            disabled={!hasActiveTrack || sortedMarkers.length === 0}
            title="Phát câu tiếp theo"
            aria-label="Phát câu tiếp theo"
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div className="min-w-0 pl-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight">
              Phát từng câu ({sortedMarkers.length} mốc)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Bấm câu hoặc nhấn phím 1–9 để phát ngay
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Phrase Mode Segmented Control */}
          <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onChangePhraseMode('continuous')}
              title="Phát liên tục qua các câu tiếp theo"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                phraseMode === 'continuous'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Play className="w-3 h-3" />
              <span>Phát tiếp</span>
            </button>

            <button
              type="button"
              onClick={() => onChangePhraseMode('stopAtEnd')}
              title="Phát hết câu đang chọn rồi tự động dừng"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                phraseMode === 'stopAtEnd'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Square className="w-3 h-3" />
              <span>Dừng hết câu</span>
            </button>

            <button
              type="button"
              onClick={() => onChangePhraseMode('loopPhrase')}
              title="Lặp đi lặp lại câu đang chọn"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                phraseMode === 'loopPhrase'
                  ? 'bg-amber-500 text-slate-950 font-semibold shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Repeat className="w-3 h-3" />
              <span>Lặp câu</span>
            </button>
          </div>

          {/* Count-in Beat Prep Selector */}
          <div
            className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800"
            title="Đếm nhịp chuẩn bị trước khi phát câu"
          >
            <span className="text-[11px] text-slate-500 dark:text-slate-400 px-2 whitespace-nowrap">
              Đếm nhịp:
            </span>
            {([0, 3, 4] as const).map((beats) => (
              <button
                key={beats}
                type="button"
                onClick={() => onChangeCountInBeats(beats)}
                className={`px-2 py-1 rounded-md text-[11px] font-mono-tabular font-medium transition-colors whitespace-nowrap ${
                  countInBeats === beats
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {beats === 0 ? 'Tắt' : `${beats} phách`}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onQuickAddMarker}
            disabled={!hasActiveTrack}
            title="Thêm mốc câu ngay tại vị trí đang phát"
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Thêm mốc</span>
          </button>
        </div>
      </div>

      {/* Live Count-in Banner OR Active Phrase Lyric / Teaching Note Spotlight */}
      {countingBeat !== null ? (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3.5 py-2">
          <span className="text-xs font-medium text-amber-900 dark:text-amber-200">
            Chuẩn bị vào câu{activeMarker ? `: ${activeMarker.label}` : ''}
          </span>
          <div className="flex items-center gap-1.5 font-mono-tabular">
            {Array.from({ length: countInBeats }).map((_, i) => {
              const beatNum = i + 1;
              const isCurrent = beatNum === countingBeat;
              return (
                <span
                  key={beatNum}
                  className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold transition-colors ${
                    isCurrent
                      ? 'bg-amber-500 text-slate-950'
                      : beatNum < countingBeat
                        ? 'bg-amber-200 dark:bg-amber-800 text-amber-900 dark:text-amber-100'
                        : 'bg-white/70 dark:bg-slate-800 text-slate-400'
                  }`}
                >
                  {beatNum}
                </span>
              );
            })}
          </div>
        </div>
      ) : (
        activeMarker?.note && (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900 px-3.5 py-2">
            <div className="min-w-0">
              <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 mr-2">
                {activeMarker.label}:
              </span>
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {activeMarker.note}
              </span>
            </div>
          </div>
        )
      )}

      {/* Phrase Cue Grid */}
      {sortedMarkers.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 py-5 px-4 text-center space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Chưa có mốc câu nào. Hãy bấm <strong>Thêm mốc</strong> hoặc mở thanh <strong>Danh sách &amp; Mốc câu</strong> bên phải để đánh dấu hoặc tải bộ mốc đã lưu.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2">
          {sortedMarkers.map((marker, idx) => {
            const nextMarker = idx < sortedMarkers.length - 1 ? sortedMarkers[idx + 1] : null;
            const endTime = nextMarker ? nextMarker.time : duration;
            const isSelected = highlightedId === marker.id;

            return (
              <button
                key={marker.id}
                type="button"
                onClick={() => onPlayPhrase(marker, nextMarker)}
                title={marker.note ? `${marker.label}: ${marker.note}` : marker.label}
                className={`group flex flex-col items-start justify-between gap-1 px-3 py-2.5 rounded-xl border text-left transition-all ${
                  isSelected
                    ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/70 dark:hover:bg-blue-950/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 w-full">
                  <span className="text-xs font-semibold truncate">{marker.label}</span>
                  <Play
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected
                        ? 'text-white fill-white/20'
                        : 'text-blue-600 dark:text-blue-400 opacity-70 group-hover:opacity-100'
                    }`}
                  />
                </div>
                {marker.note && (
                  <span
                    className={`text-[11px] truncate w-full ${
                      isSelected ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {marker.note}
                  </span>
                )}
                <span
                  className={`font-mono-tabular text-[11px] ${
                    isSelected ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {formatTimeShort(marker.time)}
                  {endTime > marker.time ? ` – ${formatTimeShort(endTime)}` : ''}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Compact Quick Pitch / Tempo / Mute Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 dark:text-slate-400">Giọng:</span>
            <button
              type="button"
              onClick={() => onChangeSemitones(Math.max(-12, semitones - 1))}
              disabled={semitones <= -12}
              aria-label="Giảm 1 nửa cung"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="font-mono-tabular font-semibold w-8 text-center">
              {semitones > 0 ? `+${semitones}` : semitones}
            </span>
            <button
              type="button"
              onClick={() => onChangeSemitones(Math.min(12, semitones + 1))}
              disabled={semitones >= 12}
              aria-label="Tăng 1 nửa cung"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 dark:text-slate-400">Tốc độ:</span>
            <button
              type="button"
              onClick={() => onChangeSpeed(Math.max(0.25, Number((speed - 0.05).toFixed(2))))}
              disabled={speed <= 0.25}
              aria-label="Giảm 5% tốc độ"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="font-mono-tabular font-semibold w-12 text-center">
              {speed.toFixed(2)}x
            </span>
            <button
              type="button"
              onClick={() => onChangeSpeed(Math.min(2.0, Number((speed + 0.05).toFixed(2))))}
              disabled={speed >= 2.0}
              aria-label="Tăng 5% tốc độ"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          {isMuted ? <VolumeX className="w-3.5 h-3.5 text-red-500" /> : <Volume2 className="w-3.5 h-3.5" />}
          <span>{isMuted ? 'Đang tắt tiếng' : 'Âm thanh bật'}</span>
        </button>
      </div>
    </section>
  );
};
