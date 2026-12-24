import { ChangeEvent, DragEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  FolderPlus,
  GripVertical,
  ImageDown,
  KeyRound,
  LogOut,
  Pencil,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  calcSavingsPercent,
  formatBytesFa,
  IMAGE_QUALITY_PRESET_LIST,
  IMAGE_QUALITY_PRESETS,
} from '../lib/imageUtils';
import {
  ArchiveStorageStats,
  BatchOptimizeProgress,
  Category,
  ImageQualityPreset,
  RestoreMode,
} from '../types';

interface AdminDrawerProps {
  open: boolean;
  categories: Category[];
  promptCount: number;
  archiveStats: ArchiveStorageStats;
  imageQualityPreset: ImageQualityPreset;
  onChangeImageQualityPreset: (preset: ImageQualityPreset) => void;
  onBulkOptimizeArchive: (
    preset: ImageQualityPreset,
    shouldCancel: () => boolean,
    onProgress: (progress: BatchOptimizeProgress) => void,
  ) => Promise<BatchOptimizeProgress>;
  onClose: () => void;
  onLogout: () => void;
  onAddCategory: (name: string) => Promise<void>;
  onRenameCategory: (id: string, newName: string) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onReorderCategories: (reordered: Category[]) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onImportBackup: (
    rawJson: string,
    mode: RestoreMode,
    optimizeImages: boolean,
  ) => Promise<{
    categoriesCount: number;
    promptsCount: number;
    optimizedImages: number;
    bytesBefore: number;
    bytesAfter: number;
  }>;
  onClearAllData: () => Promise<void>;
  onChangePassword: (currentPass: string, newPass: string) => Promise<void>;
}

type AdminTab = 'categories' | 'backup' | 'security';

