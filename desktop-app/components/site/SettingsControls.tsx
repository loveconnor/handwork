"use client";

import type { ReactNode } from 'react';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';

export function Choice({ label, value, items, disabled, onChange }: { label: string; value: string; items: { value: string; label: string }[]; disabled?: boolean; onChange: (value: string) => void }) {
  return <Select value={value || '__default'} onValueChange={next => { if (next) onChange(next === '__default' ? '' : next); }} disabled={disabled}>
    <SelectTrigger size="sm" aria-label={label}><SelectValue>{items.find(item => item.value === value)?.label || value || 'Use default'}</SelectValue></SelectTrigger>
    <SelectContent>{items.map(item => <SelectItem key={item.value || '__default'} value={item.value || '__default'}>{item.label}</SelectItem>)}</SelectContent>
  </Select>;
}
export function Row({ title, detail, path, children }: { title: string; detail?: ReactNode; path?: string; children: ReactNode }) {
  return <div className="handwork-setting-row"><div><span className="handwork-setting-title">{title}</span>{detail && <p>{detail}</p>}{path && <p className="handwork-settings-path" title={path}>{path}</p>}</div><div className="handwork-setting-control">{children}</div></div>;
}
