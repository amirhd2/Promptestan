export interface Category {
  id: string;
  name: string;
  order: number;
  createdAt: number;
}

export interface PromptImage {
  id: string;
  dataUrl: string;
  aspectRatio: number;
}

export interface PromptItem {
  id: string;
  title: string;
  prompt: string;
  categoryId: string | null;
  imageDataUrl: string;
  aspectRatio: number;
  images?: PromptImage[];
  createdAt: number;
  updatedAt: number;
}

export interface BackupPayload {
  version: 1;
  app: 'prompt-album';
  exportedAt: string;
  categories: Category[];
  prompts: PromptItem[];
}

export type RestoreMode = 'replace' | 'merge';

export type ThemeMode = 'light' | 'dark';

export type ImageQualityPreset = 'compact' | 'balanced' | 'high';

export interface BatchOptimizeProgress {
  processedPrompts: number;
  totalPrompts: number;
  optimizedImages: number;
  skippedImages: number;
  bytesBefore: number;
  bytesAfter: number;
  cancelled: boolean;
}

export interface ArchiveStorageStats {
  promptCount: number;
  imageCount: number;
  totalBytes: number;
  nonWebpCount: number;
  externalUrlCount: number;
}
