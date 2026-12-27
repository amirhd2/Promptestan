import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ImageOff,
  Maximize2,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import {
  detectActiveSlideIndex,
  getPromptImages,
  scrollCarouselToIndex,
} from '../lib/promptImages';
import { lockBodyScroll } from '../lib/scrollLock';
import { PromptItem } from '../types';
import { FullscreenImageViewer } from './FullscreenImageViewer';

interface PromptDetailModalProps {
  prompt: PromptItem | null;
  initialImageIndex?: number;
  categoryName: string;
  isAdmin: boolean;
  onClose: () => void;
  onEdit: (item: PromptItem) => void;
  onDelete: (item: PromptItem) => void;
}

export function PromptDetailModal({
  prompt,
  initialImageIndex = 0,
  categoryName,
  isAdmin,
  onClose,
  onEdit,
  onDelete,
}: PromptDetailModalProps) {
  const [copied, setCopied] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [fullscreenIndex, setFullscreenIndex] = useState<number | null>(null);
  const [dismissOffsetY, setDismissOffsetY] = useState(0);
  const [isDismissDragging, setIsDismissDragging] = useState(false);
  const [isDismissClosing, setIsDismissClosing] = useState(false);

  const backdropRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const imageAreaRef = useRef<HTMLDivElement>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeDismissRef = useRef(false);

  const images = useMemo(() => (prompt ? getPromptImages(prompt) : []), [prompt]);
  const isMulti = images.length > 1;

  useEffect(() => {
    setCopied(false);
    setBrokenImages({});
    setFullscreenIndex(null);
    setDismissOffsetY(0);
    setIsDismissDragging(false);
    setIsDismissClosing(false);
    didSwipeDismissRef.current = false;
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    const clamped = Math.max(0, Math.min(Math.max(0, images.length - 1), initialImageIndex));
    setActiveIndex(clamped);

    if (clamped > 0 && carouselRef.current) {
      requestAnimationFrame(() => {
        if (carouselRef.current) {
          scrollCarouselToIndex(carouselRef.current, clamped, 'auto');
        }
      });
    } else if (carouselRef.current) {
      carouselRef.current.scrollLeft = 0;
    }
  }, [prompt?.id, initialImageIndex, images.length]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  // Strictly lock background page scroll while record modal is open
  useEffect(() => {
    if (!prompt) return;
    return lockBodyScroll();
  }, [prompt]);

  // Prevent touch-drag on the dark backdrop from chaining to background page
  useEffect(() => {
    if (!prompt) return;
    const backdrop = backdropRef.current;
    if (!backdrop) return;
    const preventBackdropScroll = (e: TouchEvent) => {
      if (e.target === backdrop) {
        e.preventDefault();
      }
    };
    backdrop.addEventListener('touchmove', preventBackdropScroll, { passive: false });
    return () => backdrop.removeEventListener('touchmove', preventBackdropScroll);
  }, [prompt]);

  // Swipe down on the image area to close the record modal
  useEffect(() => {
    if (!prompt) return;
    const area = imageAreaRef.current;
    if (!area) return;

    let active = false;
    let decided = false;
    let dismissing = false;
    let startX = 0;
    let startY = 0;
    let startTime = 0;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || fullscreenIndex !== null) {
        active = false;
        return;
      }
      const scrollTop = scrollRef.current?.scrollTop ?? 0;
      if (scrollTop > 2) {
        active = false;
        return;
      }
      active = true;
      decided = false;
      dismissing = false;
      didSwipeDismissRef.current = false;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTime = Date.now();
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!active || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;

      if (!decided && Math.hypot(dx, dy) > 8) {
        decided = true;
        if (dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.15) {
          dismissing = true;
          didSwipeDismissRef.current = true;
          setIsDismissDragging(true);
        } else {
          active = false;
          return;
        }
      }

      if (dismissing) {
        e.preventDefault();
        setDismissOffsetY(Math.max(0, dy));
      }
    };

    const finishTouch = (e: TouchEvent) => {
      if (!active) return;
      active = false;
      if (!dismissing) return;
      dismissing = false;
      setIsDismissDragging(false);

      const touch = e.changedTouches[0];
      const dy = touch ? Math.max(0, touch.clientY - startY) : 0;
      const elapsed = Math.max(1, Date.now() - startTime);
      const vy = dy / elapsed;

      if (dy > 90 || (dy > 45 && vy > 0.45)) {
        setIsDismissClosing(true);
        setDismissOffsetY(window.innerHeight * 0.65);
        dismissTimerRef.current = window.setTimeout(() => {
          dismissTimerRef.current = null;
          onClose();
        }, 180);
      } else {
        setDismissOffsetY(0);
      }
    };

    area.addEventListener('touchstart', onTouchStart, { passive: true });
    area.addEventListener('touchmove', onTouchMove, { passive: false });
    area.addEventListener('touchend', finishTouch, { passive: true });
    area.addEventListener('touchcancel', finishTouch, { passive: true });

    return () => {
      area.removeEventListener('touchstart', onTouchStart);
      area.removeEventListener('touchmove', onTouchMove);
      area.removeEventListener('touchend', finishTouch);
      area.removeEventListener('touchcancel', finishTouch);
    };
  }, [prompt, fullscreenIndex, onClose]);

  const goToSlide = (targetIdx: number) => {
    const bounded = Math.max(0, Math.min(images.length - 1, targetIdx));
    setActiveIndex(bounded);
    if (carouselRef.current) {
      scrollCarouselToIndex(carouselRef.current, bounded, 'smooth');
    }
  };

  useEffect(() => {
    if (!prompt || fullscreenIndex !== null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (isMulti && e.key === 'ArrowLeft') {
        // In RTL, ArrowLeft advances to the next slide
        goToSlide(activeIndex + 1);
      } else if (isMulti && e.key === 'ArrowRight') {
        // In RTL, ArrowRight returns to the previous slide
        goToSlide(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [prompt, fullscreenIndex, onClose, isMulti, activeIndex, images.length]);

  if (!prompt) return null;

  const handleScroll = () => {
    if (!carouselRef.current) return;
    if (scrollRafRef.current !== null) {
      cancelAnimationFrame(scrollRafRef.current);
    }
    scrollRafRef.current = requestAnimationFrame(() => {
      if (!carouselRef.current) return;
      setActiveIndex(detectActiveSlideIndex(carouselRef.current));
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(prompt.prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = prompt.prompt;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const backdropAlpha = isDismissClosing
    ? 0
    : dismissOffsetY > 0
      ? Math.max(0.18, 0.75 - dismissOffsetY / 520)
      : 0.75;

  return (
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="prompt-detail-title"
      style={{
        backgroundColor: `rgba(9, 9, 11, ${backdropAlpha})`,
        transition: isDismissDragging ? 'none' : 'background-color 180ms ease-out',
      }}
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-none p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        style={{
          transform: dismissOffsetY > 0 ? `translate3d(0, ${dismissOffsetY}px, 0)` : undefined,
          opacity: isDismissClosing ? 0.35 : 1,
          transition: isDismissDragging ? 'none' : 'transform 180ms ease-out, opacity 180ms ease-out',
        }}
        className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Close & Admin Bar */}
        <div className="flex items-center justify-between gap-4 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="truncate">{categoryName}</span>
            {isMulti && (
              <>
                <span aria-hidden="true">·</span>
                <span className="shrink-0 tabular-nums">
                  تصویر {(activeIndex + 1).toLocaleString('fa-IR')} از{' '}
                  {images.length.toLocaleString('fa-IR')}
                </span>
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(prompt)}
                  aria-label="ویرایش"
                  title="ویرایش"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 sm:w-auto sm:gap-1.5 sm:px-3"
                >
                  <Pencil className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">ویرایش</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(prompt)}
                  aria-label="حذف"
                  title="حذف"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/50 sm:w-auto sm:gap-1.5 sm:px-3"
                >
                  <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">حذف</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              title="بستن"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-red-600 text-white shadow-sm transition-colors hover:bg-red-700 active:scale-95"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content: Full Image Carousel on Top, Prompt Below */}
        <div
          ref={scrollRef}
          className="overflow-y-auto overscroll-contain p-4 sm:p-6"
        >
          {/* Full Image Display / Multi-image Horizontal Carousel */}
          <div
            ref={imageAreaRef}
            className="relative overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-950"
          >
            <div
              ref={carouselRef}
              onScroll={isMulti ? handleScroll : undefined}
              className={`no-scrollbar flex w-full ${
                isMulti ? 'snap-x snap-mandatory overflow-x-auto overscroll-x-contain' : ''
              }`}
            >
              {images.map((img, idx) => (
                <div
                  key={img.id}
                  className="flex min-h-[220px] w-full shrink-0 snap-center snap-always items-center justify-center"
                >
                  {brokenImages[img.id] ? (
                    <div className="flex flex-col items-center justify-center gap-2 py-20 text-zinc-400">
                      <ImageOff className="h-8 w-8" />
                      <span className="text-sm">تصویر در دسترس نیست</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
                      }}
                      onClick={(e) => {
                        if (didSwipeDismissRef.current) {
                          didSwipeDismissRef.current = false;
                          return;
                        }
                        const start = pointerDownPosRef.current;
                        pointerDownPosRef.current = null;
                        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
                          return;
                        }
                        setFullscreenIndex(idx);
                      }}
                      aria-label={`باز کردن تصویر ${idx + 1} به صورت تمام‌صفحه`}
                      className="flex w-full cursor-zoom-in items-center justify-center focus:outline-none"
                    >
                      <img
                        src={img.dataUrl}
                        alt={`${prompt.title} - تصویر ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [img.id]: true }))
                        }
                        className="max-h-[60vh] w-auto max-w-full object-contain"
                      />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {!brokenImages[images[activeIndex]?.id] && (
              <button
                type="button"
                onClick={() => setFullscreenIndex(activeIndex)}
                aria-label="نمایش تمام‌صفحه و بزرگ‌نمایی"
                className="absolute top-3 left-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-zinc-950/60 text-white shadow-sm backdrop-blur-xs transition-colors hover:bg-zinc-950/85"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            )}

            {isMulti && (
              <>
                {activeIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => goToSlide(activeIndex - 1)}
                    aria-label="تصویر قبلی"
                    className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-950/65 text-white shadow-md backdrop-blur-xs transition-colors hover:bg-zinc-950/85"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                )}
                {activeIndex < images.length - 1 && (
                  <button
                    type="button"
                    onClick={() => goToSlide(activeIndex + 1)}
                    aria-label="تصویر بعدی"
                    className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-950/65 text-white shadow-md backdrop-blur-xs transition-colors hover:bg-zinc-950/85"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                )}
              </>
            )}
          </div>

          {/* Thumbnail Strip when multiple images exist */}
          {isMulti && (
            <div className="no-scrollbar mt-3 flex items-center gap-2 overflow-x-auto pb-1">
              {images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => goToSlide(idx)}
                  aria-label={`نمایش تصویر ${idx + 1}`}
                  className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition-all sm:h-16 sm:w-16 ${
                    idx === activeIndex
                      ? 'border-zinc-900 ring-1 ring-zinc-900/20 dark:border-zinc-100 dark:ring-zinc-100/20'
                      : 'border-transparent opacity-65 hover:opacity-100'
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
          )}

          {/* Title + Copy Action (left of title, above prompt text) + Prompt Text */}
          <div className="mt-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <h2
                id="prompt-detail-title"
                dir="auto"
                className="min-w-0 flex-1 text-lg font-bold leading-snug text-zinc-900 dark:text-zinc-50 sm:text-xl"
              >
                {prompt.title}
              </h2>

              <button
                type="button"
                onClick={handleCopy}
                aria-label={copied ? 'کپی شد' : 'کپی متن پرامپت'}
                title={copied ? 'کپی شد!' : 'کپی پرامپت'}
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-medium transition-colors sm:w-auto sm:gap-1.5 sm:px-3.5 sm:text-sm ${
                  copied
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span className="hidden sm:inline">کپی شد!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span className="hidden sm:inline">کپی پرامپت</span>
                  </>
                )}
              </button>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-stone-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/70">
              <p
                dir="auto"
                className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-800 select-text dark:text-zinc-200 sm:text-base"
              >
                {prompt.prompt}
              </p>
            </div>
          </div>
        </div>
      </div>

      <FullscreenImageViewer
        open={fullscreenIndex !== null}
        images={images}
        initialIndex={fullscreenIndex ?? 0}
        title={prompt.title}
        onClose={() => setFullscreenIndex(null)}
      />
    </div>
  );
}
