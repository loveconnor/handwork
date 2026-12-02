"use client";

import { useEffect, useRef, useState } from 'react';
import type { Entry } from '@/lib/desktop-state';
import { toolStep, type StepKind } from '@/lib/transcript-activity';
import { weaveOf, weftOver } from '@/lib/weave';

/** Threads across, and rows of cloth kept in view. */
const COLS = 9;
const ROWS = 9;
const CELL = 5;
const GAP = 1;
const SIZE = COLS * (CELL + GAP) - GAP;
/** One pass of the shuttle across the warp, in ms. */
const PASS = 460;

/** The colour each kind of step is woven in; anything else is the accent. */
const DYES: Partial<Record<StepKind, string>> = {
  edit: '#f59e0b', execute: '#10b981', search: '#a855f7', fetch: '#06b6d4', delete: '#ef4444', move: '#f59e0b', think: '#94a3b8',
};
const VERBS: Partial<Record<StepKind, string>> = { read: 'Reading', edit: 'Editing', execute: 'Running', search: 'Searching', fetch: 'Fetching', think: 'Thinking through', delete: 'Deleting', move: 'Moving' };

type Row = { dye: string | null; pick: number };

/** What Handwork is doing right now, in a few words. */
function nowDoing(entries: Entry[]) {
  const last = entries.at(-1);
  if (!last) return '';
  if (last.kind === 'tool' && last.status !== 'completed' && last.status !== 'failed') {
    const step = toolStep(last);
    const verb = VERBS[step.kind];
    if (verb && step.target) return `${verb} ${step.target}`;
    return step.target ? `${step.verb} ${step.target}` : step.verb;
  }
  if (last.kind === 'reasoning') return 'Thinking';
  if (last.kind === 'assistant' && last.text) return 'Writing';
  return '';
}

/**
 * The working indicator is a small loom. A shuttle carries the weft across the
 * warp, row after row, in the project's own weave; each step Handwork takes is
 * woven in as a row of its own colour, so the swatch is a record of the work.
 */
