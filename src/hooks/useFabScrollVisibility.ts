import { useEffect, useRef, useState } from 'react';

/**
 * Controls Floating Action Button visibility based on vertical scroll direction:
 * - Always visible at the very top of the page (scrollY <= 8)
 * - Hides immediately when scrolling up (scrollY decreasing)
 * - Reappears immediately when scrolling down even by a small amount (scrollY increasing >= 2px)
 * Ignores mobile rubber-band overscroll bounce at the top and bottom edges.
 */
export function useFabScrollVisibility(): boolean {
  const [visible, setVisible] = useState(true);
  const lastScrollYRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const getClampedScrollY = () => {
      const rawY = window.scrollY ?? window.pageYOffset ?? document.documentElement.scrollTop ?? 0;
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      return Math.max(0, Math.min(rawY, maxY));
    };

    lastScrollYRef.current = getClampedScrollY();

    const update = () => {
      rafRef.current = null;
      const currentY = getClampedScrollY();
      const delta = currentY - lastScrollYRef.current;

      if (currentY <= 8) {
        setVisible(true);
        lastScrollYRef.current = currentY;
        return;
      }

      if (delta >= 2) {
        // Scrolling down even slightly -> show FAB
        setVisible(true);
        lastScrollYRef.current = currentY;
      } else if (delta <= -3) {
        // Scrolling up -> hide FAB
        setVisible(false);
        lastScrollYRef.current = currentY;
      }
    };

    const handleScroll = () => {
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(update);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  return visible;
}
