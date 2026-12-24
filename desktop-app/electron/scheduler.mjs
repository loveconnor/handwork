import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { JsonStore } from './json-store.mjs';

const MAX_TASKS = 50;
const MAX_RUNS = 20;
const TICK = 20000;
// A run missed while the computer slept or Handwork was closed still happens if it is this recent.
const GRACE = 60 * 60 * 1000;
const time = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const clean = (value, max) => typeof value === 'string' && value.trim().length > 0 && Buffer.byteLength(value) <= max && !value.includes('\0');

export const validSchedule = value => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const only = (...keys) => Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
  if (value.kind === 'once') return only('kind', 'at') && Number.isSafeInteger(value.at) && value.at > 0;
  if (value.kind === 'interval') return only('kind', 'minutes') && Number.isInteger(value.minutes) && value.minutes >= 5 && value.minutes <= 10080;
  if (value.kind === 'daily' || value.kind === 'weekdays') return only('kind', 'time') && time(value.time);
  return value.kind === 'weekly' && only('kind', 'time', 'days') && time(value.time) && Array.isArray(value.days) && value.days.length > 0 && value.days.length <= 7 && new Set(value.days).size === value.days.length && value.days.every(day => Number.isInteger(day) && day >= 0 && day <= 6);
};
export const validTask = value => !!value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).every(key => ['id', 'title', 'prompt', 'project', 'schedule', 'enabled'].includes(key)) &&
  (value.id === undefined || /^[a-f0-9-]{36}$/.test(value.id)) && clean(value.title, 400) && !/[\r\n]/.test(value.title) && clean(value.prompt, 64 * 1024) &&
  typeof value.project === 'string' && value.project.length <= 4096 && typeof value.enabled === 'boolean' && validSchedule(value.schedule);

/** The next time a schedule fires after `after`, in local time; null when it never will. */
export function nextRun(schedule, after, anchor = after) {
  if (schedule.kind === 'once') return schedule.at > after ? schedule.at : null;
  if (schedule.kind === 'interval') {
    const step = schedule.minutes * 60000;
    return anchor + (Math.floor(Math.max(0, after - anchor) / step) + 1) * step;
  }
  const [hour, minute] = schedule.time.split(':').map(Number);
  const days = schedule.kind === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : schedule.kind === 'weekdays' ? [1, 2, 3, 4, 5] : schedule.days;
  const start = new Date(after);
  for (let offset = 0; offset <= 7; offset++) {
    const candidate = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset, hour, minute);
    if (candidate.getTime() > after && days.includes(candidate.getDay())) return candidate.getTime();
  }
  return null;
}

/**
 * Prompts that run on a schedule while Handwork is open, each in a new background chat.
 * `run(task)` starts the chat and resolves with `{ sessionId, done }`.
 */
export class Scheduler extends EventEmitter {
  constructor({ file, run, now = Date.now } = {}) {
    super();
    this.store = new JsonStore(file, []);
    this.runTask = run;
    this.now = now;
    this.running = new Map();
    this.timer = null;
  }
  start() { this.timer ??= setInterval(() => this.tick(), TICK); this.timer.unref?.(); this.tick(); }
  stop() { clearInterval(this.timer); this.timer = null; }

  tasks() { return this.store.read(); }
  list() { return this.tasks().map(task => ({ ...task, running: this.running.has(task.id) })); }
  write(tasks) { this.store.write(tasks); this.emit('change', this.list()); }
  patch(id, changes) { this.write(this.tasks().map(task => task.id === id ? { ...task, ...changes } : task)); }

  save(input) {
    const tasks = this.tasks(), now = this.now();
    const existing = tasks.find(task => task.id === input.id);
    if (!existing && tasks.length >= MAX_TASKS) throw new Error(`Handwork keeps up to ${MAX_TASKS} scheduled tasks.`);
    const next = input.enabled ? nextRun(input.schedule, now) : null;
    if (input.enabled && next === null) throw new Error('Choose a time in the future.');
    const task = { id: existing?.id ?? randomUUID(), title: input.title.trim(), prompt: input.prompt, project: input.project, schedule: input.schedule, enabled: input.enabled, createdAt: existing?.createdAt ?? now, anchor: now, next, runs: existing?.runs ?? [] };
    this.write(existing ? tasks.map(item => item.id === task.id ? task : item) : [...tasks, task]);
    return { ...task, running: this.running.has(task.id) };
  }
  remove(id) { this.write(this.tasks().filter(task => task.id !== id)); }

  tick() {
    const now = this.now();
    for (const task of this.tasks()) {
      if (!task.enabled || !Number.isFinite(task.next) || task.next > now) continue;
      const late = now - task.next > GRACE;
      const next = nextRun(task.schedule, now, task.anchor);
      const missed = late ? { runs: [{ at: task.next, status: 'missed' }, ...task.runs].slice(0, MAX_RUNS) } : {};
      this.patch(task.id, { next, enabled: next !== null, ...missed });
      // An earlier run still working keeps its turn; runs of one task never overlap.
      if (!late && !this.running.has(task.id)) void this.runNow(task.id).catch(() => {});
    }
  }
  async runNow(id) {
    const task = this.tasks().find(item => item.id === id);
    if (!task) throw new Error('This scheduled task no longer exists.');
    if (this.running.has(id)) throw new Error('This task is already running.');
    const at = this.now();
    this.running.set(id, at);
    const record = changes => this.write(this.tasks().map(item => item.id !== id ? item : { ...item, runs: item.runs.some(run => run.at === at) ? item.runs.map(run => run.at === at ? { ...run, ...changes } : run) : [{ at, ...changes }, ...item.runs].slice(0, MAX_RUNS) }));
    try {
      record({ status: 'running' });
      const { sessionId, done } = await this.runTask(task);
      record({ status: 'running', sessionId });
      void done.then(result => ({ status: result?.stopReason === 'cancelled' ? 'stopped' : 'done' }), error => ({ status: 'failed', error: String(error?.message ?? error).slice(0, 400) }))
        .then(changes => { this.running.delete(id); record({ ...changes, finishedAt: this.now() }); });
      return { sessionId };
    } catch (error) {
      this.running.delete(id);
      record({ status: 'failed', error: String(error?.message ?? error).slice(0, 400), finishedAt: this.now() });
      throw error;
    }
  }
}
/** Runs left "running" by a quit are over: their chats stop with the app. */
export const settleRuns = tasks => tasks.map(task => ({ ...task, runs: (task.runs ?? []).map(run => run.status === 'running' ? { ...run, status: 'stopped' } : run) }));
