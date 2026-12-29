import { Category } from '../types';

interface SearchAndFilterProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  categories: Category[];
  selectedCategoryId: string;
  onSelectCategory: (id: string) => void;
  hasUncategorized: boolean;
  resultCount: number;
  totalCount: number;
}

export function SearchAndFilter({
  searchQuery,
  onSearchChange,
  categories,
  selectedCategoryId,
  onSelectCategory,
  hasUncategorized,
  resultCount,
  totalCount,
}: SearchAndFilterProps) {
  const isSearching = searchQuery.trim().length > 0;

  return (
    <section
      aria-label="دسته‌بندی پرامپت‌ها"
      className="mx-auto max-w-[1680px] px-4 pt-4 pb-2 sm:px-6 lg:px-8"
    >
      {/* Category Filter Bar */}
      {(categories.length > 0 || hasUncategorized) && (
        <div className="flex items-center justify-start sm:justify-center">
          <div
            role="tablist"
            aria-label="دسته‌بندی پرامپت‌ها"
            className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto pb-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isSearching && selectedCategoryId === 'all'}
              onClick={() => {
                if (isSearching) onSearchChange('');
                onSelectCategory('all');
              }}
              className={`h-9 rounded-xl px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
                !isSearching && selectedCategoryId === 'all'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'bg-white text-zinc-600 border border-zinc-200 hover:text-zinc-900 hover:border-zinc-300 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-800 dark:hover:text-zinc-100 dark:hover:border-zinc-700'
              }`}
            >
              همه
            </button>

            {categories.map((cat) => {
              const isActive = !isSearching && selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    if (isSearching) onSearchChange('');
                    onSelectCategory(cat.id);
                  }}
                  className={`h-9 rounded-xl px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
                    isActive
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'bg-white text-zinc-600 border border-zinc-200 hover:text-zinc-900 hover:border-zinc-300 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-800 dark:hover:text-zinc-100 dark:hover:border-zinc-700'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}

            {hasUncategorized && (
              <button
                type="button"
                role="tab"
                aria-selected={!isSearching && selectedCategoryId === 'uncategorized'}
                onClick={() => {
                  if (isSearching) onSearchChange('');
                  onSelectCategory('uncategorized');
                }}
                className={`h-9 rounded-xl px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
                  !isSearching && selectedCategoryId === 'uncategorized'
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                    : 'bg-white text-zinc-600 border border-zinc-200 hover:text-zinc-900 hover:border-zinc-300 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-800 dark:hover:text-zinc-100 dark:hover:border-zinc-700'
                }`}
              >
                بدون دسته‌بندی
              </button>
            )}
          </div>
        </div>
      )}

      {/* Quiet count & search context summary */}
      <div className="mt-2 flex items-center justify-between px-1 text-xs text-zinc-500 dark:text-zinc-400">
        <span>
          {isSearching
            ? 'نمایش نتایج از همه دسته‌بندی‌ها'
            : selectedCategoryId === 'all'
              ? 'نمایش همه پرامپت‌ها'
              : 'فیلتر بر اساس دسته‌بندی'}
        </span>
        <span className="tabular-nums">
          {resultCount.toLocaleString('fa-IR')} از {totalCount.toLocaleString('fa-IR')} پرامپت
        </span>
      </div>
    </section>
  );
}
