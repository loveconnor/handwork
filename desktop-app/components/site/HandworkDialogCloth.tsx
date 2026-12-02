"use client";
import { useEffect, useRef } from 'react';
import { ClothView, textures, type Texture } from '@/lib/cloth';
import { weaveOf } from '@/lib/weave';

const REST = { edge: 60, fray: 15, fold: 6, busy: 0 };
/** Coming apart: what a hand on the destructive button does to it. The title stays on whole cloth. */
const UNDONE = { edge: 68, fray: 19, fold: 8, busy: 1 };

/**
 * A dialog is cut from the same cloth as the window. Typing in it beats the
 * loom; reaching for a destructive button starts to pull it apart.
 */
export function HandworkDialogCloth({ fit = false }: {
  /** The whole header is cloth, rather than just its title. */
  fit?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = host.current, canvas = element?.querySelector('canvas'), popup = element?.closest('[data-slot="dialog-popup"]');
    if (!element || !canvas || !popup) return;
    const set = document.documentElement.dataset.backdrop ?? 'weave';
    if (!(textures as readonly string[]).includes(set)) return;
    const style = getComputedStyle(element);
    let view: ClothView;
    try {
      view = new ClothView(canvas, { texture: set as Texture, sea: style.getPropertyValue('--sea').trim(), deep: style.getPropertyValue('--sea-deep').trim(), pose: { ...REST, edge: 12, fray: 10 }, weave: weaveOf(''), interactive: true, seed: 5, onLost: () => element.removeAttribute('data-live') });
    } catch { return; }
    element.setAttribute('data-live', '');
    const header = element.parentElement;
    const rest = () => fit && header ? { ...REST, edge: header.offsetHeight + 4, fray: 14 } : REST;
    const sized = new ResizeObserver(() => { if (fit && header) { element.style.height = `${header.offsetHeight + 48}px`; view.set(rest()); } });
    if (header) sized.observe(header);
    view.set(rest());
    const onInput = (event: Event) => {
      const field = event.target as HTMLElement, box = field.getBoundingClientRect(), base = canvas.getBoundingClientRect();
      const length = (field as HTMLInputElement).value?.length ?? 0;
      view.beat(Math.min(box.left - base.left + 18 + length * 8.2, base.width - 30), rest().edge, 0.8);
    };
    const danger = (event: Event) => {
      const target = event.target as Element;
      const on = event.type !== 'pointerleave' && event.type !== 'focusout' && !!target.closest?.('[data-slot="dialog-footer"] [data-dangerous]');
      view.set(on ? UNDONE : rest());
    };
    popup.addEventListener('input', onInput);
    for (const type of ['pointerover', 'pointerleave', 'focusin', 'focusout']) popup.addEventListener(type, danger);
    return () => {
      popup.removeEventListener('input', onInput);
      for (const type of ['pointerover', 'pointerleave', 'focusin', 'focusout']) popup.removeEventListener(type, danger);
      sized.disconnect();
      view.destroy();
    };
  }, [fit]);
  return <div ref={host} className="handwork-dialog-cloth" aria-hidden><canvas /></div>;
}