export function HandworkLoom({ entries, project = '', label, waiting = false }: {
  entries: Entry[]; project?: string;
  /** Said instead of the current step, such as while it waits on an approval. */
  label?: string;
  /** Waiting on the person: the shuttle rests at the edge. */
  waiting?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const steps = entries.filter(entry => entry.kind === 'tool');
  const [started] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);

  // Steps waiting to be woven in, each as a row of its own colour.
  const queue = useRef<string[]>([]);
  const seen = useRef(new Set(steps.map(entry => entry.id)));
  useEffect(() => {
    for (const entry of steps) {
      if (seen.current.has(entry.id)) continue;
      seen.current.add(entry.id);
      queue.current.push(DYES[toolStep(entry).kind] ?? '');
    }
  });
  const state = useRef({ waiting, draft: weaveOf(project).draft });
  state.current = { waiting, draft: weaveOf(project).draft };

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    const scale = Math.min(window.devicePixelRatio || 1, 3);
    element.width = SIZE * scale; element.height = SIZE * scale;
    context.scale(scale, scale);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let colors = { sea: '#2563ff', warp: 'rgba(127,127,135,0.28)', light: '#ffffff' };
    const read = () => {
      const style = getComputedStyle(element);
      colors = { sea: style.getPropertyValue('--sea').trim() || colors.sea, warp: style.getPropertyValue('--loom-warp').trim() || colors.warp, light: style.getPropertyValue('--loom-light').trim() || colors.light };
    };
    read();
    const watch = new MutationObserver(read);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });

    // Cloth already woven, oldest first; it starts part-way, so there is cloth to see at once.
    const rows: Row[] = Array.from({ length: ROWS - 3 }, (_, pick) => ({ dye: null, pick }));
    let pick = rows.length, current: Row = { dye: null, pick }, began = performance.now(), frame = 0, lift = 0;
    const cell = (x: number, y: number, over: boolean, dye: string | null, alpha = 1) => {
      const left = x * (CELL + GAP), top = y * (CELL + GAP);
      context.globalAlpha = alpha;
      if (over) { context.fillStyle = dye || colors.sea; context.beginPath(); context.roundRect(left - 0.5, top + 1, CELL + 1, CELL - 2, 1.5); context.fill(); }
      else { context.fillStyle = dye ? dye : colors.sea; context.globalAlpha = alpha * 0.55; context.beginPath(); context.roundRect(left + 1, top - 0.5, CELL - 2, CELL + 1, 1.5); context.fill(); }
      context.globalAlpha = 1;
    };
    const draw = (time: number) => {
      const { waiting: resting, draft } = state.current;
      let progress = still ? 1 : Math.min((time - began) / PASS, 1);
      if (resting) progress = Math.min(progress, 0.001);
      if (progress >= 1 && !resting) {
        rows.push(current);
        if (rows.length > ROWS - 1) rows.shift();
        pick += 1;
        current = { dye: queue.current.shift() || null, pick };
        began = time; progress = 0; lift = CELL + GAP;
      }
      lift = Math.max(0, lift - 0.6);
      context.clearRect(0, 0, SIZE, SIZE);
      // The warp runs the whole height, faint, so the empty part of the loom still reads as one.
      context.fillStyle = colors.warp;
      for (let x = 0; x < COLS; x += 1) context.fillRect(x * (CELL + GAP) + CELL / 2 - 0.5, 0, 1, SIZE);
      context.save();
      context.translate(0, lift);
      // Woven cloth, newest at the bottom, fading as it winds away at the top.
      rows.forEach((row, index) => {
        const y = index + (ROWS - 1 - rows.length);
        const alpha = 0.35 + 0.65 * (index + 1) / rows.length;
        for (let x = 0; x < COLS; x += 1) cell(x, y, weftOver(draft, x, row.pick), row.dye, alpha);
      });
      context.restore();
      // The row on the loom: laid as far as the shuttle has carried it, back and forth by turns.
      const backwards = current.pick % 2 === 1;
      const reach = progress * COLS;
      for (let i = 0; i < Math.floor(reach); i += 1) {
        const x = backwards ? COLS - 1 - i : i;
        cell(x, ROWS - 1, weftOver(draft, x, current.pick), current.dye);
      }
      if (!still) {
        const at = Math.min(SIZE - 4, Math.max(4, backwards ? (COLS - reach) * (CELL + GAP) : reach * (CELL + GAP)));
        const y = (ROWS - 1) * (CELL + GAP) + CELL / 2;
        const glow = context.createRadialGradient(at, y, 0, at, y, 9);
        glow.addColorStop(0, current.dye || colors.sea); glow.addColorStop(1, 'transparent');
        context.globalAlpha = resting ? 0.25 : 0.55; context.fillStyle = glow; context.fillRect(at - 9, y - 9, 18, 18);
        context.globalAlpha = 1; context.fillStyle = colors.light;
        context.beginPath(); context.roundRect(at - 4, y - 1.5, 8, 3, 1.5); context.fill();
      }
      frame = document.hidden || still ? 0 : requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    const wake = () => { if (!document.hidden && !frame && !still) { began = performance.now(); frame = requestAnimationFrame(draw); } };
    document.addEventListener('visibilitychange', wake);
    return () => { cancelAnimationFrame(frame); frame = 0; watch.disconnect(); document.removeEventListener('visibilitychange', wake); };
  }, []);

  const seconds = Math.max(0, Math.round((now - started) / 1000));
  const elapsed = seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
  const doing = label || nowDoing(entries) || 'Handwork is working';
  return <div className="handwork-loom" role="status" aria-live="polite" data-waiting={waiting || undefined}>
    <canvas ref={canvas} className="handwork-loom-cloth" style={{ width: SIZE, height: SIZE }} aria-hidden />
    <div className="handwork-loom-words">
      <span key={doing} className="handwork-loom-doing">{doing}</span>
      <span className="handwork-loom-meta" aria-hidden>{elapsed}</span>
    </div>
  </div>;
}
