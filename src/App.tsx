import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  FlipHorizontal2,
  FolderDown,
  FolderOpen,
  Maximize2,
  Minimize2,
  Moon,
  Music2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Presentation,
  Repeat,
  RotateCcw,
  RotateCw,
  Sliders,
  Sun,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { audioEngine, createDemoLessonWavFile } from './audio/audioEngine';
import { extractWaveformPeaks } from './audio/waveformExtractor';
import { LiveSpectrumMeter } from './components/LiveSpectrumMeter';
import { PhraseCuePlayer, PhrasePlayMode } from './components/PhraseCuePlayer';
import { PianoReferenceBar } from './components/PianoReferenceBar';
import { PlaylistAndMarkers } from './components/PlaylistAndMarkers';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TempoPanel } from './components/TempoPanel';
import { TransposePanel } from './components/TransposePanel';
import { WaveformTimeline } from './components/WaveformTimeline';
import {
  CueMarker,
  DEFAULT_TRACK_SETTINGS,
  ExportedCueFile,
  SavedCueSet,
  TrackItem,
  TrackSettings,
  formatTimeShort,
  stripFileExtension,
} from './types/music';

const STORAGE_PREFIX = 'nhacsu_track_v1:';
const SAVED_SETS_KEY = 'nhacsu_saved_cue_sets_v1';
const THEME_KEY = 'nhacsu_theme_v1';

interface ActivePhraseBound {
  markerId: string;
  start: number;
  end: number | null;
}

