"use client";
import { useEffect, useId, useState } from 'react';
import { Smartphone } from 'honestui/icons';
import type { DesktopAPI, MobileStatus } from '@/lib/desktop-api';
import { HandworkQR } from '@/components/site/HandworkQR';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

export function MobileSettings({ api }: { api?: DesktopAPI }) {
  const [status, setStatus] = useState<MobileStatus>();
  const [remote, setRemote] = useState('');
  const [code, setCode] = useState<{ url: string; expires: number; issued: number; known: string[] }>();
  const [now, setNow] = useState(Date.now); const [copied, setCopied] = useState(false);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const remoteId = useId();
  useEffect(() => {
    let disposed = false;
    const refresh = () => api?.mobileStatus?.().then(value => { if (!disposed) setStatus(value); }).catch(reason => { if (!disposed) setError(String(reason)); });
    api?.mobileStatus?.().then(value => { if (!disposed) { setStatus(value); setRemote(value.remoteAddress); } }).catch(reason => { if (!disposed) setError(String(reason)); });
    const timer = setInterval(refresh, 3000);
    return () => { disposed = true; clearInterval(timer); void api?.mobileCancelInvite?.().catch(() => {}); };
  }, [api]);
  useEffect(() => {
    if (!code) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [code]);
  // A code is used once: the phone it paired takes its place in the list.
  useEffect(() => { if (code && status?.devices.some(device => !code.known.includes(device.id))) setCode(undefined); }, [code, status]);
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(false), 1600); return () => clearTimeout(timer); }, [copied]);
  async function invite() {
    const next = await api!.mobileConfigure!({ enabled: true, remoteAddress: remote });
    setStatus(next);
    const made = await api!.mobileInvite!();
    setCode({ ...made, issued: Date.now(), known: next.devices.map(device => device.id) });
  }
  const left = code ? Math.max(0, Math.ceil((code.expires * 1000 - now) / 1000)) : 0;
  async function run(action: () => Promise<void>) { setBusy(true); setError(''); try { await action(); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } finally { setBusy(false); } }
  // Laid out with the settings page's own rows, so Mobile reads like every other section.
  return <div className="handwork-mobile-settings">
    <p className="handwork-settings-note">Use Handwork from your phone while this computer is on. Paired phones can reach your workspace.</p>
    {(error || status?.error) && <p role="alert">{error || status?.error}</p>}
    <div className="handwork-setting-row"><div><span className="handwork-setting-title">Mobile access</span><p data-ready={status?.listening || undefined}>{status?.listening ? 'Ready for your phone' : 'Mobile access is off'}</p></div>
      <div className="handwork-setting-control"><Switch aria-label="Mobile access" checked={!!status?.enabled} disabled={busy || !api?.mobileConfigure} onCheckedChange={enabled => void run(async () => { setCode(undefined); setStatus(await api!.mobileConfigure!({ enabled, remoteAddress: remote })); })} /></div></div>
    <div className="handwork-setting-row"><div><label htmlFor={remoteId} className="handwork-setting-title">Remote address (optional)</label><p>Same Wi-Fi works by default. Elsewhere, use a VPN address or forward UDP port 38416.</p></div>
      <div className="handwork-setting-control"><Input id={remoteId} value={remote} onChange={event => setRemote(event.target.value)} placeholder="VPN IP or hostname:38416" /></div></div>
    {!code && <div className="handwork-setting-row"><div><span className="handwork-setting-title">Pair a phone</span><p>Shows a one-time code to scan.</p></div><div className="handwork-setting-control"><Button size="sm" disabled={busy || !status?.enabled} onClick={() => void run(invite)}>Pair phone</Button></div></div>}
    {code && <section className="handwork-pairing" aria-label="Pair a phone" data-expired={left === 0 || undefined}>
      <div className="handwork-pairing-code"><HandworkQR value={code.url} label={left ? 'Scan this code in Handwork mobile to pair' : 'This code has expired'} /></div>
      <div className="handwork-pairing-about">
        <h4>{left ? 'Scan with your phone.' : 'That code ran out.'}</h4>
        <p>{left ? 'Open Handwork on your phone and point it here. The code works once.' : 'Make another to keep going.'}</p>
        {left > 0 && <div className="handwork-pairing-time" role="timer"><b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</b>left to scan
          <div className="handwork-pairing-bar" aria-hidden><span style={{ transform: `scaleX(${Math.min(1, left * 1000 / Math.max(1, code.expires * 1000 - code.issued))})` }} /></div>
        </div>}
        <div className="handwork-pairing-actions" style={left ? undefined : { marginTop: 'auto' }}>
          {left > 0
            ? <button type="button" onClick={() => void run(async () => { await navigator.clipboard.writeText(code.url); setCopied(true); })}>{copied ? 'Copied' : 'Copy link'}</button>
            : <button type="button" data-primary disabled={busy} onClick={() => void run(invite)}>New code</button>}
          <button type="button" data-quiet onClick={() => void run(async () => { await api!.mobileCancelInvite!(); setCode(undefined); })}>Cancel</button>
        </div>
      </div>
    </section>}
    <h3>Paired devices</h3>
    {status?.devices.length ? status.devices.map(device => <div key={device.id} className="handwork-setting-row"><Smartphone aria-hidden width={18} height={18} /><div><span className="handwork-setting-title">{device.name}</span></div><div className="handwork-setting-control"><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { setStatus(await api!.mobileRevoke!(device.id)); })}>Revoke</Button></div></div>) : <p className="handwork-settings-empty">No paired devices.</p>}
  </div>;
}
