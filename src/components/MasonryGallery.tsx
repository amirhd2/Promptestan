import { PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, Layers, Pencil, Trash2 } from 'lucide-react';
import {
  detectActiveSlideIndex,
  getPromptImages,
  scrollCarouselToIndex,
} from '../lib/promptImages';
import { PromptItem } from '../types';

interface MasonryGalleryProps {
  prompts: PromptItem[];
  isAdmin: boolean;
  onSelectPrompt: (item: PromptItem, imageIndex?: number) => void;
  onEditPrompt: (item: PromptItem) => void;
  onDeletePrompt: (item: PromptItem) => void;
}

function getColumnCount(containerWidth: number): number {
  if (containerWidth >= 1440) return 5;
  if (containerWidth >= 1100) return 4;
  if (containerWidth >= 640) return 3;
  if (containerWidth >= 420) return 2;
  return 1;
}

interface GalleryCardProps {
  item: PromptItem;
  isAdmin: boolean;
  onSelectPrompt: (item: PromptItem, imageIndex?: number) => void;
  onEditPrompt: (item: PromptItem) => void;
  onDeletePrompt: (item: PromptItem) => void;
}

function GalleryCard({
  item,
  isAdmin,
  onSelectPrompt,
  onEditPrompt,
  onDeletePrompt,
}: GalleryCardProps) {
  const images = useMemo(() => getPromptImages(item), [item]);
  const isMulti = images.length > 1;
  const primaryRatio =
    images[0]?.aspectRatio && images[0].aspectRatio > 0
      ? images[0].aspectRatio
      : item.aspectRatio && item.aspectRatio > 0
        ? item.aspectRatio
        : 1;

  const [activeIndex, setActiveIndex] = useState(0);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const carouselRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef<number | null>(null);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const movedDuringPointerRef = useRef(false);

  useEffect(() => {
    setActiveIndex(0);
    if (carouselRef.current) {
      carouselRef.current.scrollLeft = 0;
    }
  }, [item.id, images.length]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const handleScroll = () => {
    if (!carouselRef.current) return;
    if (scrollRafRef.current !== null) {
      cancelAnimationFrame(scrollRafRef.current);
    }
    scrollRafRef.current = requestAnimationFrame(() => {
      if (!carouselRef.current) return;
      const nextIdx = detectActiveSlideIndex(carouselRef.current);
      setActiveIndex(nextIdx);
    });
  };

  const handlePointerDown = (e: PointerEvent<HTMLElement>) => {
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
    movedDuringPointerRef.current = false;
  };

  const handlePointerMove = (e: PointerEvent<HTMLElement>) => {
    if (!pointerDownRef.current) return;
    const dx = Math.abs(e.clientX - pointerDownRef.current.x);
    const dy = Math.abs(e.clientY - pointerDownRef.current.y);
    if (dx > 8 || dy > 8) {
      movedDuringPointerRef.current = true;
    }
  };

  const handleOpen = () => {
    if (movedDuringPointerRef.current) {
      movedDuringPointerRef.current = false;
      return;
    }
    onSelectPrompt(item, activeIndex);
  };

  const goToIndex = (targetIdx: number) => {
    if (!carouselRef.current) return;
    const bounded = Math.max(0, Math.min(images.length - 1, targetIdx));
    setActiveIndex(bounded);
    scrollCarouselToIndex(carouselRef.current, bounded, 'smooth');
  };

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-zinc-200/90 bg-white transition-colors hover:border-zinc-300 dark:border-zinc-800/90 dark:bg-zinc-900 dark:hover:border-zinc-700">
      {/* Image Area */}
      <div className="relative w-full overflow-hidden bg-zinc-100 dark:bg-zinc-800">
        {isMulti ? (
          <>
            <div
              ref={carouselRef}
              onScroll={handleScroll}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onClick={handleOpen}
              role="region"
              aria-label={`تصاویر ${item.title}`}
              className="no-scrollbar flex w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain cursor-pointer"
              style={{ aspectRatio: primaryRatio }}
            >
              {images.map((img, idx) => {
                const isBroken = Boolean(brokenImages[img.id]);
                return (
                  <div
                    key={img.id}
                    className="relative h-full w-full shrink-0 snap-center snap-always"
                  >
                    {isBroken ? (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-zinc-100 to-zinc-200 px-4 py-8 text-center text-zinc-500 dark:from-zinc-800 dark:to-zinc-900 dark:text-zinc-400">
                        <ImageOff className="h-6 w-6 opacity-70" />
                        <span className="text-xs font-medium line-clamp-2">{item.title}</span>
                      </div>
                    ) : (
                      <img
                        src={img.dataUrl}
                        alt={`${item.title} - تصویر ${idx + 1}`}
                        loading={idx === 0 ? 'lazy' : 'eager'}
                        draggable={false}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [img.id]: true }))
                        }
                        className="block h-full w-full select-none object-cover"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Multi-image Badge (top-right, avoids admin buttons on top-left) */}
            <div
              aria-label={`دارای ${images.length} تصویر`}
              className="pointer-events-none absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-lg bg-zinc-950/65 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-sm tabular-nums"
            >
              <Layers className="h-3 w-3 shrink-0" />
              <span>
                {(activeIndex + 1).toLocaleString('fa-IR')}/{images.length.toLocaleString('fa-IR')}
              </span>
            </div>

            {/* Desktop Hover Arrows for horizontal browsing */}
            {activeIndex > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goToIndex(activeIndex - 1);
                }}
                aria-label="تصویر قبلی"
                className="absolute right-2 top-1/2 z-10 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-950/60 text-white backdrop-blur-xs transition-opacity hover:bg-zinc-950/80 sm:group-hover:flex"
              >
                <ChevronRight className="h-4 w-4" />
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
                className="absolute left-2 top-1/2 z-10 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-950/60 text-white backdrop-blur-xs transition-opacity hover:bg-zinc-950/80 sm:group-hover:flex"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}

            {/* Subtle Dot Indicators showing more slides horizontally */}
            <div className="pointer-events-none absolute inset-x-0 bottom-2 z-10 flex items-center justify-center gap-1.5">
              {images.map((img, idx) => (
                <span
                  key={img.id}
                  className={`block h-1.5 rounded-full transition-all duration-150 ${
                    idx === activeIndex
                      ? 'w-4 bg-white shadow-xs'
                      : 'w-1.5 bg-white/55'
                  }`}
                />
              ))}
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => onSelectPrompt(item, 0)}
            className="block w-full focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber-500"
          >
            {images.length === 0 || brokenImages[images[0].id] ? (
              <div
                className="flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-zinc-100 to-zinc-200 px-4 py-12 text-center text-zinc-500 dark:from-zinc-800 dark:to-zinc-900 dark:text-zinc-400"
                style={{ aspectRatio: primaryRatio }}
              >
                <ImageOff className="h-6 w-6 opacity-70" />
                <span className="text-xs font-medium line-clamp-2">{item.title}</span>
              </div>
            ) : (
              <img
                src={images[0].dataUrl}
                alt={item.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() =>
                  setBrokenImages((prev) => ({ ...prev, [images[0].id]: true }))
                }
                className="block h-auto w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.02]"
              />
            )}
          </button>
        )}
      </div>

      {/* Title */}
      <button
        type="button"
        onClick={() => onSelectPrompt(item, activeIndex)}
        className="w-full px-3.5 py-3 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber-500"
      >
        <h2
          dir="auto"
          className="text-sm font-medium leading-snug text-zinc-900 line-clamp-2 dark:text-zinc-100"
        >
          {item.title}
        </h2>
      </button>

      {/* Admin Controls (hidden on mobile portrait; available inside opened record) */}
      {isAdmin && (
        <div className="absolute top-2.5 left-2.5 z-20 hidden items-center gap-1.5 opacity-0 transition-opacity duration-150 sm:flex sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEditPrompt(item);
            }}
            aria-label={`ویرایش ${item.title}`}
            title="ویرایش"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/92 text-zinc-800 shadow-sm backdrop-blur-sm transition-colors hover:bg-white dark:bg-zinc-900/92 dark:text-zinc-100 dark:hover:bg-zinc-900"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeletePrompt(item);
            }}
            aria-label={`حذف ${item.title}`}
            title="حذف"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/92 text-rose-600 shadow-sm backdrop-blur-sm transition-colors hover:bg-rose-50 dark:bg-zinc-900/92 dark:text-rose-400 dark:hover:bg-rose-950/70"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </article>
  );
}

