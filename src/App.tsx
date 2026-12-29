import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { AdminDrawer } from './components/AdminDrawer';
import { AdminLoginModal } from './components/AdminLoginModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Header } from './components/Header';
import { MasonryGallery } from './components/MasonryGallery';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PromptDetailModal } from './components/PromptDetailModal';
import { PromptFormModal } from './components/PromptFormModal';
import { SearchAndFilter } from './components/SearchAndFilter';
import { useElasticPull } from './hooks/useElasticPull';
import { useFabScrollVisibility } from './hooks/useFabScrollVisibility';
import {
  changeAdminPassword,
  clearAllDatabase,
  createBackupPayload,
  deleteCategoryAndReassign,
  deletePromptRecord,
  generateId,
  loadInitialData,
  restoreFromBackupJson,
  saveAllCategories,
  savePromptRecord,
  verifyAdminPassword,
} from './lib/db';
import {
  loadImageQualityPreset,
  optimizeImageDataUrl,
  saveImageQualityPreset,
} from './lib/imageUtils';
import { computeArchiveStorageStats, getPromptImages } from './lib/promptImages';
import { runThemeWipe } from './lib/themeWipe';
import {
  BatchOptimizeProgress,
  Category,
  ImageQualityPreset,
  PromptImage,
  PromptItem,
  RestoreMode,
  ThemeMode,
} from './types';

const ADMIN_SESSION_KEY = 'prompt_album_admin_session';

