import { RefObject, useEffect } from 'react';

const MAX_PULL_PX = 92;
const RESISTANCE_PX = 210;
const SPRING_BACK_MS = 520;
const SPRING_EASING = 'cubic-bezier(0.22, 1.32, 0.36, 1)';
const WHEEL_SETTLE_MS = 140;

function dampPull(rawDelta: number): number {
  const abs = Math.abs(rawDelta);
  const damped = MAX_PULL_PX * (1 - Math.exp(-abs / RESISTANCE_PX));
  return Math.sign(rawDelta) * damped;
}

function isInteractiveScrollContainer(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('input, textarea, select, [role="dialog"]'));
}

function getMaxScroll(): number {
  return Math.max(
    0,
    Math.max(
      document.documentElement.scrollHeight,
      document.body.scrollHeight,
    ) - window.innerHeight,
  );
}

function isBodyScrollLocked(): boolean {
  return document.body.style.position === 'fixed';
}

/**
 * Adds elastic rubber-band pull feedback at the top and bottom scroll boundaries
 * of the page while keeping sticky headers and fixed floating buttons stationary.
 */
export function useElasticPull(targetRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let activeTouch = false;
    let isPulling = false;
    let pullDirection: 'top' | 'bottom' | null = null;
    let startX = 0;
    let startY = 0;
    let pullAnchorY = 0;
    let currentOffset = 0;
    let releaseTimer: number | null = null;
    let wheelTimer: number | null = null;
    let wheelRawDelta = 0;

    const clearReleaseTimer = () => {
      if (releaseTimer !== null) {
        window.clearTimeout(releaseTimer);
        releaseTimer = null;
      }
    };

    const clearWheelTimer = () => {
      if (wheelTimer !== null) {
        window.clearTimeout(wheelTimer);
        wheelTimer = null;
      }
    };

    const applyOffset = (offset: number, withTransition: boolean) => {
      const el = targetRef.current;
      if (!el) return;
      currentOffset = offset;
      el.style.transition = withTransition
        ? `transform ${SPRING_BACK_MS}ms ${SPRING_EASING}`
        : 'none';
      el.style.transform =
        Math.abs(offset) < 0.2 ? '' : `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    };

    const springBack = () => {
      const el = targetRef.current;
      if (!el || Math.abs(currentOffset) < 0.2) {
        if (el) {
          el.style.transition = '';
          el.style.transform = '';
        }
        currentOffset = 0;
        return;
      }
      applyOffset(0, true);
      clearReleaseTimer();
      releaseTimer = window.setTimeout(() => {
        releaseTimer = null;
        const node = targetRef.current;
        if (node) {
          node.style.transition = '';
          node.style.transform = '';
        }
      }, SPRING_BACK_MS + 40);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || isBodyScrollLocked() || isInteractiveScrollContainer(e.target)) {
        activeTouch = false;
        isPulling = false;
        pullDirection = null;
        return;
      }
      clearReleaseTimer();
      clearWheelTimer();
      wheelRawDelta = 0;
      activeTouch = true;
      isPulling = false;
      pullDirection = null;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      pullAnchorY = startY;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!activeTouch || e.touches.length !== 1 || isBodyScrollLocked()) {
        return;
      }

      const touch = e.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      // Ignore primarily horizontal gestures so carousels & rails work untouched
      if (!isPulling && Math.abs(dx) > Math.abs(dy) * 1.1 && Math.abs(dx) > 8) {
        activeTouch = false;
        return;
      }

      const scrollY = window.scrollY;
      const maxScroll = getMaxScroll();
      const atTop = scrollY <= 1;
      const atBottom = scrollY >= maxScroll - 2;

      if (!isPulling) {
        if (atTop && dy > 2) {
          isPulling = true;
          pullDirection = 'top';
          pullAnchorY = touch.clientY;
        } else if (atBottom && dy < -2) {
          isPulling = true;
          pullDirection = 'bottom';
          pullAnchorY = touch.clientY;
        } else {
          return;
        }
      }

      const raw = touch.clientY - pullAnchorY;

      if (pullDirection === 'top') {
        if (raw <= 0) {
          isPulling = false;
          pullDirection = null;
          applyOffset(0, false);
          return;
        }
        e.preventDefault();
        applyOffset(dampPull(raw), false);
      } else if (pullDirection === 'bottom') {
        if (raw >= 0) {
          isPulling = false;
          pullDirection = null;
          applyOffset(0, false);
          return;
        }
        e.preventDefault();
        applyOffset(dampPull(raw), false);
      }
    };

    const onTouchEnd = () => {
      if (!activeTouch && !isPulling) return;
      activeTouch = false;
      if (isPulling) {
        isPulling = false;
        pullDirection = null;
        springBack();
      }
    };

    // Subtle elastic edge nudge on desktop wheel / trackpad overscroll
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || isBodyScrollLocked() || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        return;
      }
      if (e.target instanceof Element && e.target.closest('[role="dialog"]')) {
        return;
      }

      const scrollY = window.scrollY;
      const maxScroll = getMaxScroll();
      const pullingTop = scrollY <= 1 && e.deltaY < 0;
      const pullingBottom = scrollY >= maxScroll - 2 && e.deltaY > 0;

      if (!pullingTop && !pullingBottom) {
        if (Math.abs(currentOffset) > 0.5) {
          wheelRawDelta = 0;
          clearWheelTimer();
          springBack();
        }
        return;
      }

      clearReleaseTimer();
      // Natural direction: scrolling up at top pulls content down (+), scrolling down at bottom pulls up (-)
      wheelRawDelta += -e.deltaY * 0.55;
      wheelRawDelta = Math.max(-500, Math.min(500, wheelRawDelta));
      applyOffset(dampPull(wheelRawDelta), false);

      clearWheelTimer();
      wheelTimer = window.setTimeout(() => {
        wheelTimer = null;
        wheelRawDelta = 0;
        springBack();
      }, WHEEL_SETTLE_MS);
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      clearReleaseTimer();
      clearWheelTimer();
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('wheel', onWheel);
      const node = targetRef.current;
      if (node) {
        node.style.transition = '';
        node.style.transform = '';
      }
    };
  }, [targetRef]);
}
