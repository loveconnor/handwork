import { useMemo } from 'react';
import { fileKind, fileTag, splitName, type FileKind } from '@/lib/file-kind';

/** What is drawn on a sheet whose own words cannot be shown, on a 34 by 42 page. */
function Drawing({ kind }: { kind: FileKind }) {
  switch (kind) {
    case 'sheet': return <><rect x={6} y={9} width={22} height={16} rx={1.5} /><path d="M6 14.3h22M6 19.6h22M13.3 9v16M20.6 9v16" /></>;
    case 'slides': return <><rect x={6} y={9} width={22} height={14} rx={1.5} /><path d="M10 19v-3M14.5 19v-6M19 19v-4M23.5 19v-7" /></>;
    case 'archive': return <path d="M17 5v2.200M17 9.800v2.200M17 14.600v2.200M14 20h6v5h-6z" />;
    case 'audio': return <path d="M7 17v2M11 14v8M15 10v16M19 13v10M23 15.500v5M27 17v2" />;
    case 'video': return <><rect x={6} y={10} width={22} height={15} rx={2.5} /><path data-fill d="M14.5 14.200v6.600l5.6-3.300z" /></>;
    case 'other': return <path d="M7 10h9M7 15h20M7 20h14" />;
    // A page of writing: a heading, then lines that end where lines end.
    default: return <><path data-strong d="M7 9h10" /><path d="M7 14h20M7 18h18.500M7 22h20M7 26h12" /></>;
  }
}

/**
 * A file as the small sheet of paper it is: an image is itself, text shows its
 * own first lines, and anything else a sketch of its kind. The tab on it is its type.
 */
export function HandworkFileLeaf({ name, mimeType = '', data, text }: { name: string; mimeType?: string; data?: string; text?: string }) {
  const kind = fileKind(name, mimeType);
  const picture = !!data && mimeType.startsWith('image/');
  const lines = useMemo(() => text?.slice(0, 900).split('\n').slice(0, 9).map(line => line.replace(/\t/g, '  ').slice(0, 40)).join('\n'), [text]);
  return <span className="handwork-leaf" data-kind={kind} data-picture={picture || undefined} aria-hidden>
    <span className="handwork-leaf-page">
      {picture ? <img src={`data:${mimeType};base64,${data}`} alt="" />
        : lines?.trim() ? <span className="handwork-leaf-text">{lines}</span>
        : <svg viewBox="0 0 34 42"><Drawing kind={kind} /></svg>}
    </span>
    {!picture && <span className="handwork-leaf-tag">{fileTag(name, mimeType)}</span>}
  </span>;
}

/** A name that gives up its middle before its ending. */
export function HandworkFileName({ name }: { name: string }) {
  const { stem, extension } = splitName(name);
  return <span className="handwork-file-name" title={name}><span>{stem}</span>{extension && <span>.{extension}</span>}</span>;
}
