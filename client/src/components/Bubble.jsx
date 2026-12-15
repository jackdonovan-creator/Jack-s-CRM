import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * A pop-up anchored to the element that opened it: below it when there's room,
 * above it otherwise, kept inside the window. Closes on Escape, an outside
 * click, or a scroll/resize (so it never drifts away from its anchor).
 */
export default function Bubble({ anchor, onClose, width = 360, children, label }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    if (!anchor || !ref.current) return;
    const r = anchor.getBoundingClientRect();
    const h = ref.current.offsetHeight;
    const vw = window.innerWidth, vh = window.innerHeight, gap = 8;
    const w = Math.min(width, vw - 16);
    const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, vw - w - 8));
    const below = vh - r.bottom - gap;
    const top = below >= h || below >= r.top ? r.bottom + gap : Math.max(8, r.top - gap - h);
    const arrow = Math.max(16, Math.min(r.left + r.width / 2 - left, w - 16));
    setPos({ left, top, w, up: top < r.top, arrow });
  }, [anchor, width, children]);

  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onClose();
    const onDown = e => {
      if (ref.current?.contains(e.target) || anchor?.contains(e.target)) return;
      onClose();
    };
    const onMove = e => { if (!ref.current?.contains(e.target)) onClose(); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('resize', onClose);
    window.addEventListener('scroll', onMove, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div ref={ref} role="dialog" aria-label={label}
      className="fixed z-50 bg-white rounded-xl border border-gray-200 shadow-xl"
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? 0, width: pos?.w ?? width, visibility: pos ? 'visible' : 'hidden' }}>
      {pos && (
        <span className={`absolute w-3 h-3 bg-white border-gray-200 rotate-45 ${pos.up ? '-bottom-1.5 border-r border-b' : '-top-1.5 border-l border-t'}`}
          style={{ left: pos.arrow - 6 }} />
      )}
      <div className="relative max-h-[70vh] overflow-y-auto rounded-xl">{children}</div>
    </div>,
    document.body
  );
}
