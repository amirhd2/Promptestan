export interface Category {
  id: string;
  name: string;
  order: number;
  createdAt: number;
}

export interface PromptItem {
  id: string;
  title: string;
  prompt: string;
  categoryId: string | null;
  imageDataUrl: string;
  aspectRatio: number;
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
