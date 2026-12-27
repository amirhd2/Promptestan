let lockCount = 0;
let savedScrollY = 0;
let savedStyles: {
  bodyPosition: string;
  bodyTop: string;
  bodyLeft: string;
  bodyRight: string;
  bodyWidth: string;
  bodyOverflow: string;
  htmlOverflow: string;
  bodyOverscrollBehavior: string;
  htmlOverscrollBehavior: string;
} | null = null;

/**
 * Ref-counted scroll lock that prevents background page scrolling across
 * desktop, Android Chrome, and iOS Safari (including rubber-band overscroll).
 */
export function lockBodyScroll(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  if (lockCount === 0) {
    savedScrollY = window.scrollY;
    const bodyStyle = document.body.style;
    const htmlStyle = document.documentElement.style;
    savedStyles = {
      bodyPosition: bodyStyle.position,
      bodyTop: bodyStyle.top,
      bodyLeft: bodyStyle.left,
      bodyRight: bodyStyle.right,
      bodyWidth: bodyStyle.width,
      bodyOverflow: bodyStyle.overflow,
      htmlOverflow: htmlStyle.overflow,
      bodyOverscrollBehavior: bodyStyle.overscrollBehavior,
      htmlOverscrollBehavior: htmlStyle.overscrollBehavior,
    };
    htmlStyle.overflow = 'hidden';
    htmlStyle.overscrollBehavior = 'none';
    bodyStyle.position = 'fixed';
    bodyStyle.top = `-${savedScrollY}px`;
    bodyStyle.left = '0';
    bodyStyle.right = '0';
    bodyStyle.width = '100%';
    bodyStyle.overflow = 'hidden';
    bodyStyle.overscrollBehavior = 'none';
  }

  lockCount += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0 && savedStyles) {
      const bodyStyle = document.body.style;
      const htmlStyle = document.documentElement.style;
      htmlStyle.overflow = savedStyles.htmlOverflow;
      htmlStyle.overscrollBehavior = savedStyles.htmlOverscrollBehavior;
      bodyStyle.position = savedStyles.bodyPosition;
      bodyStyle.top = savedStyles.bodyTop;
      bodyStyle.left = savedStyles.bodyLeft;
      bodyStyle.right = savedStyles.bodyRight;
      bodyStyle.width = savedStyles.bodyWidth;
      bodyStyle.overflow = savedStyles.bodyOverflow;
      bodyStyle.overscrollBehavior = savedStyles.bodyOverscrollBehavior;
      const restoreY = savedScrollY;
      savedStyles = null;
      window.scrollTo({ top: restoreY, behavior: 'instant' });
    }
  };
}
