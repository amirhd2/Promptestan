import { flushSync } from 'react-dom';
import { ThemeMode } from '../types';

interface ViewTransition {
  ready: Promise<void>;
  finished: Promise<void>;
}

type DocumentWithVT = Document & {
  startViewTransition?: (updateCallback: () => void) => ViewTransition;
};

/**
 * Performs a circular wipe reveal expanding from the theme toggle button.
 * Uses the native View Transitions API when available, with a smooth CSS
 * clip-path fallback for older browsers.
 */
export function runThemeWipe(
  nextTheme: ThemeMode,
  originElement: HTMLElement | null,
  applyTheme: (theme: ThemeMode) => void,
) {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    applyTheme(nextTheme);
    return;
  }

  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) {
    document.documentElement.classList.toggle('dark', nextTheme === 'dark');
    applyTheme(nextTheme);
    return;
  }

  const rect = originElement?.getBoundingClientRect();
  const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const y = rect ? rect.top + rect.height / 2 : 28;
  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  const doc = document as DocumentWithVT;

  if (typeof doc.startViewTransition === 'function') {
    document.documentElement.dataset.themeWiping = 'true';
    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        document.documentElement.classList.toggle('dark', nextTheme === 'dark');
        applyTheme(nextTheme);
      });
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${maxRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 500,
            easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        );
      })
      .catch(() => {
        // Ignore aborted rapid toggles
      });

    transition.finished.finally(() => {
      delete document.documentElement.dataset.themeWiping;
    });
    return;
  }

  // Fallback clip-path circular wipe overlay for browsers without View Transitions
  const overlay = document.createElement('div');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.position = 'fixed';
  overlay.style.inset = '0';
  overlay.style.zIndex = '9999';
  overlay.style.pointerEvents = 'none';
  overlay.style.backgroundColor = nextTheme === 'dark' ? '#09090b' : '#fafaf9';
  overlay.style.clipPath = `circle(0px at ${x}px ${y}px)`;
  document.body.appendChild(overlay);

  const expand = overlay.animate(
    [
      { clipPath: `circle(0px at ${x}px ${y}px)`, opacity: 1 },
      { clipPath: `circle(${maxRadius}px at ${x}px ${y}px)`, opacity: 1 },
    ],
    {
      duration: 360,
      easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
      fill: 'forwards',
    },
  );

  expand.onfinish = () => {
    document.documentElement.classList.toggle('dark', nextTheme === 'dark');
    applyTheme(nextTheme);
    const fadeOut = overlay.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 180,
      easing: 'ease-out',
      fill: 'forwards',
    });
    fadeOut.onfinish = () => overlay.remove();
    fadeOut.oncancel = () => overlay.remove();
  };
  expand.oncancel = () => {
    document.documentElement.classList.toggle('dark', nextTheme === 'dark');
    applyTheme(nextTheme);
    overlay.remove();
  };
}
