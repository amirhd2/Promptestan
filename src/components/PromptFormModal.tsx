import { ChangeEvent, DragEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  ImagePlus,
  Loader2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { generateId } from '../lib/db';
import {
  calcSavingsPercent,
  formatBytesFa,
  IMAGE_QUALITY_PRESETS,
  optimizeImageFile,
} from '../lib/imageUtils';
import { getPromptImages } from '../lib/promptImages';
import { Category, ImageQualityPreset, PromptImage, PromptItem } from '../types';
import { FullscreenImageViewer } from './FullscreenImageViewer';

interface PromptFormModalProps {
  open: boolean;
  editingPrompt: PromptItem | null;
  categories: Category[];
  defaultCategoryId: string | null;
  imageQualityPreset: ImageQualityPreset;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    title: string;
    prompt: string;
    categoryId: string | null;
    images: PromptImage[];
  }) => Promise<void>;
}

export function PromptFormModal({
  open,
  editingPrompt,
  categories,
  defaultCategoryId,
  imageQualityPreset,
  onClose,
  onSave,
}: PromptFormModalProps) {
  const [title, setTitle] = useState('');
  const [promptText, setPromptText] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [images, setImages] = useState<PromptImage[]>([]);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [uploadSummary, setUploadSummary] = useState<{
    count: number;
    before: number;
    after: number;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [processingImage, setProcessingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (editingPrompt) {
      setTitle(editingPrompt.title);
      setPromptText(editingPrompt.prompt);
      setCategoryId(editingPrompt.categoryId || '');
      setImages(getPromptImages(editingPrompt));
    } else {
      setTitle('');
      setPromptText('');
      setCategoryId(defaultCategoryId || (categories[0]?.id ?? ''));
      setImages([]);
    }
    setPreviewIndex(null);
    setCopiedPrompt(false);
    setUploadSummary(null);
    setError('');
    setIsDragging(false);
    setProcessingImage(false);
  }, [open, editingPrompt, defaultCategoryId, categories]);

  useEffect(() => {
    if (!open || previewIndex !== null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, previewIndex]);

  if (!open) return null;

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      setError('فایل انتخاب‌شده تصویر معتبری نیست.');
      return;
    }

    setError('');
    setProcessingImage(true);
    try {
      const processed: PromptImage[] = [];
      let totalBefore = 0;
      let totalAfter = 0;
      for (const file of files) {
        const result = await optimizeImageFile(file, imageQualityPreset);
        totalBefore += result.originalBytes;
        totalAfter += result.optimizedBytes;
        processed.push({
          id: generateId('img'),
          dataUrl: result.dataUrl,
          aspectRatio: result.aspectRatio,
        });
      }
      setImages((prev) => [...prev, ...processed]);
      setUploadSummary((prev) => ({
        count: (prev?.count ?? 0) + processed.length,
        before: (prev?.before ?? 0) + totalBefore,
        after: (prev?.after ?? 0) + totalAfter,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در پردازش تصاویر.');
    } finally {
      setProcessingImage(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void processFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void processFiles(e.dataTransfer.files);
    }
  };

  const handleRemoveImage = (id: string) => {
    setImages((prev) => prev.filter((img) => img.id !== id));
    setPreviewIndex(null);
  };

  const handleCopyPrompt = async () => {
    if (!promptText.trim()) return;
    try {
      await navigator.clipboard.writeText(promptText);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = promptText;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    }
  };

  const handleMoveImage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    setImages((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleSetPrimary = (index: number) => {
    if (index === 0) return;
    setImages((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.unshift(moved);
      return copy;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('لطفاً عنوان پرامپت را وارد کنید.');
      return;
    }
    if (!promptText.trim()) {
      setError('لطفاً متن پرامپت را وارد کنید.');
      return;
    }
    if (images.length === 0) {
      setError('لطفاً حداقل یک فایل تصویری انتخاب کنید.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave({
        id: editingPrompt?.id,
        title: title.trim(),
        prompt: promptText.trim(),
        categoryId: categoryId || null,
        images,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ذخیره پرامپت.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="prompt-form-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/75 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <h2 id="prompt-form-title" className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
            {editingPrompt ? 'ویرایش پرامپت' : 'افزودن پرامپت جدید'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5">
          {/* Multi-Image Upload & Manager */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                فایل‌های تصویری
              </label>
              {images.length > 0 && (
                <span className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                  {images.length.toLocaleString('fa-IR')} تصویر
                </span>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed transition-colors ${
                isDragging
                  ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20'
                  : 'border-zinc-300 bg-stone-50 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:border-zinc-600'
              } ${images.length > 0 ? 'px-4 py-4' : 'px-6 py-9'}`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileChange}
                className="hidden"
              />

              {processingImage ? (
                <div className="flex items-center gap-2.5 py-2 text-zinc-500">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span className="text-sm">در حال بهینه‌سازی تصاویر...</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-center">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-200/70 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    <ImagePlus className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    {images.length > 0
                      ? 'افزودن تصویر جدید (انتخاب تکی یا چندتایی)'
                      : 'یک یا چند تصویر را اینجا بکشید، یا برای انتخاب کلیک کنید'}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    تبدیل خودکار به WebP ({IMAGE_QUALITY_PRESETS[imageQualityPreset].label} ·{' '}
                    {IMAGE_QUALITY_PRESETS[imageQualityPreset].description})
                  </p>
                </div>
              )}
            </div>

            {uploadSummary && uploadSummary.before > 0 && (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 tabular-nums dark:border-emerald-900/50 dark:bg-emerald-950/35 dark:text-emerald-200">
                بهینه‌سازی WebP: {formatBytesFa(uploadSummary.before)} ←{' '}
                {formatBytesFa(uploadSummary.after)}
                {uploadSummary.after < uploadSummary.before
                  ? ` (${calcSavingsPercent(uploadSummary.before, uploadSummary.after).toLocaleString('fa-IR')}٪ کاهش حجم)`
                  : ' (بهینه شده)'}
              </p>
            )}

            {/* Attached Images Management Grid */}
            {images.length > 0 && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="group relative overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewIndex(idx)}
                      className="block aspect-square w-full cursor-zoom-in overflow-hidden"
                      title="مشاهده تمام‌صفحه"
                    >
                      <img
                        src={img.dataUrl}
                        alt={`تصویر ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </button>

                    {/* Primary Badge or Set-Primary action */}
                    {idx === 0 ? (
                      <span className="pointer-events-none absolute top-1.5 right-1.5 rounded-md bg-zinc-950/75 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
                        کاور اصلی
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSetPrimary(idx)}
                        title="انتخاب به عنوان تصویر اول"
                        aria-label="انتخاب به عنوان تصویر اول"
                        className="absolute top-1.5 right-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-950/65 text-white backdrop-blur-xs hover:bg-zinc-950/90"
                      >
                        <Star className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {/* Top-left Quick Delete */}
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(img.id)}
                      title="حذف این تصویر"
                      aria-label={`حذف تصویر ${idx + 1}`}
                      className="absolute top-1.5 left-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/92 text-rose-600 shadow-xs backdrop-blur-xs hover:bg-rose-50 dark:bg-zinc-900/92 dark:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>

                    {/* Bottom Controls: View & Reorder */}
                    <div className="flex items-center justify-between border-t border-zinc-200/80 bg-white px-2 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">
                      <button
                        type="button"
                        onClick={() => setPreviewIndex(idx)}
                        aria-label={`مشاهده تصویر ${idx + 1}`}
                        className="inline-flex h-6 items-center gap-1 rounded px-1 text-[11px] text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                      >
                        <Eye className="h-3 w-3" />
                        <span>مشاهده</span>
                      </button>

                      {images.length > 1 && (
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveImage(idx, -1)}
                            aria-label="جابه جایی به قبل"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-zinc-800"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === images.length - 1}
                            onClick={() => handleMoveImage(idx, 1)}
                            aria-label="جابه جایی به بعد"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-zinc-800"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Title + Category */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="prompt-title-input"
                className="mb-1.5 block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                عنوان
              </label>
              <input
                id="prompt-title-input"
                type="text"
                dir="auto"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثلاً: پرتره سینمایی کنار پنجره"
                className="h-11 w-full rounded-xl border border-zinc-200 bg-stone-50 px-3.5 text-base text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-500 sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="prompt-category-select"
                className="mb-1.5 block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                دسته‌بندی
              </label>
              <select
                id="prompt-category-select"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-11 w-full rounded-xl border border-zinc-200 bg-stone-50 px-3.5 text-base text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-500 sm:text-sm"
              >
                <option value="">بدون دسته‌بندی</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Prompt Text */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="prompt-body-input"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                متن پرامپت
              </label>
              <button
                type="button"
                disabled={!promptText.trim()}
                onClick={handleCopyPrompt}
                aria-label={copiedPrompt ? 'کپی شد' : 'کپی پرامپت'}
                title={copiedPrompt ? 'کپی شد' : 'کپی پرامپت'}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-xs font-medium transition-colors disabled:opacity-40 sm:h-7 sm:w-auto sm:gap-1 sm:px-2.5 ${
                  copiedPrompt
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700'
                }`}
              >
                {copiedPrompt ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">کپی شد</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">کپی پرامپت</span>
                  </>
                )}
              </button>
            </div>
            <textarea
              id="prompt-body-input"
              rows={5}
              dir="auto"
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              placeholder="متن پرامپت فارسی یا انگلیسی را اینجا وارد کنید..."
              className="w-full rounded-xl border border-zinc-200 bg-stone-50 p-3.5 text-base leading-relaxed text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-500 sm:text-sm"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-xl border border-zinc-200 px-4 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={saving || processingImage}
              className="h-10 rounded-xl bg-zinc-900 px-6 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
            >
              {saving ? 'در حال ذخیره...' : editingPrompt ? 'ذخیره تغییرات' : 'افزودن به آلبوم'}
            </button>
          </div>
        </form>
      </div>

      <FullscreenImageViewer
        open={previewIndex !== null}
        images={images}
        initialIndex={previewIndex ?? 0}
        title={title.trim() || 'پیش‌نمایش تصاویر'}
        onClose={() => setPreviewIndex(null)}
      />
    </div>
  );
}
