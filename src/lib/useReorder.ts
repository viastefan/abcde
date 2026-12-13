"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Langes Drücken hebt einen Punkt an, Ziehen sortiert ihn um (Stefan,
 * 13.12.2026). Die Reihenfolge je Gruppe bleibt auf dem Gerät.
 *
 * Nutzung: `bind(group, key)` auf jeden Punkt legen (setzt data-Attribute
 * und Pointer-Handler), `order(group, items, keyOf)` sortiert die Liste.
 * `wasDrag()` sagt im onClick, ob gerade sortiert wurde (dann kein Klick).
 */
const HOLD_MS = 420;

export function useReorder(storageKey: string) {
  const [orders, setOrders] = useState<Record<string, string[]>>({});
  const [dragKey, setDragKey] = useState<string | null>(null);
  const st = useRef<{
    timer: number | null;
    x: number;
    y: number;
    group: string;
    key: string;
    keys: string[];
    dragging: boolean;
    justDragged: boolean;
  }>({ timer: null, x: 0, y: 0, group: "", key: "", keys: [], dragging: false, justDragged: false });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setOrders(JSON.parse(raw));
    } catch { /* Standard */ }
  }, [storageKey]);

  const save = useCallback(
    (next: Record<string, string[]>) => {
      try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* egal */ }
    },
    [storageKey],
  );

  function order<T>(group: string, items: T[], keyOf: (t: T) => string): T[] {
    const o = orders[group];
    if (!o || o.length === 0) return items;
    const idx = (k: string) => {
      const i = o.indexOf(k);
      return i < 0 ? 999 : i;
    };
    return items
      .map((t, i) => ({ t, i }))
      .sort((a, b) => idx(keyOf(a.t)) - idx(keyOf(b.t)) || a.i - b.i)
      .map((x) => x.t);
  }

  // Während des Ziehens darf die Seite nicht scrollen.
  useEffect(() => {
    if (!dragKey) return;
    const stop = (e: TouchEvent) => e.preventDefault();
    document.addEventListener("touchmove", stop, { passive: false });
    return () => document.removeEventListener("touchmove", stop);
  }, [dragKey]);

  const clear = () => {
    if (st.current.timer) window.clearTimeout(st.current.timer);
    st.current.timer = null;
  };

  const end = useCallback(() => {
    clear();
    const s = st.current;
    if (s.dragging) {
      s.justDragged = true;
      window.setTimeout(() => { st.current.justDragged = false; }, 250);
      setOrders((prev) => {
        const next = { ...prev, [s.group]: s.keys };
        save(next);
        return next;
      });
    }
    s.dragging = false;
    setDragKey(null);
  }, [save]);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const s = st.current;
      if (!s.timer && !s.dragging) return;
      if (!s.dragging) {
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) clear();
        return;
      }
      const el = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-ro-key]");
      if (!el || el.dataset.roGroup !== s.group) return;
      const over = el.dataset.roKey!;
      if (over === s.key) return;
      const keys = s.keys.filter((k) => k !== s.key);
      const at = keys.indexOf(over);
      const from = s.keys.indexOf(s.key);
      const to = s.keys.indexOf(over);
      keys.splice(to > from ? at + 1 : at, 0, s.key);
      s.keys = keys;
      setOrders((prev) => ({ ...prev, [s.group]: keys }));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, [end]);

  function bind(group: string, key: string, groupKeys: string[]) {
    return {
      "data-ro-group": group,
      "data-ro-key": key,
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button !== 0) return;
        clear();
        st.current = { ...st.current, x: e.clientX, y: e.clientY, group, key, keys: groupKeys, dragging: false };
        st.current.timer = window.setTimeout(() => {
          st.current.timer = null;
          st.current.dragging = true;
          setDragKey(`${group}:${key}`);
          try { navigator.vibrate?.(8); } catch { /* egal */ }
        }, HOLD_MS);
      },
      onDragStart: (e: React.DragEvent) => e.preventDefault(),
      onContextMenu: (e: React.MouseEvent) => {
        if (st.current.timer || st.current.dragging) e.preventDefault();
      },
    };
  }

  const isDragging = (group: string, key: string) => dragKey === `${group}:${key}`;
  const wasDrag = () => st.current.justDragged || st.current.dragging;

  return { order, bind, isDragging, wasDrag, active: dragKey !== null };
}
