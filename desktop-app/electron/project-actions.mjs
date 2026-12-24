import { randomUUID } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { JsonStore } from './json-store.mjs';

const MAX_FILE = 256 * 1024;
const MAX_ACTIONS = 40;
export const ACTION_ICONS = ['play', 'test', 'lint', 'configure', 'build', 'debug'];
const line = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max && !/[\x00-\x1f]/.test(value);
const localUrl = value => {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password; }
  catch { return false; }
};
/** An action the person may run: a name and one command line, exactly as it will be typed. */
export const validAction = value => !!value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).every(key => ['id', 'name', 'command', 'icon', 'setup', 'previewUrl'].includes(key)) &&
  (value.id === undefined || /^[a-f0-9-]{36}$/.test(value.id)) && line(value.name, 80) && line(value.command, 2000) && ACTION_ICONS.includes(value.icon) &&
  typeof value.setup === 'boolean' && (value.previewUrl === undefined || value.previewUrl === '' || (typeof value.previewUrl === 'string' && value.previewUrl.length <= 2000 && localUrl(value.previewUrl)));

/** Reads a project file's scripts. Unusable entries are dropped; a broken file reports why. */
export function parseProjectFile(source, file) {
  let data;
  try { data = JSON.parse(source); } catch { throw new Error(`${file} isn’t valid JSON.`); }
  const scripts = Array.isArray(data?.scripts) ? data.scripts : Array.isArray(data?.actions) ? data.actions : [];
  return scripts.slice(0, MAX_ACTIONS).map((item, index) => ({
    id: `${file}:${index}`, name: item?.name ?? item?.id, command: item?.command, icon: ACTION_ICONS.includes(item?.icon) ? item.icon : 'play',
    setup: item?.setup === true || item?.runOnWorktreeCreate === true, ...(typeof item?.previewUrl === 'string' && localUrl(item.previewUrl) ? { previewUrl: item.previewUrl } : {}), source: file,
  })).filter(item => line(item.name, 80) && line(item.command, 2000));
}

/**
 * Commands a project offers as one-click actions: shared ones from handwork.json (or a T3 Code
 * t3.json) and private ones saved on this computer. This service only describes them;
 * nothing runs until the person clicks it.
 */
export class ProjectActions {
  constructor({ file } = {}) { this.store = new JsonStore(file, {}); }

  async list(workspace, project = workspace) {
    const actions = [];
    let error;
    for (const file of ['handwork.json', 't3.json']) {
      try {
        const target = path.join(await realpath(workspace), file);
        const info = await lstat(target);
        if (!info.isFile() || info.size > MAX_FILE) continue;
        actions.push(...parseProjectFile(await readFile(target, 'utf8'), file));
        break;
      } catch (cause) { if (cause.code !== 'ENOENT') { error = cause.message; break; } }
    }
    const saved = this.store.read()[project];
    if (Array.isArray(saved)) actions.push(...saved.map(item => ({ ...item, source: 'local' })));
    return { actions, ...(error ? { error } : {}) };
  }
  save(project, action) {
    const data = this.store.read();
    const list = Array.isArray(data[project]) ? data[project] : [];
    const value = { id: action.id ?? randomUUID(), name: action.name.trim(), command: action.command.trim(), icon: action.icon, setup: action.setup, ...(action.previewUrl ? { previewUrl: action.previewUrl } : {}) };
    const index = list.findIndex(item => item.id === value.id);
    if (index < 0 && list.length >= MAX_ACTIONS) throw new Error(`A project can have ${MAX_ACTIONS} saved actions.`);
    this.store.write({ ...data, [project]: index < 0 ? [...list, value] : list.with(index, value) });
    return value;
  }
  remove(project, id) {
    const data = this.store.read();
    const list = (Array.isArray(data[project]) ? data[project] : []).filter(item => item.id !== id);
    const next = { ...data, [project]: list };
    if (!list.length) delete next[project];
    this.store.write(next);
  }
}
