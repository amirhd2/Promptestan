import {
  MouseEvent as ReactMouseEvent,
  TouchEvent as ReactTouchEvent,
  WheelEvent as ReactWheelEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ImageOff,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { lockBodyScroll } from '../lib/scrollLock';
import { PromptImage } from '../types';

interface FullscreenImageViewerProps {
  open: boolean;
  images: PromptImage[];
  initialIndex?: number;
  title?: string;
  onClose: () => void;
}

interface Point {
  x: number;
  y: number;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_DELAY = 280;
const DOUBLE_TAP_DIST = 26;
const SWIPE_THRESHOLD = 55;
const DISMISS_THRESHOLD = 90;
const DISMISS_VELOCITY = 0.45;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getTouchDistance(t1: { clientX: number; clientY: number }, t2: { clientX: number; clientY: number }): number {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function getTouchMidpoint(
  t1: { clientX: number; clientY: number },
  t2: { clientX: number; clientY: number },
): Point {
  return {
    x: (t1.clientX + t2.clientX) / 2,
    y: (t1.clientY + t2.clientY) / 2,
  };
}

export function FullscreenImageViewer({
  open,
  images,
  initialIndex = 0,
  title,
  onClose,
}: FullscreenImageViewerProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [scale, setScale] = useState(1);
  const [translate, setTranslate] = useState<Point>({ x: 0, y: 0 });
  const [swipeOffsetX, setSwipeOffsetX] = useState(0);
  const [dismissOffsetY, setDismissOffsetY] = useState(0);
  const [isDismissing, setIsDismissing] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const viewportRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const dismissTimerRef = useRef<number | null>(null);

  const scaleRef = useRef(scale);
  const translateRef = useRef(translate);
  scaleRef.current = scale;
  translateRef.current = translate;

  const gestureRef = useRef<{
    mode: 'none' | 'pan' | 'pinch' | 'pending' | 'swipe-x' | 'dismiss-y';
    startDist: number;
    startScale: number;
    startMid: Point;
    startTranslate: Point;
    startPointer: Point;
    startTime: number;
    moved: boolean;
  }>({
    mode: 'none',
    startDist: 0,
    startScale: 1,
    startMid: { x: 0, y: 0 },
    startTranslate: { x: 0, y: 0 },
    startPointer: { x: 0, y: 0 },
    startTime: 0,
    moved: false,
  });

  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const mouseDragRef = useRef<{
    active: boolean;
    startPointer: Point;
    startTranslate: Point;
  }>({
    active: false,
    startPointer: { x: 0, y: 0 },
    startTranslate: { x: 0, y: 0 },
  });

  const resetTransform = useCallback(() => {
    setScale(1);
    setTranslate({ x: 0, y: 0 });
    setSwipeOffsetX(0);
    setDismissOffsetY(0);
    setIsDismissing(false);
    setIsInteracting(false);
  }, []);

  const clampTranslate = useCallback((next: Point, nextScale: number): Point => {
    if (nextScale <= 1) return { x: 0, y: 0 };
    const viewport = viewportRef.current;
    const img = imgRef.current;
    if (!viewport || !img) return next;

    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    const iw = img.offsetWidth || vw;
    const ih = img.offsetHeight || vh;

    const maxX = Math.max(0, (iw * nextScale - vw) / 2);
    const maxY = Math.max(0, (ih * nextScale - vh) / 2);

    return {
      x: clamp(next.x, -maxX, maxX),
      y: clamp(next.y, -maxY, maxY),
    };
  }, []);

  const applyZoomAtPoint = useCallback(
    (targetScale: number, clientPoint?: Point) => {
      const nextScale = clamp(targetScale, MIN_SCALE, MAX_SCALE);
      if (nextScale <= 1.001) {
        setScale(1);
        setTranslate({ x: 0, y: 0 });
        return;
      }

      const prevScale = scaleRef.current;
      const prevTranslate = translateRef.current;

      if (clientPoint && viewportRef.current) {
        const rect = viewportRef.current.getBoundingClientRect();
        const cx = clientPoint.x - (rect.left + rect.width / 2);
        const cy = clientPoint.y - (rect.top + rect.height / 2);
        const ratio = nextScale / prevScale;
        const rawNext = {
          x: cx - (cx - prevTranslate.x) * ratio,
          y: cy - (cy - prevTranslate.y) * ratio,
        };
        setScale(nextScale);
        setTranslate(clampTranslate(rawNext, nextScale));
      } else {
        setScale(nextScale);
        setTranslate(clampTranslate(prevTranslate, nextScale));
      }
    },
    [clampTranslate],
  );

  const goToIndex = useCallback(
    (target: number) => {
      if (images.length === 0) return;
      const bounded = clamp(target, 0, images.length - 1);
      setActiveIndex(bounded);
      resetTransform();
    },
    [images.length, resetTransform],
  );

  useEffect(() => {
    if (!open) return;
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    const bounded = clamp(initialIndex, 0, Math.max(0, images.length - 1));
    setActiveIndex(bounded);
    setBrokenImages({});
    resetTransform();
  }, [open, initialIndex, images.length, resetTransform]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    return lockBodyScroll();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (images.length > 1 && e.key === 'ArrowLeft') {
        // In RTL, ArrowLeft moves to the next image
        e.preventDefault();
        e.stopPropagation();
        goToIndex(activeIndex + 1);
      } else if (images.length > 1 && e.key === 'ArrowRight') {
        // In RTL, ArrowRight moves to the previous image
        e.preventDefault();
        e.stopPropagation();
        goToIndex(activeIndex - 1);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        e.stopPropagation();
        applyZoomAtPoint(scaleRef.current + 0.5);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        e.stopPropagation();
        applyZoomAtPoint(scaleRef.current - 0.5);
      } else if (e.key === '0') {
        e.preventDefault();
        e.stopPropagation();
        resetTransform();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, images.length, activeIndex, onClose, goToIndex, applyZoomAtPoint, resetTransform]);

  if (!open || images.length === 0) return null;

  const isMulti = images.length > 1;
  const currentImage = images[clamp(activeIndex, 0, images.length - 1)];

  const handleTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (isDismissing) return;
    if (e.touches.length === 2) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
      gestureRef.current = {
        mode: 'pinch',
        startDist: Math.max(10, dist),
        startScale: scaleRef.current,
        startMid: mid,
        startTranslate: translateRef.current,
        startPointer: mid,
        startTime: Date.now(),
        moved: true,
      };
      setSwipeOffsetX(0);
      setDismissOffsetY(0);
      setIsInteracting(true);
      lastTapRef.current = null;
    } else if (e.touches.length === 1) {
      const touch = e.touches[0];
      const point = { x: touch.clientX, y: touch.clientY };
      gestureRef.current = {
        mode: scaleRef.current > 1.02 ? 'pan' : 'pending',
        startDist: 0,
        startScale: scaleRef.current,
        startMid: point,
        startTranslate: translateRef.current,
        startPointer: point,
        startTime: Date.now(),
        moved: false,
      };
      setIsInteracting(true);
    }
  };

  const handleTouchMove = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (isDismissing) return;
    const g = gestureRef.current;

    if (e.touches.length === 2) {
      if (g.mode !== 'pinch') {
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
        gestureRef.current = {
          mode: 'pinch',
          startDist: Math.max(10, dist),
          startScale: scaleRef.current,
          startMid: mid,
          startTranslate: translateRef.current,
          startPointer: mid,
          startTime: Date.now(),
          moved: true,
        };
        setSwipeOffsetX(0);
        setDismissOffsetY(0);
        setIsInteracting(true);
        return;
      }

      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
      const nextScale = clamp((g.startScale * dist) / g.startDist, MIN_SCALE, MAX_SCALE);

      if (viewportRef.current) {
        const rect = viewportRef.current.getBoundingClientRect();
        const startCx = g.startMid.x - (rect.left + rect.width / 2);
        const startCy = g.startMid.y - (rect.top + rect.height / 2);
        const ratio = nextScale / g.startScale;
        const rawNext = {
          x: startCx - (startCx - g.startTranslate.x) * ratio + (mid.x - g.startMid.x),
          y: startCy - (startCy - g.startTranslate.y) * ratio + (mid.y - g.startMid.y),
        };
        setScale(nextScale);
        setTranslate(clampTranslate(rawNext, nextScale));
      }
      return;
    }

    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const dx = touch.clientX - g.startPointer.x;
      const dy = touch.clientY - g.startPointer.y;
      if (Math.hypot(dx, dy) > 6) {
        g.moved = true;
      }

      if (g.mode === 'pending' && Math.hypot(dx, dy) > 8) {
        if (dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.15) {
          g.mode = 'dismiss-y';
        } else if (isMulti && Math.abs(dx) > Math.abs(dy)) {
          g.mode = 'swipe-x';
        }
      }

      if (g.mode === 'pan') {
        const next = clampTranslate(
          { x: g.startTranslate.x + dx, y: g.startTranslate.y + dy },
          scaleRef.current,
        );
        setTranslate(next);
      } else if (g.mode === 'dismiss-y') {
        const nextY = Math.max(0, dy);
        setDismissOffsetY(nextY);
        setSwipeOffsetX(dx * 0.25);
      } else if (g.mode === 'swipe-x') {
        // Apply light resistance at outer edges in RTL (right drag = next, left drag = prev)
        const atNextEdge = activeIndex === images.length - 1 && dx > 0;
        const atPrevEdge = activeIndex === 0 && dx < 0;
        const damped = atNextEdge || atPrevEdge ? dx * 0.28 : dx;
        setSwipeOffsetX(damped);
      }
    }
  };

  const handleTouchEnd = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (isDismissing) return;
    const g = gestureRef.current;

    if (e.touches.length === 1 && g.mode === 'pinch') {
      const touch = e.touches[0];
      gestureRef.current = {
        mode: scaleRef.current > 1.02 ? 'pan' : 'none',
        startDist: 0,
        startScale: scaleRef.current,
        startMid: { x: touch.clientX, y: touch.clientY },
        startTranslate: translateRef.current,
        startPointer: { x: touch.clientX, y: touch.clientY },
        startTime: Date.now(),
        moved: true,
      };
      return;
    }

    if (e.touches.length > 0) return;

    setIsInteracting(false);

    if (g.mode === 'pinch' && scaleRef.current <= 1.04) {
      resetTransform();
    } else if (g.mode === 'dismiss-y') {
      const touch = e.changedTouches[0];
      const dy = touch ? Math.max(0, touch.clientY - g.startPointer.y) : 0;
      const elapsed = Math.max(1, Date.now() - g.startTime);
      const vy = dy / elapsed;
      if (dy > DISMISS_THRESHOLD || (dy > 45 && vy > DISMISS_VELOCITY)) {
        setIsDismissing(true);
        setDismissOffsetY(window.innerHeight * 0.6);
        dismissTimerRef.current = window.setTimeout(() => {
          dismissTimerRef.current = null;
          onClose();
        }, 180);
        gestureRef.current.mode = 'none';
        return;
      }
      setDismissOffsetY(0);
      setSwipeOffsetX(0);
    } else if (g.mode === 'swipe-x') {
      const touch = e.changedTouches[0];
      const dx = touch ? touch.clientX - g.startPointer.x : 0;
      if (dx > SWIPE_THRESHOLD && activeIndex < images.length - 1) {
        // RTL: dragging right pulls in the next image from the left
        goToIndex(activeIndex + 1);
      } else if (dx < -SWIPE_THRESHOLD && activeIndex > 0) {
        // RTL: dragging left pulls in the previous image from the right
        goToIndex(activeIndex - 1);
      } else {
        setSwipeOffsetX(0);
      }
    }

    // Handle double-tap zoom
    if (!g.moved && g.mode !== 'pinch' && e.changedTouches.length === 1) {
      const touch = e.changedTouches[0];
      const now = Date.now();
      const prev = lastTapRef.current;
      if (
        prev &&
        now - prev.time <= DOUBLE_TAP_DELAY &&
        Math.hypot(touch.clientX - prev.x, touch.clientY - prev.y) <= DOUBLE_TAP_DIST
      ) {
        lastTapRef.current = null;
        if (scaleRef.current > 1.05) {
          resetTransform();
        } else {
          applyZoomAtPoint(DOUBLE_TAP_SCALE, { x: touch.clientX, y: touch.clientY });
        }
      } else {
        lastTapRef.current = { time: now, x: touch.clientX, y: touch.clientY };
      }
    }

    gestureRef.current.mode = 'none';
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    applyZoomAtPoint(scaleRef.current * factor, { x: e.clientX, y: e.clientY });
  };

  const handleMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || scaleRef.current <= 1) return;
    e.preventDefault();
    mouseDragRef.current = {
      active: true,
      startPointer: { x: e.clientX, y: e.clientY },
      startTranslate: translateRef.current,
    };
    setIsInteracting(true);
  };

  const handleMouseMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!mouseDragRef.current.active) return;
    const dx = e.clientX - mouseDragRef.current.startPointer.x;
    const dy = e.clientY - mouseDragRef.current.startPointer.y;
    setTranslate(
      clampTranslate(
        {
          x: mouseDragRef.current.startTranslate.x + dx,
          y: mouseDragRef.current.startTranslate.y + dy,
        },
        scaleRef.current,
      ),
    );
  };

  const handleMouseUp = () => {
    if (!mouseDragRef.current.active) return;
    mouseDragRef.current.active = false;
    setIsInteracting(false);
  };

  const handleDoubleClick = (e: ReactMouseEvent<HTMLImageElement>) => {
    e.stopPropagation();
    if (scaleRef.current > 1.05) {
      resetTransform();
    } else {
      applyZoomAtPoint(DOUBLE_TAP_SCALE, { x: e.clientX, y: e.clientY });
    }
  };

  const zoomPercent = Math.round(scale * 100);
  const dismissScale = dismissOffsetY > 0 ? Math.max(0.76, 1 - dismissOffsetY / 1100) : 1;
  const effectiveScale = scale * dismissScale;
  const backdropAlpha = isDismissing
    ? 0
    : dismissOffsetY > 0
      ? clamp(0.96 - dismissOffsetY / 420, 0.18, 0.96)
      : 0.96;
  const chromeOpacity = isDismissing
    ? 0
    : dismissOffsetY > 0
      ? clamp(1 - dismissOffsetY / 220, 0, 1)
      : 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title ? `نمایش تمام‌صفحه: ${title}` : 'نمایش تمام‌صفحه تصویر'}
      style={{
        backgroundColor: `rgba(9, 9, 11, ${backdropAlpha})`,
        transition: isInteracting ? 'none' : 'background-color 180ms ease-out',
      }}
      className="fixed inset-0 z-[70] flex flex-col overscroll-none backdrop-blur-sm"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Toolbar */}
      <div
        style={{
          opacity: chromeOpacity,
          transition: isInteracting ? 'none' : 'opacity 180ms ease-out',
        }}
        className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-3 py-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] sm:px-5"
      >
        <div className="min-w-0 flex-1">
          {isMulti ? (
            <span className="text-sm font-medium text-zinc-100 tabular-nums">
              تصویر {(activeIndex + 1).toLocaleString('fa-IR')} از{' '}
              {images.length.toLocaleString('fa-IR')}
            </span>
          ) : (
            <span className="block truncate text-sm font-medium text-zinc-200">
              {title || 'نمایش تصویر'}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={scale <= MIN_SCALE + 0.01}
            onClick={() => applyZoomAtPoint(scale - 0.5)}
            aria-label="کوچک‌نمایی"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-zinc-200 transition-colors hover:bg-white/10 disabled:opacity-35"
          >
            <ZoomOut className="h-4.5 w-4.5" />
          </button>

          <button
            type="button"
            onClick={resetTransform}
            aria-label="بازنشانی بزرگ‌نمایی"
            className="inline-flex h-9 min-w-[3.25rem] items-center justify-center rounded-xl px-2 text-xs font-medium text-zinc-100 tabular-nums transition-colors hover:bg-white/10"
          >
            {zoomPercent.toLocaleString('fa-IR')}٪
          </button>

          <button
            type="button"
            disabled={scale >= MAX_SCALE - 0.01}
            onClick={() => applyZoomAtPoint(scale + 0.5)}
            aria-label="بزرگ‌نمایی"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-zinc-200 transition-colors hover:bg-white/10 disabled:opacity-35"
          >
            <ZoomIn className="h-4.5 w-4.5" />
          </button>

          <div className="mx-1 h-5 w-px bg-white/15" aria-hidden="true" />

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن نمایش تمام‌صفحه"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Interactive Image Viewport */}
      <div
        ref={viewportRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onClick={(e) => {
          if (e.target === viewportRef.current && scale <= 1.01) {
            onClose();
          }
        }}
        className={`relative flex flex-1 touch-none select-none items-center justify-center overflow-hidden ${
          scale > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
        }`}
      >
        {brokenImages[currentImage.id] ? (
          <div className="flex flex-col items-center justify-center gap-2 text-zinc-400">
            <ImageOff className="h-10 w-10" />
            <span className="text-sm">تصویر در دسترس نیست</span>
          </div>
        ) : (
          <img
            ref={imgRef}
            src={currentImage.dataUrl}
            alt={title ? `${title} - تصویر ${activeIndex + 1}` : `تصویر ${activeIndex + 1}`}
            referrerPolicy="no-referrer"
            draggable={false}
            onDoubleClick={handleDoubleClick}
            onError={() =>
              setBrokenImages((prev) => ({ ...prev, [currentImage.id]: true }))
            }
            style={{
              transform: `translate3d(${translate.x + swipeOffsetX}px, ${translate.y + dismissOffsetY}px, 0) scale(${effectiveScale})`,
              opacity: isDismissing ? 0.25 : 1,
              transition: isInteracting ? 'none' : 'transform 180ms ease-out, opacity 180ms ease-out',
            }}
            className="max-h-full max-w-full object-contain will-change-transform"
          />
        )}

        {/* RTL Prev/Next Controls when not zoomed in */}
        {isMulti && scale <= 1.05 && dismissOffsetY === 0 && (
          <>
            {activeIndex > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goToIndex(activeIndex - 1);
                }}
                aria-label="تصویر قبلی"
                className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-900/75 text-white shadow-lg ring-1 ring-white/15 backdrop-blur-xs transition-colors hover:bg-zinc-800/90 sm:right-5"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            )}
            {activeIndex < images.length - 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goToIndex(activeIndex + 1);
                }}
                aria-label="تصویر بعدی"
                className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-900/75 text-white shadow-lg ring-1 ring-white/15 backdrop-blur-xs transition-colors hover:bg-zinc-800/90 sm:left-5"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
            )}
          </>
        )}
      </div>

      {/* Bottom Thumbnail Strip for Multi-Image Records */}
      {isMulti && (
        <div
          style={{
            opacity: chromeOpacity,
            transition: isInteracting ? 'none' : 'opacity 180ms ease-out',
          }}
          className="shrink-0 border-t border-white/10 px-3 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] sm:px-5"
        >
          <div className="no-scrollbar mx-auto flex w-fit max-w-full items-center gap-2 overflow-x-auto">
            {images.map((img, idx) => (
              <button
                key={img.id}
                type="button"
                onClick={() => goToIndex(idx)}
                aria-label={`نمایش تصویر ${idx + 1}`}
                className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border-2 transition-all sm:h-14 sm:w-14 ${
                  idx === activeIndex
                    ? 'border-white ring-1 ring-white/40'
                    : 'border-transparent opacity-55 hover:opacity-95'
                }`}
              >
                <img
                  src={img.dataUrl}
                  alt={`بندانگشتی ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
