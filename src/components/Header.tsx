import { MouseEvent, useEffect, useRef, useState } from 'react';
import { Moon, Search, Sun, User, UserCheck, X } from 'lucide-react';
import { ThemeMode } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  theme: ThemeMode;
  onToggleTheme: (originEl: HTMLElement | null) => void;
  isAdmin: boolean;
  onOpenAdminLogin: () => void;
  onOpenAdminPanel: () => void;
  searchQuery: string;
  onSearchChange: (val: string) => void;
}

export function Header({
  theme,
  onToggleTheme,
  isAdmin,
  onOpenAdminLogin,
  onOpenAdminPanel,
  searchQuery,
  onSearchChange,
}: HeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isExpanded = searchOpen || searchQuery.trim().length > 0;

  useEffect(() => {
    if (!isExpanded) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node) &&
        searchQuery.trim().length === 0
      ) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isExpanded, searchQuery]);

  const handleOpenSearch = () => {
    setSearchOpen(true);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const handleCloseSearch = () => {
    onSearchChange('');
    setSearchOpen(false);
    inputRef.current?.blur();
  };

  const handleThemeClick = (e: MouseEvent<HTMLButtonElement>) => {
    onToggleTheme(e.currentTarget);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-stone-50/90 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/90">
      <div className="relative mx-auto flex h-14 max-w-[1680px] items-center justify-between gap-3 px-4 sm:h-16 sm:px-6 lg:px-8">
        {/* Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 transition-opacity duration-200 dark:text-zinc-50 sm:text-xl ${
            isExpanded ? 'max-sm:pointer-events-none max-sm:opacity-0' : 'opacity-100'
          }`}
        >
          <img
            src="./assets/aistudio/android-chrome-192x192_dcc00ba9.png"
            alt="لوگوی آلبوم پرامپت"
            className="h-7 w-7 rounded-lg object-cover shadow-xs sm:h-8 sm:w-8"
          />
          <span>آلبوم پرامپت</span>
        </a>

        {/* Primary Controls */}
        <div className="flex items-center gap-2 shrink-0 sm:gap-2.5">
          {/* Search Unroll Control */}
          <div
            ref={searchContainerRef}
            className={`transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isExpanded
                ? 'max-sm:absolute max-sm:inset-x-4 max-sm:top-1/2 max-sm:z-20 max-sm:-translate-y-1/2 sm:relative sm:w-64 md:w-80 lg:w-96'
                : 'relative h-10 w-10'
            }`}
          >
            <div
              className={`relative flex h-10 w-full items-center overflow-hidden rounded-full bg-white ring-1 ring-inset transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:bg-zinc-900 ${
                isExpanded
                  ? 'shadow-sm ring-zinc-300 dark:ring-zinc-700'
                  : 'ring-zinc-200 hover:bg-zinc-100 dark:ring-zinc-800 dark:hover:bg-zinc-800'
              }`}
            >
              <button
                type="button"
                onClick={isExpanded ? () => inputRef.current?.focus() : handleOpenSearch}
                aria-label="جستجو در پرامپت‌ها"
                title="جستجو"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full p-0 text-zinc-700 transition-colors hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:text-zinc-300 dark:hover:text-white"
              >
                <Search className="h-[18px] w-[18px]" />
              </button>

              <input
                ref={inputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    handleCloseSearch();
                  }
                }}
                dir="auto"
                tabIndex={isExpanded ? 0 : -1}
                placeholder="جستجو در عنوان، متن یا دسته‌بندی..."
                aria-label="جستجو در تمام دسته‌بندی‌ها"
                className={`h-full min-w-0 bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none transition-opacity duration-200 dark:text-zinc-100 dark:placeholder:text-zinc-500 ${
                  isExpanded
                    ? 'flex-1 pl-2 opacity-100'
                    : 'pointer-events-none w-0 flex-none p-0 opacity-0'
                }`}
              />

              {isExpanded && (
                <button
                  type="button"
                  onClick={handleCloseSearch}
                  aria-label="بستن جستجو"
                  title="بستن جستجو"
                  className="ml-1.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-600 text-white shadow-xs transition-colors hover:bg-red-700 active:scale-95"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div
            className={`flex items-center gap-2 transition-opacity duration-200 sm:gap-2.5 ${
              isExpanded ? 'max-sm:pointer-events-none max-sm:opacity-0' : 'opacity-100'
            }`}
          >
            <PWAInstallButton />

            <button
              type="button"
              onClick={handleThemeClick}
              aria-label={theme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تاریک'}
              title={theme === 'dark' ? 'تم روشن' : 'تم تاریک'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white p-0 text-zinc-700 ring-1 ring-inset ring-zinc-200 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-white"
            >
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>

            {isAdmin ? (
              <button
                type="button"
                onClick={onOpenAdminPanel}
                aria-label="مدیریت ادمین"
                title="مدیریت ادمین"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-900 p-0 text-white transition-colors hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
              >
                <UserCheck className="h-[18px] w-[18px]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAdminLogin}
                aria-label="ورود ادمین"
                title="ورود ادمین"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white p-0 text-zinc-800 ring-1 ring-inset ring-zinc-200 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-800 dark:hover:bg-zinc-800"
              >
                <User className="h-[18px] w-[18px]" />
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
