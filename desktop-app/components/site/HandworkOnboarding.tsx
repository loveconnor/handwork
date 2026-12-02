"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, FolderOpen, GitBranch } from 'honestui/icons';
import { HandworkMark } from '@/components/site/HandworkMark';
import { HandworkWelcome } from '@/components/site/HandworkWelcome';
import { ProviderLogo } from '@/components/site/ProviderLogo';
import { WeaveSwatch } from '@/components/site/HandworkHeadline';
import { applyAppearance } from '@/lib/appearance';
import { ClothView, textures, type ClothPose, type Texture } from '@/lib/cloth';
import type { AccentColor, DesktopAPI, DesktopPreferences, QuickEntryShortcut, SettingsSnapshot } from '@/lib/desktop-api';
import type { ProviderInfo } from '@/lib/desktop-state';
import { projectName } from '@/lib/project-name';
import { weaveOf } from '@/lib/weave';

type Step = 'hello' | 'thread' | 'model' | 'project' | 'shortcut' | 'ready';
const STEPS: Step[] = ['hello', 'thread', 'model', 'project', 'shortcut', 'ready'];

const ACCENTS: { value: AccentColor; label: string }[] = [
  { value: 'blue', label: 'Indigo' }, { value: 'violet', label: 'Violet' }, { value: 'green', label: 'Fern' },
  { value: 'amber', label: 'Marigold' }, { value: 'rose', label: 'Madder' }, { value: 'ink', label: 'Ink' },
];
const TEXTURES: { value: Texture; label: string }[] = [{ value: 'weave', label: 'Weave' }, { value: 'stitch', label: 'Stitch' }, { value: 'tide', label: 'Tide' }];
const THEMES: { value: DesktopPreferences['theme']; label: string }[] = [{ value: 'system', label: 'Match system' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }];

const mac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
type Key = 'ctrl' | 'alt' | 'shift' | 'meta' | 'space';
const SHORTCUT_KEYS: Record<Exclude<QuickEntryShortcut, 'off'>, Key[]> = {
  'Alt+Space': ['alt', 'space'],
  'Control+Alt+Space': ['ctrl', 'alt', 'space'],
  'CommandOrControl+Shift+Space': mac ? ['shift', 'meta', 'space'] : ['ctrl', 'shift', 'space'],
};
const KEY_LABEL: Record<Key, { glyph: string; name: string }> = mac
  ? { ctrl: { glyph: '⌃', name: 'control' }, alt: { glyph: '⌥', name: 'option' }, shift: { glyph: '⇧', name: 'shift' }, meta: { glyph: '⌘', name: 'command' }, space: { glyph: '', name: 'space' } }
  : { ctrl: { glyph: 'Ctrl', name: '' }, alt: { glyph: 'Alt', name: '' }, shift: { glyph: 'Shift', name: '' }, meta: { glyph: 'Win', name: '' }, space: { glyph: '', name: 'Space' } };
const spoken = (keys: Key[]) => keys.map(key => mac ? KEY_LABEL[key].name : (KEY_LABEL[key].glyph || KEY_LABEL[key].name)).join(' + ');
const keyOf = (event: KeyboardEvent): Key | null => event.key === 'Alt' ? 'alt' : event.key === 'Control' ? 'ctrl' : event.key === 'Shift' ? 'shift' : event.key === 'Meta' ? 'meta' : event.code === 'Space' ? 'space' : null;

const root = () => document.documentElement;
const currentTexture = (): Texture => { const value = root().dataset.backdrop; return (textures as readonly string[]).includes(value ?? '') ? value as Texture : 'weave'; };
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** How much of the hem hangs below the window, so the sheet can be drawn up past it. */
const HEM = 180;

/** A line whose words rise into place one after another. */
function Rise({ text, as: Tag = 'h1', delay = 0 }: { text: string; as?: 'h1' | 'p'; delay?: number }) {
  const words = text.split(' ');
  return <Tag className={`handwork-onboarding-${Tag === 'h1' ? 'title' : 'lede'}`} aria-label={text}>
    {words.map((word, index) => <span key={index} aria-hidden style={{ animationDelay: `${delay + index * (Tag === 'h1' ? 55 : 14)}ms` }}>{word}{index < words.length - 1 ? ' ' : ''}</span>)}
  </Tag>;
}