function loadTrackSettings(name: string, size: number): TrackSettings {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${name}::${size}`);
    if (!raw) return { ...DEFAULT_TRACK_SETTINGS, loop: { ...DEFAULT_TRACK_SETTINGS.loop }, markers: [] };
    const parsed = JSON.parse(raw) as Partial<TrackSettings>;
    return {
      ...DEFAULT_TRACK_SETTINGS,
      ...parsed,
      loop: { ...DEFAULT_TRACK_SETTINGS.loop, ...(parsed.loop || {}) },
      markers: Array.isArray(parsed.markers) ? parsed.markers : [],
    };
  } catch {
    return { ...DEFAULT_TRACK_SETTINGS, loop: { ...DEFAULT_TRACK_SETTINGS.loop }, markers: [] };
  }
}

function saveTrackSettings(name: string, size: number, settings: TrackSettings) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${name}::${size}`, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

function loadSavedCueSets(): SavedCueSet[] {
  try {
    const raw = localStorage.getItem(SAVED_SETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedCueSets(sets: SavedCueSet[]) {
  try {
    localStorage.setItem(SAVED_SETS_KEY, JSON.stringify(sets));
  } catch {
    // Ignore storage quota errors
  }
}

function isVideoFile(file: File): boolean {
  if (file.type.startsWith('video/')) return true;
  return /\.(mp4|webm|mov|m4v|mkv|avi)$/i.test(file.name);
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  const [tracks, setTracks] = useState<TrackItem[]>([]);
  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [settings, setSettings] = useState<TrackSettings>(DEFAULT_TRACK_SETTINGS);
  const [savedSets, setSavedSets] = useState<SavedCueSet[]>(() => loadSavedCueSets());
  const [dismissedSuggestionTrackId, setDismissedSuggestionTrackId] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [mirrorVideo, setMirrorVideo] = useState(false);
  const [showPiano, setShowPiano] = useState(true);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [workletSupported, setWorkletSupported] = useState(true);
  const [mediaError, setMediaError] = useState<string | null>(null);

  // Collapsible two-side panels & Phrase Teaching Focus Mode
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [teachingMode, setTeachingMode] = useState(false);
  const [showTimelineInTeaching, setShowTimelineInTeaching] = useState(false);
  const [phraseMode, setPhraseMode] = useState<PhrasePlayMode>('continuous');
  const [activePhraseBound, setActivePhraseBound] = useState<ActivePhraseBound | null>(null);
  const [countInBeats, setCountInBeats] = useState<0 | 3 | 4>(0);
  const [countingBeat, setCountingBeat] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pianoSectionRef = useRef<HTMLDivElement | null>(null);
  const countInTimersRef = useRef<number[]>([]);
  const tracksRef = useRef<TrackItem[]>([]);
  tracksRef.current = tracks;

  const activeTrack = tracks.find((t) => t.id === activeTrackId) || null;

  const cancelCountIn = useCallback(() => {
    countInTimersRef.current.forEach((id) => window.clearTimeout(id));
    countInTimersRef.current = [];
    setCountingBeat(null);
  }, []);

  // Cleanup count-in timers on unmount
  useEffect(() => {
    return () => cancelCountIn();
  }, [cancelCountIn]);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      tracksRef.current.forEach((t) => URL.revokeObjectURL(t.url));
    };
  }, []);

  // Persist active track settings whenever they change
  useEffect(() => {
    if (!activeTrack) return;
    saveTrackSettings(activeTrack.name, activeTrack.size, settings);
  }, [activeTrack, settings]);

  // Persist saved cue sets library
  useEffect(() => {
    persistSavedCueSets(savedSets);
  }, [savedSets]);

  // Sync audio & media parameters in real-time
  useEffect(() => {
    const el = videoRef.current;
    if (el) {
      el.playbackRate = settings.speed;
      el.preservesPitch = settings.preservesPitch;
      (el as unknown as { mozPreservesPitch?: boolean }).mozPreservesPitch = settings.preservesPitch;
      (el as unknown as { webkitPreservesPitch?: boolean }).webkitPreservesPitch = settings.preservesPitch;
    }
    audioEngine.setPitch(settings.semitones, settings.cents, settings.engineMode);
    audioEngine.setGain(isMuted ? 0 : settings.gain);
  }, [
    settings.speed,
    settings.preservesPitch,
    settings.semitones,
    settings.cents,
    settings.engineMode,
    settings.gain,
    isMuted,
  ]);

  // Smooth 60fps timecode + tight A-B loop & phrase-stop/loop enforcement
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const el = videoRef.current;
      if (el) {
        const t = el.currentTime;
        setCurrentTime(t);

        if (teachingMode && activePhraseBound && phraseMode === 'stopAtEnd' && activePhraseBound.end !== null) {
          if (t >= activePhraseBound.end - 0.03) {
            el.pause();
            setIsPlaying(false);
            setActivePhraseBound(null);
            return;
          }
        } else if (teachingMode && activePhraseBound && phraseMode === 'loopPhrase') {
          const endBound = activePhraseBound.end ?? (el.duration || 0);
          if (endBound - activePhraseBound.start > 0.15 && t >= endBound - 0.03) {
            el.currentTime = activePhraseBound.start;
            setCurrentTime(activePhraseBound.start);
          }
        } else if (
          settings.loop.enabled &&
          settings.loop.start !== null &&
          settings.loop.end !== null
        ) {
          const loopA = Math.min(settings.loop.start, settings.loop.end);
          const loopB = Math.max(settings.loop.start, settings.loop.end);
          if (loopB - loopA > 0.15 && t >= loopB) {
            el.currentTime = loopA;
            setCurrentTime(loopA);
          }
        }
      }
      if (isPlaying) {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (isPlaying) {
      rafId = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, settings.loop, teachingMode, activePhraseBound, phraseMode]);

  // Suggest matching saved cue set if newly loaded track has 0 markers
  const suggestedCueSet = useMemo(() => {
    if (!activeTrack || settings.markers.length > 0 || dismissedSuggestionTrackId === activeTrack.id) {
      return null;
    }
    const base = stripFileExtension(activeTrack.name).toLowerCase();
    return (
      savedSets.find(
        (s) =>
          s.trackName.toLowerCase() === activeTrack.name.toLowerCase() ||
          stripFileExtension(s.trackName).toLowerCase() === base ||
          s.title.toLowerCase() === base
      ) || null
    );
  }, [activeTrack, settings.markers.length, savedSets, dismissedSuggestionTrackId]);

  const selectTrack = useCallback(
    (track: TrackItem) => {
      cancelCountIn();
      setMediaError(null);
      setActiveTrackId(track.id);
      setCurrentTime(0);
      setDuration(track.duration || 0);
      setIsPlaying(false);
      setActivePhraseBound(null);
      setDismissedSuggestionTrackId(null);
      setSettings(loadTrackSettings(track.name, track.size));
    },
    [cancelCountIn]
  );

  const ingestFiles = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files).filter(
        (f) =>
          f.type.startsWith('audio/') ||
          f.type.startsWith('video/') ||
          /\.(mp3|wav|mp4|m4a|ogg|flac|aac|webm|mov|wma)$/i.test(f.name)
      );
      if (list.length === 0) return;

      const newItems: TrackItem[] = list.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        size: file.size,
        type: file.type,
        isVideo: isVideoFile(file),
        url: URL.createObjectURL(file),
        duration: 0,
        peaks: null,
        peaksLoading: true,
      }));

      setTracks((prev) => [...prev, ...newItems]);
      selectTrack(newItems[0]);

      // Decode waveform peaks asynchronously without blocking playback
      newItems.forEach((item, idx) => {
        extractWaveformPeaks(list[idx]).then((peaks) => {
          setTracks((prev) =>
            prev.map((t) => (t.id === item.id ? { ...t, peaks, peaksLoading: false } : t))
          );
        });
      });
    },
    [selectTrack]
  );

  const handleLoadDemoLesson = () => {
    const demoFile = createDemoLessonWavFile();
    ingestFiles([demoFile]);
  };

  const ensureAudioGraphAndPlay = useCallback(async () => {
    if (countingBeat !== null) {
      cancelCountIn();
      return;
    }
    const el = videoRef.current;
    if (!el || !activeTrack) return;

    try {
      const res = await audioEngine.attachMediaElement(el);
      setWorkletSupported(res.workletReady);
      audioEngine.setPitch(settings.semitones, settings.cents, settings.engineMode);
      audioEngine.setGain(isMuted ? 0 : settings.gain);

      if (el.paused) {
        await el.play();
        setIsPlaying(true);
      } else {
        el.pause();
        setIsPlaying(false);
      }
    } catch {
      setMediaError('Không thể phát tệp này. Vui lòng thử định dạng .mp3, .wav hoặc .mp4 chuẩn H.264/AAC.');
    }
  }, [
    activeTrack,
    settings.semitones,
    settings.cents,
    settings.engineMode,
    settings.gain,
    isMuted,
    countingBeat,
    cancelCountIn,
  ]);

  const seekAndPlay = useCallback(
    async (time: number) => {
      cancelCountIn();
      const el = videoRef.current;
      if (!el || !activeTrack) return;
      const clamped = Math.max(0, Math.min(el.duration || 0, time));
      el.currentTime = clamped;
      setCurrentTime(clamped);

      try {
        const res = await audioEngine.attachMediaElement(el);
        setWorkletSupported(res.workletReady);
        audioEngine.setPitch(settings.semitones, settings.cents, settings.engineMode);
        audioEngine.setGain(isMuted ? 0 : settings.gain);
        if (el.paused) {
          await el.play();
          setIsPlaying(true);
        }
      } catch {
        setMediaError('Không thể phát tệp này. Vui lòng thử định dạng .mp3, .wav hoặc .mp4 chuẩn H.264/AAC.');
      }
    },
    [activeTrack, settings.semitones, settings.cents, settings.engineMode, settings.gain, isMuted, cancelCountIn]
  );

  const handleSeek = useCallback(
    (time: number) => {
      cancelCountIn();
      const el = videoRef.current;
      if (!el) return;
      const clamped = Math.max(0, Math.min(el.duration || 0, time));
      el.currentTime = clamped;
      setCurrentTime(clamped);
      setActivePhraseBound(null);
    },
    [cancelCountIn]
  );

  const handlePlayPhrase = useCallback(
    (marker: CueMarker, nextMarker: CueMarker | null) => {
      cancelCountIn();
      setActivePhraseBound({
        markerId: marker.id,
        start: marker.time,
        end: nextMarker ? nextMarker.time : null,
      });

      if (!teachingMode || countInBeats === 0) {
        seekAndPlay(marker.time);
        return;
      }

      // Pause while counting in and position playhead cleanly at the cue
      const el = videoRef.current;
      if (el) {
        el.pause();
        el.currentTime = Math.max(0, Math.min(el.duration || 0, marker.time));
        setCurrentTime(el.currentTime);
        setIsPlaying(false);
      }

      const effectiveBpm = (settings.detectedBpm || 90) * settings.speed;
      const beatMs = Math.max(260, Math.min(1100, Math.round(60000 / effectiveBpm)));

      for (let b = 1; b <= countInBeats; b++) {
        const timerId = window.setTimeout(() => {
          setCountingBeat(b);
          audioEngine.playMetronomeClick(b === 1);
        }, (b - 1) * beatMs);
        countInTimersRef.current.push(timerId);
      }

      const startTimer = window.setTimeout(() => {
        setCountingBeat(null);
        countInTimersRef.current = [];
        seekAndPlay(marker.time);
      }, countInBeats * beatMs);
      countInTimersRef.current.push(startTimer);
    },
    [cancelCountIn, teachingMode, countInBeats, settings.detectedBpm, settings.speed, seekAndPlay]
  );

  const handleToggleTeachingMode = useCallback(() => {
    cancelCountIn();
    setTeachingMode((prev) => {
      const next = !prev;
      if (next) {
        setLeftPanelOpen(false);
        setRightPanelOpen(false);
      } else {
        setLeftPanelOpen(true);
        setRightPanelOpen(true);
        setActivePhraseBound(null);
      }
      return next;
    });
  }, [cancelCountIn]);

  const handleRemoveTrack = (id: string) => {
    const target = tracks.find((t) => t.id === id);
    if (target) {
      URL.revokeObjectURL(target.url);
    }
    const remaining = tracks.filter((t) => t.id !== id);
    setTracks(remaining);
    if (activeTrackId === id) {
      cancelCountIn();
      if (remaining.length > 0) {
        selectTrack(remaining[0]);
      } else {
        setActiveTrackId(null);
        setIsPlaying(false);
        setCurrentTime(0);
        setDuration(0);
        setActivePhraseBound(null);
      }
    }
  };

  const handleSetLoopA = useCallback(() => {
    const t = videoRef.current ? videoRef.current.currentTime : currentTime;
    setSettings((prev) => {
      const end = prev.loop.end;
      const shouldEnable = end !== null && Math.abs(end - t) > 0.2;
      return {
        ...prev,
        loop: {
          start: t,
          end: end,
          enabled: shouldEnable ? true : prev.loop.enabled,
        },
      };
    });
  }, [currentTime]);

  const handleSetLoopB = useCallback(() => {
    const t = videoRef.current ? videoRef.current.currentTime : currentTime;
    setSettings((prev) => {
      const start = prev.loop.start ?? 0;
      return {
        ...prev,
        loop: {
          start,
          end: t,
          enabled: Math.abs(t - start) > 0.2,
        },
      };
    });
  }, [currentTime]);

  const handleToggleLoop = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      loop: {
        ...prev.loop,
        enabled: !prev.loop.enabled,
      },
    }));
  }, []);

  const handleClearLoop = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      loop: { enabled: false, start: null, end: null },
    }));
  }, []);

  const handleAddMarker = useCallback((label: string, time: number, note?: string) => {
    const marker: CueMarker = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      time,
      note,
    };
    setSettings((prev) => ({
      ...prev,
      markers: [...prev.markers, marker],
    }));
  }, []);

  const handleUpdateMarker = useCallback((id: string, patch: Partial<CueMarker>) => {
    setSettings((prev) => ({
      ...prev,
      markers: prev.markers.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  }, []);

  const handleQuickAddPhraseMarker = useCallback(() => {
    const nextPhraseNumber = settings.markers.filter((m) => /^Câu\s+\d+/i.test(m.label)).length + 1;
    handleAddMarker(`Câu ${nextPhraseNumber}`, currentTime);
  }, [settings.markers, currentTime, handleAddMarker]);

  // Save current markers & settings to Kho mốc
  const handleSaveCueSet = useCallback(
    (title: string) => {
      if (!activeTrack) return;
      const cleanTitle = title.trim();
      if (!cleanTitle) return;

      const sorted = [...settings.markers].sort((a, b) => a.time - b.time);
      setSavedSets((prev) => {
        const existingIdx = prev.findIndex(
          (s) => s.title.toLowerCase() === cleanTitle.toLowerCase()
        );
        const nextEntry: SavedCueSet = {
          id: existingIdx >= 0 ? prev[existingIdx].id : `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: cleanTitle,
          trackName: activeTrack.name,
          markers: sorted.map((m) => ({ ...m })),
          semitones: settings.semitones,
          cents: settings.cents,
          speed: settings.speed,
          originalKeyIndex: settings.originalKeyIndex,
          originalKeyMinor: settings.originalKeyMinor,
          detectedBpm: settings.detectedBpm,
          updatedAt: Date.now(),
        };
        if (existingIdx >= 0) {
          const copy = [...prev];
          copy[existingIdx] = nextEntry;
          return copy;
        }
        return [nextEntry, ...prev];
      });
    },
    [activeTrack, settings]
  );

  const handleApplyCueSet = useCallback(
    (cueSet: SavedCueSet) => {
      cancelCountIn();
      setActivePhraseBound(null);
      setSettings((prev) => ({
        ...prev,
        semitones: cueSet.semitones,
        cents: cueSet.cents,
        speed: cueSet.speed,
        originalKeyIndex: cueSet.originalKeyIndex,
        originalKeyMinor: cueSet.originalKeyMinor,
        detectedBpm: cueSet.detectedBpm,
        markers: cueSet.markers.map((m, idx) => ({
          ...m,
          id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        })),
      }));
    },
    [cancelCountIn]
  );

  const handleDeleteCueSet = useCallback((id: string) => {
    setSavedSets((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const handleExportMarkersJson = useCallback(
    (cueSet?: SavedCueSet) => {
      const title = cueSet?.title || (activeTrack ? stripFileExtension(activeTrack.name) : 'Bo_moc_cau');
      const payload: ExportedCueFile = {
        app: 'NhacSuStudio',
        version: 1,
        title,
        trackName: cueSet?.trackName || activeTrack?.name || '',
        exportedAt: new Date().toISOString(),
        markers: [...(cueSet?.markers || settings.markers)].sort((a, b) => a.time - b.time),
        semitones: cueSet?.semitones ?? settings.semitones,
        cents: cueSet?.cents ?? settings.cents,
        speed: cueSet?.speed ?? settings.speed,
        originalKeyIndex: cueSet?.originalKeyIndex ?? settings.originalKeyIndex,
        originalKeyMinor: cueSet?.originalKeyMinor ?? settings.originalKeyMinor,
        detectedBpm: cueSet?.detectedBpm ?? settings.detectedBpm,
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title.replace(/[\\/:*?"<>|]/g, '_')}_moc.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },
    [activeTrack, settings]
  );

  const handleImportMarkersJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const data = JSON.parse(text) as Partial<ExportedCueFile>;
        if (!Array.isArray(data.markers)) {
          setMediaError('Tệp JSON không hợp lệ hoặc không chứa danh sách mốc câu.');
          return;
        }
        const validMarkers: CueMarker[] = data.markers
          .filter((m) => m && typeof m.time === 'number' && Number.isFinite(m.time) && typeof m.label === 'string')
          .map((m, idx) => ({
            id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            time: Math.max(0, m.time),
            label: m.label.trim() || `Câu ${idx + 1}`,
            note: typeof m.note === 'string' && m.note.trim() ? m.note.trim() : undefined,
          }));

        if (validMarkers.length === 0) {
          setMediaError('Tệp JSON không có mốc câu hợp lệ nào.');
          return;
        }

        setMediaError(null);
        setSettings((prev) => ({
          ...prev,
          markers: validMarkers,
          semitones: typeof data.semitones === 'number' ? data.semitones : prev.semitones,
          cents: typeof data.cents === 'number' ? data.cents : prev.cents,
          speed: typeof data.speed === 'number' ? data.speed : prev.speed,
          originalKeyIndex:
            data.originalKeyIndex !== undefined ? data.originalKeyIndex : prev.originalKeyIndex,
          originalKeyMinor:
            typeof data.originalKeyMinor === 'boolean' ? data.originalKeyMinor : prev.originalKeyMinor,
          detectedBpm: data.detectedBpm !== undefined ? data.detectedBpm : prev.detectedBpm,
        }));
      } catch {
        setMediaError('Không thể đọc tệp mốc câu .json này.');
      }
    },
    []
  );

  // Global keyboard shortcuts for music teachers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!activeTrack) return;

      if (e.code === 'Space') {
        e.preventDefault();
        ensureAudioGraphAndPlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(currentTime - 5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSeek(currentTime + 5);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSettings((p) => ({ ...p, semitones: Math.min(12, p.semitones + 1) }));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSettings((p) => ({ ...p, semitones: Math.max(-12, p.semitones - 1) }));
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setSettings((p) => ({ ...p, speed: Math.max(0.25, Number((p.speed - 0.05).toFixed(2))) }));
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        setSettings((p) => ({ ...p, speed: Math.min(2.0, Number((p.speed + 0.05).toFixed(2))) }));
      } else if (e.key === '[') {
        e.preventDefault();
        handleSetLoopA();
      } else if (e.key === ']') {
        e.preventDefault();
        handleSetLoopB();
      } else if (e.key.toLowerCase() === 'l') {
        e.preventDefault();
        handleToggleLoop();
      } else if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        handleToggleTeachingMode();
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setSettings((p) => ({ ...p, semitones: 0, cents: 0, speed: 1 }));
      } else if (/^[1-9]$/.test(e.key) && settings.markers.length > 0) {
        const idx = Number(e.key) - 1;
        const sorted = [...settings.markers].sort((a, b) => a.time - b.time);
        if (idx < sorted.length) {
          e.preventDefault();
          const target = sorted[idx];
          const next = idx < sorted.length - 1 ? sorted[idx + 1] : null;
          handlePlayPhrase(target, next);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTrack,
    currentTime,
    settings.markers,
    ensureAudioGraphAndPlay,
    handleSeek,
    handleSetLoopA,
    handleSetLoopB,
    handleToggleLoop,
    handleToggleTeachingMode,
    handlePlayPhrase,
  ]);

  const handleToggleFullscreen = () => {
    const el = videoContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  const bothSidePanelsCollapsed = !leftPanelOpen && !rightPanelOpen;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        if (e.dataTransfer.files?.length) {
          ingestFiles(e.dataTransfer.files);
        }
      }}
      className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors"
    >
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,video/*,.mp3,.wav,.mp4,.m4a,.ogg,.flac,.aac,.webm,.mov"
        onChange={(e) => {
          if (e.target.files?.length) {
            ingestFiles(e.target.files);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Drag & drop full-viewport overlay */}
      {isDraggingFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-blue-600/15 backdrop-blur-xs border-4 border-dashed border-blue-500 m-4 rounded-2xl pointer-events-none">
          <div className="px-6 py-4 rounded-xl bg-white dark:bg-slate-900 shadow-lg text-center space-y-1">
            <Upload className="w-8 h-8 text-blue-600 mx-auto" />
            <p className="text-base font-semibold">Thả tệp nhạc hoặc video vào đây</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hỗ trợ .mp4, .mp3, .wav, .m4a, .ogg, .flac, .webm
            </p>
          </div>
        </div>
      )}

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm">
        <div className="max-w-[1600px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand wordmark only */}
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            NhạcSư Studio
          </a>

          {/* Zone 2: Clean single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => setShowPiano((v) => !v)}
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {showPiano ? 'Ẩn đàn lấy tông' : 'Hiện đàn lấy tông'}
            </button>
            <button
              type="button"
              onClick={handleLoadDemoLesson}
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Bài nhạc mẫu
            </button>
            <button
              type="button"
              onClick={() => setShowShortcuts(true)}
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Phím tắt
            </button>
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{isDark ? 'Nền sáng' : 'Nền tối'}</span>
            </button>
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs md:text-sm font-medium hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-4 h-4" />
              <span>Mở tệp nhạc / video</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <main id="top" className="flex-1 max-w-[1600px] w-full mx-auto px-4 md:px-6 py-4 md:py-5">
        {/* Workspace Toolbar: Quick Side-Panel Toggles & Phrase Teaching Mode */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLeftPanelOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {leftPanelOpen ? (
                <PanelLeftClose className="w-3.5 h-3.5 text-slate-500" />
              ) : (
                <PanelLeftOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              )}
              <span>{leftPanelOpen ? 'Thu gọn Giọng & Tốc độ' : 'Mở Giọng & Tốc độ'}</span>
            </button>

            <button
              type="button"
              onClick={() => setRightPanelOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {rightPanelOpen ? (
                <PanelRightClose className="w-3.5 h-3.5 text-slate-500" />
              ) : (
                <PanelRightOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              )}
              <span>
                {rightPanelOpen
                  ? 'Thu gọn Danh sách & Mốc'
                  : `Mở Danh sách & Mốc (${settings.markers.length})`}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {teachingMode && (
              <button
                type="button"
                onClick={() => setShowTimelineInTeaching((v) => !v)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>{showTimelineInTeaching ? 'Ẩn dòng thời gian' : 'Hiện dòng thời gian'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleTeachingMode}
              disabled={!activeTrack}
              title="Mở rộng màn hình video chỉ giữ lại các mốc câu để dạy hát, đọc nhạc từng câu (Phím T)"
              className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-40 ${
                teachingMode
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500'
              }`}
            >
              {teachingMode ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Thoát chế độ dạy câu</span>
                </>
              ) : (
                <>
                  <Presentation className="w-3.5 h-3.5" />
                  <span>Mở rộng dạy từng câu</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 3-Zone Collapsible Flex Workspace */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-start gap-4">
          {/* LEFT SIDEBAR: Transpose & Tempo (Collapsible) */}
          {leftPanelOpen ? (
            <aside
              aria-label="Bảng điều khiển Dịch giọng và Tốc độ"
              className="w-full lg:w-[315px] xl:w-[335px] shrink-0 space-y-4 order-2 lg:order-1"
            >
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Cao độ &amp; Nhịp độ
                </span>
                <button
                  type="button"
                  onClick={() => setLeftPanelOpen(false)}
                  title="Thu gọn bảng bên trái"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
                >
                  <PanelLeftClose className="w-3.5 h-3.5" />
                  <span>Thu gọn</span>
                </button>
              </div>

              <TransposePanel
                semitones={settings.semitones}
                cents={settings.cents}
                originalKeyIndex={settings.originalKeyIndex}
                originalKeyMinor={settings.originalKeyMinor}
                engineMode={settings.engineMode}
                workletSupported={workletSupported}
                onChangeSemitones={(val) => setSettings((p) => ({ ...p, semitones: val }))}
                onChangeCents={(val) => setSettings((p) => ({ ...p, cents: val }))}
                onChangeOriginalKey={(keyIdx, isMinor) =>
                  setSettings((p) => ({
                    ...p,
                    originalKeyIndex: keyIdx,
                    originalKeyMinor: isMinor,
                  }))
                }
                onChangeEngineMode={(mode) => setSettings((p) => ({ ...p, engineMode: mode }))}
              />

              <TempoPanel
                speed={settings.speed}
                preservesPitch={settings.preservesPitch}
                detectedBpm={settings.detectedBpm}
                onChangeSpeed={(val) => setSettings((p) => ({ ...p, speed: val }))}
                onChangePreservesPitch={(val) =>
                  setSettings((p) => ({ ...p, preservesPitch: val }))
                }
                onChangeDetectedBpm={(bpm) => setSettings((p) => ({ ...p, detectedBpm: bpm }))}
              />
            </aside>
          ) : (
            <button
              type="button"
              onClick={() => setLeftPanelOpen(true)}
              title="Nhấn để mở rộng bảng Dịch giọng & Tốc độ"
              className="hidden lg:flex flex-col items-center justify-between w-11 shrink-0 min-h-[260px] py-3 px-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-blue-400 dark:hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors order-1"
            >
              <PanelLeftOpen className="w-4 h-4 shrink-0" />
              <span className="[writing-mode:vertical-rl] rotate-180 text-xs font-semibold tracking-wide whitespace-nowrap py-2">
                Dịch giọng &amp; Tốc độ
              </span>
              <span className="font-mono-tabular text-[11px] font-medium text-slate-400 dark:text-slate-500">
                {settings.semitones > 0 ? `+${settings.semitones}` : settings.semitones}
              </span>
            </button>
          )}

          {/* CENTER STAGE: Video / Audio + Phrase Cues + Timeline + Piano */}
          <div className="flex-1 min-w-0 space-y-4 order-1 lg:order-2">
            {/* Smart Auto-Match Cue Set Banner */}
            {suggestedCueSet && activeTrack && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/40 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <FolderDown className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span className="text-slate-800 dark:text-slate-200 truncate">
                    Tìm thấy bộ mốc đã lưu <strong>“{suggestedCueSet.title}”</strong> ({suggestedCueSet.markers.length} mốc)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleApplyCueSet(suggestedCueSet)}
                    className="h-7 px-3 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-500 transition-colors whitespace-nowrap"
                  >
                    Nạp bộ mốc ngay
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedSuggestionTrackId(activeTrack.id)}
                    aria-label="Bỏ qua gợi ý"
                    className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Persistent Video/Audio Element (kept mounted so AudioWorklet stays attached cleanly) */}
            <div
              ref={videoContainerRef}
              className={
                activeTrack && activeTrack.isVideo
                  ? 'relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-black'
                  : 'hidden'
              }
            >
              <video
                ref={videoRef}
                src={activeTrack?.url || undefined}
                playsInline
                onLoadedMetadata={(e) => {
                  const el = e.currentTarget;
                  const dur = el.duration || 0;
                  setDuration(dur);
                  el.playbackRate = settings.speed;
                  el.preservesPitch = settings.preservesPitch;
                  if (activeTrack) {
                    setTracks((prev) =>
                      prev.map((t) => (t.id === activeTrack.id ? { ...t, duration: dur } : t))
                    );
                  }
                }}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => setIsPlaying(false)}
                onClick={ensureAudioGraphAndPlay}
                className={`w-full object-contain mx-auto cursor-pointer transition-all ${
                  teachingMode
                    ? 'max-h-[68vh]'
                    : bothSidePanelsCollapsed
                      ? 'max-h-[58vh]'
                      : 'max-h-[460px]'
                } ${mirrorVideo ? '-scale-x-100' : ''}`}
              />

              {/* Video Controls Overlay Bar */}
              {activeTrack && activeTrack.isVideo && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-950/90 text-slate-200 border-t border-slate-800">
                  <div className="flex items-center gap-2 min-w-0 text-xs">
                    <span className="font-medium truncate">{activeTrack.name}</span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="font-mono-tabular text-slate-400 shrink-0">
                      {settings.semitones > 0 ? `+${settings.semitones}` : settings.semitones} nửa cung
                    </span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="font-mono-tabular text-slate-400 shrink-0">
                      {settings.speed.toFixed(2)}x
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setMirrorVideo((m) => !m)}
                      title="Lật gương video (hữu ích khi thị phạm tay đàn/múa)"
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs transition-colors whitespace-nowrap ${
                        mirrorVideo
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5" />
                      <span>Lật gương</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleFullscreen}
                      title="Phóng to toàn màn hình"
                      className="p-1.5 rounded text-slate-300 hover:bg-slate-800 transition-colors"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Empty Dropzone OR Audio Stage */}
            {!activeTrack ? (
              <section className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 md:p-12 text-center space-y-5">
                <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
                  <Music2 className="w-6 h-6" />
                </div>
                <div className="max-w-lg mx-auto space-y-2">
                  <h1 className="font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white text-balance">
                    Trạm điều khiển âm nhạc cho giáo viên
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Mở trực tiếp tệp <strong>.mp4, .mp3, .wav, .m4a</strong> từ máy tính để dịch giọng
                    (Transpose), thay đổi tốc độ (Tempo) và lưu/nạp danh sách mốc phát từng câu.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-500 transition-colors"
                  >
                    <FolderOpen className="w-4 h-4" />
                    <span>Chọn tệp từ máy tính</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadDemoLesson}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                  >
                    <Play className="w-4 h-4" />
                    <span>Nghe thử bài hòa âm mẫu</span>
                  </button>
                </div>

                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Mọi tệp xử lý trực tiếp trên trình duyệt, không tải lên máy chủ và phản hồi tức thì.
                </p>
              </section>
            ) : (
              !activeTrack.isVideo && (
                <LiveSpectrumMeter
                  isPlaying={isPlaying}
                  isDark={isDark}
                  trackName={activeTrack.name}
                  semitones={settings.semitones}
                  speed={settings.speed}
                />
              )
            )}

            {mediaError && (
              <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
                {mediaError}
              </div>
            )}

            {/* PHRASE TEACHING MODE BAR: Visible prominently when Teaching Mode is ON */}
            {activeTrack && teachingMode && (
              <PhraseCuePlayer
                markers={settings.markers}
                currentTime={currentTime}
                duration={duration}
                isPlaying={isPlaying}
                activePhraseId={activePhraseBound?.markerId ?? null}
                phraseMode={phraseMode}
                countInBeats={countInBeats}
                countingBeat={countingBeat}
                semitones={settings.semitones}
                speed={settings.speed}
                isMuted={isMuted}
                hasActiveTrack={Boolean(activeTrack)}
                onChangePhraseMode={setPhraseMode}
                onChangeCountInBeats={setCountInBeats}
                onPlayPhrase={handlePlayPhrase}
                onTogglePlay={ensureAudioGraphAndPlay}
                onQuickAddMarker={handleQuickAddPhraseMarker}
                onChangeSemitones={(val) => setSettings((p) => ({ ...p, semitones: val }))}
                onChangeSpeed={(val) => setSettings((p) => ({ ...p, speed: val }))}
                onToggleMute={() => setIsMuted((m) => !m)}
              />
            )}

            {/* Waveform + Transport Deck (shown normally, or toggled on in teaching mode) */}
            {(!teachingMode || showTimelineInTeaching) && (
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 md:p-5 space-y-4">
                <WaveformTimeline
                  trackId={activeTrack?.id || null}
                  peaks={activeTrack?.peaks || null}
                  peaksLoading={activeTrack?.peaksLoading || false}
                  duration={duration}
                  currentTime={currentTime}
                  loop={settings.loop}
                  markers={settings.markers}
                  isDark={isDark}
                  isPlaying={isPlaying}
                  onSeek={handleSeek}
                  onPlayFromMarker={seekAndPlay}
                  onUpdateMarkerTime={(id, time) => handleUpdateMarker(id, { time })}
                  onUpdateLoopPoint={(point, time) => {
                    setSettings((prev) => ({
                      ...prev,
                      loop: {
                        ...prev.loop,
                        [point]: time,
                      },
                    }));
                  }}
                />

                {/* Transport Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  {/* Play / Pause / Seek */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSeek(currentTime - 5)}
                      disabled={!activeTrack}
                      title="Lùi 5 giây (Phím ←)"
                      className="inline-flex items-center gap-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors text-xs font-mono-tabular whitespace-nowrap"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>5s</span>
                    </button>

                    <button
                      type="button"
                      onClick={ensureAudioGraphAndPlay}
                      disabled={!activeTrack}
                      aria-label={isPlaying ? 'Tạm dừng' : 'Phát nhạc'}
                      className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-xl bg-blue-600 text-white font-semibold text-sm hover:bg-blue-500 active:scale-[0.98] disabled:opacity-40 transition-all whitespace-nowrap"
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      <span>{isPlaying ? 'Tạm dừng' : 'Phát'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSeek(currentTime + 5)}
                      disabled={!activeTrack}
                      title="Tới 5 giây (Phím →)"
                      className="inline-flex items-center gap-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors text-xs font-mono-tabular whitespace-nowrap"
                    >
                      <span>5s</span>
                      <RotateCw className="w-4 h-4" />
                    </button>
                  </div>

                  {/* A-B Loop Controls & Quick Marker */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleSetLoopA}
                      disabled={!activeTrack}
                      title="Đặt điểm đầu A (Phím [)"
                      className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
                    >
                      {settings.loop.start !== null
                        ? `A: ${formatTimeShort(settings.loop.start)}`
                        : 'Đặt A'}
                    </button>

                    <button
                      type="button"
                      onClick={handleSetLoopB}
                      disabled={!activeTrack}
                      title="Đặt điểm cuối B (Phím ])"
                      className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
                    >
                      {settings.loop.end !== null
                        ? `B: ${formatTimeShort(settings.loop.end)}`
                        : 'Đặt B'}
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleLoop}
                      disabled={!activeTrack || settings.loop.start === null || settings.loop.end === null}
                      title="Bật/Tắt lặp đoạn A-B (Phím L)"
                      className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-40 ${
                        settings.loop.enabled
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Repeat className="w-3.5 h-3.5" />
                      <span>Lặp A-B</span>
                    </button>

                    {(settings.loop.start !== null || settings.loop.end !== null) && (
                      <button
                        type="button"
                        onClick={handleClearLoop}
                        className="h-9 px-2 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                        title="Xóa đoạn lặp A-B"
                      >
                        Xóa
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleQuickAddPhraseMarker}
                      disabled={!activeTrack}
                      title="Đánh dấu nhanh câu hát tại vị trí hiện tại"
                      className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Đánh dấu câu</span>
                    </button>
                  </div>

                  {/* Volume & Classroom Gain Boost */}
                  <div className="flex items-center gap-2 min-w-[150px]">
                    <button
                      type="button"
                      onClick={() => setIsMuted((m) => !m)}
                      aria-label={isMuted ? 'Bật tiếng' : 'Tắt tiếng'}
                      className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {isMuted || settings.gain === 0 ? (
                        <VolumeX className="w-4 h-4 text-red-500" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={isMuted ? 0 : settings.gain}
                      onChange={(e) => {
                        setIsMuted(false);
                        setSettings((p) => ({ ...p, gain: Number(e.target.value) }));
                      }}
                      aria-label="Âm lượng và kích âm lớp học"
                      className="studio-slider w-24 bg-slate-200 dark:bg-slate-800 rounded-full h-1.5"
                    />
                    <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-300 w-10 text-right">
                      {isMuted ? '0%' : `${Math.round(settings.gain * 100)}%`}
                    </span>
                  </div>
                </div>
              </section>
            )}

            {/* Reference Piano Bar (hidden during teaching mode so video & cue buttons dominate) */}
            {showPiano && !teachingMode && (
              <div ref={pianoSectionRef}>
                <PianoReferenceBar semitones={settings.semitones} cents={settings.cents} />
              </div>
            )}
          </div>

          {/* RIGHT SIDEBAR: Playlist, Cue Markers & Saved Library (Collapsible) */}
          {rightPanelOpen ? (
            <aside
              aria-label="Bảng Danh sách bài và Mốc từng câu"
              className="w-full lg:w-[325px] xl:w-[345px] shrink-0 space-y-4 order-3"
            >
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Mốc câu &amp; Kho lưu trữ
                </span>
                <button
                  type="button"
                  onClick={() => setRightPanelOpen(false)}
                  title="Thu gọn bảng bên phải"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
                >
                  <span>Thu gọn</span>
                  <PanelRightClose className="w-3.5 h-3.5" />
                </button>
              </div>

              <PlaylistAndMarkers
                tracks={tracks}
                activeTrack={activeTrack}
                markers={settings.markers}
                savedSets={savedSets}
                currentTime={currentTime}
                duration={duration}
                onSelectTrack={(id) => {
                  const found = tracks.find((t) => t.id === id);
                  if (found) selectTrack(found);
                }}
                onRemoveTrack={handleRemoveTrack}
                onAddFilesClick={() => fileInputRef.current?.click()}
                onAddMarker={handleAddMarker}
                onUpdateMarker={handleUpdateMarker}
                onSeekMarker={seekAndPlay}
                onRemoveMarker={(markerId) =>
                  setSettings((p) => ({
                    ...p,
                    markers: p.markers.filter((m) => m.id !== markerId),
                  }))
                }
                onSaveCueSet={handleSaveCueSet}
                onApplyCueSet={handleApplyCueSet}
                onDeleteCueSet={handleDeleteCueSet}
                onExportMarkersJson={handleExportMarkersJson}
                onImportMarkersJson={handleImportMarkersJson}
                onEnterTeachingMode={() => {
                  setTeachingMode(true);
                  setLeftPanelOpen(false);
                  setRightPanelOpen(false);
                }}
              />
            </aside>
          ) : (
            <button
              type="button"
              onClick={() => setRightPanelOpen(true)}
              title="Nhấn để mở rộng Danh sách & Mốc câu"
              className="hidden lg:flex flex-col items-center justify-between w-11 shrink-0 min-h-[260px] py-3 px-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-blue-400 dark:hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors order-3"
            >
              <PanelRightOpen className="w-4 h-4 shrink-0" />
              <span className="[writing-mode:vertical-rl] text-xs font-semibold tracking-wide whitespace-nowrap py-2">
                Mốc câu &amp; Kho lưu
              </span>
              <span className="font-mono-tabular text-[11px] font-medium text-blue-600 dark:text-blue-400">
                {settings.markers.length}
              </span>
            </button>
          )}
        </div>
      </main>

      <ShortcutsModal open={showShortcuts} onClose={() => setShowShortcuts(false)} />
    </div>
  );
}
