import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Sending the first message moves the composer from the middle of the opening
 * page to its dock. It travels there instead of jumping: the new place is laid
 * out first, then played from the old one.
 */
export function useComposerGlide(footer: RefObject<HTMLElement | null>, landing: boolean) {
  const last = useRef<{ landing: boolean; box: DOMRect } | undefined>(undefined);
  useLayoutEffect(() => {
    const field = footer.current?.querySelector<HTMLElement>('[data-slot="prompt-bar-field"]');
    if (!field) return;
    const box = field.getBoundingClientRect();
    const from = last.current;
    if (from && from.landing && !landing && box.width && from.box.width && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const dx = from.box.left - box.left, dy = from.box.bottom - box.bottom;
      // A card while it travels; it takes the notch's cut corners when it lands.
      field.setAttribute('data-gliding', '');
      const glide = field.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 640, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      glide.onfinish = glide.oncancel = () => field.removeAttribute('data-gliding');
      // The page's first words wait until the cloth has drawn up off them.
      footer.current?.parentElement?.querySelector('.handwork-message-scroller')?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1 }], { duration: 760, easing: 'ease-out' });
    }
  }, [footer, landing]);
  // Remember where it rests on the opening page, whatever moved it there.
  useLayoutEffect(() => {
    const field = footer.current?.querySelector<HTMLElement>('[data-slot="prompt-bar-field"]');
    if (!field) return;
    const read = () => { last.current = { landing, box: field.getBoundingClientRect() }; };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(field);
    window.addEventListener('resize', read);
    return () => { observer.disconnect(); window.removeEventListener('resize', read); };
  }, [footer, landing]);
}
