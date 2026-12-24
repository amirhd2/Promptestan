import { SEED_CATEGORIES, SEED_PROMPTS } from '../data/seed';
import {
  BackupPayload,
  Category,
  ImageQualityPreset,
  PromptImage,
  PromptItem,
  RestoreMode,
} from '../types';
import { measureImageAspectRatio, optimizeImageDataUrl, urlToDataUrl } from './imageUtils';
import { getPromptImages } from './promptImages';

const DB_NAME = 'prompt_album_db';
const DB_VERSION = 1;
const STORE_CATEGORIES = 'categories';
const STORE_PROMPTS = 'prompts';
const STORE_META = 'meta';

const DEFAULT_ADMIN_PASSWORD = '1234';

interface MetaRecord {
  key: string;
  value: unknown;
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

async function hashPassword(password: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(`prompt_album_salt:${password}`);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash for non-secure contexts
  let hash = 5381;
  const salted = `prompt_album_salt:${password}`;
  for (let i = 0; i < salted.length; i++) {
    hash = (hash * 33) ^ salted.charCodeAt(i);
  }
  return `fb-${(hash >>> 0).toString(16)}`;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB در این مرورگر پشتیبانی نمی‌شود.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_CATEGORIES)) {
        db.createObjectStore(STORE_CATEGORIES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PROMPTS)) {
        db.createObjectStore(STORE_PROMPTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('خطا در باز کردن دیتابیس محلی.'));
  });
}

async function getAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function getMeta<T = unknown>(db: IDBDatabase, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const store = tx.objectStore(STORE_META);
    const req = store.get(key);
    req.onsuccess = () => {
      const record = req.result as MetaRecord | undefined;
      resolve(record ? (record.value as T) : undefined);
    };
    req.onerror = () => reject(req.error);
  });
}

