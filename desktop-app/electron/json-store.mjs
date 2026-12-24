import { readFileSync } from 'node:fs';
import { writeJson } from './blob-store.mjs';

/** A small versioned JSON document. A missing or damaged file reads as the fallback; memory backs tests and previews. */
export class JsonStore {
  constructor(file, fallback) {
    this.file = file;
    this.fallback = fallback;
    this.memory = structuredClone(fallback);
  }
  read() {
    if (!this.file) return structuredClone(this.memory);
    try {
      const data = JSON.parse(readFileSync(this.file, 'utf8'));
      if (data?.version !== 1 || typeof data.value !== typeof this.fallback || Array.isArray(data.value) !== Array.isArray(this.fallback) || data.value === null) return structuredClone(this.fallback);
      return data.value;
    } catch { return structuredClone(this.fallback); }
  }
  write(value) {
    this.memory = structuredClone(value);
    if (this.file) writeJson(this.file, { version: 1, value });
    return value;
  }
}
