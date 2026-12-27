import '@fontsource/vazirmatn/arabic-400.css';
import '@fontsource/vazirmatn/arabic-500.css';
import '@fontsource/vazirmatn/arabic-600.css';
import '@fontsource/vazirmatn/arabic-700.css';
import '@fontsource/vazirmatn/latin-400.css';
import '@fontsource/vazirmatn/latin-500.css';
import '@fontsource/vazirmatn/latin-600.css';
import '@fontsource/vazirmatn/latin-700.css';
import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register service worker for permanent offline availability
registerSW({
  immediate: true,
});

// Request persistent storage so the browser won't evict IndexedDB data or offline caches after weeks without internet
if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
  void navigator.storage.persist().catch(() => {
    // Ignore permission errors gracefully
  });
}

// Lock browser-level 2-finger pinch-zoom everywhere across the app while keeping:
// 1. Custom JS image zoom inside FullscreenImageViewer (events still reach React handlers)
// 2. Native iOS 3-finger spread/pinch paste/copy/undo gestures inside text inputs
function installPinchZoomLock() {
  if (typeof document === 'undefined') return;

  let hasHadThreeTouches = false;

  const trackTouches = (e: TouchEvent) => {
    if (e.touches.length >= 3) {
      hasHadThreeTouches = true;
    } else if (e.touches.length === 0 || (e.type === 'touchstart' && e.touches.length === 1)) {
      hasHadThreeTouches = false;
    }
  };

  document.addEventListener('touchstart', trackTouches, { passive: true, capture: true });
  document.addEventListener('touchend', trackTouches, { passive: true, capture: true });
  document.addEventListener('touchcancel', trackTouches, { passive: true, capture: true });

  document.addEventListener(
    'touchmove',
    (e: TouchEvent) => {
      if (e.touches.length >= 3) {
        hasHadThreeTouches = true;
        return;
      }
      if (e.touches.length === 2 && !hasHadThreeTouches) {
        e.preventDefault();
      }
    },
    { passive: false, capture: true },
  );

  const preventSafariGesture = (e: Event) => {
    if (hasHadThreeTouches) return;
    e.preventDefault();
  };
  document.addEventListener('gesturestart', preventSafariGesture, { passive: false, capture: true });
  document.addEventListener('gesturechange', preventSafariGesture, { passive: false, capture: true });
  document.addEventListener('gestureend', preventSafariGesture, { passive: false, capture: true });

  document.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    },
    { passive: false, capture: true },
  );
}

installPinchZoomLock();

createRoot(document.getElementById('root')!).render(<App />);
