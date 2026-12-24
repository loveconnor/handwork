import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';

export const settingDefaults = Object.freeze({ theme: 'system', uiFontSize: 14, codeFontSize: 13, accent: 'blue', lightPalette: 'paper', darkPalette: 'graphite', backdrop: 'weave', backdropStrength: 'balanced', sendKey: 'enter', restoreChats: true, sidebarLayout: 'projects', preferredEditor: 'system', defaultProvider: '', defaultModel: '', defaultMode: 'code', suggestions: true, notifyComplete: false, notifyApproval: false, notifyError: true, notificationSound: false, notificationsBackgroundOnly: true, keepRunning: false, languageServers: true, checkpoints: true, nextPrompt: false, keepAwake: false, toolDisplay: 'all', autoSettleDays: 1, keybindings: {}, onboarded: false, quickEntryShortcut: process.platform === 'darwin' ? 'Alt+Space' : 'Control+Alt+Space' });
const choices = { theme: ['system', 'light', 'dark'], accent: ['ink', 'blue', 'violet', 'green', 'amber', 'rose'], lightPalette: ['sand', 'paper', 'mist'], darkPalette: ['graphite', 'slate', 'black'], backdrop: ['none', 'weave', 'stitch', 'tide'], backdropStrength: ['subtle', 'balanced', 'vivid'], toolDisplay: ['all', 'problems', 'none', 'zen'], sidebarLayout: ['projects', 'status'], sendKey: ['enter', 'modifier-enter'], preferredEditor: ['system', 'vscode', 'cursor', 'zed'], defaultMode: ['ask', 'code'], quickEntryShortcut: ['off', 'Alt+Space', 'Control+Alt+Space', 'CommandOrControl+Shift+Space'] };
const projectKeys = ['defaultProvider', 'defaultModel', 'defaultMode', 'suggestions'];
/** Shortcuts the person changed, by command. An empty string turns a shortcut off. */
const validKeybindings = value => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length <= 100 &&
  Object.entries(value).every(([id, keys]) => /^[a-z][a-z0-9-]{0,40}$/.test(id) && typeof keys === 'string' && keys.length <= 40 && !/[\x00-\x20]/.test(keys));
export function validSettingsPatch(scope, value) {
  if (!['app', 'project'].includes(scope) || !value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length) return false;
  return Object.entries(value).every(([key, item]) => {
    if (!Object.hasOwn(settingDefaults, key) || (scope === 'project' && !projectKeys.includes(key))) return false;
    if (choices[key]) return choices[key].includes(item);
    if (key === 'autoSettleDays') return Number.isInteger(item) && item >= 0 && item <= 90;
    if (key === 'keybindings') return validKeybindings(item);
    if (key === 'uiFontSize' || key === 'codeFontSize') return Number.isInteger(item) && item >= 11 && item <= 20;
    if (key === 'defaultProvider' || key === 'defaultModel') return typeof item === 'string' && item.length <= 200 && !/[\x00-\x1f]/.test(item);
    return typeof item === 'boolean';
  });
}
/** Only the entries this version understands; anything else falls back to its default. */
const usable = (scope, value) => value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([key, item]) => validSettingsPatch(scope, { [key]: item }))) : {};
export class DesktopSettings {
  constructor(file) { this.file = file; this.memory = { app: {}, projects: {}, startup: { tabs: [], active: '' } }; }
  read() {
    if (!this.file || !existsSync(this.file)) return structuredClone(this.memory);
    const data = JSON.parse(readFileSync(this.file, 'utf8'));
    if (data?.version !== 1 || !data.app || !data.projects || typeof data.projects !== 'object') throw new Error('Desktop settings could not be read. Keep the file for recovery.');
    // Preferences this version doesn't know (written by a newer one sharing the
    // profile) or can't use are left in the file but never block the app.
    if (typeof data.app !== 'object' || Array.isArray(data.app)) data.app = {};
    return data;
  }
  write(data) {
    if (this.file) {
      mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
      const temporary = this.file + '.tmp';
      writeFileSync(temporary, JSON.stringify({ ...data, version: 1 }, null, 2), { mode: 0o600 });
      renameSync(temporary, this.file);
    }
    this.memory = data;
  }
  snapshot(workspace = '') {
    const data = this.read();
    const app = { ...settingDefaults, ...usable('app', data.app) };
    const project = workspace && Object.hasOwn(data.projects, workspace) ? usable('project', data.projects[workspace]) : {};
    return { app, project, effective: { ...app, ...project }, workspace, initialized: !!this.file && existsSync(this.file) };
  }
  update(scope, patch, workspace = '') {
    if (!validSettingsPatch(scope, patch) || (scope === 'project' && !workspace)) throw new Error('Invalid desktop setting');
    const data = this.read();
    if (scope === 'app') data.app = { ...data.app, ...patch };
    else data.projects = { ...data.projects, [workspace]: { ...(Object.hasOwn(data.projects, workspace) ? data.projects[workspace] : {}), ...patch } };
    this.write(data);
    return this.snapshot(workspace);
  }
  /** Applies preferences from a backup. Invalid values are ignored; startup tabs stay local. */
  importPreferences({ app, projects }) {
    const data = this.read();
    const valid = usable;
    const incoming = valid('app', app);
    const overrides = projects && typeof projects === 'object' && !Array.isArray(projects)
      ? Object.fromEntries(Object.entries(projects).filter(([workspace]) => path.isAbsolute(workspace) && !workspace.includes('\0')).map(([workspace, value]) => [workspace, valid('project', value)]).filter(([, value]) => Object.keys(value).length))
      : {};
    if (!Object.keys(incoming).length && !Object.keys(overrides).length) return false;
    data.app = { ...data.app, ...incoming };
    data.projects = { ...data.projects, ...Object.fromEntries(Object.entries(overrides).map(([workspace, value]) => [workspace, { ...(Object.hasOwn(data.projects, workspace) ? data.projects[workspace] : {}), ...value }])) };
    this.write(data);
    return true;
  }
  resetProject(workspace) { const data = this.read(); delete data.projects[workspace]; this.write(data); return this.snapshot(workspace); }
  saveStartup(startup) { const data = this.read(); data.startup = startup; this.write(data); }
  startup() { return this.read().startup ?? { tabs: [], active: '' }; }
}
