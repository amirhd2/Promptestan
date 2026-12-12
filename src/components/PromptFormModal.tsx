import { ChangeEvent, DragEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Upload, X } from 'lucide-react';
import { optimizeImageFile } from '../lib/imageUtils';
import { Category, PromptItem } from '../types';

interface PromptFormModalProps {
  open: boolean;
  editingPrompt: PromptItem | null;
  categories: Category[];
  defaultCategoryId: string | null;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    title: string;
    prompt: string;
    categoryId: string | null;
    imageDataUrl: string;
    aspectRatio: number;
  }) => Promise<void>;
}

export function PromptFormModal({
  open,
  editingPrompt,
  categories,
  defaultCategoryId,
  onClose,
  onSave,
}: PromptFormModalProps) {
  const [title, setTitle] = useState('');
  const [promptText, setPromptText] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [aspectRatio, setAspectRatio] = useState(1);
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
      setImageDataUrl(editingPrompt.imageDataUrl);
      setAspectRatio(editingPrompt.aspectRatio || 1);
    } else {
      setTitle('');
      setPromptText('');
      setCategoryId(defaultCategoryId || (categories[0]?.id ?? ''));
      setImageDataUrl('');
      setAspectRatio(1);
    }
    setError('');
    setIsDragging(false);
    setProcessingImage(false);
  }, [open, editingPrompt, defaultCategoryId, categories]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const processFile = async (file: File) => {
    setError('');
    setProcessingImage(true);
    try {
      const result = await optimizeImageFile(file);
      setImageDataUrl(result.dataUrl);
      setAspectRatio(result.aspectRatio);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در پردازش تصویر.');
    } finally {
      setProcessingImage(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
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
    if (!imageDataUrl) {
      setError('لطفاً یک فایل تصویری انتخاب کنید.');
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
        imageDataUrl,
        aspectRatio,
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
          {/* Image Upload Zone */}
          <div>
            <label className="mb-2 block text-sm font-medium text-zinc-800 dark:text-zinc-200">
              فایل تصویری
            </label>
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
              } ${imageDataUrl ? 'p-3' : 'px-6 py-10'}`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />

              {processingImage ? (
                <div className="flex flex-col items-center gap-2 py-8 text-zinc-500">
                  <Loader2 className="h-7 w-7 animate-spin" />
                  <span className="text-sm">در حال بهینه‌سازی تصویر...</span>
                </div>
              ) : imageDataUrl ? (
                <div className="relative w-full">
                  <img
                    src={imageDataUrl}
                    alt="پیش‌نمایش تصویر"
                    className="mx-auto max-h-64 w-auto rounded-xl object-contain"
                  />
                  <div className="mt-3 flex items-center justify-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <Upload className="h-3.5 w-3.5" />
                    <span>برای تغییر تصویر کلیک کنید یا فایل جدید بکشید</span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-200/70 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    <ImagePlus className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    تصویر را اینجا بکشید و رها کنید، یا برای انتخاب کلیک کنید
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    تصاویر به صورت خودکار برای ذخیره محلی بهینه‌سازی می‌شوند
                  </p>
                </div>
              )}
            </div>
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
                className="h-11 w-full rounded-xl border border-zinc-200 bg-stone-50 px-3.5 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-500"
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
                className="h-11 w-full rounded-xl border border-zinc-200 bg-stone-50 px-3.5 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-500"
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
            <label
              htmlFor="prompt-body-input"
              className="mb-1.5 block text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              متن پرامپت
            </label>
            <textarea
              id="prompt-body-input"
              rows={5}
              dir="auto"
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              placeholder="متن پرامپت فارسی یا انگلیسی را اینجا وارد کنید..."
              className="w-full rounded-xl border border-zinc-200 bg-stone-50 p-3.5 text-sm leading-relaxed text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-500"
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
    </div>
  );
}