async function setMeta(db: IDBDatabase, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({ key, value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function putRecord<T>(db: IDBDatabase, storeName: string, record: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteRecord(db: IDBDatabase, storeName: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function replaceStoreRecords<T>(
  db: IDBDatabase,
  storeName: string,
  records: T[],
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.clear();
    for (const item of records) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadInitialData(): Promise<{
  categories: Category[];
  prompts: PromptItem[];
  isDefaultPass: boolean;
}> {
  const db = await openDB();
  const initialized = await getMeta<boolean>(db, 'initialized');
  const cleared = await getMeta<boolean>(db, 'cleared');
  let passwordHash = await getMeta<string>(db, 'adminPasswordHash');

  if (!passwordHash) {
    passwordHash = await hashPassword(DEFAULT_ADMIN_PASSWORD);
    await setMeta(db, 'adminPasswordHash', passwordHash);
    await setMeta(db, 'isDefaultPass', true);
  }

  if (!initialized && !cleared) {
    await replaceStoreRecords(db, STORE_CATEGORIES, SEED_CATEGORIES);
    await replaceStoreRecords(db, STORE_PROMPTS, SEED_PROMPTS);
    await setMeta(db, 'initialized', true);
  }

  const [categories, prompts, isDefaultFlag] = await Promise.all([
    getAllFromStore<Category>(db, STORE_CATEGORIES),
    getAllFromStore<PromptItem>(db, STORE_PROMPTS),
    getMeta<boolean>(db, 'isDefaultPass'),
  ]);

  db.close();

  categories.sort((a, b) => a.order - b.order);
  prompts.sort((a, b) => b.createdAt - a.createdAt);

  return {
    categories,
    prompts,
    isDefaultPass: Boolean(isDefaultFlag),
  };
}

export async function savePromptRecord(item: PromptItem): Promise<void> {
  const db = await openDB();
  await putRecord(db, STORE_PROMPTS, item);
  await setMeta(db, 'cleared', false);
  await setMeta(db, 'initialized', true);
  db.close();
}

export async function deletePromptRecord(id: string): Promise<void> {
  const db = await openDB();
  await deleteRecord(db, STORE_PROMPTS, id);
  db.close();
}

export async function saveAllCategories(categories: Category[]): Promise<void> {
  const db = await openDB();
  const normalized = categories.map((cat, index) => ({ ...cat, order: index }));
  await replaceStoreRecords(db, STORE_CATEGORIES, normalized);
  await setMeta(db, 'cleared', false);
  await setMeta(db, 'initialized', true);
  db.close();
}

export async function deleteCategoryAndReassign(
  categoryId: string,
  remainingCategories: Category[],
  updatedPrompts: PromptItem[],
): Promise<void> {
  const db = await openDB();
  const normalized = remainingCategories.map((cat, index) => ({ ...cat, order: index }));
  await replaceStoreRecords(db, STORE_CATEGORIES, normalized);
  await replaceStoreRecords(db, STORE_PROMPTS, updatedPrompts);
  db.close();
}

export async function clearAllDatabase(): Promise<void> {
  const db = await openDB();
  await replaceStoreRecords(db, STORE_CATEGORIES, []);
  await replaceStoreRecords(db, STORE_PROMPTS, []);
  await setMeta(db, 'cleared', true);
  await setMeta(db, 'initialized', true);
  db.close();
}

export async function createBackupPayload(
  categories: Category[],
  prompts: PromptItem[],
): Promise<BackupPayload> {
  const portablePrompts = await Promise.all(
    prompts.map(async (item) => {
      const sourceImages = getPromptImages(item);
      const portableImages: PromptImage[] = await Promise.all(
        sourceImages.map(async (img) => ({
          ...img,
          dataUrl: await urlToDataUrl(img.dataUrl),
        })),
      );
      const primary = portableImages[0];
      return {
        ...item,
        imageDataUrl: primary ? primary.dataUrl : await urlToDataUrl(item.imageDataUrl),
        aspectRatio: primary ? primary.aspectRatio : item.aspectRatio,
        images: portableImages,
      };
    }),
  );

  return {
    version: 1,
    app: 'prompt-album',
    exportedAt: new Date().toISOString(),
    categories: [...categories].sort((a, b) => a.order - b.order),
    prompts: portablePrompts,
  };
}

export interface RestoreResult {
  categories: Category[];
  prompts: PromptItem[];
  optimizedImages: number;
  bytesBefore: number;
  bytesAfter: number;
}

export async function restoreFromBackupJson(
  rawText: string,
  mode: RestoreMode,
  existingCategories: Category[],
  existingPrompts: PromptItem[],
  options?: {
    optimizeImages?: boolean;
    preset?: ImageQualityPreset;
  },
): Promise<RestoreResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('فایل انتخاب‌شده یک فایل JSON معتبر نیست.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('ساختار فایل پشتیبان نامعتبر است.');
  }

  const obj = parsed as Partial<BackupPayload>;
  if (!Array.isArray(obj.categories) || !Array.isArray(obj.prompts)) {
    throw new Error('فایل JSON فاقد لیست دسته‌بندی‌ها یا پرامپت‌ها است.');
  }

  const incomingCategories: Category[] = [];
  for (let i = 0; i < obj.categories.length; i++) {
    const raw = obj.categories[i] as Partial<Category>;
    if (!raw || typeof raw.name !== 'string' || !raw.name.trim()) continue;
    incomingCategories.push({
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : generateId('cat'),
      name: raw.name.trim(),
      order: typeof raw.order === 'number' ? raw.order : i,
      createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    });
  }
  incomingCategories.sort((a, b) => a.order - b.order);

  const shouldOptimize = Boolean(options?.optimizeImages);
  const preset: ImageQualityPreset = options?.preset ?? 'balanced';
  let optimizedImages = 0;
  let bytesBefore = 0;
  let bytesAfter = 0;

  const incomingPrompts: PromptItem[] = [];
  for (const raw of obj.prompts as Partial<PromptItem>[]) {
    if (!raw || typeof raw.title !== 'string' || typeof raw.prompt !== 'string') continue;

    const rawImages: Array<{ id?: string; dataUrl: string; aspectRatio?: number }> = [];

    if (Array.isArray(raw.images) && raw.images.length > 0) {
      for (const rawImg of raw.images as Partial<PromptImage>[]) {
        if (!rawImg || typeof rawImg.dataUrl !== 'string' || !rawImg.dataUrl.trim()) continue;
        rawImages.push({
          id: typeof rawImg.id === 'string' && rawImg.id.trim() ? rawImg.id : undefined,
          dataUrl: rawImg.dataUrl,
          aspectRatio: rawImg.aspectRatio,
        });
      }
    }

    if (rawImages.length === 0 && typeof raw.imageDataUrl === 'string' && raw.imageDataUrl.trim()) {
      rawImages.push({
        dataUrl: raw.imageDataUrl,
        aspectRatio: raw.aspectRatio,
      });
    }

    if (rawImages.length === 0) continue;

    const normalizedImages: PromptImage[] = [];
    for (const candidate of rawImages) {
      if (shouldOptimize) {
        try {
          const opt = await optimizeImageDataUrl(candidate.dataUrl, preset);
          bytesBefore += opt.originalBytes;
          bytesAfter += opt.optimizedBytes;
          if (opt.didOptimize) {
            optimizedImages += 1;
          }
          normalizedImages.push({
            id: candidate.id || generateId('img'),
            dataUrl: opt.dataUrl,
            aspectRatio: opt.aspectRatio > 0 ? opt.aspectRatio : candidate.aspectRatio || 1,
          });
          continue;
        } catch {
          // Fall back to original image if optimization fails on an edge-case format
        }
      }

      const imgAspect =
        typeof candidate.aspectRatio === 'number' && candidate.aspectRatio > 0
          ? candidate.aspectRatio
          : await measureImageAspectRatio(candidate.dataUrl);
      normalizedImages.push({
        id: candidate.id || generateId('img'),
        dataUrl: candidate.dataUrl,
        aspectRatio: imgAspect,
      });
    }

    const primary = normalizedImages[0];

    incomingPrompts.push({
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : generateId('prompt'),
      title: raw.title.trim(),
      prompt: raw.prompt.trim(),
      categoryId: typeof raw.categoryId === 'string' ? raw.categoryId : null,
      imageDataUrl: primary.dataUrl,
      aspectRatio: primary.aspectRatio,
      images: normalizedImages,
      createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    });
  }

  let finalCategories: Category[];
  let finalPrompts: PromptItem[];

  if (mode === 'replace') {
    const validCatIds = new Set(incomingCategories.map((c) => c.id));
    finalCategories = incomingCategories.map((c, idx) => ({ ...c, order: idx }));
    finalPrompts = incomingPrompts.map((p) => ({
      ...p,
      categoryId: p.categoryId && validCatIds.has(p.categoryId) ? p.categoryId : null,
    }));
  } else {
    // Merge mode: match categories by name (case-insensitive) or add new
    const mergedCats = [...existingCategories].sort((a, b) => a.order - b.order);
    const catIdMap = new Map<string, string>();

    for (const incCat of incomingCategories) {
      const existingMatch = mergedCats.find(
        (c) => c.name.trim().toLowerCase() === incCat.name.trim().toLowerCase(),
      );
      if (existingMatch) {
        catIdMap.set(incCat.id, existingMatch.id);
      } else {
        const newId = mergedCats.some((c) => c.id === incCat.id)
          ? generateId('cat')
          : incCat.id;
        catIdMap.set(incCat.id, newId);
        mergedCats.push({
          ...incCat,
          id: newId,
          order: mergedCats.length,
        });
      }
    }

    const existingPromptIds = new Set(existingPrompts.map((p) => p.id));
    const mergedPrompts = [...existingPrompts];

    for (const incPrompt of incomingPrompts) {
      const newId = existingPromptIds.has(incPrompt.id)
        ? generateId('prompt')
        : incPrompt.id;
      existingPromptIds.add(newId);
      const mappedCategoryId = incPrompt.categoryId
        ? (catIdMap.get(incPrompt.categoryId) ?? null)
        : null;

      mergedPrompts.push({
        ...incPrompt,
        id: newId,
        categoryId: mappedCategoryId,
      });
    }

    finalCategories = mergedCats.map((c, idx) => ({ ...c, order: idx }));
    finalPrompts = mergedPrompts;
  }

  finalPrompts.sort((a, b) => b.createdAt - a.createdAt);

  const db = await openDB();
  await replaceStoreRecords(db, STORE_CATEGORIES, finalCategories);
  await replaceStoreRecords(db, STORE_PROMPTS, finalPrompts);
  await setMeta(db, 'cleared', finalCategories.length === 0 && finalPrompts.length === 0);
  await setMeta(db, 'initialized', true);
  db.close();

  return {
    categories: finalCategories,
    prompts: finalPrompts,
    optimizedImages,
    bytesBefore,
    bytesAfter,
  };
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  const db = await openDB();
  let storedHash = await getMeta<string>(db, 'adminPasswordHash');
  if (!storedHash) {
    storedHash = await hashPassword(DEFAULT_ADMIN_PASSWORD);
    await setMeta(db, 'adminPasswordHash', storedHash);
    await setMeta(db, 'isDefaultPass', true);
  }
  db.close();
  const candidate = await hashPassword(password);
  return candidate === storedHash;
}

export async function changeAdminPassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const valid = await verifyAdminPassword(currentPassword);
  if (!valid) {
    throw new Error('رمز عبور فعلی اشتباه است.');
  }
  if (newPassword.trim().length < 4) {
    throw new Error('رمز عبور جدید باید حداقل ۴ کاراکتر باشد.');
  }
  const db = await openDB();
  const newHash = await hashPassword(newPassword);
  await setMeta(db, 'adminPasswordHash', newHash);
  await setMeta(db, 'isDefaultPass', false);
  db.close();
}
