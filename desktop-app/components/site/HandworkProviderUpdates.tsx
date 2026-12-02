"use client";
import { useEffect, useState } from 'react';
import { Check, LoaderCircle, X } from 'honestui/icons';
import type { DesktopAPI, ProviderUpdate } from '@/lib/desktop-api';
import { ProviderLogo } from './ProviderLogo';

type Row = { status: 'idle' } | { status: 'updating' } | { status: 'updated'; version?: string; opened?: boolean } | { status: 'failed'; error: string };

const cleanError = (cause: unknown) => cause instanceof Error ? cause.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : 'The update did not finish.';

/**
 * Offers updates for the software behind connected providers, as the native
 * app did for its agents: checked once per launch, dismissed for this run only.
 * It sits in the sidebar footer beside the app's own update, so updates have
 * one home and never cover the conversation.
 */
export function HandworkProviderUpdates({ api, providers, ready }: { api?: DesktopAPI; providers: string[]; ready: boolean }) {
  const [updates, setUpdates] = useState<ProviderUpdate[]>([]);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [dismissed, setDismissed] = useState(false);
  const key = providers.join(',');

  useEffect(() => {
    if (!api?.providerUpdates || !ready || !key) return;
    let current = true;
    api.providerUpdates(key.split(',')).then(next => { if (current) setUpdates(next); }, () => { /* Offline or unavailable: nothing to offer. */ });
    return () => { current = false; };
  }, [api, ready, key]);

  if (dismissed || updates.length === 0 || typeof document === 'undefined') return null;
  const stateOf = (provider: string): Row => rows[provider] ?? { status: 'idle' };
  const busy = updates.some(update => stateOf(update.provider).status === 'updating');
  const pending = updates.filter(update => ['idle', 'failed'].includes(stateOf(update.provider).status));
  const anyUpdated = updates.some(update => { const row = stateOf(update.provider); return row.status === 'updated' && !row.opened; });

  const start = (targets: ProviderUpdate[]) => {
    for (const update of targets) {
      setRows(current => ({ ...current, [update.provider]: { status: 'updating' } }));
      api!.updateProvider(update.provider).then(
        result => setRows(current => ({ ...current, [update.provider]: { status: 'updated', ...result } })),
        cause => setRows(current => ({ ...current, [update.provider]: { status: 'failed', error: cleanError(cause) } })),
      );
    }
  };

  return <section className="handwork-upd" data-many={updates.length > 1 || undefined} role="status" aria-label="Provider updates">
    {updates.length > 1 && <header>
      <span>{updates.length} updates</span>
      {pending.length > 1 && <button type="button" className="handwork-upd-all" onClick={() => start(pending)}>Update all</button>}
    </header>}
    <div className="handwork-upd-rows">{updates.map(update => {
      const row = stateOf(update.provider);
      return <article key={update.provider} className="handwork-upd-row" data-state={row.status}>
        <ProviderLogo provider={update.provider} size={18} />
        <div className="handwork-upd-text">
          <span className="handwork-upd-name">{update.name}</span>
          {row.status === 'updated'
            ? <span className="handwork-upd-meta">{row.opened ? 'Download page opened' : <>Now on <b>{row.version}</b></>}</span>
            : row.status === 'failed'
              ? <span className="handwork-upd-meta" data-tone="error" role="alert" title={row.error}>{row.error}</span>
              : row.status === 'updating'
                ? <span className="handwork-upd-meta">{update.action === 'reinstall' ? 'Reinstalling' : 'Updating to'} <b>{update.latest}</b></span>
                : update.installed
                  ? <span className="handwork-upd-meta" title={`${update.installed} to ${update.latest}`}><span>{update.installed}</span><i aria-label="to">→</i><b>{update.latest}</b></span>
                  : <span className="handwork-upd-meta" data-tone="warning" title={`This installation stopped running. Reinstall ${update.latest} to fix it.`}>Not running</span>}
        </div>
        {row.status === 'updated'
          ? <span className="handwork-upd-done" aria-hidden><Check width={15} height={15} /></span>
          : row.status === 'updating'
            ? <LoaderCircle className="handwork-upd-spin motion-safe:animate-spin" aria-label={update.action === 'reinstall' ? 'Reinstalling' : 'Updating'} width={16} height={16} />
            : <button type="button" className="handwork-upd-action" onClick={() => start([update])}>{row.status === 'failed' ? 'Retry' : update.action === 'reinstall' ? 'Reinstall' : update.action === 'download' ? 'Download' : 'Update'}</button>}
      </article>;
    })}</div>
    {anyUpdated && <footer>Used from your next message.</footer>}
    <button type="button" className="handwork-upd-close" aria-label="Dismiss provider updates" title="Dismiss until next launch" disabled={busy} onClick={() => setDismissed(true)}><X aria-hidden width={11} height={11} /></button>
  </section>;
}
