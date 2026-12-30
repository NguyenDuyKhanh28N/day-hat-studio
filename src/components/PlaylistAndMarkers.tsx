import React, { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Download,
  Film,
  FolderDown,
  Music,
  Pencil,
  Play,
  Plus,
  Presentation,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CueMarker,
  SavedCueSet,
  TrackItem,
  formatTime,
  formatTimeShort,
  stripFileExtension,
} from '../types/music';

interface PlaylistAndMarkersProps {
  tracks: TrackItem[];
  activeTrack: TrackItem | null;
  markers: CueMarker[];
  savedSets: SavedCueSet[];
  currentTime: number;
  duration: number;
  onSelectTrack: (id: string) => void;
  onRemoveTrack: (id: string) => void;
  onAddFilesClick: () => void;
  onAddMarker: (label: string, time: number, note?: string) => void;
  onUpdateMarker: (id: string, patch: Partial<CueMarker>) => void;
  onSeekMarker: (time: number) => void;
  onRemoveMarker: (id: string) => void;
  onSaveCueSet: (title: string) => void;
  onApplyCueSet: (cueSet: SavedCueSet) => void;
  onDeleteCueSet: (id: string) => void;
  onExportMarkersJson: (cueSet?: SavedCueSet) => void;
  onImportMarkersJson: (file: File) => void;
  onEnterTeachingMode?: () => void;
}

const QUICK_MARKER_LABELS = ['Dạo đầu', 'Đoạn A', 'Điệp khúc', 'Giang tấu', 'Kết bài'];

