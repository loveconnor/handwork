"use client";

import { useEffect, useState } from 'react';
import { LoaderCircle, RefreshCw } from 'honestui/icons';
import { Button } from '@/components/ui/button';
import { HandworkMark } from './HandworkMark';
import type { DesktopAPI, UpdateState, UpdateDraft } from '@/lib/desktop-api';

export default function HandworkUpdate({ api, busy, compact = false, prepareRestart }: {
  api?: DesktopAPI; busy: boolean; compact?: boolean; prepareRestart: () => Promise<UpdateDraft[]>;
}) {
  const [state, setState] = useState<UpdateState>({ status: 'idle', message: 'Check for updates.' });
  const [failure, setFailure] = useState('');
  useEffect(() => {
    if (!api) return;
    let mounted = true;
    let receivedEvent = false;
    void api.getUpdateState().then(value => { if (mounted && !receivedEvent) setState(value); }).catch(() => { if (mounted) setState({ status: 'unavailable', message: 'Install a release build to enable updates.' }); });
    const unsubscribe = api.onEvent(event => { if (event.method === 'desktop/update' && mounted) { receivedEvent = true; setState(event.params as unknown as UpdateState); setFailure(''); } });
    return () => { mounted = false; unsubscribe(); };
  }, [api]);
  if (!api || !state.version || ['idle', 'checking', 'unavailable'].includes(state.status)) return null;
  const label = {
    idle: 'Check for updates', checking: 'Checking…', available: 'Download update',
    downloading: `Downloading ${state.progress ?? 0}%`, downloaded: 'Restart to update',
    installing: 'Restarting…', error: 'Retry update', unavailable: 'Updates unavailable',
  }[state.status];
  const blocked = ['checking', 'downloading', 'installing', 'unavailable'].includes(state.status) || (state.status === 'downloaded' && busy);
  const message = failure || (state.status === 'downloaded' && busy ? 'Finish or stop the current response before restarting.' : state.message);
  async function activate() {
    if (!api || blocked) return;
    setFailure('');
    try {
      if (state.status === 'downloaded') await api.installUpdate(await prepareRestart());
      else if (state.status === 'available' || (state.status === 'error' && state.version)) await api.downloadUpdate();
      else await api.checkUpdates();
    } catch (error) { setFailure(error instanceof Error ? error.message : String(error)); }
  }
  if (compact) return <div className="handwork-update">
    <Button variant={state.status === 'downloaded' || state.status === 'available' ? 'secondary' : 'ghost'} size="icon-sm" disabled={blocked} aria-label={label} title={message} onClick={() => void activate()}>
      <RefreshCw size={16} aria-hidden />
    </Button>
  </div>;
  const failed = state.status === 'error' || !!failure;
  const detail = failed ? `${state.version} failed` : {
    idle: '', checking: '', unavailable: '', error: '', available: `${state.version} available`,
    downloading: `Downloading ${state.progress ?? 0}%`, downloaded: busy ? `${state.version} after this reply` : `${state.version} ready`, installing: 'Restarting…',
  }[state.status];
  const action = state.status === 'downloaded' ? 'Restart' : state.status === 'available' ? 'Download' : state.status === 'error' ? 'Retry' : '';
  return <section className="handwork-upd" data-app="" data-status={state.status} aria-label="Handwork update">
    <div className="handwork-upd-rows"><article className="handwork-upd-row" title={message}>
      <span className="handwork-mark-tile" aria-hidden><HandworkMark /></span>
      <div className="handwork-upd-text">
        <span className="handwork-upd-name">Handwork</span>
        <span className="handwork-upd-meta" data-tone={failed ? 'error' : undefined}>{detail}</span>
      </div>
      {action && <button type="button" className="handwork-upd-action" disabled={blocked} aria-label={label} title={message} onClick={() => void activate()}>{action}</button>}
      {state.status === 'installing' && <LoaderCircle className="handwork-upd-spin motion-safe:animate-spin" aria-hidden width={16} height={16} />}
    </article></div>
    {state.status === 'downloading' && <span className="handwork-upd-bar" aria-hidden><span style={{ width: `${state.progress ?? 0}%` }} /></span>}
    {message !== 'Check for updates.' && <span role="status" className={failed ? 'handwork-upd-error' : 'sr-only'}>{message}</span>}
  </section>;
}
