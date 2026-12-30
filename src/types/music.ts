export type PitchEngineMode = 'wsola' | 'granular';

export interface CueMarker {
  id: string;
  time: number;
  label: string;
  note?: string;
  color?: 'blue' | 'amber' | 'emerald';
}

export interface LoopRegion {
  enabled: boolean;
  start: number | null;
  end: number | null;
}

export interface TrackSettings {
  semitones: number; // -12 to +12
  cents: number; // -50 to +50
  speed: number; // 0.25 to 2.0
  preservesPitch: boolean;
  gain: number; // 0 to 2.0
  originalKeyIndex: number | null; // 0..11 or null
  originalKeyMinor: boolean;
  detectedBpm: number | null;
  engineMode: PitchEngineMode;
  loop: LoopRegion;
  markers: CueMarker[];
}

export interface SavedCueSet {
  id: string;
  title: string;
  trackName: string;
  markers: CueMarker[];
  semitones: number;
  cents: number;
  speed: number;
  originalKeyIndex: number | null;
  originalKeyMinor: boolean;
  detectedBpm: number | null;
  updatedAt: number;
}

export interface ExportedCueFile {
  app: 'NhacSuStudio';
  version: 1;
  title: string;
  trackName: string;
  exportedAt: string;
  markers: CueMarker[];
  semitones?: number;
  cents?: number;
  speed?: number;
  originalKeyIndex?: number | null;
  originalKeyMinor?: boolean;
  detectedBpm?: number | null;
}

export interface TrackItem {
  id: string;
  name: string;
  size: number;
  type: string;
  isVideo: boolean;
  url: string;
  isDemo?: boolean;
  duration: number;
  peaks: Float32Array | null;
  peaksLoading: boolean;
}

export const NOTE_NAMES_VI = [
  'C (Đô)',
  'C# / Db',
  'D (Rê)',
  'D# / Eb',
  'E (Mi)',
  'F (Fa)',
  'F# / Gb',
  'G (Sol)',
  'G# / Ab',
  'A (La)',
  'A# / Bb',
  'B (Si)',
] as const;

export const NOTE_SHORT = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

export function formatTransposedKey(
  originalKeyIndex: number | null,
  isMinor: boolean,
  semitones: number
): string | null {
  if (originalKeyIndex === null) return null;
  const shifted = ((originalKeyIndex + semitones) % 12 + 12) % 12;
  const suffix = isMinor ? 'm' : '';
  return `${NOTE_SHORT[shifted]}${suffix}`;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  const mStr = String(mins).padStart(2, '0');
  const sStr = String(secs).padStart(2, '0');
  return mins >= 60
    ? `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}:${sStr}`
    : `${mStr}:${sStr}.${tenths}`;
}

export function formatTimeShort(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').trim();
}

export const DEFAULT_TRACK_SETTINGS: TrackSettings = {
  semitones: 0,
  cents: 0,
  speed: 1,
  preservesPitch: true,
  gain: 1,
  originalKeyIndex: null,
  originalKeyMinor: false,
  detectedBpm: null,
  engineMode: 'wsola',
  loop: {
    enabled: false,
    start: null,
    end: null,
  },
  markers: [],
};
