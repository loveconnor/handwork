import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';

const MAX_TABS = 8;
export const BROWSER_PARTITION = 'persist:handwork-browser';
const servers = /^(node|bun|deno|python[\d.]*|ruby|php|java|go|vite|next-server|uvicorn|gunicorn|cargo|beam\.smp|dotnet|nginx|caddy|hugo|workerd|esbuild)/i;

/** What an address bar entry means: a web address, a local port, or null when it is neither. */
export function browserAddress(input) {
  const value = String(input ?? '').trim();
  if (!value || value.length > 4096 || /[\x00-\x20]/.test(value)) return null;
  const bare = /^:?\d{2,5}(?:\/.*)?$/.test(value) ? `localhost:${value.replace(/^:/, '')}` : value;
  const local = /^(localhost|127\.|0\.0\.0\.0|\[::1?\])/i.test(bare);
  const text = /^[a-z][a-z0-9+.-]*:\/\//i.test(bare) ? bare : `${local ? 'http' : 'https'}://${bare}`;
  try {
    const url = new URL(text);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    if (!local && !url.hostname.includes('.') && !/^https?:/i.test(value)) return null;
    if (url.hostname === '0.0.0.0' || url.hostname === '[::]') url.hostname = 'localhost';
    return url.href;
  } catch { return null; }
}

/** Local servers named in terminal output, newest first. */
export function localUrls(output) {
  const plain = output.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '');
  const found = [...plain.matchAll(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]):\d{2,5}(?:\/[^\s"'<>)\]]*)?/gi)].map(match => browserAddress(match[0].replace(/[.,;:]+$/, ''))).filter(Boolean);
  return [...new Set(found.reverse())].slice(0, 8);
}

/** `lsof -F` rows for development servers listening on this computer. */
export function listeningPorts(output, ownPid) {
  const ports = new Map();
  let pid = 0, command = '';
  for (const row of output.split('\n')) {
    if (row[0] === 'p') pid = Number(row.slice(1));
    else if (row[0] === 'c') command = row.slice(1);
    else if (row[0] === 'n') {
      const port = Number(/:(\d+)$/.exec(row)?.[1]);
      if (port && pid !== ownPid && servers.test(command) && !ports.has(port)) ports.set(port, command);
    }
  }
  return [...ports].map(([port, command]) => ({ url: `http://localhost:${port}/`, label: command, port })).sort((a, b) => a.port - b.port).slice(0, 12);
}
export const scanPorts = () => process.platform === 'win32' ? Promise.resolve([]) : new Promise(resolve => {
  execFile('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-Fpcn'], { timeout: 4000, maxBuffer: 2 * 1024 * 1024 }, (_error, stdout) => resolve(listeningPorts(stdout ?? '', process.pid)));
});

// Runs in the page's own isolated world: outlines what is under the pointer and resolves with the clicked element.
const PICKER = `(() => new Promise(resolve => {
  window.__handworkPick?.(null);
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #3b82f6;background:rgba(59,130,246,.14);border-radius:3px;display:none';
  document.documentElement.append(box);
  const selector = element => {
    const parts = [];
    for (let node = element; node && node.nodeType === 1 && parts.length < 6; node = node.parentElement) {
      if (node.id) { parts.unshift('#' + CSS.escape(node.id)); break; }
      const same = node.parentElement ? [...node.parentElement.children].filter(item => item.tagName === node.tagName) : [];
      parts.unshift(node.tagName.toLowerCase() + (same.length > 1 ? ':nth-of-type(' + (same.indexOf(node) + 1) + ')' : ''));
    }
    return parts.join(' > ');
  };
  const at = event => document.elementFromPoint(event.clientX, event.clientY);
  const move = event => { const rect = at(event)?.getBoundingClientRect(); if (!rect) return; Object.assign(box.style, { display: 'block', left: rect.x + 'px', top: rect.y + 'px', width: rect.width + 'px', height: rect.height + 'px' }); };
  const stop = event => { event.preventDefault(); event.stopImmediatePropagation(); };
  const finish = value => {
    box.remove(); delete window.__handworkPick;
    for (const [type, listener] of listeners) window.removeEventListener(type, listener, true);
    resolve(value);
  };
  const click = event => {
    stop(event);
    const element = at(event); if (!element) return;
    const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
    finish({ selector: selector(element), tag: element.tagName.toLowerCase(), text: (element.innerText || element.getAttribute('aria-label') || '').trim().slice(0, 600), html: element.outerHTML.slice(0, 3000),
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, style: { color: style.color, background: style.backgroundColor, font: style.font } });
  };
  const key = event => { if (event.key === 'Escape') { stop(event); finish(null); } };
  const listeners = [['mousemove', move], ['click', click], ['keydown', key], ['mousedown', stop], ['mouseup', stop], ['pointerdown', stop], ['pointerup', stop]];
  for (const [type, listener] of listeners) window.addEventListener(type, listener, true);
  window.__handworkPick = finish;
}))()`;
const WORLD = 7411;

