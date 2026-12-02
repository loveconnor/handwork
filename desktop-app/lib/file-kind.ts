export type FileKind = 'image' | 'pdf' | 'text' | 'code' | 'sheet' | 'slides' | 'document' | 'archive' | 'audio' | 'video' | 'other';

const KINDS: [FileKind, RegExp][] = [
  ['image', /^(png|jpe?g|gif|webp|svg|bmp|heic|avif|ico|tiff?)$/],
  ['pdf', /^pdf$/],
  ['sheet', /^(csv|tsv|xlsx?|numbers|ods)$/],
  ['slides', /^(pptx?|key|odp)$/],
  ['document', /^(docx?|pages|odt|rtf)$/],
  ['archive', /^(zip|tar|t?gz|bz2|xz|7z|rar|dmg|jar)$/],
  ['audio', /^(mp3|wav|m4a|aac|flac|ogg|aiff?)$/],
  ['video', /^(mp4|mov|webm|mkv|avi|m4v)$/],
  ['text', /^(txt|md|mdx|markdown|log|tex|rst)$/],
  ['code', /^(ts|tsx|mts|cts|js|jsx|mjs|cjs|py|rb|go|rs|zig|java|kt|kts|swift|c|cc|cpp|h|hpp|cs|php|sh|zsh|fish|json|jsonc|ya?ml|toml|css|scss|less|html?|xml|sql|lua|dart|vue|svelte|ini|env|lock|diff|patch)$/],
];

/** A name's parts: what to shorten, and the extension that always shows. */
export function splitName(name: string): { stem: string; extension: string } {
  const dot = name.lastIndexOf('.');
  return dot > 0 && /^[a-z0-9]{1,8}$/i.test(name.slice(dot + 1)) ? { stem: name.slice(0, dot), extension: name.slice(dot + 1) } : { stem: name, extension: '' };
}

export function fileKind(name: string, mimeType = ''): FileKind {
  const extension = splitName(name).extension.toLowerCase();
  const known = KINDS.find(([, pattern]) => pattern.test(extension));
  if (known) return known[0];
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('audio/')) return 'audio';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType === 'application/pdf') return 'pdf';
  return mimeType.startsWith('text/') ? 'text' : 'other';
}

/** The few letters on a file's tab. */
export function fileTag(name: string, mimeType = ''): string {
  const extension = splitName(name).extension;
  if (extension && extension.length <= 4) return extension.toUpperCase();
  const kind = fileKind(name, mimeType);
  return { image: 'IMG', pdf: 'PDF', text: 'TXT', code: 'CODE', sheet: 'DATA', slides: 'DECK', document: 'DOC', archive: 'ZIP', audio: 'AUD', video: 'VID', other: 'FILE' }[kind];
}
