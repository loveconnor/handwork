"use client";
import { useEffect, useRef, useState } from 'react';
import { CircleAlert, X } from 'honestui/icons';
import { Button } from '@/components/ui/button';
import { HandworkFileLeaf, HandworkFileName } from '@/components/site/HandworkFileLeaf';
import type { Attachment } from '@/lib/desktop-api';
import { attachmentAllowance, formatBytes, MAX_ATTACHMENTS, MAX_PROMPT_BYTES, messageBytes, type RejectedFile } from '@/lib/attachment-staging';

/** The room left is said only once it matters: this many files, or this much of the message used. */
const COUNT_FROM = 4;
const SPACE_FROM = 0.6;

/** The same file keeps its key as others come and go, and two alike never share one. */
function keyed(files: Attachment[]) {
  const seen = new Map<string, number>();
  return files.map(file => {
    const base = `${file.name}-${file.size}`;
    const nth = seen.get(base) ?? 0;
    seen.set(base, nth + 1);
    return { file, key: `${base}-${nth}` };
  });
}

/**
 * Files staged for the next message, what room is left, and any files that could
 * not be added with the reason for each. Accepted files stay when others fail.
 */
export function HandworkAttachmentTray({ files, rejected, onRemove, onDismissRejected }: {
  files: Attachment[]; rejected: RejectedFile[];
  onRemove: (index: number) => void; onDismissRejected: () => void;
}) {
  const row = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: false, end: false });
  const measure = () => {
    const node = row.current;
    if (!node) return;
    const start = node.scrollLeft > 4, end = node.scrollLeft + node.clientWidth < node.scrollWidth - 4;
    setEdge(current => current.start === start && current.end === end ? current : { start, end });
  };
  // A file just added is always in sight, at the end of the row.
  const count = useRef(0);
  useEffect(() => {
    const node = row.current;
    if (node && files.length > count.current) node.scrollTo({ left: node.scrollWidth });
    count.current = files.length;
    measure();
  }, [files.length]);
  useEffect(() => {
    const node = row.current;
    if (!node) return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [files.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!files.length && !rejected.length) return null;
  const allowance = attachmentAllowance(files);
  const used = files.reduce((total, file) => total + messageBytes(file), 0) / MAX_PROMPT_BYTES;
  const tight = used > SPACE_FROM;
  const shown = files.length >= COUNT_FROM || tight;
  return <div className="handwork-attachment-tray">
    {files.length > 0 && <ul ref={row} className="handwork-attachments" aria-label="Attachments" data-more-start={edge.start || undefined} data-more-end={edge.end || undefined} onScroll={measure}>{keyed(files).map(({ file, key }, index) => {
      const picture = !!file.data && file.mimeType.startsWith('image/');
      return <li key={key} className="handwork-attachment" data-picture={picture || undefined} title={`${file.name} · ${formatBytes(file.size)}`}>
        <HandworkFileLeaf name={file.name} mimeType={file.mimeType} data={file.data} text={file.text} />
        {!picture && <span className="handwork-attachment-words"><HandworkFileName name={file.name} /><span className="handwork-attachment-size">{formatBytes(file.size)}</span></span>}
        <button type="button" className="handwork-attachment-remove" aria-label={`Remove ${file.name}`} onClick={() => onRemove(index)}><X aria-hidden width={11} height={11} strokeWidth={2.5} /></button>
      </li>;
    })}</ul>}
    {files.length > 0 && <p className="handwork-attachment-allowance" role="status" data-tight={tight || undefined}>
      <span className={shown ? 'handwork-attachment-meter' : 'sr-only'}>
        <span className="handwork-attachment-stitches" aria-hidden>{Array.from({ length: MAX_ATTACHMENTS }, (_, index) => <i key={index} data-on={index < files.length || undefined} />)}</span>
        {files.length} of {MAX_ATTACHMENTS} files{allowance.remaining ? tight ? ` · about ${formatBytes(allowance.leftBytes)} left` : '' : ' · file limit reached'}
      </span>
    </p>}
    {rejected.length > 0 && <div className="handwork-attachment-rejected" role="alert">
      <div className="handwork-attachment-rejected-heading">
        <CircleAlert aria-hidden width={14} height={14} />
        <span>{rejected.length === 1 ? '1 file was not added' : `${rejected.length} files were not added`}{files.length ? '. The others are attached.' : '.'}</span>
        <Button variant="ghost" size="icon-sm" aria-label="Dismiss" title="Dismiss" onClick={onDismissRejected}><X aria-hidden width={12} height={12} /></Button>
      </div>
      <ul>{rejected.map((file, index) => <li key={`${file.name}-${index}`}><span className="handwork-attachment-rejected-name">{file.name}</span><span>{file.reason}</span></li>)}</ul>
    </div>}
  </div>;
}
