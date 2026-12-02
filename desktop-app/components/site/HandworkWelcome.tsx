"use client";

import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, RotateCcw } from 'honestui/icons';
import { ProviderLogo } from '@/components/site/ProviderLogo';
import type { ProviderInfo } from '@/lib/desktop-state';

/**
 * What a new chat shows until a model is connected. It takes the composer's place, so
 * connecting one leaves the composer where the hand already is.
 */
export function HandworkWelcome({ providers, ready, busy, error, disabled, onSignIn, onKey, onRefresh, onSettings }: {
  providers: ProviderInfo[]; ready: boolean;
  /** The provider being connected. */
  busy: string; error: string; disabled?: boolean;
  onSignIn: (id: string) => void; onKey: (id: string, key: string) => void;
  onRefresh: () => void; onSettings: () => void;
}) {
  const [chosen, setChosen] = useState('');
  const [key, setKey] = useState('');
  const accounts = providers.filter(provider => provider.signIn === 'browser');
  const others = providers.filter(provider => provider.signIn !== 'browser');
  const picked = others.find(provider => provider.id === chosen);
  const choose = (id: string) => { setChosen(id); setKey(''); };
  const save = (event: FormEvent) => { event.preventDefault(); if (picked && key.trim() && !busy) onKey(picked.id, key.trim()); };
  const locked = disabled || !!busy;

  return <section className="handwork-welcome" aria-label="Connect a model">
    <div className="handwork-welcome-card">
      {!ready && !providers.length && <p className="handwork-welcome-note" role="status">{error ? '' : 'Looking for models…'}</p>}
      {accounts.length > 0 && <ul className="handwork-welcome-accounts">{accounts.map(provider => <li key={provider.id}>
        <button type="button" disabled={locked} data-busy={busy === provider.id || undefined} onClick={() => onSignIn(provider.id)}>
          <ProviderLogo provider={provider.id} size={22} />
          <span className="handwork-welcome-name">{provider.name}</span>
          <span className="handwork-welcome-detail">{busy === provider.id ? 'Finish signing in in your browser' : provider.description || 'Sign in with your account'}</span>
          <span className="handwork-welcome-go" aria-hidden><ArrowRight width={16} height={16} /></span>
        </button>
      </li>)}</ul>}
      {others.length > 0 && (picked
        ? <div className="handwork-welcome-more">
          <div className="handwork-welcome-picked">
            <button type="button" className="handwork-welcome-back" aria-label="Back to all providers" disabled={locked} onClick={() => choose('')}><ArrowLeft aria-hidden width={15} height={15} /></button>
            <ProviderLogo provider={picked.id} size={16} /><span>{picked.name}</span>
          </div>
          {picked.signIn === 'api_key'
            ? <form className="handwork-welcome-key" onSubmit={save}>
              <input autoFocus type="password" autoComplete="off" spellCheck={false} aria-label={`${picked.name.replace(/ API$/, '')} API key`} placeholder={picked.keyEnv || 'Paste your API key'} value={key} disabled={locked} onChange={event => setKey(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); choose(''); } }} />
              <button type="submit" disabled={!key.trim() || locked}>{busy === picked.id ? 'Connecting…' : 'Connect'}</button>
            </form>
            : <div className="handwork-welcome-key"><p>Start {picked.name} on this computer, then check again.</p><button type="button" disabled={locked} onClick={onRefresh}><RotateCcw aria-hidden width={14} height={14} />Check again</button></div>}
        </div>
        : <div className="handwork-welcome-more">
          <span className="handwork-welcome-label">{accounts.length ? 'Or bring your own' : 'Choose where your models come from'}</span>
          <div className="handwork-welcome-others">{others.map(provider => <button key={provider.id} type="button" disabled={locked} title={provider.description} onClick={() => choose(provider.id)}><ProviderLogo provider={provider.id} size={15} /><span>{provider.name}</span></button>)}</div>
        </div>)}
      {error && <div className="handwork-welcome-error" role="alert"><span>{error.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}</span><button type="button" disabled={locked} onClick={ready ? onSettings : onRefresh}>{ready ? 'Open settings' : 'Try again'}</button></div>}
    </div>
  </section>;
}
