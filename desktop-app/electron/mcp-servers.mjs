import { randomUUID } from 'node:crypto';
import { accessSync, constants, statSync } from 'node:fs';
import path from 'node:path';
import { JsonStore } from './json-store.mjs';
import { searchDirectories } from './provider-updates.mjs';

const MAX_SERVERS = 30;
const line = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max && !/[\x00-\x1f]/.test(value);
const pairs = (value, name) => Array.isArray(value) && value.length <= 50 && value.every(item => item && typeof item === 'object' && Object.keys(item).length === 2 && name.test(item.name) &&
  // null keeps the saved secret, which the window is never shown.
  (item.value === null || (typeof item.value === 'string' && item.value.length <= 16384 && !/[\x00\r\n]/.test(item.value))));
const remoteUrl = value => {
  try { const url = new URL(value); return !url.username && !url.password && (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))); }
  catch { return false; }
};
export const validServer = value => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const keys = value.type === 'stdio' ? ['id', 'name', 'enabled', 'type', 'command', 'args', 'env'] : ['id', 'name', 'enabled', 'type', 'url', 'headers'];
  if (!Object.keys(value).every(key => keys.includes(key)) || (value.id !== undefined && !/^[a-f0-9-]{36}$/.test(value.id)) || typeof value.enabled !== 'boolean' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value.name)) return false;
  if (value.type === 'stdio') return line(value.command, 4096) && Array.isArray(value.args) && value.args.length <= 100 && value.args.every(item => typeof item === 'string' && item.length <= 8192 && !item.includes('\0')) && pairs(value.env, /^[A-Za-z_][A-Za-z0-9_]{0,127}$/);
  return ['http', 'sse'].includes(value.type) && line(value.url, 4096) && remoteUrl(value.url) && pairs(value.headers, /^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,128}$/);
};

/** The engine needs an absolute program path; apps opened from the Dock don't get the shell's PATH. */
export function resolveCommand(command, directories = searchDirectories(), platform = process.platform) {
  const usable = file => { try { if (!statSync(file).isFile()) return false; accessSync(file, constants.X_OK); return true; } catch { return false; } };
  if (path.isAbsolute(command)) return usable(command) ? command : null;
  if (/[\\/]/.test(command)) return null;
  for (const directory of directories) for (const suffix of platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : ['']) {
    const file = path.join(directory, command + suffix);
    if (usable(file)) return file;
  }
  return null;
}

/**
 * Tool servers (MCP) that chats can use. Environment values and headers often hold keys, so
 * they are encrypted with the system keychain when it is available and never sent to the window.
 */
export class McpServers {
  constructor({ file, cipher, resolve = resolveCommand } = {}) {
    this.store = new JsonStore(file, []);
    this.cipher = cipher;
    this.resolve = resolve;
  }
  seal(value) { return this.cipher?.isEncryptionAvailable?.() ? { sealed: this.cipher.encryptString(value).toString('base64') } : { plain: value }; }
  unseal(value) {
    if (typeof value?.plain === 'string') return value.plain;
    try { return this.cipher.decryptString(Buffer.from(value.sealed, 'base64')); }
    catch { throw new Error('A saved secret could not be read. Enter it again in Settings › Connections.'); }
  }
  servers() { return this.store.read().filter(item => item?.id && item.name && Array.isArray(item.secrets)); }
  list() {
    return this.servers().map(({ secrets, ...item }) => {
      const names = secrets.map(secret => ({ name: secret.name, value: null }));
      return { ...item, ...(item.type === 'stdio' ? { env: names, resolved: !!this.resolve(item.command) } : { headers: names, resolved: true }), secure: !!this.cipher?.isEncryptionAvailable?.() };
    });
  }
  save(input) {
    const servers = this.servers();
    const existing = servers.find(item => item.id === input.id);
    if (!existing && servers.length >= MAX_SERVERS) throw new Error(`Handwork keeps up to ${MAX_SERVERS} connections.`);
    if (servers.some(item => item.id !== existing?.id && item.name.toLowerCase() === input.name.toLowerCase())) throw new Error('Another connection already uses this name.');
    const { env, headers, ...rest } = input;
    const secrets = (env ?? headers ?? []).map(({ name, value }) => {
      if (value !== null) return { name, value: this.seal(value) };
      const saved = existing?.secrets.find(secret => secret.name === name);
      if (!saved) throw new Error(`Enter a value for ${name}.`);
      return saved;
    });
    const server = { ...rest, id: existing?.id ?? randomUUID(), secrets };
    this.store.write(existing ? servers.map(item => item.id === server.id ? server : item) : [...servers, server]);
    return this.list();
  }
  setEnabled(id, enabled) { this.store.write(this.servers().map(item => item.id === id ? { ...item, enabled } : item)); return this.list(); }
  remove(id) { this.store.write(this.servers().filter(item => item.id !== id)); return this.list(); }

  /** Enabled servers in ACP form. One that can't start is left out rather than blocking the chat. */
  forSession() {
    const servers = [], skipped = [];
    for (const item of this.servers()) {
      if (!item.enabled) continue;
      try {
        const values = item.secrets.map(secret => ({ name: secret.name, value: this.unseal(secret.value) }));
        if (item.type !== 'stdio') { servers.push({ type: item.type, name: item.name, url: item.url, headers: values }); continue; }
        const command = this.resolve(item.command);
        if (!command) throw new Error(`${item.command} was not found on this computer.`);
        // npx and similar launchers look for node on PATH, which a Dock launch leaves out.
        const env = values.some(value => value.name === 'PATH') ? values : [{ name: 'PATH', value: searchDirectories().join(path.delimiter) }, ...values];
        servers.push({ name: item.name, command, args: item.args, env });
      } catch (error) { skipped.push({ name: item.name, reason: error.message }); }
    }
    return { servers, skipped };
  }
}