/**
 * The browser panel: real pages in their own sandboxed views, drawn by the main process over
 * the space the window leaves for them. Pages have no preload, no Node, a separate cookie jar,
 * and no permissions, so they can never reach Handwork's own window or files.
 */
export class BrowserPanel {
  constructor({ window, WebContentsView, session, emit, encode, openExternal, terminals = () => [] }) {
    Object.assign(this, { window, View: WebContentsView, emit, encode, openExternal, terminals });
    this.tabs = new Map();
    this.active = null;
    this.bounds = null;
    this.shown = null;
    this.session = session.fromPartition(BROWSER_PARTITION);
    this.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    this.session.setPermissionCheckHandler(() => false);
    this.session.on('will-download', event => { event.preventDefault(); this.emit({ method: 'desktop/notice', params: { message: 'Downloads are turned off in the browser panel. Open the page in your browser to download files.' } }); });
  }

  state() {
    return { active: this.active, tabs: [...this.tabs].map(([id, { view, error }]) => {
      const wc = view.webContents;
      return { id, url: wc.getURL() || error?.url || '', title: wc.getTitle(), loading: wc.isLoading(), back: wc.navigationHistory.canGoBack(), forward: wc.navigationHistory.canGoForward(), ...(error ? { error: error.message } : {}) };
    }) };
  }
  publish() { if (!this.window.isDestroyed()) this.emit({ method: 'desktop/browser', params: this.state() }); }

  create() {
    if (this.tabs.size >= MAX_TABS) throw new Error(`Close a browser tab first: up to ${MAX_TABS} can be open.`);
    const id = randomUUID();
    const view = new this.View({ webPreferences: { session: this.session, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, allowRunningInsecureContent: false, webviewTag: false } });
    const tab = { view, error: null };
    this.tabs.set(id, tab);
    const wc = view.webContents;
    wc.setWindowOpenHandler(({ url }) => {
      const address = browserAddress(url);
      if (address) queueMicrotask(() => { try { this.open(address, true); } catch { void this.openExternal(address); } });
      return { action: 'deny' };
    });
    const guard = (event, url) => { if (!browserAddress(url)) event.preventDefault(); };
    wc.on('will-navigate', guard);
    wc.on('will-redirect', guard);
    wc.on('did-start-navigation', details => { if (details.isMainFrame && !details.isSameDocument) { tab.error = null; this.publish(); } });
    wc.on('did-fail-load', (_event, code, description, url, mainFrame) => {
      if (!mainFrame || code === -3) return;
      tab.error = { url, message: code === -102 ? 'Nothing is running at this address yet.' : code === -105 ? 'This address could not be found.' : description || 'The page could not load.' };
      this.publish(); this.layout();
    });
    wc.on('render-process-gone', () => { tab.error = { url: wc.getURL(), message: 'This page stopped working. Reload it.' }; this.publish(); this.layout(); });
    for (const name of ['did-start-loading', 'did-stop-loading', 'did-navigate', 'did-navigate-in-page', 'page-title-updated']) wc.on(name, () => { this.publish(); this.layout(); });
    return id;
  }
  tab(id = this.active) {
    const tab = this.tabs.get(id);
    if (!tab) throw new Error('Open a page first.');
    return tab;
  }

