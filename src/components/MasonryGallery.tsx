import { useEffect, useMemo, useState } from 'react';
import { ImageOff, Pencil, Trash2 } from 'lucide-react';
import { PromptItem } from '../types';

interface MasonryGalleryProps {
  prompts: PromptItem[];
  isAdmin: boolean;
  onSelectPrompt: (item: PromptItem) => void;
  onEditPrompt: (item: PromptItem) => void;
  onDeletePrompt: (item: PromptItem) => void;
}

function getColumnCount(width: number): number {
  if (width >= 1536) return 5;
  if (width >= 1200) return 4;
  if (width >= 860) return 3;
  if (width >= 480) return 2;
  return 1;
}

export function MasonryGallery({
  prompts,
  isAdmin,
  onSelectPrompt,
  onEditPrompt,
  onDeletePrompt,
}: MasonryGalleryProps) {
  const [columnCount, setColumnCount] = useState<number>(() =>
    typeof window !== 'undefined' ? getColumnCount(window.innerWidth) : 4,
  );
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const handleResize = () => {
      setColumnCount(getColumnCount(window.innerWidth));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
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
      const ratio = item.aspectRatio && item.aspectRatio > 0 ? item.aspectRatio : 1;
      heights[shortestIdx] += 1 / ratio + 0.22;
    }

    return cols;
  }, [prompts, columnCount]);

  return (
    <div
      className="grid gap-4 sm:gap-5"
      style={{
        gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
      }}
    >
      {columns.map((colItems, colIdx) => (
        <div key={colIdx} className="flex flex-col gap-4 sm:gap-5">
          {colItems.map((item) => {
            const isBroken = Boolean(brokenImages[item.id]);

            return (
              <article
                key={item.id}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-zinc-200/90 bg-white transition-colors hover:border-zinc-300 dark:border-zinc-800/90 dark:bg-zinc-900 dark:hover:border-zinc-700"
              >
                <button
                  type="button"
                  onClick={() => onSelectPrompt(item)}
                  className="flex w-full flex-col text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber-500"
                >
                  <div className="relative w-full overflow-hidden bg-zinc-100 dark:bg-zinc-800">
                    {isBroken ? (
                      <div
                        className="flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-zinc-100 to-zinc-200 px-4 py-12 text-center text-zinc-500 dark:from-zinc-800 dark:to-zinc-900 dark:text-zinc-400"
                        style={{ aspectRatio: item.aspectRatio || 1 }}
                      >
                        <ImageOff className="h-6 w-6 opacity-70" />
                        <span className="text-xs font-medium line-clamp-2">{item.title}</span>
                      </div>
                    ) : (
                      <img
                        src={item.imageDataUrl}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className="block h-auto w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.02]"
                      />
                    )}
                  </div>

                  <div className="px-3.5 py-3">
                    <h2
                      dir="auto"
                      className="text-sm font-medium leading-snug text-zinc-900 line-clamp-2 dark:text-zinc-100"
                    >
                      {item.title}
                    </h2>
                  </div>
                </button>

                {isAdmin && (
                  <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 opacity-100 transition-opacity duration-150 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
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
          })}
        </div>
      ))}
    </div>
  );
}
