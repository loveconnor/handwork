"use client";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { Check } from 'honestui/icons';
import type { AccentColor, Backdrop, BackdropStrength, DarkPalette, DesktopPreferences, LightPalette } from '@/lib/desktop-api';
import { ClothView, type Texture } from '@/lib/cloth';

type Theme = DesktopPreferences['theme'];
type Keys = 'theme' | 'accent' | 'lightPalette' | 'darkPalette' | 'backdrop' | 'backdropStrength';
type Patch = Partial<Pick<DesktopPreferences, Keys>>;
type Swatch = { chrome: string; panel: string; line: string; text: string; muted: string };

/* Preview colors mirror the palette tokens in surface.css. */
const lightPalettes: { id: LightPalette; label: string; note: string; swatch: Swatch }[] = [
  { id: 'sand', label: 'Sand', note: 'Warm', swatch: { chrome: '#f6f5f2', panel: '#ffffff', line: '#e8e6e1', text: '#21201c', muted: '#d9d6d0' } },
  { id: 'paper', label: 'Paper', note: 'Neutral', swatch: { chrome: '#f4f4f5', panel: '#ffffff', line: '#e7e7e9', text: '#1d1d1f', muted: '#d6d6d9' } },
  { id: 'mist', label: 'Mist', note: 'Cool', swatch: { chrome: '#f2f4f7', panel: '#ffffff', line: '#e2e6ec', text: '#1a1f27', muted: '#d1d8e0' } },
];
const darkPalettes: { id: DarkPalette; label: string; note: string; swatch: Swatch }[] = [
  { id: 'graphite', label: 'Graphite', note: 'Neutral', swatch: { chrome: '#0f0f10', panel: '#171718', line: '#262628', text: '#ededef', muted: '#39393c' } },
  { id: 'slate', label: 'Slate', note: 'Cool', swatch: { chrome: '#0d1014', panel: '#14181e', line: '#232930', text: '#e9edf2', muted: '#363e49' } },
  { id: 'black', label: 'Black', note: 'True black', swatch: { chrome: '#000000', panel: '#0a0a0a', line: '#1c1c1c', text: '#eeeeee', muted: '#2f2f2f' } },
];
/* The colours of the cloth itself; these mirror --sea in loom.css. */
const accents: { id: AccentColor; label: string; light: string; dark: string }[] = [
  { id: 'blue', label: 'Blue', light: '#2563ff', dark: '#2563ff' },
  { id: 'violet', label: 'Violet', light: '#6d3bf5', dark: '#6d3bf5' },
  { id: 'green', label: 'Green', light: '#0a7f55', dark: '#0a7f55' },
  { id: 'amber', label: 'Amber', light: '#ff7a1a', dark: '#ff7a1a' },
  { id: 'rose', label: 'Rose', light: '#e11d56', dark: '#e11d56' },
  { id: 'ink', label: 'Ink', light: '#1b1b1d', dark: '#2b2b2e' },
];

const backdrops: { id: Backdrop; label: string; note: string }[] = [
  { id: 'weave', label: 'Weave', note: 'Threads' },
  { id: 'stitch', label: 'Stitch', note: 'Cross-stitch' },
  { id: 'tide', label: 'Tide', note: 'Dots' },
  { id: 'none', label: 'Plain', note: 'No texture' },
];
const strengths: { id: BackdropStrength; label: string }[] = [{ id: 'subtle', label: 'Shallow' }, { id: 'balanced', label: 'Mid' }, { id: 'vivid', label: 'Deep' }];