  open(input, newTab = false) {
    const url = browserAddress(input);
    if (!url) throw new Error('Enter a web address, such as localhost:3000.');
    if (newTab || !this.active) this.active = this.create();
    const { view } = this.tab();
    void view.webContents.loadURL(url).catch(() => { /* did-fail-load reports it. */ });
    this.layout(); this.publish();
    return this.state();
  }
  select(id) { this.tab(id); this.active = id; this.layout(); this.publish(); return this.state(); }
  close(id) {
    const { view } = this.tab(id);
    const ids = [...this.tabs.keys()], index = ids.indexOf(id);
    if (this.shown === view) { this.window.contentView.removeChildView(view); this.shown = null; }
    this.tabs.delete(id);
    view.webContents.close();
    if (this.active === id) this.active = ids[index + 1] ?? ids[index - 1] ?? null;
    this.layout(); this.publish();
    return this.state();
  }
  action(action) {
    const tab = this.tab(), wc = tab.view.webContents;
    if (action === 'back') wc.navigationHistory.goBack();
    if (action === 'forward') wc.navigationHistory.goForward();
    if (action === 'reload') { if (tab.error) void wc.loadURL(tab.error.url).catch(() => {}); else wc.reload(); }
    if (action === 'stop') wc.stop();
    if (action === 'devtools') wc.openDevTools({ mode: 'detach' });
    if (action === 'external') { const address = browserAddress(wc.getURL() || tab.error?.url); if (address) void this.openExternal(address); }
  }

  /** The space the window leaves for the page, or null to hide it behind menus and dialogs. */
  place(bounds) { this.bounds = bounds; this.layout(); }
  layout() {
    if (this.window.isDestroyed()) return;
    const tab = this.active ? this.tabs.get(this.active) : null;
    const next = tab && !tab.error && this.bounds && tab.view.webContents.getURL() ? tab.view : null;
    if (this.shown && this.shown !== next) { this.window.contentView.removeChildView(this.shown); this.shown = null; }
    if (!next) return;
    const zoom = this.window.webContents.getZoomFactor();
    const scaled = Object.fromEntries(Object.entries(this.bounds).map(([key, value]) => [key, Math.round(value * zoom)]));
    if (this.shown !== next) { this.window.contentView.addChildView(next); this.shown = next; }
    next.setBounds(scaled);
  }

  async capture() { return this.encode(await this.tab().view.webContents.capturePage()); }
  /** Lets the person click one element; null when they press Escape. */
  async pick() {
    const wc = this.tab().view.webContents;
    wc.focus();
    const picked = await Promise.race([
      wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: PICKER }]),
      new Promise(resolve => { wc.once('did-start-navigation', () => resolve(null)); wc.once('destroyed', () => resolve(null)); }),
    ]);
    if (!picked || typeof picked.selector !== 'string') return null;
    const { rect } = picked;
    const area = { x: Math.max(0, Math.floor(rect.x) - 8), y: Math.max(0, Math.floor(rect.y) - 8), width: Math.max(1, Math.ceil(rect.width) + 16), height: Math.max(1, Math.ceil(rect.height) + 16) };
    const image = await wc.capturePage(area).then(result => result.isEmpty() ? null : this.encode(result), () => null);
    return { url: wc.getURL(), title: wc.getTitle(), selector: picked.selector.slice(0, 1000), tag: String(picked.tag).slice(0, 40), text: String(picked.text).slice(0, 600), html: String(picked.html).slice(0, 3000), style: picked.style, image };
  }
  cancelPick() { const tab = this.tabs.get(this.active); if (tab) void tab.view.webContents.executeJavaScriptInIsolatedWorld(WORLD, [{ code: 'window.__handworkPick?.(null)' }]).catch(() => {}); }

  /** Addresses worth opening: servers named in Handwork's terminals, then others listening locally. */
  async targets() {
    const named = this.terminals().flatMap(localUrls);
    const ports = await scanPorts();
    const known = new Set(named.map(url => new URL(url).port));
    return [...[...new Set(named)].map(url => ({ url, label: 'Terminal' })), ...ports.filter(item => !known.has(String(item.port))).map(({ url, label }) => ({ url, label }))].slice(0, 12);
  }
  async clearData() { await this.session.clearStorageData(); await this.session.clearCache(); }
  dispose() {
    for (const { view } of this.tabs.values()) { try { if (!view.webContents.isDestroyed()) view.webContents.close(); } catch { /* The window already closed it. */ } }
    this.tabs.clear(); this.active = null; this.shown = null;
  }
}
