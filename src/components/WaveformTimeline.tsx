import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import { CueMarker, LoopRegion, formatTime, formatTimeShort } from '../types/music';

interface WaveformTimelineProps {
  trackId?: string | null;
  peaks: Float32Array | null;
  peaksLoading: boolean;
  duration: number;
  currentTime: number;
  loop: LoopRegion;
  markers: CueMarker[];
  isDark: boolean;
  isPlaying?: boolean;
  onSeek: (time: number) => void;
  onPlayFromMarker?: (time: number) => void;
  onUpdateMarkerTime?: (id: string, time: number) => void;
  onUpdateLoopPoint: (point: 'start' | 'end', time: number) => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 16;
const ZOOM_STEPS = [1, 1.5, 2, 3, 4, 6, 8, 12, 16];

function pickTickStep(pixelsPerSecond: number): number {
  const minLabelSpacingPx = 56;
  const candidates = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
  for (const step of candidates) {
    if (step * pixelsPerSecond >= minLabelSpacingPx) {
      return step;
    }
  }
  return 300;
}

export const WaveformTimeline: React.FC<WaveformTimelineProps> = ({
  trackId,
  peaks,
  peaksLoading,
  duration,
  currentTime,
  loop,
  markers,
  isDark,
  isPlaying = false,
  onSeek,
  onPlayFromMarker,
  onUpdateMarkerTime,
  onUpdateLoopPoint,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [zoom, setZoom] = useState<number>(1);
  const [autoFollow, setAutoFollow] = useState<boolean>(true);
  const [dragMode, setDragMode] = useState<'seek' | 'loopStart' | 'loopEnd' | 'marker' | null>(null);
  const [draggingMarkerId, setDraggingMarkerId] = useState<string | null>(null);
  const markerDragStartXRef = useRef<number>(0);
  const markerDraggedRef = useRef<boolean>(false);
  const [hoverInfo, setHoverInfo] = useState<{ trackX: number; viewX: number; time: number } | null>(null);
  const [scrollTick, setScrollTick] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(600);

  const activeMarkerId = useMemo(() => {
    if (markers.length === 0) return null;
    const sorted = [...markers].sort((a, b) => a.time - b.time);
    let found: CueMarker | null = null;
    for (const m of sorted) {
      if (m.time <= currentTime + 0.15) {
        found = m;
      } else {
        break;
      }
    }
    return found?.id ?? null;
  }, [markers, currentTime]);

  const totalTrackWidth = Math.max(viewportWidth, viewportWidth * zoom);

  // Reset zoom and scroll when switching tracks
  useEffect(() => {
    setZoom(1);
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = 0;
    }
    setScrollTick((n) => n + 1);
  }, [trackId]);

  // Measure scroll viewport width on resize
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const updateWidth = () => {
      setViewportWidth(el.clientWidth || 600);
      setScrollTick((n) => n + 1);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Apply zoom anchored around a focus time (default: playhead or center of view)
  const applyZoom = useCallback(
    (nextZoomRaw: number, anchorTime?: number) => {
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoomRaw.toFixed(2))));
      const scrollEl = scrollRef.current;
      if (!scrollEl || duration <= 0) {
        setZoom(nextZoom);
        return;
      }

      const viewW = scrollEl.clientWidth || 600;
      const prevTotalW = viewW * zoom;
      const focusTime =
        anchorTime !== undefined
          ? anchorTime
          : currentTime > 0
            ? currentTime
            : ((scrollEl.scrollLeft + viewW / 2) / prevTotalW) * duration;

      const focusRatio = Math.max(0, Math.min(1, focusTime / duration));
      const oldScreenOffset = focusRatio * prevTotalW - scrollEl.scrollLeft;
      const clampedOffset = Math.max(viewW * 0.15, Math.min(viewW * 0.85, oldScreenOffset));

      setZoom(nextZoom);

      requestAnimationFrame(() => {
        const el = scrollRef.current;
        if (!el) return;
        const newTotalW = (el.clientWidth || viewW) * nextZoom;
        const targetScroll = focusRatio * newTotalW - clampedOffset;
        el.scrollLeft = Math.max(0, Math.min(newTotalW - (el.clientWidth || viewW), targetScroll));
        setScrollTick((n) => n + 1);
      });
    },
    [duration, zoom, currentTime]
  );

  const handleStepZoom = (direction: 1 | -1) => {
    if (direction === 1) {
      const next = ZOOM_STEPS.find((z) => z > zoom + 0.05) ?? MAX_ZOOM;
      applyZoom(next);
    } else {
      const reversed = [...ZOOM_STEPS].reverse();
      const next = reversed.find((z) => z < zoom - 0.05) ?? MIN_ZOOM;
      applyZoom(next);
    }
  };

  // Auto-follow playhead while playing when zoomed in
  useEffect(() => {
    if (!isPlaying || !autoFollow || zoom <= 1.05 || duration <= 0 || dragMode) return;
    const scrollEl = scrollRef.current;
    if (!scrollEl) return;

    const viewW = scrollEl.clientWidth;
    const totalW = viewW * zoom;
    const playX = (currentTime / duration) * totalW;
    const leftEdge = scrollEl.scrollLeft;
    const rightEdge = leftEdge + viewW;

    if (playX < leftEdge + 24 || playX > rightEdge - 48) {
      scrollEl.scrollLeft = Math.max(0, Math.min(totalW - viewW, playX - viewW * 0.2));
    }
  }, [currentTime, duration, isPlaying, autoFollow, zoom, dragMode]);

  const timeFromClientX = useCallback(
    (clientX: number) => {
      const trackEl = trackRef.current;
      if (!trackEl || duration <= 0) return 0;
      const rect = trackEl.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return ratio * duration;
    },
    [duration]
  );

  // Draw visible slice of waveform + time ruler on sticky viewport canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const scrollEl = scrollRef.current;
    if (!canvas || !scrollEl) return;

    const dpr = window.devicePixelRatio || 1;
    const viewW = scrollEl.clientWidth;
    const height = scrollEl.clientHeight;
    if (viewW === 0 || height === 0) return;

    if (canvas.width !== Math.floor(viewW * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(viewW * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, viewW, height);

    const totalW = Math.max(viewW, viewW * zoom);
    const scrollLeft = scrollEl.scrollLeft;
    const viewStartRatio = scrollLeft / totalW;
    const viewEndRatio = (scrollLeft + viewW) / totalW;

    const rulerHeight = 18;
    const waveHeight = height - rulerHeight;
    const centerY = waveHeight / 2 + 4;

    // 1. A-B loop background highlight (clipped to viewport)
    if (duration > 0 && loop.start !== null && loop.end !== null) {
      const startTrackX = (Math.min(loop.start, loop.end) / duration) * totalW;
      const endTrackX = (Math.max(loop.start, loop.end) / duration) * totalW;
      const drawStart = Math.max(0, startTrackX - scrollLeft);
      const drawEnd = Math.min(viewW, endTrackX - scrollLeft);
      if (drawEnd > drawStart) {
        ctx.fillStyle = loop.enabled
          ? isDark
            ? 'rgba(245, 158, 11, 0.2)'
            : 'rgba(217, 119, 6, 0.15)'
          : isDark
            ? 'rgba(245, 158, 11, 0.09)'
            : 'rgba(217, 119, 6, 0.08)';
        ctx.fillRect(drawStart, 0, Math.max(2, drawEnd - drawStart), waveHeight);
      }
    }

    // 2. Center baseline
    ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(100, 116, 139, 0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, centerY);
    ctx.lineTo(viewW, centerY);
    ctx.stroke();

    // 3. Waveform bars (sampled across visible window [viewStartRatio, viewEndRatio])
    const barGap = 2;
    const barWidth = 2.5;
    const stepPx = barWidth + barGap;
    const visibleBars = Math.max(12, Math.floor(viewW / stepPx));
    const maxBarHeight = (waveHeight - 16) * 0.82;
    const progressRatio = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;

    for (let i = 0; i < visibleBars; i++) {
      const viewX = i * stepPx;
      const normTrack = viewStartRatio + (viewX / viewW) * (viewEndRatio - viewStartRatio);
      if (normTrack < 0 || normTrack > 1) continue;

      let amp = 0.2;
      if (peaks && peaks.length > 0) {
        const binIdx = Math.min(peaks.length - 1, Math.floor(normTrack * peaks.length));
        amp = Math.max(0.06, peaks[binIdx]);
      } else {
        amp =
          0.14 +
          0.18 * Math.abs(Math.sin(normTrack * Math.PI * 14 * zoom) * Math.cos(normTrack * Math.PI * 5));
      }

      const barH = Math.max(3, amp * maxBarHeight);
      const y = centerY - barH / 2;
      const isPlayed = normTrack <= progressRatio;

      ctx.fillStyle = isPlayed
        ? isDark
          ? '#3b82f6'
          : '#2563eb'
        : isDark
          ? 'rgba(148, 163, 184, 0.34)'
          : 'rgba(100, 116, 139, 0.32)';

      ctx.beginPath();
      ctx.roundRect(viewX, y, barWidth, barH, 1.5);
      ctx.fill();
    }

    // 4. Time ruler at bottom
    if (duration > 0) {
      const rulerY = waveHeight;
      ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.7)' : 'rgba(241, 245, 249, 0.85)';
      ctx.fillRect(0, rulerY, viewW, rulerHeight);

      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.18)';
      ctx.beginPath();
      ctx.moveTo(0, rulerY);
      ctx.lineTo(viewW, rulerY);
      ctx.stroke();

      const pps = totalW / duration;
      const tickStep = pickTickStep(pps);
      const startSec = Math.floor((viewStartRatio * duration) / tickStep) * tickStep;
      const endSec = Math.min(duration, viewEndRatio * duration + tickStep);

      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textBaseline = 'middle';

      for (let s = Math.max(0, startSec); s <= endSec; s += tickStep) {
        const trackX = (s / duration) * totalW;
        const viewX = trackX - scrollLeft;
        if (viewX < -24 || viewX > viewW + 24) continue;

        ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.3)' : 'rgba(100, 116, 139, 0.35)';
        ctx.beginPath();
        ctx.moveTo(viewX, rulerY);
        ctx.lineTo(viewX, rulerY + 4);
        ctx.stroke();

        const label = tickStep < 1 ? `${s.toFixed(1)}s` : formatTimeShort(s);
        ctx.fillStyle = isDark ? 'rgba(148, 163, 184, 0.85)' : 'rgba(71, 85, 105, 0.9)';
        ctx.fillText(label, Math.max(4, Math.min(viewW - 34, viewX + 3)), rulerY + 10);
      }
    }

    // 5. Hover guide line
    if (hoverInfo) {
      const viewX = hoverInfo.trackX - scrollLeft;
      if (viewX >= 0 && viewX <= viewW) {
        ctx.strokeStyle = isDark ? 'rgba(226, 232, 240, 0.35)' : 'rgba(15, 23, 42, 0.25)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(viewX, 0);
        ctx.lineTo(viewX, waveHeight);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 6. Playhead needle
    if (duration > 0) {
      const playViewX = progressRatio * totalW - scrollLeft;
      if (playViewX >= -4 && playViewX <= viewW + 4) {
        ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
        ctx.fillRect(playViewX - 1, 0, 2, waveHeight);
        ctx.beginPath();
        ctx.arc(playViewX, 5, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }, [
    peaks,
    duration,
    currentTime,
    loop,
    isDark,
    hoverInfo,
    zoom,
    scrollTick,
    viewportWidth,
  ]);

  // Pointer drag handling for seek, loop handles, and cue markers
  useEffect(() => {
    if (!dragMode) return;
    const handleMove = (e: PointerEvent) => {
      const t = timeFromClientX(e.clientX);
      if (dragMode === 'seek') {
        onSeek(t);
      } else if (dragMode === 'loopStart') {
        onUpdateLoopPoint('start', t);
      } else if (dragMode === 'loopEnd') {
        onUpdateLoopPoint('end', t);
      } else if (dragMode === 'marker' && draggingMarkerId && onUpdateMarkerTime) {
        if (Math.abs(e.clientX - markerDragStartXRef.current) > 4) {
          markerDraggedRef.current = true;
        }
        if (markerDraggedRef.current) {
          onUpdateMarkerTime(draggingMarkerId, t);
        }
      }
    };
    const handleUp = () => {
      setDragMode(null);
      setDraggingMarkerId(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [dragMode, draggingMarkerId, timeFromClientX, onSeek, onUpdateLoopPoint, onUpdateMarkerTime]);

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    setDragMode('seek');
    onSeek(timeFromClientX(e.clientX));
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const trackEl = trackRef.current;
    const scrollEl = scrollRef.current;
    if (!trackEl || !scrollEl || duration <= 0) return;
    const trackRect = trackEl.getBoundingClientRect();
    const scrollRect = scrollEl.getBoundingClientRect();
    const trackX = Math.max(0, Math.min(trackRect.width, e.clientX - trackRect.left));
    const viewX = Math.max(0, Math.min(scrollRect.width, e.clientX - scrollRect.left));
    setHoverInfo({
      trackX,
      viewX,
      time: (trackX / trackRect.width) * duration,
    });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    if (e.ctrlKey || e.metaKey || e.altKey) {
      e.preventDefault();
      const anchorTime = timeFromClientX(e.clientX);
      const factor = e.deltaY < 0 ? 1.25 : 0.8;
      applyZoom(zoom * factor, anchorTime);
    }
  };

  const loopStartPct =
    duration > 0 && loop.start !== null ? Math.max(0, Math.min(100, (loop.start / duration) * 100)) : null;
  const loopEndPct =
    duration > 0 && loop.end !== null ? Math.max(0, Math.min(100, (loop.end / duration) * 100)) : null;

  return (
    <div className="space-y-2">
      {/* Top Timeline Info + Zoom Length Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2.5">
          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
            {formatTime(currentTime)}
          </span>
          <span aria-hidden="true">/</span>
          <span className="font-mono-tabular">{formatTime(duration)}</span>
          {peaksLoading && <span className="text-slate-400">· Đang phân tích sóng âm...</span>}
        </div>

        {/* Timeline Length / Zoom Controls */}
        <div className="flex items-center gap-1.5">
          <span className="hidden sm:inline text-[11px] text-slate-500 dark:text-slate-400 mr-0.5">
            Độ giãn dòng thời gian:
          </span>

          <button
            type="button"
            onClick={() => handleStepZoom(-1)}
            disabled={zoom <= MIN_ZOOM || duration <= 0}
            title="Thu ngắn timeline"
            aria-label="Thu ngắn dòng thời gian"
            className="inline-flex items-center justify-center h-7 w-7 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.5}
            value={zoom}
            disabled={duration <= 0}
            onChange={(e) => applyZoom(Number(e.target.value))}
            aria-label="Kéo để tăng giảm độ dài timeline"
            className="studio-slider w-20 sm:w-24 bg-slate-200 dark:bg-slate-800 rounded-full h-1.5 disabled:opacity-40"
          />

          <button
            type="button"
            onClick={() => handleStepZoom(1)}
            disabled={zoom >= MAX_ZOOM || duration <= 0}
            title="Kéo dài timeline để dễ đánh dấu câu ngắn"
            aria-label="Kéo dài dòng thời gian"
            className="inline-flex items-center justify-center h-7 w-7 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <span className="font-mono-tabular text-[11px] font-medium text-slate-700 dark:text-slate-300 w-9 text-center">
            {zoom.toFixed(1)}x
          </span>

          {zoom > 1.05 && (
            <>
              <button
                type="button"
                onClick={() => setAutoFollow((f) => !f)}
                title="Tự động cuộn theo con trỏ phát"
                className={`h-7 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  autoFollow
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Theo con trỏ
              </button>
              <button
                type="button"
                onClick={() => applyZoom(1)}
                title="Thu gọn toàn bài vừa khung"
                className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Maximize className="w-3 h-3" />
                <span>1x</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Scrollable Zoomed Waveform Container */}
      <div
        ref={scrollRef}
        onScroll={() => setScrollTick((n) => n + 1)}
        onWheel={handleWheel}
        className="relative w-full overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/80 focus-within:ring-2 focus-within:ring-blue-500"
      >
        <div
          ref={trackRef}
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerLeave={() => setHoverInfo(null)}
          role="slider"
          aria-label="Thanh tiến trình bản nhạc"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              onSeek(Math.max(0, currentTime - 5));
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              onSeek(Math.min(duration, currentTime + 5));
            }
          }}
          style={{ width: `${totalTrackWidth}px`, minWidth: '100%' }}
          className="relative h-28 select-none cursor-pointer focus:outline-none"
        >
          {/* Sticky viewport-sized canvas */}
          <canvas
            ref={canvasRef}
            style={{ width: `${viewportWidth}px` }}
            className="sticky left-0 top-0 block h-full pointer-events-none"
          />

          {/* Cue markers pinned at top (clickable to play, draggable horizontally to fine-tune) */}
          {duration > 0 &&
            markers.map((marker) => {
              const leftPct = Math.max(0.2, Math.min(99.8, (marker.time / duration) * 100));
              const isActive = marker.id === activeMarkerId;
              const isDraggingThis = draggingMarkerId === marker.id;
              return (
                <div
                  key={marker.id}
                  style={{ left: `${leftPct}%` }}
                  className="absolute top-0 bottom-[18px] -translate-x-1/2 z-10 pointer-events-none flex flex-col items-center"
                >
                  <button
                    type="button"
                    title={`${marker.label} (${formatTime(marker.time)}) — Bấm để phát hoặc kéo ngang để chỉnh vị trí`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      markerDragStartXRef.current = e.clientX;
                      markerDraggedRef.current = false;
                      if (onUpdateMarkerTime) {
                        setDraggingMarkerId(marker.id);
                        setDragMode('marker');
                      }
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (markerDraggedRef.current) {
                        markerDraggedRef.current = false;
                        return;
                      }
                      if (onPlayFromMarker) {
                        onPlayFromMarker(marker.time);
                      } else {
                        onSeek(marker.time);
                      }
                    }}
                    className={`pointer-events-auto px-1.5 py-0.5 text-[10px] font-medium leading-tight rounded-b shadow-sm transition-colors whitespace-nowrap cursor-grab active:cursor-grabbing ${
                      isDraggingThis
                        ? 'bg-amber-500 text-slate-950 font-semibold ring-2 ring-white/70'
                        : isActive
                          ? 'bg-emerald-600 text-white ring-1 ring-white/60'
                          : 'bg-blue-600 text-white hover:bg-blue-500'
                    }`}
                  >
                    {marker.label}
                  </button>
                  <div
                    className={`w-px flex-1 ${
                      isDraggingThis
                        ? 'bg-amber-500/80'
                        : isActive
                          ? 'bg-emerald-500/55'
                          : 'bg-blue-500/35'
                    }`}
                  />
                </div>
              );
            })}

          {/* Draggable Loop Point A */}
          {loopStartPct !== null && (
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                setDragMode('loopStart');
              }}
              style={{ left: `${loopStartPct}%` }}
              title={`Điểm A: ${formatTime(loop.start!)} (Kéo để chỉnh)`}
              className="absolute top-0 bottom-[18px] z-20 -translate-x-1/2 w-3 flex flex-col items-center cursor-ew-resize"
            >
              <div className="w-0.5 h-full bg-amber-500" />
              <span className="absolute bottom-1 px-1 py-0.5 text-[10px] font-bold bg-amber-500 text-slate-950 rounded leading-none shadow">
                A
              </span>
            </div>
          )}

          {/* Draggable Loop Point B */}
          {loopEndPct !== null && (
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                setDragMode('loopEnd');
              }}
              style={{ left: `${loopEndPct}%` }}
              title={`Điểm B: ${formatTime(loop.end!)} (Kéo để chỉnh)`}
              className="absolute top-0 bottom-[18px] z-20 -translate-x-1/2 w-3 flex flex-col items-center cursor-ew-resize"
            >
              <div className="w-0.5 h-full bg-amber-500" />
              <span className="absolute bottom-1 px-1 py-0.5 text-[10px] font-bold bg-amber-500 text-slate-950 rounded leading-none shadow">
                B
              </span>
            </div>
          )}

          {/* Hover time tooltip */}
          {hoverInfo && duration > 0 && (
            <div
              style={{
                left: `${Math.min(
                  Math.max(hoverInfo.trackX, 32),
                  totalTrackWidth - 32
                )}px`,
              }}
              className="pointer-events-none absolute top-5 -translate-x-1/2 px-1.5 py-0.5 rounded bg-slate-900/90 dark:bg-slate-100/95 text-white dark:text-slate-900 font-mono-tabular text-[11px] font-medium shadow"
            >
              {formatTime(hoverInfo.time)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