export function AdminDrawer({
  open,
  categories,
  promptCount,
  archiveStats,
  imageQualityPreset,
  onChangeImageQualityPreset,
  onBulkOptimizeArchive,
  onClose,
  onLogout,
  onAddCategory,
  onRenameCategory,
  onDeleteCategory,
  onReorderCategories,
  onExportBackup,
  onImportBackup,
  onClearAllData,
  onChangePassword,
}: AdminDrawerProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('categories');

  // Category state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Backup/Restore, WebP Optimizer & Wipe state
  const [pendingJsonText, setPendingJsonText] = useState<string | null>(null);
  const [pendingStats, setPendingStats] = useState<{ cats: number; prompts: number } | null>(null);
  const [optimizeOnRestore, setOptimizeOnRestore] = useState(true);
  const [optimizing, setOptimizing] = useState(false);
  const [optimizeProgress, setOptimizeProgress] = useState<BatchOptimizeProgress | null>(null);
  const [optimizeResult, setOptimizeResult] = useState<BatchOptimizeProgress | null>(null);
  const cancelOptimizeRef = useRef(false);
  const [confirmClearStep, setConfirmClearStep] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Password state
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');

  useEffect(() => {
    if (!open) return;
    setStatusMessage(null);
    setConfirmClearStep(false);
    setPendingJsonText(null);
    setPendingStats(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const showStatus = (type: 'ok' | 'err', text: string) => {
    setStatusMessage({ type, text });
  };

  // --- Category Handlers ---
  const handleAddCat = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    if (categories.some((c) => c.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      showStatus('err', 'این دسته‌بندی از قبل وجود دارد.');
      return;
    }
    await onAddCategory(trimmed);
    setNewCategoryName('');
    showStatus('ok', 'دسته‌بندی جدید اضافه شد.');
  };

  const handleSaveRename = async (id: string) => {
    const trimmed = editingCatName.trim();
    if (!trimmed) return;
    await onRenameCategory(id, trimmed);
    setEditingCatId(null);
    setEditingCatName('');
    showStatus('ok', 'نام دسته‌بندی به‌روزرسانی شد.');
  };

  const handleMoveCategory = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= categories.length) return;
    const copy = [...categories];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    await onReorderCategories(copy);
  };

  const handleDragStart = (e: DragEvent<HTMLDivElement>, id: string) => {
    setDraggedId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>, targetId: string) => {
    e.preventDefault();
    if (draggedId && draggedId !== targetId) {
      setDragOverId(targetId);
    }
  };

  const handleDropCategory = async (e: DragEvent<HTMLDivElement>, targetId: string) => {
    e.preventDefault();
    const sourceId = draggedId || e.dataTransfer.getData('text/plain');
    setDraggedId(null);
    setDragOverId(null);
    if (!sourceId || sourceId === targetId) return;

    const fromIndex = categories.findIndex((c) => c.id === sourceId);
    const toIndex = categories.findIndex((c) => c.id === targetId);
    if (fromIndex === -1 || toIndex === -1) return;

    const copy = [...categories];
    const [moved] = copy.splice(fromIndex, 1);
    copy.splice(toIndex, 0, moved);
    await onReorderCategories(copy);
  };

  // --- Backup / Restore Handlers ---
  const handleSelectBackupFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { categories?: unknown[]; prompts?: unknown[] };
      if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.prompts)) {
        showStatus('err', 'ساختار فایل JSON معتبر نیست.');
        return;
      }
      setPendingJsonText(text);
      setPendingStats({
        cats: parsed.categories.length,
        prompts: parsed.prompts.length,
      });
      setStatusMessage(null);
    } catch {
      showStatus('err', 'خطا در خواندن فایل JSON. لطفاً فایل پشتیبان معتبر انتخاب کنید.');
    }
  };

  const handleExecuteRestore = async (mode: RestoreMode) => {
    if (!pendingJsonText) return;
    setBusy(true);
    try {
      const res = await onImportBackup(pendingJsonText, mode, optimizeOnRestore);
      setPendingJsonText(null);
      setPendingStats(null);
      const savedPct = calcSavingsPercent(res.bytesBefore, res.bytesAfter);
      const optSuffix =
        optimizeOnRestore && res.optimizedImages > 0
          ? ` · ${res.optimizedImages.toLocaleString('fa-IR')} تصویر به WebP تبدیل شد (${formatBytesFa(res.bytesBefore)} ← ${formatBytesFa(res.bytesAfter)}، ${savedPct.toLocaleString('fa-IR')}٪ کاهش حجم)`
          : '';
      showStatus(
        'ok',
        `بازیابی با موفقیت انجام شد (${res.categoriesCount.toLocaleString('fa-IR')} دسته‌بندی و ${res.promptsCount.toLocaleString('fa-IR')} پرامپت)${optSuffix}.`,
      );
    } catch (err) {
      showStatus('err', err instanceof Error ? err.message : 'خطا در بازیابی فایل.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunBulkOptimize = async () => {
    if (optimizing || archiveStats.imageCount === 0) return;
    cancelOptimizeRef.current = false;
    setOptimizing(true);
    setOptimizeResult(null);
    setStatusMessage(null);
    setOptimizeProgress({
      processedPrompts: 0,
      totalPrompts: archiveStats.promptCount,
      optimizedImages: 0,
      skippedImages: 0,
      bytesBefore: 0,
      bytesAfter: 0,
      cancelled: false,
    });

    try {
      const result = await onBulkOptimizeArchive(
        imageQualityPreset,
        () => cancelOptimizeRef.current,
        (progress) => setOptimizeProgress(progress),
      );
      setOptimizeResult(result);
    } catch (err) {
      showStatus('err', err instanceof Error ? err.message : 'خطا در بهینه‌سازی گروهی تصاویر.');
    } finally {
      setOptimizing(false);
      setOptimizeProgress(null);
    }
  };

  const handleStopBulkOptimize = () => {
    cancelOptimizeRef.current = true;
  };

  const handleExport = async () => {
    setBusy(true);
    try {
      await onExportBackup();
      showStatus('ok', 'فایل پشتیبان JSON دانلود شد.');
    } catch {
      showStatus('err', 'خطا در ایجاد فایل پشتیبان.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearAll = async () => {
    setBusy(true);
    try {
      await onClearAllData();
      setConfirmClearStep(false);
      showStatus('ok', 'تمامی داده‌ها پاکسازی شد و برنامه کاملاً خالی است.');
    } catch {
      showStatus('err', 'خطا در پاکسازی داده‌ها.');
    } finally {
      setBusy(false);
    }
  };

  // --- Password Handler ---
  const handleUpdatePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPass !== confirmPass) {
      showStatus('err', 'رمز عبور جدید و تکرار آن یکسان نیستند.');
      return;
    }
    setBusy(true);
    try {
      await onChangePassword(currentPass, newPass);
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      showStatus('ok', 'رمز عبور ادمین با موفقیت تغییر کرد.');
    } catch (err) {
      showStatus('err', err instanceof Error ? err.message : 'خطا در تغییر رمز عبور.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-zinc-950/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-lg flex-col border-r border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <h2 id="admin-drawer-title" className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
            پنل مدیریت ادمین
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onLogout();
                onClose();
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج ادمین</span>
            </button>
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

        {/* Navigation Tabs */}
        <div className="border-b border-zinc-200 px-5 py-3 dark:border-zinc-800">
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-stone-100 p-1 dark:bg-zinc-950">
            <button
              type="button"
              onClick={() => {
                setActiveTab('categories');
                setStatusMessage(null);
              }}
              className={`h-9 rounded-lg text-xs font-medium transition-colors sm:text-sm ${
                activeTab === 'categories'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-white'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              دسته‌بندی‌ها
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('backup');
                setStatusMessage(null);
              }}
              className={`h-9 rounded-lg text-xs font-medium transition-colors sm:text-sm ${
                activeTab === 'backup'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-white'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              پشتیبان و پاکسازی
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('security');
                setStatusMessage(null);
              }}
              className={`h-9 rounded-lg text-xs font-medium transition-colors sm:text-sm ${
                activeTab === 'security'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-white'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              رمز عبور
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {statusMessage && (
            <div
              role="status"
              className={`rounded-xl border px-4 py-3 text-xs font-medium leading-relaxed ${
                statusMessage.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          {/* TAB 1: CATEGORIES */}
          {activeTab === 'categories' && (
            <div className="space-y-5">
              <form onSubmit={handleAddCat} className="flex items-center gap-2">
                <input
                  type="text"
                  dir="auto"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="نام دسته‌بندی جدید..."
                  className="h-11 flex-1 rounded-xl border border-zinc-200 bg-stone-50 px-3.5 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-500"
                />
                <button
                  type="submit"
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-sm font-medium text-white transition-colors hover:bg-zinc-800 whitespace-nowrap shrink-0 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                >
                  <FolderPlus className="h-4 w-4" />
                  <span>افزودن</span>
                </button>
              </form>

              <div>
                <div className="mb-2.5 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                  <span>برای مرتب‌سازی، دسته‌بندی‌ها را بکشید و رها کنید</span>
                  <span className="tabular-nums">{categories.length.toLocaleString('fa-IR')} مورد</span>
                </div>

                {categories.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 py-10 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                    هیچ دسته‌بندی وجود ندارد.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {categories.map((cat, index) => {
                      const isEditing = editingCatId === cat.id;
                      const isDragTarget = dragOverId === cat.id;

                      return (
                        <div
                          key={cat.id}
                          draggable={!isEditing}
                          onDragStart={(e) => handleDragStart(e, cat.id)}
                          onDragOver={(e) => handleDragOver(e, cat.id)}
                          onDragLeave={() => setDragOverId(null)}
                          onDrop={(e) => void handleDropCategory(e, cat.id)}
                          onDragEnd={() => {
                            setDraggedId(null);
                            setDragOverId(null);
                          }}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                            isDragTarget
                              ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20'
                              : 'border-zinc-200 bg-stone-50/70 dark:border-zinc-800 dark:bg-zinc-950/70'
                          } ${draggedId === cat.id ? 'opacity-50' : ''}`}
                        >
                          <div className="flex flex-1 items-center gap-2 min-w-0">
                            <span
                              title="کشیدن برای جابجایی"
                              className="cursor-grab text-zinc-400 hover:text-zinc-600 active:cursor-grabbing dark:text-zinc-500 dark:hover:text-zinc-300"
                            >
                              <GripVertical className="h-4 w-4" />
                            </span>

                            {isEditing ? (
                              <input
                                type="text"
                                dir="auto"
                                autoFocus
                                value={editingCatName}
                                onChange={(e) => setEditingCatName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void handleSaveRename(cat.id);
                                  if (e.key === 'Escape') setEditingCatId(null);
                                }}
                                className="h-8 flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 text-sm text-zinc-900 focus:outline-none dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
                              />
                            ) : (
                              <span
                                dir="auto"
                                className="truncate text-sm font-medium text-zinc-800 dark:text-zinc-200"
                              >
                                {cat.name}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleSaveRename(cat.id)}
                                  aria-label="ذخیره نام"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                                >
                                  <Check className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCatId(null)}
                                  aria-label="انصراف"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={index === 0}
                                  onClick={() => void handleMoveCategory(index, -1)}
                                  aria-label="انتقال به بالا"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-zinc-800"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={index === categories.length - 1}
                                  onClick={() => void handleMoveCategory(index, 1)}
                                  aria-label="انتقال به پایین"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-zinc-800"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCatId(cat.id);
                                    setEditingCatName(cat.name);
                                  }}
                                  aria-label={`تغییر نام ${cat.name}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onDeleteCategory(cat.id)}
                                  aria-label={`حذف ${cat.name}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-100 dark:text-rose-400 dark:hover:bg-rose-950/60"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: BACKUP, RESTORE, WEBP OPTIMIZER & WIPE */}
          {activeTab === 'backup' && (
            <div className="space-y-6">
              {/* WebP Compression Settings & Bulk Optimizer */}
              <div className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
                <div className="flex items-start gap-2.5">
                  <ImageDown className="mt-0.5 h-5 w-5 shrink-0 text-zinc-700 dark:text-zinc-300" />
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      بهینه‌سازی هوشمند تصاویر (WebP)
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                      آپلودهای جدید خودکار با کیفیت انتخابی به WebP تبدیل می‌شوند. همچنین می‌توانید
                      کل آرشیو فعلی را یکجا سبک کنید.
                    </p>
                  </div>
                </div>

                {/* Quality Preset Selector */}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      پروفایل کیفیت و فشرده‌سازی
                    </span>
                    <span className="text-zinc-500 tabular-nums dark:text-zinc-400">
                      {IMAGE_QUALITY_PRESETS[imageQualityPreset].description}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-stone-100 p-1 dark:bg-zinc-950">
                    {IMAGE_QUALITY_PRESET_LIST.map((preset) => {
                      const active = imageQualityPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          disabled={optimizing}
                          onClick={() => {
                            onChangeImageQualityPreset(preset.id);
                            setOptimizeResult(null);
                          }}
                          className={`h-9 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 ${
                            active
                              ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-white'
                              : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Current Archive Storage Stats */}
                <div className="mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-600 tabular-nums dark:text-zinc-400">
                  <span>{archiveStats.imageCount.toLocaleString('fa-IR')} تصویر</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    حجم فعلی: <strong className="font-semibold text-zinc-900 dark:text-zinc-100">{formatBytesFa(archiveStats.totalBytes)}</strong>
                  </span>
                  {archiveStats.nonWebpCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {archiveStats.nonWebpCount.toLocaleString('fa-IR')} تصویر غیر-WebP
                      </span>
                    </>
                  )}
                </div>

                {/* Live Progress Bar */}
                {optimizing && optimizeProgress && (
                  <div className="mt-4 space-y-2.5 rounded-xl border border-zinc-200 bg-stone-50 p-3.5 dark:border-zinc-700 dark:bg-zinc-950">
                    <div className="flex items-center justify-between text-xs text-zinc-700 tabular-nums dark:text-zinc-300">
                      <span>
                        در حال پردازش {optimizeProgress.processedPrompts.toLocaleString('fa-IR')} از{' '}
                        {optimizeProgress.totalPrompts.toLocaleString('fa-IR')} پرامپت...
                      </span>
                      <span>
                        {optimizeProgress.totalPrompts > 0
                          ? Math.round(
                              (optimizeProgress.processedPrompts / optimizeProgress.totalPrompts) *
                                100,
                            ).toLocaleString('fa-IR')
                          : '۰'}
                        ٪
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-zinc-900 transition-transform duration-150 ease-out origin-right dark:bg-zinc-100"
                        style={{
                          transform: `scaleX(${
                            optimizeProgress.totalPrompts > 0
                              ? optimizeProgress.processedPrompts / optimizeProgress.totalPrompts
                              : 0
                          })`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                      <span>
                        {optimizeProgress.optimizedImages.toLocaleString('fa-IR')} بهینه شد ·{' '}
                        {optimizeProgress.skippedImages.toLocaleString('fa-IR')} بدون تغییر
                      </span>
                      <button
                        type="button"
                        onClick={handleStopBulkOptimize}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                      >
                        <Square className="h-3 w-3 fill-current" />
                        <span>توقف</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Final Report */}
                {!optimizing && optimizeResult && (
                  <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs leading-relaxed text-emerald-900 tabular-nums dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-200">
                    <p className="font-semibold">
                      {optimizeResult.cancelled
                        ? 'عملیات متوقف شد (تغییرات انجام‌شده ذخیره گردید).'
                        : 'بهینه‌سازی گروهی آرشیو تکمیل شد.'}
                    </p>
                    <p className="mt-1">
                      {optimizeResult.optimizedImages.toLocaleString('fa-IR')} تصویر بهینه شد ·{' '}
                      {optimizeResult.skippedImages.toLocaleString('fa-IR')} تصویر از قبل بهینه بود.
                    </p>
                    {optimizeResult.bytesBefore > optimizeResult.bytesAfter && (
                      <p className="mt-1 font-medium">
                        حجم: {formatBytesFa(optimizeResult.bytesBefore)} ←{' '}
                        {formatBytesFa(optimizeResult.bytesAfter)} (
                        {calcSavingsPercent(
                          optimizeResult.bytesBefore,
                          optimizeResult.bytesAfter,
                        ).toLocaleString('fa-IR')}
                        ٪ کاهش حجم)
                      </p>
                    )}
                  </div>
                )}

                {/* Action Buttons */}
                {!optimizing && (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy || archiveStats.imageCount === 0}
                      onClick={() => void handleRunBulkOptimize()}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                    >
                      <ImageDown className="h-4 w-4 shrink-0" />
                      <span>بهینه‌سازی همه تصاویر به WebP</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || promptCount === 0}
                      onClick={() => void handleExport()}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 whitespace-nowrap dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>ابتدا دانلود بکاپ</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Export JSON */}
              <div className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  پشتیبان‌گیری (خروجی JSON)
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  تمامی پرامپت‌ها، تصاویر و دسته‌بندی‌ها در یک فایل JSON قابل حمل ذخیره می‌شوند.
                </p>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                    موجودی فعلی: {promptCount.toLocaleString('fa-IR')} پرامپت ·{' '}
                    {categories.length.toLocaleString('fa-IR')} دسته
                  </span>
                  <button
                    type="button"
                    disabled={busy || optimizing}
                    onClick={() => void handleExport()}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-zinc-900 px-4 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                  >
                    <Download className="h-4 w-4" />
                    <span>دانلود فایل JSON</span>
                  </button>
                </div>
              </div>

              {/* Import / Restore JSON */}
              <div className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  بازیابی از فایل پشتیبان (Restore)
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  فایل JSON قبلی خود را انتخاب کنید تا اطلاعات را جایگزین یا به آرشیو فعلی اضافه کنید.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => void handleSelectBackupFile(e)}
                  className="hidden"
                />

                {!pendingJsonText ? (
                  <button
                    type="button"
                    disabled={busy || optimizing}
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-stone-50 px-4 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <Upload className="h-4 w-4" />
                    <span>انتخاب فایل JSON برای بازیابی</span>
                  </button>
                ) : (
                  <div className="mt-4 space-y-3 rounded-xl border border-zinc-200 bg-stone-50 p-3.5 dark:border-zinc-700 dark:bg-zinc-950">
                    <p className="text-xs font-medium text-zinc-800 tabular-nums dark:text-zinc-200">
                      فایل آماده است: {pendingStats?.cats.toLocaleString('fa-IR')} دسته‌بندی و{' '}
                      {pendingStats?.prompts.toLocaleString('fa-IR')} پرامپت یافت شد.
                    </p>
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={optimizeOnRestore}
                        onChange={(e) => setOptimizeOnRestore(e.target.checked)}
                        className="h-4 w-4 rounded border-zinc-300 accent-zinc-900 dark:border-zinc-600 dark:accent-zinc-100"
                      />
                      <span>
                        بهینه‌سازی خودکار تصاویر به WebP حین بازیابی (پروفایل{' '}
                        {IMAGE_QUALITY_PRESETS[imageQualityPreset].label})
                      </span>
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy || optimizing}
                        onClick={() => void handleExecuteRestore('replace')}
                        className="h-9 rounded-lg bg-zinc-900 px-3.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                      >
                        {busy ? 'در حال بازیابی...' : 'جایگزینی کامل داده‌ها'}
                      </button>
                      <button
                        type="button"
                        disabled={busy || optimizing}
                        onClick={() => void handleExecuteRestore('merge')}
                        className="h-9 rounded-lg border border-zinc-300 bg-white px-3.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        افزودن به داده‌های فعلی
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setPendingJsonText(null);
                          setPendingStats(null);
                        }}
                        className="h-9 rounded-lg px-3 text-xs text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                      >
                        انصراف
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Clear All Data */}
              <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 dark:border-rose-900/50 dark:bg-rose-950/20">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div>
                    <h3 className="text-sm font-bold text-rose-800 dark:text-rose-200">
                      پاکسازی کل دیتا
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-rose-700/90 dark:text-rose-300/90">
                      تمام پرامپت‌ها، تصاویر و دسته‌بندی‌ها پاک می‌شوند و برنامه کاملاً خالی خواهد شد.
                    </p>
                  </div>
                </div>

                {!confirmClearStep ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearStep(true)}
                    className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-rose-300 bg-white px-4 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-800 dark:bg-zinc-900 dark:text-rose-300 dark:hover:bg-rose-950/60"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>پاکسازی کامل برنامه</span>
                  </button>
                ) : (
                  <div className="mt-4 space-y-2.5 rounded-xl border border-rose-300 bg-white p-3.5 dark:border-rose-800 dark:bg-zinc-900">
                    <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                      آیا مطمئن هستید؟ این عملیات غیرقابل بازگشت است.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleClearAll()}
                        className="h-9 rounded-lg bg-rose-600 px-3.5 text-xs font-medium text-white hover:bg-rose-700"
                      >
                        بله، همه چیز پاک شود
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleExport()}
                        className="h-9 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        ابتدا دانلود بکاپ
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearStep(false)}
                        className="h-9 rounded-lg px-3 text-xs text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
                      >
                        انصراف
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PASSWORD */}
          {activeTab === 'security' && (
            <form onSubmit={(e) => void handleUpdatePassword(e)} className="space-y-4">
              <div className="flex items-center gap-2.5 text-zinc-800 dark:text-zinc-200">
                <KeyRound className="h-5 w-5" />
                <h3 className="text-sm font-bold">تغییر رمز عبور ادمین</h3>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  رمز عبور فعلی
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={currentPass}
                  onChange={(e) => setCurrentPass(e.target.value)}
                  required
                  className="h-11 w-full rounded-xl border border-zinc-200 bg-stone-50 px-3.5 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  رمز عبور جدید (حداقل ۴ کاراکتر)
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  required
                  minLength={4}
                  className="h-11 w-full rounded-xl border border-zinc-200 bg-stone-50 px-3.5 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  تکرار رمز عبور جدید
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  required
                  minLength={4}
                  className="h-11 w-full rounded-xl border border-zinc-200 bg-stone-50 px-3.5 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="h-10 rounded-xl bg-zinc-900 px-5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
              >
                ذخیره رمز جدید
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
