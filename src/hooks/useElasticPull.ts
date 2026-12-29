import { RefObject, useEffect } from 'react';

const MAX_PULL_PX = 96;
const RESISTANCE_PX = 200;
const SPRING_BACK_MS = 520;
const SPRING_EASING = 'cubic-bezier(0.22, 1.32, 0.36, 1)';
const WHEEL_SETTLE_MS = 130;
const IMPACT_OUT_MS = 140;
const EDGE_TOP_PX = 2;
const EDGE_BOTTOM_PX = 6;

function dampPull(rawDelta: number): number {
  const abs = Math.abs(rawDelta);
  const damped = MAX_PULL_PX * (1 - Math.exp(-abs / RESISTANCE_PX));
  return Math.sign(rawDelta) * damped;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('input, textarea, select, [role="dialog"]'));
}

function getViewportHeight(): number {
  return window.visualViewport?.height ?? window.innerHeight;
}

function getMaxScroll(): number {
  const docHeight = Math.max(
    document.documentElement.scrollHeight,
    document.body.scrollHeight,
  );
  return Math.max(0, docHeight - getViewportHeight());
}

function isBodyScrollLocked(): boolean {
  return document.body.style.position === 'fixed';
}

/**
 * Adds elastic rubber-band pull feedback at the top and bottom scroll boundaries
 * of the page across:
 * 1. Direct touch pull starting at the top/bottom edge
 * 2. Continuous touch drag that reaches and keeps pulling past the edge
 * 3. Touch momentum/inertia flicks colliding with the top/bottom boundary
 * 4. Desktop wheel/trackpad overscroll at the top/bottom edge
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
    let wheelRawDelta = 0;

    let lastScrollY = window.scrollY;
    let lastScrollTime = performance.now();
    let lastScrollVelocity = 0; // px/ms (negative = scrolling up toward top, positive = scrolling down toward bottom)
    let lastBounceAt = 0;
    let impactActive = false;

    let releaseTimer: number | null = null;
    let wheelTimer: number | null = null;
    let impactTimer: number | null = null;

    const clearTimers = () => {
      if (releaseTimer !== null) {
        window.clearTimeout(releaseTimer);
        releaseTimer = null;
      }
      if (wheelTimer !== null) {
        window.clearTimeout(wheelTimer);
        wheelTimer = null;
      }
      if (impactTimer !== null) {
        window.clearTimeout(impactTimer);
        impactTimer = null;
      }
    };

    const applyOffset = (offset: number, transitionCss: string) => {
      const el = targetRef.current;
      if (!el) return;
      currentOffset = offset;
      el.style.transition = transitionCss;
      el.style.transform =
        Math.abs(offset) < 0.2 ? '' : `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    };

    const springBack = () => {
      const el = targetRef.current;
      impactActive = false;
      if (!el || Math.abs(currentOffset) < 0.2) {
        if (el) {
          el.style.transition = '';
          el.style.transform = '';
        }
        currentOffset = 0;
        return;
      }
      applyOffset(0, `transform ${SPRING_BACK_MS}ms ${SPRING_EASING}`);
      if (releaseTimer !== null) window.clearTimeout(releaseTimer);
      releaseTimer = window.setTimeout(() => {
        releaseTimer = null;
        const node = targetRef.current;
        if (node) {
          node.style.transition = '';
          node.style.transform = '';
        }
      }, SPRING_BACK_MS + 40);
    };

    const triggerImpactBounce = (direction: 'top' | 'bottom', absVelocity: number) => {
      const now = performance.now();
      if (activeTouch || isPulling || impactActive || now - lastBounceAt < 380) return;
      if (absVelocity < 0.35) return;

      lastBounceAt = now;
      impactActive = true;
      const magnitude = Math.min(54, Math.max(16, absVelocity * 24));
      const signed = direction === 'top' ? magnitude : -magnitude;

      if (releaseTimer !== null) {
        window.clearTimeout(releaseTimer);
        releaseTimer = null;
      }
      if (impactTimer !== null) {
        window.clearTimeout(impactTimer);
        impactTimer = null;
      }

      applyOffset(signed, `transform ${IMPACT_OUT_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`);
      impactTimer = window.setTimeout(() => {
        impactTimer = null;
        springBack();
      }, IMPACT_OUT_MS);
    };

    const onScroll = () => {
      if (isBodyScrollLocked()) return;
      const now = performance.now();
      const y = window.scrollY;
      const dt = Math.max(8, now - lastScrollTime);
      const dy = y - lastScrollY;

      if (Math.abs(dy) > 0.5) {
        const instantVel = dy / dt;
        // Blend lightly to smooth out single-frame spikes
        lastScrollVelocity = lastScrollVelocity * 0.35 + instantVel * 0.65;
      }

      const maxScroll = getMaxScroll();
      const hitTop = lastScrollY > EDGE_TOP_PX && y <= EDGE_TOP_PX && lastScrollVelocity < -0.35;
      const hitBottom =
        maxScroll > 20 &&
        lastScrollY < maxScroll - EDGE_BOTTOM_PX &&
        y >= maxScroll - EDGE_BOTTOM_PX &&
        lastScrollVelocity > 0.35;

      lastScrollY = y;
      lastScrollTime = now;

      if (!activeTouch && !isPulling) {
        if (hitTop) {
          triggerImpactBounce('top', Math.abs(lastScrollVelocity));
        } else if (hitBottom) {
          triggerImpactBounce('bottom', Math.abs(lastScrollVelocity));
        }
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || isBodyScrollLocked() || isInteractiveTarget(e.target)) {
        activeTouch = false;
        isPulling = false;
        pullDirection = null;
        return;
      }
      clearTimers();
      impactActive = false;
      wheelRawDelta = 0;
      activeTouch = true;
      isPulling = false;
      pullDirection = null;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      pullAnchorY = startY;
      lastScrollY = window.scrollY;
      lastScrollTime = performance.now();
      lastScrollVelocity = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!activeTouch || e.touches.length !== 1 || isBodyScrollLocked()) {
        return;
      }

      const touch = e.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      // Ignore primarily horizontal gestures so carousels & category tabs work untouched
      if (!isPulling && Math.abs(dx) > Math.abs(dy) * 1.1 && Math.abs(dx) > 8) {
        activeTouch = false;
        return;
      }

      const scrollY = window.scrollY;
      const maxScroll = getMaxScroll();
      const atTop = scrollY <= EDGE_TOP_PX;
      const atBottom = scrollY >= maxScroll - EDGE_BOTTOM_PX;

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
          applyOffset(0, 'none');
          return;
        }
        // Only call preventDefault when cancelable; still apply elastic transform even mid-scroll
        if (e.cancelable) {
          e.preventDefault();
        }
        applyOffset(dampPull(raw), 'none');
      } else if (pullDirection === 'bottom') {
        if (raw >= 0) {
          isPulling = false;
          pullDirection = null;
          applyOffset(0, 'none');
          return;
        }
        if (e.cancelable) {
          e.preventDefault();
        }
        applyOffset(dampPull(raw), 'none');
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

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || isBodyScrollLocked() || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        return;
      }
      if (e.target instanceof Element && e.target.closest('[role="dialog"]')) {
        return;
      }

      const scrollY = window.scrollY;
      const maxScroll = getMaxScroll();
      const pullingTop = scrollY <= EDGE_TOP_PX && e.deltaY < 0;
      const pullingBottom = scrollY >= maxScroll - EDGE_BOTTOM_PX && e.deltaY > 0;

      if (!pullingTop && !pullingBottom) {
        if (Math.abs(currentOffset) > 0.5 && !impactActive) {
          wheelRawDelta = 0;
          if (wheelTimer !== null) {
            window.clearTimeout(wheelTimer);
            wheelTimer = null;
          }
          springBack();
        }
        return;
      }

      if (releaseTimer !== null) {
        window.clearTimeout(releaseTimer);
        releaseTimer = null;
      }
      if (impactTimer !== null) {
        window.clearTimeout(impactTimer);
        impactTimer = null;
      }
      impactActive = false;

      wheelRawDelta += -e.deltaY * 0.65;
      wheelRawDelta = Math.max(-520, Math.min(520, wheelRawDelta));
      applyOffset(dampPull(wheelRawDelta), 'none');

      if (wheelTimer !== null) window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        wheelTimer = null;
        wheelRawDelta = 0;
        springBack();
      }, WHEEL_SETTLE_MS);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      clearTimers();
      window.removeEventListener('scroll', onScroll);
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
