import { useEffect, useMemo, useRef } from 'react';
import type { CursorsHandle } from '../cursors/component';
import type { CurrentPage } from '../queries';
import type { CursorMove, WhiteboardSyncClient } from '../sync/client';

export interface Cursors {
  /** Where this user points on a page (scene units); sent at most once per interval. */
  publish(pageId: string, x: number, y: number): void;
  /** This user's pointer left the board. */
  leave(): void;
  /** Cursors of others from the socket. */
  onCursors(pageId: string, moves: CursorMove[], full: boolean): void;
}

/** Last call wins, at most one call per `interval` ms, and the last one is never lost. */
function throttleLatest<A extends unknown[]>(fn: (...args: A) => void, interval: number) {
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: A | null = null;
  const run = () => {
    timer = null;
    if (!pending) return;
    const args = pending;
    pending = null;
    last = Date.now();
    fn(...args);
  };
  const throttled = (...args: A) => {
    pending = args;
    if (timer) return;
    timer = setTimeout(run, Math.max(0, last + interval - Date.now()));
  };
  throttled.cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    pending = null;
  };
  return throttled;
}

/**
 * The cursors, both ways, over the whiteboard's socket. The places of others go straight to the
 * layer that draws them: a move renders nothing in React.
 */
export default function useCursors(o: {
  client(): WhiteboardSyncClient | null;
  pages: { shown(): CurrentPage | null };
  layer: { readonly current: CursorsHandle | null };
  intervalMs: number;
}): Cursors {
  const {
    client, pages, layer, intervalMs,
  } = o;
  /** The page others may be seeing this user's cursor on. */
  const onPageRef = useRef<string | null>(null);
  /** The places of others per page: a page is followed a little before it is shown. */
  const placesRef = useRef(new Map<string, Map<string, CursorMove>>());

  const send = useMemo(() => throttleLatest((pageId: string, x: number, y: number) => {
    onPageRef.current = pageId;
    client()?.cursor(pageId, { x, y });
  }, intervalMs), []);
  const leave = () => {
    send.cancel();
    const pageId = onPageRef.current;
    onPageRef.current = null;
    if (pageId) client()?.cursor(pageId, null);
  };

  const shownId = pages.shown()?.pageId;
  useEffect(() => {
    layer.current?.move([...(shownId && placesRef.current.get(shownId)?.values()) || []], true);
    return () => leave();
  }, [shownId]);
  useEffect(() => {
    const onVisibility = () => { if (document.visibilityState !== 'visible') leave(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return {
    publish: send,
    leave,
    onCursors: (pageId, moves, full) => {
      const places = (!full && placesRef.current.get(pageId)) || new Map<string, CursorMove>();
      moves.forEach((move) => {
        if (move.at) places.set(move.userId, move);
        else places.delete(move.userId);
      });
      if (places.size) placesRef.current.set(pageId, places);
      else placesRef.current.delete(pageId);
      if (pageId === pages.shown()?.pageId) layer.current?.move(moves, full);
    },
  };
}