export const PlaylistAndMarkers: React.FC<PlaylistAndMarkersProps> = ({
  tracks,
  activeTrack,
  markers,
  savedSets,
  currentTime,
  duration,
  onSelectTrack,
  onRemoveTrack,
  onAddFilesClick,
  onAddMarker,
  onUpdateMarker,
  onSeekMarker,
  onRemoveMarker,
  onSaveCueSet,
  onApplyCueSet,
  onDeleteCueSet,
  onExportMarkersJson,
  onImportMarkersJson,
  onEnterTeachingMode,
}) => {
  const [tab, setTab] = useState<'markers' | 'library' | 'playlist'>('markers');
  const [markerInput, setMarkerInput] = useState('');
  const [editingMarkerId, setEditingMarkerId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editNote, setEditNote] = useState('');

  const [showSavePrompt, setShowSavePrompt] = useState(false);
  const [saveTitle, setSaveTitle] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const hasActiveTrack = Boolean(activeTrack);
  const nextPhraseNumber = markers.filter((m) => /^Câu\s+\d+/i.test(m.label)).length + 1;

  const flashFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg((prev) => (prev === msg ? null : prev)), 2400);
  };

  const handleSubmitMarker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasActiveTrack) return;
    const label = markerInput.trim() || `Câu ${nextPhraseNumber}`;
    onAddMarker(label, currentTime);
    setMarkerInput('');
  };

  const startEditingMarker = (m: CueMarker) => {
    setEditingMarkerId(m.id);
    setEditLabel(m.label);
    setEditNote(m.note || '');
  };

  const commitEditMarker = (id: string) => {
    const trimmed = editLabel.trim();
    if (trimmed) {
      onUpdateMarker(id, {
        label: trimmed,
        note: editNote.trim() || undefined,
      });
    }
    setEditingMarkerId(null);
  };

  const handleOpenSavePrompt = () => {
    const defaultTitle = activeTrack ? stripFileExtension(activeTrack.name) : 'Bộ mốc câu';
    setSaveTitle(defaultTitle);
    setShowSavePrompt(true);
  };

  const handleConfirmSaveSet = (e: React.FormEvent) => {
    e.preventDefault();
    const title = saveTitle.trim();
    if (!title) return;
    onSaveCueSet(title);
    setShowSavePrompt(false);
    flashFeedback(`Đã lưu bộ mốc "${title}"`);
  };

  const sortedMarkers = [...markers].sort((a, b) => a.time - b.time);

  return (
    <section
      aria-label="Danh sách bài và Đánh dấu câu"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
    >
      {/* Hidden JSON import input */}
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,application/json"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onImportMarkersJson(file);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Segmented Tabs */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-0.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-full">
          <button
            type="button"
            onClick={() => setTab('markers')}
            className={`flex-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'markers'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Mốc ({markers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('library')}
            className={`flex-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'library'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Kho mốc ({savedSets.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('playlist')}
            className={`flex-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'playlist'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Bài ({tracks.length})
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {feedbackMsg}
        </div>
      )}

      {/* Tab 1: Cue Markers */}
      {tab === 'markers' && (
        <div className="space-y-3">
          <form onSubmit={handleSubmitMarker} className="flex items-center gap-2">
            <input
              type="text"
              value={markerInput}
              onChange={(e) => setMarkerInput(e.target.value)}
              disabled={!hasActiveTrack}
              placeholder={`Tên mốc (mặc định: Câu ${nextPhraseNumber})...`}
              className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!hasActiveTrack}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Lưu {formatTimeShort(currentTime)}</span>
            </button>
          </form>

          {hasActiveTrack && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onAddMarker(`Câu ${nextPhraseNumber}`, currentTime)}
                className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors whitespace-nowrap"
              >
                + Câu {nextPhraseNumber}
              </button>
              {QUICK_MARKER_LABELS.map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => onAddMarker(lbl, currentTime)}
                  className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                >
                  + {lbl}
                </button>
              ))}
            </div>
          )}

          {/* Marker List with Inline Edit */}
          <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
            {sortedMarkers.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                Chưa có mốc câu. Nhấn <strong>+ Câu 1</strong> hoặc tải từ <strong>Kho mốc</strong> / tệp <strong>.json</strong>.
              </p>
            ) : (
              sortedMarkers.map((m) => {
                const isEditing = editingMarkerId === m.id;
                if (isEditing) {
                  return (
                    <div
                      key={m.id}
                      className="rounded-lg border border-blue-300 dark:border-blue-700 bg-blue-50/50 dark:bg-blue-950/30 p-2.5 space-y-2"
                    >
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editLabel}
                          onChange={(e) => setEditLabel(e.target.value)}
                          placeholder="Tên mốc..."
                          className="flex-1 min-w-0 h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => commitEditMarker(m.id)}
                          title="Lưu chỉnh sửa"
                          className="h-7 px-2 rounded bg-blue-600 text-white text-xs font-medium hover:bg-blue-500 inline-flex items-center gap-1 shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Xong</span>
                        </button>
                      </div>

                      <input
                        type="text"
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        placeholder="Lời bài hát hoặc ghi chú câu (không bắt buộc)..."
                        className="w-full h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />

                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateMarker(m.id, { time: Math.max(0, Number((m.time - 0.2).toFixed(2))) })
                            }
                            className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-tabular hover:bg-slate-100"
                          >
                            -0.2s
                          </button>
                          <span className="font-mono-tabular font-semibold text-blue-600 dark:text-blue-400 px-1">
                            {formatTime(m.time)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateMarker(m.id, {
                                time: Math.min(duration || 9999, Number((m.time + 0.2).toFixed(2))),
                              })
                            }
                            className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-tabular hover:bg-slate-100"
                          >
                            +0.2s
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => onUpdateMarker(m.id, { time: currentTime })}
                          className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 whitespace-nowrap"
                        >
                          Đặt tại {formatTimeShort(currentTime)}
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={m.id}
                    onClick={() => onSeekMarker(m.time)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSeekMarker(m.time);
                      }
                    }}
                    className="group flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Play className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0 opacity-75 group-hover:opacity-100" />
                      <span className="font-mono-tabular text-xs font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                        {formatTime(m.time)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                          {m.label}
                        </p>
                        {m.note && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {m.note}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          startEditingMarker(m);
                        }}
                        aria-label={`Chỉnh sửa mốc ${m.label}`}
                        title="Đổi tên, thêm lời hoặc chỉnh giây"
                        className="p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveMarker(m.id);
                        }}
                        aria-label={`Xóa mốc ${m.label}`}
                        className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Save / Export / Import Marker List Controls */}
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
            {showSavePrompt ? (
              <form onSubmit={handleConfirmSaveSet} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={saveTitle}
                  onChange={(e) => setSaveTitle(e.target.value)}
                  placeholder="Tên bài / giáo án..."
                  autoFocus
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  className="h-8 px-2.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-500 whitespace-nowrap"
                >
                  Lưu
                </button>
                <button
                  type="button"
                  onClick={() => setShowSavePrompt(false)}
                  className="h-8 px-2 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  Hủy
                </button>
              </form>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={handleOpenSavePrompt}
                  disabled={!hasActiveTrack || markers.length === 0}
                  title="Lưu bộ mốc vào kho trình duyệt để dùng lại khi mở bài"
                  className="inline-flex items-center justify-center gap-1 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Lưu bộ mốc</span>
                </button>

                <button
                  type="button"
                  onClick={() => onExportMarkersJson()}
                  disabled={!hasActiveTrack || markers.length === 0}
                  title="Tải tệp danh sách mốc (.json) về máy tính / USB"
                  className="inline-flex items-center justify-center gap-1 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Xuất .json</span>
                </button>

                <button
                  type="button"
                  onClick={() => jsonInputRef.current?.click()}
                  disabled={!hasActiveTrack}
                  title="Tải tệp danh sách mốc (.json) từ máy tính vào bài đang mở"
                  className="inline-flex items-center justify-center gap-1 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Tải .json</span>
                </button>
              </div>
            )}

            {hasActiveTrack && markers.length > 0 && onEnterTeachingMode && (
              <button
                type="button"
                onClick={onEnterTeachingMode}
                className="w-full inline-flex items-center justify-center gap-2 h-9 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap"
              >
                <Presentation className="w-3.5 h-3.5" />
                <span>Mở rộng video &amp; dạy từng câu</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Saved Cue Sets Library */}
      {tab === 'library' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Chọn bộ mốc đã lưu để nạp nhanh vào bài hát / video đang mở.
            </p>
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              disabled={!hasActiveTrack}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Upload className="w-3 h-3" />
              <span>Tải .json</span>
            </button>
          </div>

          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
            {savedSets.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Chưa có bộ mốc nào được lưu. Hãy đánh dấu các câu ở mục <strong>Mốc</strong> rồi bấm <strong>Lưu bộ mốc</strong>.
              </p>
            ) : (
              savedSets.map((set) => (
                <div
                  key={set.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-2.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {set.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                        {set.markers.length} mốc
                        {set.semitones !== 0 && ` · ${set.semitones > 0 ? `+${set.semitones}` : set.semitones} nc`}
                        {set.speed !== 1 && ` · ${set.speed.toFixed(2)}x`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onExportMarkersJson(set)}
                        title="Xuất thành tệp .json"
                        className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCueSet(set.id)}
                        title="Xóa khỏi kho"
                        className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!hasActiveTrack}
                    onClick={() => {
                      onApplyCueSet(set);
                      flashFeedback(`Đã nạp bộ mốc "${set.title}"`);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-md bg-blue-600 text-white text-[11px] font-medium hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap"
                  >
                    <FolderDown className="w-3.5 h-3.5" />
                    <span>{hasActiveTrack ? 'Nạp vào bài đang mở' : 'Mở bài hát trước để nạp'}</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Playlist */}
      {tab === 'playlist' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Tệp nhạc &amp; video đã mở trong phiên
            </span>
            <button
              type="button"
              onClick={onAddFilesClick}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm tệp</span>
            </button>
          </div>

          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
            {tracks.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Chưa có tệp nào trong danh sách. Hãy mở tệp .mp4, .mp3 hoặc .wav để bắt đầu.
              </p>
            ) : (
              tracks.map((track) => {
                const isActive = track.id === activeTrack?.id;
                const sizeMb = (track.size / (1024 * 1024)).toFixed(1);
                return (
                  <div
                    key={track.id}
                    onClick={() => onSelectTrack(track.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectTrack(track.id);
                      }
                    }}
                    className={`group flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-100'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {track.isVideo ? (
                        <Film className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <Music className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{track.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                          {track.isVideo ? 'Video' : 'Âm thanh'}
                          <span aria-hidden="true"> · </span>
                          {track.duration > 0 ? formatTimeShort(track.duration) : `${sizeMb} MB`}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveTrack(track.id);
                      }}
                      aria-label={`Xóa ${track.name}`}
                      className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 opacity-70 group-hover:opacity-100 transition-opacity shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
};