export function MasonryGallery({
  prompts,
  isAdmin,
  onSelectPrompt,
  onEditPrompt,
  onDeletePrompt,
}: MasonryGalleryProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [columnCount, setColumnCount] = useState<number>(() => {
    if (typeof window === 'undefined') return 3;
    const approxWidth = Math.max(320, window.innerWidth - 32);
    return getColumnCount(approxWidth);
  });

  useEffect(() => {
    const el = containerRef.current;

    const updateColumns = (measuredWidth?: number) => {
      const width =
        measuredWidth && measuredWidth > 0
          ? measuredWidth
          : el?.getBoundingClientRect().width || Math.max(320, window.innerWidth - 32);
      setColumnCount((prev) => {
        const next = getColumnCount(width);
        return prev === next ? prev : next;
      });
    };

    updateColumns();

    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (entry) {
          updateColumns(entry.contentRect.width);
        }
      });
      observer.observe(el);
    }

    let orientationTimer: number | null = null;
    const handleResize = () => updateColumns();
    const handleOrientationChange = () => {
      updateColumns();
      if (orientationTimer !== null) window.clearTimeout(orientationTimer);
      orientationTimer = window.setTimeout(() => {
        updateColumns();
      }, 220);
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleOrientationChange);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleOrientationChange);
      if (orientationTimer !== null) window.clearTimeout(orientationTimer);
    };
  }, []);

  // Distribute items across columns by shortest accumulated aspect-ratio height
  const columns = useMemo(() => {
    const cols: PromptItem[][] = Array.from({ length: columnCount }, () => []);
    const heights = new Array<number>(columnCount).fill(0);

    for (const item of prompts) {
      let shortestIdx = 0;
      for (let i = 1; i < columnCount; i++) {
        if (heights[i] < heights[shortestIdx]) {
          shortestIdx = i;
        }
      }
      cols[shortestIdx].push(item);
      const imgs = getPromptImages(item);
      const ratio =
        imgs[0]?.aspectRatio && imgs[0].aspectRatio > 0
          ? imgs[0].aspectRatio
          : item.aspectRatio && item.aspectRatio > 0
            ? item.aspectRatio
            : 1;
      heights[shortestIdx] += 1 / ratio + 0.22;
    }

    return cols;
  }, [prompts, columnCount]);

  return (
    <div
      ref={containerRef}
      className="grid gap-4 sm:gap-5"
      style={{
        gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
      }}
    >
      {columns.map((colItems, colIdx) => (
        <div key={colIdx} className="flex flex-col gap-4 sm:gap-5">
          {colItems.map((item) => (
            <GalleryCard
              key={item.id}
              item={item}
              isAdmin={isAdmin}
              onSelectPrompt={onSelectPrompt}
              onEditPrompt={onEditPrompt}
              onDeletePrompt={onDeletePrompt}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