/** A live piece of the cloth, in the colour the app is wearing. */
function ClothSwatch({ id, sea, reach }: { id: Texture; sea: string; reach: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<ClothView | null>(null);
  const [failed, setFailed] = useState(false);
  const pose = () => ({ edge: (canvas.current?.clientHeight ?? 100) * reach, fray: 16, fold: 7, busy: 0 });
  useEffect(() => {
    if (!canvas.current) return;
    try { view.current = new ClothView(canvas.current, { texture: id, sea, deep: sea, pose: pose(), interactive: true, seed: 20 + id.length * 7, onLost: () => setFailed(true) }); }
    catch { setFailed(true); return; }
    return () => { view.current?.destroy(); view.current = null; };
    // The colour and the reach follow below without a new context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => { view.current?.recolor(id, sea, sea); }, [id, sea]);
  useEffect(() => { view.current?.set(pose()); }, [reach]);
  return failed ? <span className="handwork-texture-plain" style={{ background: sea, height: `${reach * 100}%` }} /> : <canvas ref={canvas} className="handwork-texture-canvas" aria-hidden />;
}
const swatchReach: Record<BackdropStrength, number> = { subtle: 0.46, balanced: 0.6, vivid: 0.78 };

/** A tiny window: paper, a sidebar with its current row, and the coloured panel
 *  with a page and the ink composer. */
function Preview({ swatch, accent }: { swatch: Swatch; accent: string }) {
  const style = { '--p-chrome': swatch.chrome, '--p-panel': swatch.panel, '--p-line': swatch.line, '--p-text': swatch.text, '--p-muted': swatch.muted, '--p-accent': accent } as CSSProperties;
  return <span className="handwork-appearance-preview" style={style} aria-hidden>
    <span className="handwork-appearance-preview-side"><i /><i className="is-current" /><i /><i /></span>
    <span className="handwork-appearance-preview-card">
      <span className="handwork-appearance-preview-sea" />
      <i className="is-line is-title" /><i className="is-line" /><i className="is-line is-short" />
      <span className="handwork-appearance-preview-field"><b /></span>
    </span>
  </span>;
}

/** Arrow keys move the choice within a group, as in a native radio group. */
function radioKeys<T extends string>(event: KeyboardEvent, ids: readonly T[], current: T, choose: (id: T) => void) {
  const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
  if (!step) return;
  event.preventDefault();
  const next = ids[(ids.indexOf(current) + step + ids.length) % ids.length];
  choose(next);
  const group = event.currentTarget.closest('[role="radiogroup"]');
  window.requestAnimationFrame(() => group?.querySelector<HTMLElement>(`[data-value="${next}"]`)?.focus());
}

/** Every answer to a short question, on show at once. */
export function Segments({ value, items, disabled, onChange, ...label }: { value: string; items: readonly { value: string; label: string }[]; disabled?: boolean; onChange: (value: string) => void; 'aria-label'?: string; 'aria-labelledby'?: string }) {
  const current = items.some(item => item.value === value) ? value : items[0].value;
  return <div className="handwork-segmented" role="radiogroup" {...label}>
    {items.map(item => <button key={item.value} type="button" role="radio" data-value={item.value} aria-checked={value === item.value} tabIndex={current === item.value ? 0 : -1} disabled={disabled}
      onClick={() => { if (value !== item.value) onChange(item.value); }} onKeyDown={event => radioKeys(event, items.map(entry => entry.value), current, onChange)}>{item.label}</button>)}
  </div>;
}

function Group({ title, detail, children }: { title: string; detail?: ReactNode; children: ReactNode }) {
  return <div className="handwork-appearance-group">
    <div className="handwork-appearance-heading"><span className="handwork-setting-title">{title}</span>{detail && <p>{detail}</p>}</div>
    {children}
  </div>;
}

export function HandworkAppearance({ value, disabled, onChange }: { value?: Pick<DesktopPreferences, Keys>; disabled?: boolean; onChange: (patch: Patch) => void }) {
  const backdrop: Backdrop = backdrops.some(item => item.id === value?.backdrop) ? value!.backdrop : 'weave';
  const strength: BackdropStrength = strengths.some(item => item.id === value?.backdropStrength) ? value!.backdropStrength : 'balanced';
  const theme: Theme = value?.theme || 'system';
  const accent: AccentColor = value?.accent || 'blue';
  const light = lightPalettes.find(item => item.id === value?.lightPalette) || lightPalettes[1];
  const dark = darkPalettes.find(item => item.id === value?.darkPalette) || darkPalettes[0];
  const tone = accents.find(item => item.id === accent) || accents[0];
  const [darkNow, setDarkNow] = useState(() => document.documentElement.dataset.theme === 'dark');
  useEffect(() => {
    const read = () => setDarkNow(document.documentElement.dataset.theme === 'dark');
    window.addEventListener('handwork:theme', read);
    return () => window.removeEventListener('handwork:theme', read);
  }, []);
  const sea = darkNow ? tone.dark : tone.light;
  const themes: { id: Theme; label: string }[] = [{ id: 'system', label: 'System' }, { id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }];

  return <div className="handwork-appearance">
    <Group title="Theme" detail="System follows your device’s light and dark setting.">
      <div className="handwork-appearance-themes" role="radiogroup" aria-label="Theme">
        {themes.map(item => <button key={item.id} type="button" role="radio" data-value={item.id} aria-checked={theme === item.id} tabIndex={theme === item.id ? 0 : -1} disabled={disabled}
          className="handwork-appearance-theme" onClick={() => onChange({ theme: item.id })} onKeyDown={event => radioKeys(event, themes.map(entry => entry.id), theme, id => onChange({ theme: id }))}>
          <span className="handwork-appearance-frame" data-split={item.id === 'system' || undefined}>
            {item.id !== 'dark' && <Preview swatch={light.swatch} accent={tone.light} />}
            {item.id !== 'light' && <Preview swatch={dark.swatch} accent={tone.dark} />}
          </span>
          <span className="handwork-appearance-label">{theme === item.id && <Check className="handwork-appearance-tick" aria-hidden width={13} height={13} />}{item.label}</span>
        </button>)}
      </div>
    </Group>

    <Group title="Accent" detail="The cloth across the window, the current row, and everything you press.">
      <div className="handwork-appearance-accents" role="radiogroup" aria-label="Accent color">
        {accents.map(item => <button key={item.id} type="button" role="radio" data-value={item.id} aria-checked={accent === item.id} aria-label={item.label} title={item.label} tabIndex={accent === item.id ? 0 : -1} disabled={disabled}
          className="handwork-appearance-accent" style={{ '--swatch-light': item.light, '--swatch-dark': item.dark } as CSSProperties}
          onClick={() => onChange({ accent: item.id })} onKeyDown={event => radioKeys(event, accents.map(entry => entry.id), accent, id => onChange({ accent: id }))}>
          {accent === item.id && <Check aria-hidden width={14} height={14} />}
        </button>)}
        <span className="handwork-appearance-accent-name" aria-hidden>{tone.label}</span>
      </div>
    </Group>

    <Group title="Texture" detail="What the colour comes apart into along its edge. The threads run while a reply is being written.">
      <div className="handwork-textures" role="radiogroup" aria-label="Texture">
        {backdrops.map(item => <button key={item.id} type="button" role="radio" data-value={item.id} aria-checked={backdrop === item.id} tabIndex={backdrop === item.id ? 0 : -1} disabled={disabled}
          className="handwork-texture" onClick={() => onChange({ backdrop: item.id })} onKeyDown={event => radioKeys(event, backdrops.map(entry => entry.id), backdrop, id => onChange({ backdrop: id }))}>
          <span className="handwork-texture-frame">
            {item.id === 'none' ? <span className="handwork-texture-plain" style={{ background: sea, height: `${swatchReach[strength] * 100}%` }} /> : <ClothSwatch id={item.id} sea={sea} reach={swatchReach[strength]} />}
          </span>
          <span className="handwork-texture-text">
            <span className="handwork-appearance-label">{backdrop === item.id && <Check className="handwork-appearance-tick" aria-hidden width={13} height={13} />}{item.label}</span>
            <small>{item.note}</small>
          </span>
        </button>)}
      </div>
      <div className="handwork-texture-depth">
        <span className="handwork-setting-title" id="handwork-texture-depth">Depth on a new chat</span>
        <Segments aria-labelledby="handwork-texture-depth" value={strength} items={strengths.map(item => ({ value: item.id, label: item.label }))} disabled={disabled} onChange={value => onChange({ backdropStrength: value as BackdropStrength })} />
      </div>
    </Group>

    <Group title="Light background">
      <div className="handwork-appearance-palettes" role="radiogroup" aria-label="Light background">
        {lightPalettes.map(item => <button key={item.id} type="button" role="radio" data-value={item.id} aria-checked={light.id === item.id} tabIndex={light.id === item.id ? 0 : -1} disabled={disabled}
          className="handwork-appearance-palette" onClick={() => onChange({ lightPalette: item.id })} onKeyDown={event => radioKeys(event, lightPalettes.map(entry => entry.id), light.id, id => onChange({ lightPalette: id }))}>
          <span className="handwork-appearance-chip" style={{ '--p-chrome': item.swatch.chrome, '--p-panel': item.swatch.panel, '--p-line': item.swatch.line } as CSSProperties} aria-hidden />
          <span className="handwork-appearance-palette-text"><span>{item.label}</span><small>{item.note}</small></span>
          <Check className="handwork-appearance-tick" aria-hidden width={14} height={14} />
        </button>)}
      </div>
    </Group>

    <Group title="Dark background">
      <div className="handwork-appearance-palettes" role="radiogroup" aria-label="Dark background">
        {darkPalettes.map(item => <button key={item.id} type="button" role="radio" data-value={item.id} aria-checked={dark.id === item.id} tabIndex={dark.id === item.id ? 0 : -1} disabled={disabled}
          className="handwork-appearance-palette" onClick={() => onChange({ darkPalette: item.id })} onKeyDown={event => radioKeys(event, darkPalettes.map(entry => entry.id), dark.id, id => onChange({ darkPalette: id }))}>
          <span className="handwork-appearance-chip" style={{ '--p-chrome': item.swatch.chrome, '--p-panel': item.swatch.panel, '--p-line': item.swatch.line } as CSSProperties} aria-hidden />
          <span className="handwork-appearance-palette-text"><span>{item.label}</span><small>{item.note}</small></span>
          <Check className="handwork-appearance-tick" aria-hidden width={14} height={14} />
        </button>)}
      </div>
    </Group>
  </div>;
}
