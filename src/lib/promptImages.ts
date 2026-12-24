import { ArchiveStorageStats, PromptImage, PromptItem } from '../types';
import { estimateDataUrlBytes, isWebpDataUrl } from './imageUtils';

export function getPromptImages(item: PromptItem): PromptImage[] {
  if (Array.isArray(item.images) && item.images.length > 0) {
    return item.images.filter((img) => img && typeof img.dataUrl === 'string' && img.dataUrl.trim());
  }
  if (item.imageDataUrl && item.imageDataUrl.trim()) {
    return [
      {
        id: `${item.id}-img-0`,
        dataUrl: item.imageDataUrl,
        aspectRatio: item.aspectRatio && item.aspectRatio > 0 ? item.aspectRatio : 1,
      },
    ];
  }
  return [];
}

export function computeArchiveStorageStats(prompts: PromptItem[]): ArchiveStorageStats {
  let imageCount = 0;
  let totalBytes = 0;
  let nonWebpCount = 0;
  let externalUrlCount = 0;

  for (const prompt of prompts) {
    const imgs = getPromptImages(prompt);
    for (const img of imgs) {
      imageCount += 1;
      if (img.dataUrl.startsWith('data:')) {
        totalBytes += estimateDataUrlBytes(img.dataUrl);
        if (!isWebpDataUrl(img.dataUrl)) {
          nonWebpCount += 1;
        }
      } else {
        externalUrlCount += 1;
        nonWebpCount += 1;
      }
    }
  }

  return {
    promptCount: prompts.length,
    imageCount,
    totalBytes,
    nonWebpCount,
    externalUrlCount,
  };
}

/**
 * Finds the child slide closest to the horizontal center of a scroll-snap container.
 * Works identically in both RTL and LTR layouts across Safari, Chrome, and Firefox.
 */
export function detectActiveSlideIndex(container: HTMLElement): number {
  const children = container.children;
  if (children.length <= 1) return 0;

  const containerRect = container.getBoundingClientRect();
  const centerX = containerRect.left + containerRect.width / 2;
  let closestIdx = 0;
  let minDist = Infinity;

  for (let i = 0; i < children.length; i++) {
    const rect = children[i].getBoundingClientRect();
    const childCenter = rect.left + rect.width / 2;
    const dist = Math.abs(childCenter - centerX);
    if (dist < minDist) {
      minDist = dist;
      closestIdx = i;
    }
  }

  return closestIdx;
}

/**
 * Scrolls only the horizontal carousel container to center the requested slide index
 * without triggering vertical page scrolling.
 */
export function scrollCarouselToIndex(
  container: HTMLElement,
  index: number,
  behavior: ScrollBehavior = 'smooth',
): void {
  const child = container.children[index] as HTMLElement | undefined;
  if (!child) return;

  const containerRect = container.getBoundingClientRect();
  const childRect = child.getBoundingClientRect();
  const deltaX = childRect.left + childRect.width / 2 - (containerRect.left + containerRect.width / 2);

  container.scrollTo({
    left: container.scrollLeft + deltaX,
    behavior,
  });
}
