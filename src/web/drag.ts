// Ziehen von Spielerkreisen auf einem Spielfeld mit Maus, Finger oder Stift.
import { useRef, useState } from 'react';
import type React from 'react';

export interface DragState { i: number; x: number; y: number }

/**
 * Liefert Handler für die Kreise eines Spielfelds. Ein kurzer Tipp löst onTap aus,
 * ein Ziehen über einige Pixel verschiebt den Kreis und meldet die Zielstelle in Prozent
 * (x quer von links, y Tiefe vom eigenen Tor) an onDrop.
 */
export function useSlotDrag(onDrop: (i: number, x: number, y: number, client: { x: number; y: number }) => void, onTap: (i: number) => void, canDrag: (i: number) => boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const st = useRef<{ i: number; sx: number; sy: number; moved: boolean } | null>(null);
  const toPct = (e: React.PointerEvent): { x: number; y: number } => {
    const r = ref.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((r.bottom - e.clientY) / r.height) * 100;
    return { x: Math.max(4, Math.min(96, x)), y: Math.max(8, Math.min(95, y)) };
  };
  const pct = (cx: number, cy: number): { x: number; y: number } => {
    const r = ref.current!.getBoundingClientRect();
    const x = ((cx - r.left) / r.width) * 100;
    const y = ((r.bottom - cy) / r.height) * 100;
    return { x: Math.max(4, Math.min(96, x)), y: Math.max(8, Math.min(95, y)) };
  };
  /** Finger über Touch-Ereignisse, das funktioniert auch in Safari auf dem iPhone verlässlich. */
  const touchStart = (i: number) => (e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1 || !ref.current) return;
    const t0 = e.touches[0];
    const s = { i, sx: t0.clientX, sy: t0.clientY, moved: false };
    st.current = s;
    let last = { x: s.sx, y: s.sy };
    const cleanup = () => {
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onCancel);
      if (st.current === s) st.current = null;
    };
    const onMove = (ev: TouchEvent) => {
      const t = ev.touches[0];
      if (!t) return;
      last = { x: t.clientX, y: t.clientY };
      const dist = Math.hypot(t.clientX - s.sx, t.clientY - s.sy);
      // nicht ziehbar (Torwart): Wischen scrollt, und es gibt keinen Tipp
      if (!canDrag(i)) { if (dist > 10) cleanup(); return; }
      if (ev.cancelable) ev.preventDefault();
      if (!s.moved && dist > 7) s.moved = true;
      if (s.moved && ref.current) setDrag({ i, ...pct(t.clientX, t.clientY) });
    };
    const onEnd = (ev: TouchEvent) => {
      const t = ev.changedTouches[0];
      const cx = t?.clientX ?? last.x, cy = t?.clientY ?? last.y;
      cleanup();
      if (ev.cancelable) ev.preventDefault();
      if (s.moved && ref.current) { const p = pct(cx, cy); setDrag(null); onDrop(i, p.x, p.y, { x: cx, y: cy }); }
      else { setDrag(null); onTap(i); }
    };
    const onCancel = () => { cleanup(); setDrag(null); };
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd, { passive: false });
    window.addEventListener('touchcancel', onCancel);
  };
  const handlers = (i: number) => ({
    onTouchStart: touchStart(i),
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      st.current = { i, sx: e.clientX, sy: e.clientY, moved: false };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* nicht unterstützt */ }
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch') return;
      const s = st.current;
      if (!s || s.i !== i) return;
      if (!s.moved && Math.hypot(e.clientX - s.sx, e.clientY - s.sy) > 7 && canDrag(i)) s.moved = true;
      if (s.moved) { e.preventDefault(); setDrag({ i, ...toPct(e) }); }
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch') return;
      const s = st.current;
      st.current = null;
      if (!s || s.i !== i) return;
      if (s.moved) { const p = toPct(e); setDrag(null); onDrop(i, p.x, p.y, { x: e.clientX, y: e.clientY }); }
      else onTap(i);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => { if (e.pointerType !== 'touch') { st.current = null; setDrag(null); } },
    // Tastatur: Enter und Leertaste lösen einen Klick ohne Zeiger aus
    onClick: (e: React.MouseEvent) => { if (e.detail === 0) onTap(i); },
  });
  return { ref, drag, handlers };
}

/** Findet einen anderen Kreis in der Nähe der Ablagestelle (für Tauschen statt Verschieben). */
export function nearSlot(xy: [number, number][], i: number, x: number, y: number, r = 7): number | null {
  let best: number | null = null;
  let bd = r;
  xy.forEach(([sx, sy], k) => {
    if (k === i) return;
    const d = Math.hypot(sx - x, (sy - y) * 0.8);
    if (d < bd) { bd = d; best = k; }
  });
  return best;
}
