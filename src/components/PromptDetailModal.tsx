import { useEffect, useState } from 'react';
import { Check, Copy, ImageOff, Pencil, Trash2, X } from 'lucide-react';
import { PromptItem } from '../types';

interface PromptDetailModalProps {
  prompt: PromptItem | null;
  categoryName: string;
  isAdmin: boolean;
  onClose: () => void;
  onEdit: (item: PromptItem) => void;
  onDelete: (item: PromptItem) => void;
}

export function PromptDetailModal({
  prompt,
  categoryName,
  isAdmin,
  onClose,
  onEdit,
  onDelete,
}: PromptDetailModalProps) {
  const [copied, setCopied] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setCopied(false);
    setImgError(false);
  }, [prompt?.id]);

  useEffect(() => {
    if (!prompt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [prompt, onClose]);

  if (!prompt) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(prompt.prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback copy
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

        {/* Scrollable Content: Full Image on Top, Prompt Below */}
        <div className="overflow-y-auto p-4 sm:p-6">
          {/* Full Image Display */}
          <div className="flex w-full items-center justify-center overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-950">
            {imgError ? (
              <div className="flex flex-col items-center justify-center gap-2 py-20 text-zinc-400">
                <ImageOff className="h-8 w-8" />
                <span className="text-sm">تصویر در دسترس نیست</span>
              </div>
            ) : (
              <img
                src={prompt.imageDataUrl}
                alt={prompt.title}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="max-h-[62vh] w-auto max-w-full object-contain"
              />
            )}
          </div>

          {/* Title + Prompt Text + Copy Action */}
          <div className="mt-5 space-y-4">
            <h2
              id="prompt-detail-title"
              dir="auto"
              className="text-lg font-bold leading-snug text-zinc-900 dark:text-zinc-50 sm:text-xl"
            >
              {prompt.title}
            </h2>

            <div className="rounded-xl border border-zinc-200 bg-stone-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/70">
              <p
                dir="auto"
                className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-800 select-text dark:text-zinc-200 sm:text-base"
              >
                {prompt.prompt}
              </p>
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={handleCopy}
                className={`inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-6 text-sm font-medium transition-colors sm:w-auto ${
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
                    <span>کپی متن پرامپت</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
