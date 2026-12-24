import { appendFileSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const MAX_BYTES = 8 * 1024 * 1024;
const count = value => Number.isFinite(value) && value >= 0 ? Math.round(value) : 0;
const dayOf = at => { const date = new Date(at); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };

/** One line per finished reply, kept on this computer: when, where, which model, how long, and tokens. Never message text. */
export class UsageLog {
  constructor(file) { this.file = file; this.memory = []; }
  add(entry) {
    const usage = entry.usage ?? {};
    const row = {
      at: entry.at, project: entry.project || '', provider: entry.provider || '', model: entry.model || '', ms: count(entry.ms), ok: entry.ok === true,
      ...(entry.usage ? { in: count(usage.inputTokens), out: count(usage.outputTokens), read: count(usage.cacheReadTokens), write: count(usage.cacheWriteTokens) } : {}),
    };
    if (!this.file) { this.memory.push(row); return; }
    mkdirSync(path.dirname(this.file), { recursive: true });
    appendFileSync(this.file, `${JSON.stringify(row)}\n`, { mode: 0o600 });
    if (statSync(this.file).size > MAX_BYTES) {
      const rows = readFileSync(this.file, 'utf8').split('\n').filter(Boolean);
      writeFileSync(`${this.file}.tmp`, `${rows.slice(Math.floor(rows.length / 2)).join('\n')}\n`, { mode: 0o600 });
      renameSync(`${this.file}.tmp`, this.file);
    }
  }
  rows() {
    if (!this.file) return this.memory;
    let source = '';
    try { source = readFileSync(this.file, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    return source.split('\n').flatMap(line => { try { const row = JSON.parse(line); return Number.isFinite(row?.at) ? [row] : []; } catch { return []; } });
  }
  /** Totals since `since`, by day, model and project. Replies whose provider reported no tokens still count as replies. */
  summary(since = 0) {
    const rows = this.rows().filter(row => row.at >= since);
    const blank = () => ({ replies: 0, ms: 0, input: 0, output: 0, cached: 0 });
    const add = (into, row) => { into.replies++; into.ms += count(row.ms); into.input += count(row.in) + count(row.write); into.output += count(row.out); into.cached += count(row.read); };
    const group = (key, extra) => {
      const groups = new Map();
      for (const row of rows) { const id = key(row); if (!groups.has(id)) groups.set(id, { ...extra(row), ...blank() }); add(groups.get(id), row); }
      return [...groups.values()];
    };
    const totals = blank();
    for (const row of rows) add(totals, row);
    const busiest = (a, b) => (b.input + b.output) - (a.input + a.output) || b.replies - a.replies;
    return {
      totals, unreported: rows.filter(row => row.in === undefined).length, first: rows[0]?.at ?? null,
      days: group(row => dayOf(row.at), row => ({ day: dayOf(row.at) })).sort((a, b) => a.day.localeCompare(b.day)),
      models: group(row => JSON.stringify([row.provider, row.model]), row => ({ provider: row.provider, model: row.model })).sort(busiest),
      projects: group(row => row.project, row => ({ project: row.project })).sort(busiest),
    };
  }
  clear() { this.memory = []; if (this.file) { mkdirSync(path.dirname(this.file), { recursive: true }); writeFileSync(this.file, '', { mode: 0o600 }); } }
}