function getInitialAdminState(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(ADMIN_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

function getInitialTheme(): ThemeMode {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
    return 'dark';
  }
  return 'light';
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [prompts, setPrompts] = useState<PromptItem[]>([]);
  const [isDefaultPass, setIsDefaultPass] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');

  // Admin & Modal states
  const [isAdmin, setIsAdmin] = useState<boolean>(getInitialAdminState);
  const isFabVisible = useFabScrollVisibility();
  const elasticContentRef = useRef<HTMLDivElement>(null);
  useElasticPull(elasticContentRef);
  const [imageQualityPreset, setImageQualityPreset] = useState<ImageQualityPreset>(
    loadImageQualityPreset,
  );
  const [loginOpen, setLoginOpen] = useState(false);
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false);
  const [selectedPrompt, setSelectedPrompt] = useState<PromptItem | null>(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingPrompt, setEditingPrompt] = useState<PromptItem | null>(null);
  const [promptToDelete, setPromptToDelete] = useState<PromptItem | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('prompt_album_theme', theme);
    } catch {
      // ignore storage failure
    }
  }, [theme]);

  useEffect(() => {
    let active = true;
    void loadInitialData()
      .then((data) => {
        if (!active) return;
        setCategories(data.categories);
        setPrompts(data.prompts);
        setIsDefaultPass(data.isDefaultPass);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, c.name);
    }
    return map;
  }, [categories]);

  const hasUncategorized = useMemo(
    () => prompts.some((p) => !p.categoryId || !categoryMap.has(p.categoryId)),
    [prompts, categoryMap],
  );

  const archiveStats = useMemo(() => computeArchiveStorageStats(prompts), [prompts]);

  // Instant inline search across ALL categories when query is entered; otherwise filter by selected category
  const filteredPrompts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (query) {
      return prompts.filter((item) => {
        const catName = item.categoryId ? (categoryMap.get(item.categoryId) || '') : '';
        return (
          item.title.toLowerCase().includes(query) ||
          item.prompt.toLowerCase().includes(query) ||
          catName.toLowerCase().includes(query)
        );
      });
    }

    if (selectedCategoryId === 'all') {
      return prompts;
    }
    if (selectedCategoryId === 'uncategorized') {
      return prompts.filter((p) => !p.categoryId || !categoryMap.has(p.categoryId));
    }
    return prompts.filter((p) => p.categoryId === selectedCategoryId);
  }, [prompts, searchQuery, selectedCategoryId, categoryMap]);

  const handleToggleTheme = (originEl: HTMLElement | null) => {
    const nextTheme: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    runThemeWipe(nextTheme, originEl, setTheme);
  };

  const handleVerifyAdmin = async (password: string): Promise<boolean> => {
    const ok = await verifyAdminPassword(password);
    if (ok) {
      setIsAdmin(true);
      try {
        localStorage.setItem(ADMIN_SESSION_KEY, 'true');
      } catch {
        // ignore storage failure
      }
    }
    return ok;
  };

  const handleLogoutAdmin = () => {
    setIsAdmin(false);
    try {
      localStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore storage failure
    }
  };

  // --- Prompt CRUD ---
  const handleSavePrompt = async (data: {
    id?: string;
    title: string;
    prompt: string;
    categoryId: string | null;
    images: PromptImage[];
  }) => {
    const now = Date.now();
    const primary = data.images[0];
    if (!primary) {
      throw new Error('لطفاً حداقل یک فایل تصویری انتخاب کنید.');
    }

    if (data.id) {
      const existing = prompts.find((p) => p.id === data.id);
      const updated: PromptItem = {
        id: data.id,
        title: data.title,
        prompt: data.prompt,
        categoryId: data.categoryId,
        imageDataUrl: primary.dataUrl,
        aspectRatio: primary.aspectRatio,
        images: data.images,
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
      };
      await savePromptRecord(updated);
      setPrompts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      if (selectedPrompt?.id === updated.id) {
        setSelectedPrompt(updated);
      }
    } else {
      const created: PromptItem = {
        id: generateId('prompt'),
        title: data.title,
        prompt: data.prompt,
        categoryId: data.categoryId,
        imageDataUrl: primary.dataUrl,
        aspectRatio: primary.aspectRatio,
        images: data.images,
        createdAt: now,
        updatedAt: now,
      };
      await savePromptRecord(created);
      setPrompts((prev) => [created, ...prev]);
    }
  };

  const handleConfirmDeletePrompt = async () => {
    if (!promptToDelete) return;
    const id = promptToDelete.id;
    await deletePromptRecord(id);
    setPrompts((prev) => prev.filter((p) => p.id !== id));
    if (selectedPrompt?.id === id) {
      setSelectedPrompt(null);
    }
    setPromptToDelete(null);
  };

  // --- Category CRUD & Reorder ---
  const handleAddCategory = async (name: string) => {
    const next: Category[] = [
      ...categories,
      {
        id: generateId('cat'),
        name,
        order: categories.length,
        createdAt: Date.now(),
      },
    ];
    await saveAllCategories(next);
    setCategories(next);
  };

  const handleRenameCategory = async (id: string, newName: string) => {
    const next = categories.map((c) => (c.id === id ? { ...c, name: newName } : c));
    await saveAllCategories(next);
    setCategories(next);
  };

  const handleDeleteCategory = async (id: string) => {
    const remaining = categories
      .filter((c) => c.id !== id)
      .map((c, idx) => ({ ...c, order: idx }));
    const updatedPrompts = prompts.map((p) =>
      p.categoryId === id ? { ...p, categoryId: null } : p,
    );
    await deleteCategoryAndReassign(id, remaining, updatedPrompts);
    setCategories(remaining);
    setPrompts(updatedPrompts);
    if (selectedCategoryId === id) {
      setSelectedCategoryId('all');
    }
  };

  const handleReorderCategories = async (reordered: Category[]) => {
    const normalized = reordered.map((c, idx) => ({ ...c, order: idx }));
    setCategories(normalized);
    await saveAllCategories(normalized);
  };

  // --- Backup / Restore / Clear ---
  const handleExportBackup = useCallback(async () => {
    const payload = await createBackupPayload(categories, prompts);
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const datePart = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `prompt-album-backup-${datePart}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [categories, prompts]);

  const handleChangeImageQualityPreset = (preset: ImageQualityPreset) => {
    setImageQualityPreset(preset);
    saveImageQualityPreset(preset);
  };

  const handleBulkOptimizeArchive = async (
    preset: ImageQualityPreset,
    shouldCancel: () => boolean,
    onProgress: (progress: BatchOptimizeProgress) => void,
  ): Promise<BatchOptimizeProgress> => {
    const snapshot = [...prompts];
    const totalPrompts = snapshot.length;
    let processedPrompts = 0;
    let optimizedImages = 0;
    let skippedImages = 0;
    let bytesBefore = 0;
    let bytesAfter = 0;
    let cancelled = false;

    for (const item of snapshot) {
      if (shouldCancel()) {
        cancelled = true;
        break;
      }

      const sourceImages = getPromptImages(item);
      const nextImages: PromptImage[] = [];
      let itemChanged = false;

      for (const img of sourceImages) {
        if (shouldCancel()) {
          cancelled = true;
          break;
        }
        try {
          const res = await optimizeImageDataUrl(img.dataUrl, preset);
          bytesBefore += res.originalBytes;
          bytesAfter += res.optimizedBytes;
          if (res.didOptimize) {
            optimizedImages += 1;
            itemChanged = true;
          } else {
            skippedImages += 1;
          }
          nextImages.push({
            id: img.id,
            dataUrl: res.dataUrl,
            aspectRatio: res.aspectRatio > 0 ? res.aspectRatio : img.aspectRatio,
          });
        } catch {
          skippedImages += 1;
          nextImages.push(img);
        }
      }

      if (cancelled) {
        break;
      }

      if (itemChanged && nextImages.length > 0) {
        const primary = nextImages[0];
        const updatedRecord: PromptItem = {
          ...item,
          imageDataUrl: primary.dataUrl,
          aspectRatio: primary.aspectRatio,
          images: nextImages,
          updatedAt: Date.now(),
        };
        await savePromptRecord(updatedRecord);
        setPrompts((prev) => prev.map((p) => (p.id === updatedRecord.id ? updatedRecord : p)));
        setSelectedPrompt((prev) => (prev?.id === updatedRecord.id ? updatedRecord : prev));
      }

      processedPrompts += 1;
      onProgress({
        processedPrompts,
        totalPrompts,
        optimizedImages,
        skippedImages,
        bytesBefore,
        bytesAfter,
        cancelled: false,
      });

      // Yield briefly to keep UI responsive on mobile/tablet during large batches
      await new Promise<void>((resolve) => setTimeout(resolve, 16));
    }

    return {
      processedPrompts,
      totalPrompts,
      optimizedImages,
      skippedImages,
      bytesBefore,
      bytesAfter,
      cancelled,
    };
  };

  const handleImportBackup = async (
    rawJson: string,
    mode: RestoreMode,
    optimizeImages: boolean,
  ) => {
    const result = await restoreFromBackupJson(rawJson, mode, categories, prompts, {
      optimizeImages,
      preset: imageQualityPreset,
    });
    setCategories(result.categories);
    setPrompts(result.prompts);
    setSelectedCategoryId('all');
    setSearchQuery('');
    return {
      categoriesCount: result.categories.length,
      promptsCount: result.prompts.length,
      optimizedImages: result.optimizedImages,
      bytesBefore: result.bytesBefore,
      bytesAfter: result.bytesAfter,
    };
  };

  const handleClearAllData = async () => {
    await clearAllDatabase();
    setCategories([]);
    setPrompts([]);
    setSelectedPrompt(null);
    setSelectedCategoryId('all');
    setSearchQuery('');
  };

  const handleChangePassword = async (currentPass: string, newPass: string) => {
    await changeAdminPassword(currentPass, newPass);
    setIsDefaultPass(false);
  };

  const getCategoryLabel = (categoryId: string | null): string => {
    if (!categoryId) return 'بدون دسته‌بندی';
    return categoryMap.get(categoryId) || 'بدون دسته‌بندی';
  };

  return (
    <div id="top" className="min-h-screen bg-stone-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Header
        theme={theme}
        onToggleTheme={handleToggleTheme}
        isAdmin={isAdmin}
        onOpenAdminLogin={() => setLoginOpen(true)}
        onOpenAdminPanel={() => setAdminDrawerOpen(true)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      <div ref={elasticContentRef} className="will-change-transform">
      <main className="pb-24">
        <SearchAndFilter
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          categories={categories}
          selectedCategoryId={selectedCategoryId}
          onSelectCategory={setSelectedCategoryId}
          hasUncategorized={hasUncategorized}
          resultCount={filteredPrompts.length}
          totalCount={prompts.length}
        />

        <div className="mx-auto max-w-[1680px] px-4 pt-3 sm:px-6 lg:px-8">
          {loading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="aspect-[3/4] animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/70"
                />
              ))}
            </div>
          ) : prompts.length === 0 ? (
            <div className="mx-auto mt-10 max-w-md rounded-2xl border border-dashed border-zinc-300 bg-white/60 px-6 py-14 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
              <p className="text-base font-semibold text-zinc-800 dark:text-zinc-200">
                آلبوم پرامپت خالی است
              </p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                {isAdmin
                  ? 'برای افزودن اولین پرامپت و تصویر، روی دکمه + در پایین سمت چپ کلیک کنید.'
                  : 'در حال حاضر پرامپتی ثبت نشده است.'}
              </p>
            </div>
          ) : filteredPrompts.length === 0 ? (
            <div className="mx-auto mt-10 max-w-md rounded-2xl border border-zinc-200 bg-white px-6 py-12 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-base font-semibold text-zinc-800 dark:text-zinc-200">
                نتیجه‌ای یافت نشد
              </p>
              <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
                پرامپتی با عبارت یا دسته‌بندی انتخاب‌شده پیدا نشد.
              </p>
              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="mt-4 h-9 rounded-xl bg-zinc-900 px-4 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                >
                  پاک کردن جستجو
                </button>
              )}
            </div>
          ) : (
            <MasonryGallery
              prompts={filteredPrompts}
              isAdmin={isAdmin}
              onSelectPrompt={(item, imageIndex = 0) => {
                setSelectedImageIndex(imageIndex);
                setSelectedPrompt(item);
              }}
              onEditPrompt={(item) => {
                setEditingPrompt(item);
                setFormModalOpen(true);
              }}
              onDeletePrompt={(item) => setPromptToDelete(item)}
            />
          )}
        </div>
      </main>
      </div>

      {/* Bottom-Left Floating Add Button (Admin Only) */}
      {isAdmin && (
        <button
          type="button"
          onClick={() => {
            setEditingPrompt(null);
            setFormModalOpen(true);
          }}
          aria-label="افزودن پرامپت جدید"
          title="افزودن پرامپت جدید"
          style={{
            bottom: 'max(1.5rem, env(safe-area-inset-bottom))',
            left: 'max(1.5rem, env(safe-area-inset-left))',
          }}
          className={`fixed z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-zinc-900 text-white shadow-lg will-change-transform transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white ${
            isFabVisible
              ? 'translate-y-0'
              : 'pointer-events-none translate-y-[calc(100%+2.5rem+env(safe-area-inset-bottom))]'
          }`}
        >
          <Plus className="h-6 w-6" />
        </button>
      )}

      {/* Modals & Drawers */}
      <PromptDetailModal
        prompt={selectedPrompt}
        initialImageIndex={selectedImageIndex}
        categoryName={selectedPrompt ? getCategoryLabel(selectedPrompt.categoryId) : ''}
        isAdmin={isAdmin}
        onClose={() => setSelectedPrompt(null)}
        onEdit={(item) => {
          setSelectedPrompt(null);
          setEditingPrompt(item);
          setFormModalOpen(true);
        }}
        onDelete={(item) => setPromptToDelete(item)}
      />

      <AdminLoginModal
        open={loginOpen}
        isDefaultPass={isDefaultPass}
        onClose={() => setLoginOpen(false)}
        onVerify={handleVerifyAdmin}
      />

      <PromptFormModal
        open={formModalOpen}
        editingPrompt={editingPrompt}
        categories={categories}
        defaultCategoryId={
          selectedCategoryId !== 'all' && selectedCategoryId !== 'uncategorized'
            ? selectedCategoryId
            : null
        }
        imageQualityPreset={imageQualityPreset}
        onClose={() => {
          setFormModalOpen(false);
          setEditingPrompt(null);
        }}
        onSave={handleSavePrompt}
      />

      <AdminDrawer
        open={adminDrawerOpen}
        categories={categories}
        promptCount={prompts.length}
        archiveStats={archiveStats}
        imageQualityPreset={imageQualityPreset}
        onChangeImageQualityPreset={handleChangeImageQualityPreset}
        onBulkOptimizeArchive={handleBulkOptimizeArchive}
        onClose={() => setAdminDrawerOpen(false)}
        onLogout={handleLogoutAdmin}
        onAddCategory={handleAddCategory}
        onRenameCategory={handleRenameCategory}
        onDeleteCategory={handleDeleteCategory}
        onReorderCategories={handleReorderCategories}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onClearAllData={handleClearAllData}
        onChangePassword={handleChangePassword}
      />

      <ConfirmDialog
        open={Boolean(promptToDelete)}
        title="حذف پرامپت"
        description={
          promptToDelete
            ? `آیا از حذف «${promptToDelete.title}» مطمئن هستید؟`
            : ''
        }
        confirmLabel="حذف پرامپت"
        onConfirm={() => void handleConfirmDeletePrompt()}
        onCancel={() => setPromptToDelete(null)}
      />

      <OfflineIndicator />
    </div>
  );
}
