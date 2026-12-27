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
  const carouselRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef<number | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  const images = useMemo(() => (prompt ? getPromptImages(prompt) : []), [prompt]);
  const isMulti = images.length > 1;

  useEffect(() => {
    setCopied(false);
    setBrokenImages({});
    setFullscreenIndex(null);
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
    };
  }, []);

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="prompt-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/75 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Close & Admin Bar */}
        <div className="flex items-center justify-between gap-4 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800 sm:px-6">
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span>{categoryName}</span>
            {isMulti && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  تصویر {(activeIndex + 1).toLocaleString('fa-IR')} از{' '}
                  {images.length.toLocaleString('fa-IR')}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(prompt)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>ویرایش</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(prompt)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 px-3 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>حذف</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content: Full Image Carousel on Top, Prompt Below */}
        <div className="overflow-y-auto p-4 sm:p-6">
          {/* Full Image Display / Multi-image Horizontal Carousel */}
          <div className="relative overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-950">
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
                aria-label="کپی متن پرامپت"
                className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-medium transition-colors sm:text-sm ${
                  copied
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>کپی شد!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>کپی پرامپت</span>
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
