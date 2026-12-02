"use client";
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { weaveOf } from '@/lib/weave';
import { ClothView, clothReach, textures, type ClothPose, type Texture } from '@/lib/cloth';

const watched = ['data-theme', 'data-accent', 'data-backdrop', 'data-backdrop-strength'];
const root = () => document.documentElement;
const currentTexture = (): Texture | null => { const value = root().dataset.backdrop ?? 'weave'; return (textures as readonly string[]).includes(value) ? value as Texture : null; };
const colors = (element: Element) => { const style = getComputedStyle(element); return { sea: style.getPropertyValue('--sea').trim(), deep: style.getPropertyValue('--sea-deep').trim() }; };

let ruler: CanvasRenderingContext2D | null | undefined;
/** How far across a field its caret is, 0 to 1: close enough for light to leave from. */
function caretAcross(input: HTMLTextAreaElement) {
  ruler ??= document.createElement('canvas').getContext('2d');
  const style = getComputedStyle(input), width = input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  if (!ruler || width <= 0) return 0.5;
  ruler.font = style.font;
  const line = input.value.slice(Math.max(0, input.selectionStart - 400), input.selectionStart).split('\n').pop() ?? '';
  return Math.min(Math.max((ruler.measureText(line).width % width) / width, 0.01), 0.99);
}

/** The cloth over a working page: the header, and an edge that frays just below it. */
const HEADER_POSE: Omit<ClothPose, 'busy'> = { edge: 84, fray: 20, fold: 8 };
/** Room under the edge for the last loose stitches. */
const HEADER_HEIGHT = 168;

/**
 * The panel's cloth. On a new chat it fills the page; once there is work on the
 * page it draws up into the header. `busy` runs the loom. Without WebGL, the
 * plain gradient behind it stays.
 */
