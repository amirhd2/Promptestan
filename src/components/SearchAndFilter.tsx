import { Search, X } from 'lucide-react';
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
    <section aria-label="جستجو و دسته‌بندی پرامپت‌ها" className="mx-auto max-w-[1680px] px-4 pt-6 pb-4 sm:px-6 lg:px-8">
      {/* Inline Instant Search */}
      <div className="mx-auto max-w-3xl">
        <div className="relative flex items-center">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute right-4 h-5 w-5 text-zinc-400 dark:text-zinc-500"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            dir="auto"
            placeholder="جستجوی آنی در تمام دسته‌بندی‌ها (عنوان یا متن پرامپت)..."
            aria-label="جستجو در تمام دسته‌بندی‌ها"
            className="h-12 w-full rounded-2xl border border-zinc-200 bg-white pr-12 pl-11 text-sm text-zinc-900 placeholder:text-zinc-400 shadow-xs transition-colors focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600 sm:h-13 sm:text-base"
          />
          {isSearching && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="پاک کردن جستجو"
              className="absolute left-3 inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Quiet inline search summary */}
        <div className="mt-2.5 flex items-center justify-between px-1 text-xs text-zinc-500 dark:text-zinc-400">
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
      </div>

      {/* Category Filter Bar */}
      {(categories.length > 0 || hasUncategorized) && (
        <div className="mt-5 flex items-center justify-start sm:justify-center">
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
    </section>
  );
}