/** Writes itself out a letter at a time, the way a hand would. */
function Typed({ text, delay = 0, onDone }: { text: string; delay?: number; onDone?: () => void }) {
  const [count, setCount] = useState(() => still() ? text.length : 0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (still()) { done.current?.(); return; }
    setCount(0);
    let written = 0;
    let timer = window.setTimeout(function tick() {
      written += 1;
      setCount(written);
      if (written < text.length) timer = window.setTimeout(tick, 26 + (/[,.—]/.test(text[written - 1]) ? 140 : 0));
      else done.current?.();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [text, delay]);
  return <span className="handwork-onboarding-typed" aria-label={text}><span aria-hidden>{text.slice(0, count)}</span><i aria-hidden data-done={count >= text.length || undefined} /></span>;
}

function Keycaps({ keys, lit, size = 'large' }: { keys: Key[]; lit: Set<Key>; size?: 'large' | 'small' }) {
  return <span className="handwork-onboarding-keys" data-size={size} aria-label={spoken(keys)}>
    {keys.map(key => <kbd key={key} data-key={key} data-lit={lit.has(key) || undefined} aria-hidden>
      {key === 'space' ? <span className="handwork-onboarding-space">{KEY_LABEL.space.name}</span> : <><b>{KEY_LABEL[key].glyph}</b>{size === 'large' && KEY_LABEL[key].name && <small>{KEY_LABEL[key].name}</small>}</>}
    </kbd>)}
  </span>;
}

/**
 * The first time Handwork opens. A whole sheet of the window's cloth, woven a
 * little further with each step, carrying one question at a time: a colour, a
 * model, a folder, the shortcut. At the end it is drawn up like a curtain off
 * the app, which has been getting ready underneath.
 */
export function HandworkOnboarding({ api, preferences, providers, providersReady, busyProvider, providerError, onSignIn, onKey, onRefresh, onPreferences, onFinish }: {
  api?: DesktopAPI; preferences?: SettingsSnapshot;
  providers: ProviderInfo[]; providersReady: boolean; busyProvider: string; providerError: string;
  onSignIn: (id: string) => void; onKey: (id: string, key: string) => void; onRefresh: () => void;
  onPreferences: (value: SettingsSnapshot) => void;
  /** Called once the curtain is up, with the folder chosen and whether to start with a tour of it. */
  onFinish: (result: { project: string; tour: boolean }) => void;
}) {
  const [step, setStep] = useState<Step>('hello');
  const [direction, setDirection] = useState<1 | -1>(1);
  const [project, setProject] = useState('');
  const [git, setGit] = useState<{ branch: string | null } | null>(null);
  const [picking, setPicking] = useState(false);
  const [lit, setLit] = useState<Set<Key>>(() => new Set());
  const [tried, setTried] = useState(false);
  const [lifting, setLifting] = useState(false);
  const [helloTyped, setHelloTyped] = useState(false);
  const [texture, setTexture] = useState<Texture>(currentTexture);
  const app = preferences?.app;
  // Before preferences arrive (or in a browser preview), show what the app would start with.
  const quick: QuickEntryShortcut = app?.quickEntryShortcut ?? (mac ? 'Alt+Space' : 'Control+Alt+Space');
  const shortcut = quick !== 'off' ? quick : null;
  const accentNow = app?.accent ?? (root().dataset.accent as AccentColor | undefined) ?? 'blue';
  const themeNow = app?.theme ?? 'system';
  const connected = providers.filter(provider => provider.connected);
  const index = STEPS.indexOf(step);

  const sheet = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const view = useRef<ClothView | null>(null);
  const [live, setLive] = useState(false);

  /** Saves an appearance choice; it shows at once, before the file is written. */
  const choose = (patch: Partial<DesktopPreferences>) => {
    if (app) applyAppearance({ ...app, ...patch });
    else applyAppearance({ theme: 'system', uiFontSize: 14, codeFontSize: 13, ...patch });
    if ('backdrop' in patch && patch.backdrop && patch.backdrop !== 'none') setTexture(patch.backdrop);
    void api?.updateSettings('app', patch).then(onPreferences).catch(() => {});
  };

  // The sheet is woven down a little further with each step, always below the words.
  const pose = useRef<() => ClothPose>(() => ({ edge: 400, fray: 80, fold: 30, busy: 0 }));
  pose.current = () => {
    const height = sheet.current?.clientHeight ?? 800;
    if (lifting) return { edge: height + HEM * 0.45, fray: HEM * 0.4, fold: 26, busy: 1 };
    const base = sheet.current?.getBoundingClientRect().top ?? 0;
    const foot = body.current ? body.current.getBoundingClientRect().bottom - base : height * 0.5;
    const room = Math.max(height - foot, 80);
    const woven = index / (STEPS.length - 1);
    return { edge: foot + room * (0.34 + 0.42 * woven), fray: Math.min(96, room * 0.3) * (1 - 0.35 * woven), fold: Math.min(42, room * 0.14), busy: busyProvider || picking ? 1 : 0 };
  };

  useEffect(() => {
    const element = sheet.current;
    if (!canvas.current || !element) return;
    const colors = () => { const style = getComputedStyle(element); return { sea: style.getPropertyValue('--sea').trim(), deep: style.getPropertyValue('--sea-deep').trim() }; };
    try {
      view.current = new ClothView(canvas.current, { texture, ...colors(), pose: pose.current(), weave: weaveOf(project), interactive: true, seed: 3, onLost: () => setLive(false) });
      setLive(true);
    } catch { setLive(false); return; }
    const recolor = new MutationObserver(() => requestAnimationFrame(() => { const { sea, deep } = colors(); view.current?.recolor(texture, sea, deep); }));
    recolor.observe(root(), { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });
    const resized = new ResizeObserver(() => view.current?.set(pose.current(), true));
    resized.observe(element);
    const grown = new ResizeObserver(() => view.current?.set(pose.current()));
    if (body.current) grown.observe(body.current);
    return () => { recolor.disconnect(); resized.disconnect(); grown.disconnect(); view.current?.destroy(); view.current = null; };
    // The project's weave is turned in below rather than rebuilding the cloth.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texture]);
  useEffect(() => { view.current?.set(pose.current()); });

  /** A beat of light from wherever the eye just was. */
  const beat = (selector: string, force = 1) => {
    const box = sheet.current?.querySelector(selector)?.getBoundingClientRect(), base = sheet.current?.getBoundingClientRect();
    if (box && base) view.current?.beat(box.left - base.left + box.width / 2, box.top - base.top + box.height / 2, force);
  };

  const go = (next: Step) => {
    const to = STEPS.indexOf(next);
    setDirection(to >= index ? 1 : -1);
    beat('.handwork-onboarding-primary', 0.9);
    setStep(next);
  };
  const forward = () => { if (index < STEPS.length - 1) go(STEPS[index + 1]); };
  const back = () => { if (index > 0) go(STEPS[index - 1]); };

  const finish = (tour: boolean) => {
    if (lifting) return;
    setLifting(true);
    void api?.updateSettings('app', { onboarded: true }).then(onPreferences).catch(() => {});
    window.setTimeout(() => onFinish({ project, tour }), still() ? 260 : 1500);
  };

  const pickFolder = async () => {
    if (!api || picking) return;
    setPicking(true);
    try {
      const selected = await api.chooseWorkspace();
      if (!selected) return;
      setProject(selected.path);
      setGit(null);
      const box = sheet.current?.querySelector('.handwork-onboarding-primary')?.getBoundingClientRect(), base = sheet.current?.getBoundingClientRect();
      view.current?.turnTo(weaveOf(selected.path), box && base ? box.left - base.left : undefined, box && base ? box.top - base.top : undefined);
      void api.gitState(selected.path).then(state => setGit({ branch: state.kind === 'repository' ? state.head.branch : null })).catch(() => setGit({ branch: null }));
    } catch { /* A cancelled or refused pick leaves the step as it was. */ }
    finally { setPicking(false); }
  };

  // Enter moves on and Escape goes back, unless a field or the provider card has the key.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = keyOf(event);
      if (key) setLit(current => current.has(key) ? current : new Set(current).add(key));
      const target = event.target as HTMLElement;
      if (lifting || event.defaultPrevented || target.closest('input, textarea, [role="menu"]')) return;
      if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey && !target.closest('button')) {
        if (step === 'ready') finish(!!project);
        else if (step !== 'model' || connected.length) forward();
      }
      if (event.key === 'ArrowLeft' || (event.key === 'Escape' && step !== 'hello')) back();
    };
    const onKeyUp = (event: KeyboardEvent) => { const key = keyOf(event); if (key) setLit(current => { if (!current.has(key)) return current; const next = new Set(current); next.delete(key); return next; }); };
    // The shortcut takes the keys away from this window: the quick composer has opened.
    const onBlur = () => { setLit(current => { if (step === 'shortcut' && shortcut && current.size) setTried(true); return new Set(); }); };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur); };
  });
  // Keys held to the shortcut in full count as trying it, even where the composer cannot open.
  useEffect(() => {
    if (step === 'shortcut' && shortcut && SHORTCUT_KEYS[shortcut].every(key => lit.has(key))) { setTried(true); beat('.handwork-onboarding-keys', 1.2); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lit, step, shortcut]);

  // Signing in moves on by itself once the account is connected.
  const wasConnected = useRef(connected.length > 0);
  useEffect(() => {
    const now = connected.length > 0;
    if (now && !wasConnected.current && step === 'model') { beat('.handwork-onboarding-connected', 1.3); window.setTimeout(() => setStep(current => current === 'model' ? 'project' : current), 1100); }
    wasConnected.current = now;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected.length, step]);

  useLayoutEffect(() => { body.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true }); }, [step]);

  const name = project ? projectName(project) : '';
  const firstName = connected[0]?.name;
  let content: ReactNode;
  let actions: ReactNode = null;

  if (step === 'hello') {
    content = <>
      <span className="handwork-onboarding-mark" aria-hidden><HandworkMark /></span>
      <h1 className="handwork-onboarding-title handwork-onboarding-hello"><Typed text="Hello." delay={500} onDone={() => setHelloTyped(true)} /></h1>
      {helloTyped && <Rise as="p" text="Handwork is a quiet place to make things with AI, on your own code. Four small choices and it’s yours." />}
    </>;
    actions = helloTyped && <button type="button" data-autofocus className="handwork-onboarding-primary" onClick={forward}>Begin<ArrowRight aria-hidden width={16} height={16} /></button>;
  } else if (step === 'thread') {
    content = <>
      <Rise text="Pick a thread." />
      <Rise as="p" delay={160} text="One colour runs through everything: this cloth, your buttons, the line around what has focus." />
      <div className="handwork-onboarding-swatches" role="radiogroup" aria-label="Accent colour">
        {ACCENTS.map((accent, i) => <button key={accent.value} type="button" role="radio" aria-checked={accentNow === accent.value} data-accent-swatch={accent.value} style={{ animationDelay: `${260 + i * 40}ms` }} data-autofocus={accentNow === accent.value || undefined}
          onClick={event => { choose({ accent: accent.value }); const box = (event.currentTarget as HTMLElement).getBoundingClientRect(), base = sheet.current?.getBoundingClientRect(); if (base) view.current?.beat(box.left - base.left + box.width / 2, box.top - base.top, 1.1); }}>
          <i aria-hidden />{accentNow === accent.value && <Check aria-hidden width={14} height={14} />}<span>{accent.label}</span>
        </button>)}
      </div>
      <div className="handwork-onboarding-rows">
        <div className="handwork-onboarding-segments" role="radiogroup" aria-label="Pattern">{TEXTURES.map(item => <button key={item.value} type="button" role="radio" aria-checked={texture === item.value} onClick={() => choose({ backdrop: item.value })}>{item.label}</button>)}</div>
        <div className="handwork-onboarding-segments" role="radiogroup" aria-label="Appearance">{THEMES.map(item => <button key={item.value} type="button" role="radio" aria-checked={themeNow === item.value} onClick={() => choose({ theme: item.value })}>{item.label}</button>)}</div>
      </div>
    </>;
    actions = <button type="button" className="handwork-onboarding-primary" onClick={forward}>That’s the one<ArrowRight aria-hidden width={16} height={16} /></button>;
  } else if (step === 'model') {
    content = <>
      <Rise text={connected.length ? `${firstName} is ready.` : 'Bring a model.'} />
      <Rise as="p" delay={160} text={connected.length ? 'Handwork found an account it can already use. You can add others now, or any time from Settings.' : 'Sign in with an account you already pay for, or bring your own key. You can add more later.'} />
      {connected.length > 0 && <ul className="handwork-onboarding-connected">{connected.map(provider => <li key={provider.id}><ProviderLogo provider={provider.id} size={16} /><span>{provider.name}</span><Check aria-hidden width={14} height={14} /></li>)}</ul>}
      {!connected.length && <div className="handwork-onboarding-card"><HandworkWelcome providers={providers} ready={providersReady} busy={busyProvider} error={providerError} disabled={!api} onSignIn={onSignIn} onKey={onKey} onRefresh={onRefresh} onSettings={onRefresh} /></div>}
    </>;
    actions = connected.length
      ? <button type="button" data-autofocus className="handwork-onboarding-primary" onClick={forward}>Continue<ArrowRight aria-hidden width={16} height={16} /></button>
      : <button type="button" className="handwork-onboarding-quiet" onClick={forward}>I’ll do this later</button>;
  } else if (step === 'project') {
    content = <>
      <Rise text={name ? `Working in ${name}.` : 'Where do we work?'} />
      <Rise as="p" delay={160} text={name ? 'Every project gets a weave of its own, so you always know where you are. This one is yours.' : 'Open a folder and Handwork can read, run and change the code inside it. You see every change it makes.'} />
      {project && <div className="handwork-onboarding-folder">
        <WeaveSwatch project={project} size={30} />
        <span><b>{name}</b><small title={project}>{project.replace(/^\/Users\/[^/]+/, '~')}</small></span>
        {git?.branch && <em><GitBranch aria-hidden width={13} height={13} />{git.branch}</em>}
      </div>}
    </>;
    actions = project
      ? <><button type="button" data-autofocus className="handwork-onboarding-primary" onClick={forward}>Continue<ArrowRight aria-hidden width={16} height={16} /></button><button type="button" className="handwork-onboarding-quiet" disabled={picking} onClick={() => void pickFolder()}>Choose another</button></>
      : <><button type="button" data-autofocus className="handwork-onboarding-primary" disabled={!api || picking} onClick={() => void pickFolder()}><FolderOpen aria-hidden width={16} height={16} />{picking ? 'Choosing…' : 'Open a folder'}</button><button type="button" className="handwork-onboarding-quiet" onClick={forward}>Just chat for now</button></>;
  } else if (step === 'shortcut') {
    const keys = shortcut ? SHORTCUT_KEYS[shortcut] : null;
    content = <>
      <Rise text="Call it from anywhere." />
      <Rise as="p" delay={160} text={keys ? `Hold ${spoken(keys)} in any app and a small composer opens over it. What you send starts a chat here.` : 'Turn on a shortcut and a small composer opens over any app. What you send starts a chat here.'} />
      {keys
        ? <div className="handwork-onboarding-try" data-tried={tried || undefined}>
          <Keycaps keys={keys} lit={tried ? new Set(keys) : lit} />
          <span className="handwork-onboarding-hint" role="status">{tried ? <><Check aria-hidden width={14} height={14} />There it is.</> : 'Try it now'}</span>
        </div>
        : <button type="button" className="handwork-onboarding-quiet" onClick={() => void api?.updateSettings('app', { quickEntryShortcut: mac ? 'Alt+Space' : 'Control+Alt+Space' }).then(onPreferences)}>Turn on {mac ? '⌥ Space' : 'Ctrl + Alt + Space'}</button>}
      {keys && <div className="handwork-onboarding-segments" role="radiogroup" aria-label="Shortcut" data-small>
        {(Object.keys(SHORTCUT_KEYS) as Exclude<QuickEntryShortcut, 'off'>[]).map(value => <button key={value} type="button" role="radio" aria-checked={shortcut === value} onClick={() => { setTried(false); void api?.updateSettings('app', { quickEntryShortcut: value }).then(onPreferences); }}><Keycaps keys={SHORTCUT_KEYS[value]} lit={new Set()} size="small" /></button>)}
        <button type="button" role="radio" aria-checked={false} onClick={() => void api?.updateSettings('app', { quickEntryShortcut: 'off' }).then(onPreferences)}>Off</button>
      </div>}
    </>;
    actions = <button type="button" className="handwork-onboarding-primary" data-autofocus={tried || !keys || undefined} onClick={forward}>{tried || !keys ? 'Continue' : 'Skip'}<ArrowRight aria-hidden width={16} height={16} /></button>;
  } else {
    content = <>
      <Rise text={name ? 'Ready when you are.' : 'That’s everything.'} />
      <p className="handwork-onboarding-lede handwork-onboarding-note"><Typed delay={420} text={name ? `Start by asking for a tour of ${name}. It reads the code first, then shows you around.` : connected.length ? 'Ask anything, or drop in a file. Open a folder whenever you want it to work on code.' : 'Connect a model from the first page whenever you’re ready. Everything else is set.'} /></p>
    </>;
    actions = name && connected.length
      ? <><button type="button" data-autofocus className="handwork-onboarding-primary" onClick={() => finish(true)}>Give me a tour<ArrowRight aria-hidden width={16} height={16} /></button><button type="button" className="handwork-onboarding-quiet" onClick={() => finish(false)}>I’ll take it from here</button></>
      : <button type="button" data-autofocus className="handwork-onboarding-primary" onClick={() => finish(false)}>Start working<ArrowRight aria-hidden width={16} height={16} /></button>;
  }

  return <div ref={sheet} className="handwork-onboarding" data-live={live || undefined} data-lifting={lifting || undefined} role="dialog" aria-modal="true" aria-label="Welcome to Handwork">
    <div className="handwork-onboarding-ground" aria-hidden />
    <canvas ref={canvas} key={texture} className="handwork-onboarding-cloth" style={{ height: `calc(100% + ${HEM}px)` }} aria-hidden />
    <div className="handwork-onboarding-drag" aria-hidden />
    {step !== 'hello' && step !== 'ready' && !lifting && <button type="button" className="handwork-onboarding-skip" onClick={() => finish(false)}>Skip setup</button>}
    <div className="handwork-onboarding-stage">
      <div ref={body} key={step} className="handwork-onboarding-body" data-step={step} data-direction={direction}>
        {content}
        <div className="handwork-onboarding-actions">{actions}</div>
      </div>
    </div>
    <nav className="handwork-onboarding-progress" aria-label={`Step ${index + 1} of ${STEPS.length}`}>
      <button type="button" className="handwork-onboarding-back" aria-label="Back" disabled={index === 0 || lifting} onClick={back}><ArrowLeft aria-hidden width={15} height={15} /></button>
      <ol>{STEPS.map((item, i) => <li key={item} data-state={i < index ? 'done' : i === index ? 'current' : undefined} />)}</ol>
      <span>{String(index + 1).padStart(2, '0')} / {String(STEPS.length).padStart(2, '0')}</span>
    </nav>
  </div>;
}