export function HandworkCloth({ open = false, busy = false, project = '', written = 0, attached = 0, header = HEADER_POSE, headerHeight = HEADER_HEIGHT }: {
  /** The page is empty, so the cloth covers it. */
  open?: boolean; busy?: boolean;
  /** The folder the page works in. Each has a weave of its own. */
  project?: string;
  /** How much has been written, and how many files go with it: the cloth grows with them. */
  written?: number; attached?: number;
  header?: Omit<ClothPose, 'busy'>; headerHeight?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<ClothView | null>(null);
  const state = useRef({ open, busy, project, written, attached });
  state.current = { open, busy, project, written, attached };
  const [texture, setTexture] = useState<Texture | null>(null);
  const [failed, setFailed] = useState(0);
  // The canvas stays tall until the cloth has finished drawing up.
  const [tall, setTall] = useState(open);

  useEffect(() => {
    const read = () => setTexture(currentTexture());
    read();
    const observer = new MutationObserver(read);
    observer.observe(root(), { attributes: true, attributeFilter: watched });
    return () => observer.disconnect();
  }, []);

  const pose = useRef<() => ClothPose>(() => ({ ...header, busy: 0 }));
  pose.current = () => {
    const height = host.current?.clientHeight ?? 800;
    const strength = root().dataset.backdropStrength as keyof typeof clothReach;
    if (state.current.open) {
      // It comes apart in the room under the page, never behind its words.
      const top = host.current?.getBoundingClientRect().top ?? 0;
      const foot = host.current?.parentElement?.querySelector('.is-landing > [data-slot="chat-thread-footer"]')?.getBoundingClientRect().bottom;
      const bottom = foot ? Math.min(foot - top, height - 24) : height * 0.5;
      const room = height - bottom;
      const reach = clothReach[strength] ?? clothReach.balanced;
      // Writing weaves more of it: the edge comes down and the loose threads are taken in.
      const woven = 1 - Math.exp(-(state.current.written + state.current.attached * 120) / 190);
      return {
        edge: bottom + room * (reach + (1.02 - reach) * 0.72 * woven),
        fray: Math.min(78, room * reach * 0.25) * (1 - 0.3 * woven), fold: Math.min(44, room * reach * 0.15) * (1 - 0.2 * woven),
        busy: state.current.busy ? 1 : 0,
      };
    }
    return { ...header, busy: state.current.busy ? 1 : 0 };
  };
  /** A point on the page, as the canvas counts it. */
  const spot = (selector: string, across = 0.5, down = 0.5) => {
    const box = host.current?.parentElement?.querySelector(selector)?.getBoundingClientRect(), base = host.current?.getBoundingClientRect();
    return box && base ? { x: box.left - base.left + box.width * across, y: box.top - base.top + box.height * down, width: box.width } : undefined;
  };

  useEffect(() => {
    if (!texture || !canvas.current || !host.current || failed > 3) return; // After a few tries, the gradient stays.
    const element = host.current;
    let retry: number | undefined;
    try {
      view.current = new ClothView(canvas.current, { texture, ...colors(element), pose: pose.current(), weave: weaveOf(state.current.project), interactive: true, seed: 11, onLost: () => { retry = window.setTimeout(() => setFailed(value => value + 1), 1500); element.removeAttribute('data-live'); } });
      element.setAttribute('data-live', '');
    } catch { element.removeAttribute('data-live'); setFailed(value => value + 1); return; }
    const recolor = new MutationObserver(() => requestAnimationFrame(() => { const { sea, deep } = colors(element); view.current?.recolor(texture, sea, deep); view.current?.set(pose.current()); }));
    recolor.observe(root(), { attributes: true, attributeFilter: watched });
    const resized = new ResizeObserver(() => view.current?.set(pose.current(), true));
    resized.observe(element);
    const foot = element.parentElement?.querySelector('[data-slot="chat-thread-footer"]');
    const grown = new ResizeObserver(() => view.current?.set(pose.current()));
    if (foot) grown.observe(foot);
    return () => { window.clearTimeout(retry); recolor.disconnect(); resized.disconnect(); grown.disconnect(); view.current?.destroy(); view.current = null; element.removeAttribute('data-live'); };
  }, [texture, failed]);

  // The header's controls are worked into the cloth rather than laid on it: the
  // open tab, whatever is pressed, and what the pointer is over.
  useEffect(() => {
    const header = host.current?.parentElement?.querySelector<HTMLElement>(':scope > .handwork-header');
    if (!header) return;
    let hovered: Element | null = null, frame = 0, watchedTab: Element | null = null;
    const controls = '.handwork-tab, .handwork-editor-tab, .handwork-header-segments > *, #handwork-ide-trigger';
    const place = (element: Element | null | undefined) => {
      const base = host.current?.getBoundingClientRect();
      if (!element || !base) return null;
      const box = element.getBoundingClientRect(), strip = element.closest('[role="tablist"]')?.getBoundingClientRect();
      // The first one runs into the panel's own edge.
      const start = Math.max(box.left, strip?.left ?? box.left), left = start - base.left < 16 ? base.left - 24 : start, right = Math.min(box.right, strip?.right ?? box.right);
      return right - left < 12 ? null : { x: (left + right) / 2 - base.left, half: (right - left) / 2 - 4, y: box.top - base.top + box.height / 2 };
    };
    const read = () => {
      frame = 0;
      const active = header.querySelector('.handwork-tab[data-tab-active], .handwork-editor-tab[data-active]');
      const pressed = header.querySelector('.handwork-header-segments > :is([aria-pressed="true"], [aria-expanded="true"])');
      const code = header.querySelector('#handwork-ide-trigger[aria-pressed="true"]');
      if (active !== watchedTab) { if (watchedTab) sized.unobserve(watchedTab); if (active) sized.observe(active); watchedTab = active; }
      [active, pressed, code].forEach((element, slot) => view.current?.work(slot, place(element)));
      const over = hovered?.isConnected && ![active, pressed, code].includes(hovered) ? hovered : null;
      view.current?.work(3, place(over), 0.5);
    };
    const soon = () => { frame ||= requestAnimationFrame(read); };
    const sized = new ResizeObserver(soon);
    sized.observe(header);
    const changed = new MutationObserver(soon);
    changed.observe(header, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-tab-active', 'data-active', 'aria-pressed', 'aria-expanded'] });
    const onOver = (event: PointerEvent) => { const next = (event.target as Element).closest(controls); if (next !== hovered) { hovered = next; soon(); } };
    const onLeave = () => { hovered = null; soon(); };
    header.addEventListener('scroll', soon, { capture: true, passive: true });
    header.addEventListener('pointerover', onOver);
    header.addEventListener('pointerleave', onLeave);
    soon();
    return () => { cancelAnimationFrame(frame); sized.disconnect(); changed.disconnect(); header.removeEventListener('scroll', soon, { capture: true }); header.removeEventListener('pointerover', onOver); header.removeEventListener('pointerleave', onLeave); };
  }, [texture, failed]);

  // Sending takes the cloth up from where the message was written.
  const opened = useRef(open);
  const place = useRef<{ x: number; width: number } | undefined>(undefined);
  useLayoutEffect(() => {
    if (opened.current && !open && place.current) view.current?.drawFrom(place.current.x, place.current.width);
    opened.current = open;
  }, [open]);

  useLayoutEffect(() => {
    if (open) { setTall(true); return; }
    const timer = window.setInterval(() => { if (!view.current || view.current.settled) { setTall(false); window.clearInterval(timer); } }, 120);
    return () => window.clearInterval(timer);
  }, [open]);
  useEffect(() => { view.current?.set(pose.current()); }, [open, busy, tall, header, attached]);
  useEffect(() => {
    const from = spot('.handwork-place-tab') ?? { x: host.current?.clientWidth ? host.current.clientWidth / 2 : 0, y: 0 };
    view.current?.turnTo(weaveOf(project), from.x, from.y);
  }, [project]);
  // Every keystroke is a beat, sent from the caret.
  const wrote = useRef(written);
  useEffect(() => {
    const change = written - wrote.current;
    wrote.current = written;
    if (!open) return;
    const field = spot('[data-slot="prompt-bar-field"]');
    if (field) place.current = { x: field.x, width: field.width * 0.3 };
    view.current?.set(pose.current());
    const input = host.current?.parentElement?.querySelector<HTMLTextAreaElement>('[data-slot="prompt-bar-input"]');
    if (!change || !input || document.activeElement !== input) return;
    const caret = caretAcross(input), at = spot('[data-slot="prompt-bar-input"]', caret, 0.5);
    if (at) view.current?.beat(at.x, at.y, Math.min(change < 0 ? 0.35 : 0.75 + change / 60, 1.2));
  }, [written, open]);
  const had = useRef(attached);
  useEffect(() => {
    const more = attached > had.current;
    had.current = attached;
    const at = more && open ? spot('[data-slot="prompt-bar-field"]', 0.1, 0.5) : undefined;
    if (at) view.current?.beat(at.x, at.y, 1.1);
  }, [attached, open]);

  return <div ref={host} className="handwork-cloth" data-open={open || undefined} data-flat={!texture || undefined} aria-hidden>
    {texture && failed <= 3 && <canvas key={`${texture}-${failed}`} ref={canvas} style={{ height: tall || open ? '100%' : headerHeight }} />}
  </div>;
}
