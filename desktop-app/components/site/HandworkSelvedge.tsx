"use client";

import { useEffect, useRef, useState, type RefObject } from 'react';
import { cssColor } from '@/lib/cloth';
import { excerpt, rowAt, weaveRows, type Stretch } from '@/lib/selvedge';

type Card = { title: string; reply: string; place: string; top: number };

/** The cloth's own grid, so the edge lines up with the header stitch for stitch. */
const pitchOf: Record<string, number> = { stitch: 8, tide: 5 };
const FOOT = 18, REACH = 7;

/**
 * The page's selvedge: the woven edge a cloth finishes on. It hangs from the
 * header down the right of the conversation and grows as the conversation does,
 * one row of stitches for each stretch of it. What is on screen is lit, what you
 * asked reaches furthest in, and dragging it or clicking it moves the page.
 */
export function HandworkSelvedge({ viewportRef, busy }: { viewportRef: RefObject<HTMLElement | null>; busy: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [card, setCard] = useState<Card | null>(null);
  const [needed, setNeeded] = useState(false);
  const running = useRef(busy);
  running.current = busy;
  const wake = useRef<() => void>(() => {});
  useEffect(() => { wake.current(); }, [busy]);

  useEffect(() => {
    const element = host.current, surface = canvas.current, viewport = viewportRef.current;
    const context = surface?.getContext('2d');
    if (!element || !surface || !viewport || !context) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let stretches: Stretch[] = [], users: { top: number; node: HTMLElement }[] = [];
    let total = 1, head = 0, rows: number[] = [], lit: number[] = [], out: number[] = [];
    let pitch = 6, cols = 8, shift = 0, width = 0, height = 0, scale = 1, per = 1;
    let sea = '', faint = '', pointer: number | null = null, dragging: number | null = null, frame = 0, last = 0, stale = 0;

    const colors = () => {
      const style = getComputedStyle(element);
      const rgb = cssColor(style.getPropertyValue('--thread').trim()).map(part => Math.round(part * 255)).join(' ');
      sea = rgb;
      faint = cssColor(style.color, [0.5, 0.5, 0.5]).map(part => Math.round(part * 255)).join(' ');
    };
    const measure = () => {
      stale = 0;
      const base = viewport.getBoundingClientRect().top - viewport.scrollTop;
      const list = viewport.querySelector('.handwork-transcript');
      const blocks = [...(list?.children ?? [])] as HTMLElement[];
      users = [];
      stretches = blocks.map(node => {
        const box = node.getBoundingClientRect(), from = node.dataset.from;
        // A message's own top padding is the gap before it, not part of it.
        const inner = from === 'user' ? (node.querySelector('[data-slot="chat-message"]') ?? node).getBoundingClientRect() : box;
        if (from === 'user') users.push({ top: box.top - base, node });
        return { top: inner.top - base, bottom: inner.bottom - base, kind: from === 'user' ? 'user' : from === 'assistant' ? 'reply' : 'work' };
      });
      // The page's own room above and below the words is not part of the edge.
      head = stretches[0]?.top ?? 0;
      const foot = stretches.at(-1)?.bottom ?? viewport.scrollHeight;
      stretches = stretches.map(stretch => ({ ...stretch, top: stretch.top - head, bottom: stretch.bottom - head }));
      total = Math.max(foot - head, 1);
      const box = element.getBoundingClientRect();
      const texture = document.documentElement.dataset.backdrop ?? 'weave';
      pitch = pitchOf[texture] ?? 6;
      // Columns sit on the cloth's grid, counted from the panel's left edge.
      const cloth = element.closest('.handwork-workspace')?.querySelector('.handwork-cloth')?.getBoundingClientRect();
      shift = cloth ? ((box.left - cloth.left) % pitch + pitch) % pitch : 0;
      const top = cloth ? ((box.top - cloth.top) % pitch + pitch) % pitch : 0;
      // Beside code there is no cloth above it to hang from.
      hang = element.closest('[data-layout="ide"]') ? 14 : 80;
      scale = Math.min(window.devicePixelRatio || 1, 2);
      width = box.width; height = box.height;
      surface.width = Math.round(width * scale); surface.height = Math.round(height * scale);
      cols = Math.floor((width + shift) / pitch);
      const over = viewport.scrollHeight > viewport.clientHeight + 1 && stretches.length > 1;
      setNeeded(over);
      const room = Math.max(Math.floor((height - hang - FOOT) / pitch), 8);
      const plan = weaveRows(stretches, total, room);
      per = plan.per; rows = plan.rows;
      lit = rows.map((_, row) => lit[row] ?? 0); out = rows.map((_, row) => out[row] ?? 0);
      covered = element.parentElement?.querySelector<HTMLElement>(':scope > [data-slot="chat-thread-footer"]')?.offsetHeight ?? 0;
      offset = Math.ceil((hang + top) / pitch) * pitch - top;
      draw(0);
      ask();
    };
    let offset = 80, hang = 80, covered = 0;
    const later = () => { stale ||= window.setTimeout(measure, 90); };

    const draw = (dt: number) => {
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, width, height);
      const seen = (viewport.scrollTop + hang + 14 - head) / per, until = (viewport.scrollTop + viewport.clientHeight - covered - head) / per;
      const near = pointer === null ? null : (pointer - offset) / pitch;
      const ease = still.matches || !dt ? 1 : 1 - Math.exp(-dt * 16);
      let moving = false;
      for (let row = 0; row < rows.length; row++) {
        const on = row + 0.5 >= seen && row + 0.5 <= until ? 1 : 0;
        const pull = near === null ? 0 : Math.exp(-(((row + 0.5 - near) / 4.2) ** 2));
        lit[row] += (on - lit[row]) * ease; out[row] += (pull - out[row]) * ease;
        if (Math.abs(on - lit[row]) > 0.01 || Math.abs(pull - out[row]) > 0.01) moving = true;
        const length = Math.min(Math.round(rows[row] + out[row] * 3), REACH + 1);
        // The loom: while a reply is written, light runs through the newest rows.
        const fresh = rows.length - row, run = running.current && !still.matches && fresh < 12 ? 0.5 + 0.5 * Math.sin(last / 210 + row * 0.8) : 0;
        const past = row + 0.5 < seen;
        for (let step = 0; step < length; step++) {
          const col = cols - 1 - step;
          const x = (col + 0.5) * pitch - shift, y = offset + (row + 0.5) * pitch;
          const weft = (col + row) % 2 === 0;
          const glow = Math.max(lit[row], out[row] * 0.55);
          const grow = 0.62 + 0.38 * glow;
          const long = pitch * 0.46 * grow * 2, thin = pitch * 0.25 * grow * 2;
          const w = weft ? long : thin, h = weft ? thin : long;
          const tip = step === length - 1 && length > 1 ? 0.62 : 1;
          context.beginPath();
          context.roundRect(x - w / 2, y - h / 2, w, h, thin / 2);
          const rest = past ? `rgb(${sea} / ${0.62 * tip})` : `rgb(${faint} / ${0.4 * tip})`;
          if (glow < 0.99) { context.fillStyle = rest; context.fill(); }
          if (glow > 0.01 || run) { context.fillStyle = `rgb(${sea} / ${Math.max(glow, run * 0.9) * tip})`; context.fill(); }
        }
      }
      return moving;
    };
    const tick = (now: number) => {
      frame = 0;
      const moving = draw(Math.min((now - last) / 1000, 0.05));
      last = now;
      if (moving || running.current && !still.matches && document.visibilityState === 'visible') frame = requestAnimationFrame(tick);
    };
    const ask = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
    wake.current = ask;

    const pageAt = (clientY: number) => (clientY - element.getBoundingClientRect().top - offset) / pitch * per + head;
    const aim = (event: PointerEvent) => {
      pointer = event.clientY - element.getBoundingClientRect().top;
      const turn = rowAt(users.map(user => user.top), pageAt(event.clientY) + 8);
      const user = users[turn];
      if (dragging === null && user && pointer > offset - 12 && pointer < offset + rows.length * pitch + 12) {
        let next = user.node.nextElementSibling as HTMLElement | null;
        while (next && !next.dataset.from) next = next.nextElementSibling as HTMLElement | null;
        const reply = next?.dataset.from === 'assistant' ? next.querySelector('[data-slot="message-content"]')?.textContent : '';
        setCard({ title: excerpt(user.node.querySelector('.handwork-user-text')?.textContent ?? '', 84) || 'Attachment', reply: excerpt(reply ?? '', 110), place: `${turn + 1} of ${users.length}`, top: Math.min(Math.max(pointer, 60), height - 70) });
      } else setCard(null);
      ask();
    };
    const go = (top: number, smooth: boolean) => {
      // The scroller must see this as the reader's own move, so it stops following the live edge.
      viewport.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -1 }));
      const end = Math.max(0, Math.min(top, viewport.scrollHeight - viewport.clientHeight)), far = end - viewport.scrollTop, near = viewport.clientHeight * 0.8;
      // A long way off, it starts from close by: the page arrives rather than blurs past.
      if (smooth && Math.abs(far) > near * 2) viewport.scrollTop = end - Math.sign(far) * near;
      viewport.scrollTo({ top: end, behavior: smooth && !still.matches ? 'smooth' : 'auto' });
    };
    const toTurn = (turn: number) => {
      const user = users[Math.max(0, Math.min(turn, users.length - 1))];
      if (user) go(Math.max(0, user.top - 96), true);
    };
    let pressedAt = 0, moved = false;
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      pressedAt = event.clientY; moved = false;
      const at = pageAt(event.clientY);
      // Held inside the lit part, the page moves with the hand; elsewhere it comes to it.
      dragging = at >= viewport.scrollTop && at <= viewport.scrollTop + viewport.clientHeight ? at - viewport.scrollTop : viewport.clientHeight / 2;
    };
    const onMove = (event: PointerEvent) => {
      if (dragging !== null && (moved || Math.abs(event.clientY - pressedAt) > 3)) { moved = true; go(pageAt(event.clientY) - dragging, false); }
      aim(event);
    };
    const onUp = (event: PointerEvent) => {
      if (dragging === null) return;
      dragging = null;
      if (!moved) toTurn(rowAt(users.map(user => user.top), pageAt(event.clientY) + 8));
      aim(event);
    };
    const onLeave = () => { if (dragging !== null) return; pointer = null; setCard(null); ask(); };
    const onWheel = (event: WheelEvent) => { viewport.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: event.deltaY })); viewport.scrollTop += event.deltaY; };
    const onKey = (event: KeyboardEvent) => {
      const now = rowAt(users.map(user => user.top), viewport.scrollTop + 104);
      const step = event.key === 'ArrowUp' ? now - 1 : event.key === 'ArrowDown' ? now + 1 : event.key === 'Home' ? 0 : event.key === 'End' ? users.length : null;
      if (step === null) return;
      event.preventDefault();
      if (step >= users.length) go(viewport.scrollHeight, true); else toTurn(step);
    };
    const onScroll = () => {
      element.setAttribute('aria-valuenow', String(Math.round(viewport.scrollTop / Math.max(viewport.scrollHeight - viewport.clientHeight, 1) * 100)));
      ask();
    };

    colors();
    measure();
    const resized = new ResizeObserver(later);
    resized.observe(viewport); resized.observe(element);
    if (viewport.firstElementChild) resized.observe(viewport.firstElementChild);
    const grown = new MutationObserver(later);
    grown.observe(viewport, { childList: true, subtree: true, characterData: true });
    const recolored = new MutationObserver(() => requestAnimationFrame(() => { colors(); measure(); }));
    recolored.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent', 'data-backdrop', 'data-dark-palette'] });
    viewport.addEventListener('scroll', onScroll, { passive: true });
    element.addEventListener('pointerdown', onDown); element.addEventListener('pointermove', onMove); element.addEventListener('pointerup', onUp); element.addEventListener('pointercancel', onUp); element.addEventListener('pointerleave', onLeave);
    element.addEventListener('wheel', onWheel, { passive: true }); element.addEventListener('keydown', onKey);
    onScroll();
    return () => {
      cancelAnimationFrame(frame); window.clearTimeout(stale);
      resized.disconnect(); grown.disconnect(); recolored.disconnect();
      viewport.removeEventListener('scroll', onScroll);
      element.removeEventListener('pointerdown', onDown); element.removeEventListener('pointermove', onMove); element.removeEventListener('pointerup', onUp); element.removeEventListener('pointercancel', onUp); element.removeEventListener('pointerleave', onLeave);
      element.removeEventListener('wheel', onWheel); element.removeEventListener('keydown', onKey);
    };
  }, [viewportRef]);

  return <>
    <div ref={host} className="handwork-selvedge" data-needed={needed || undefined} role="scrollbar" aria-label="Chat message navigation" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={100} tabIndex={needed ? 0 : -1}
      // Out of the flow by itself, so it can never take room from the scroller.
      style={{ position: 'absolute' }}>
      <canvas ref={canvas} aria-hidden />
    </div>
    {card && needed && <div className="handwork-selvedge-card" aria-hidden style={{ top: card.top }}>
      <p>{card.title}</p>{card.reply && <span>{card.reply}</span>}<code>{card.place}</code>
    </div>}
  </>;
}
