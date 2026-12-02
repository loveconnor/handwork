"use client";
import { useState, useEffect, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { Menu, MenuTrigger, MenuPopup, MenuGroup, MenuRadioGroup, MenuRadioItem, MenuCheckboxItem, MenuSub, MenuSubTrigger, MenuSubPopup } from '@/components/ui/menu';
import { ChevronDown, Sun, Moon, Monitor, Hand, ListChecks, PencilLine, ShieldOff, Sparkles, SquareTerminal, CircleAlert } from 'honestui/icons';
import { ProviderLogo } from '@/components/site/ProviderLogo';
import { modelProfile, modelProfiles, modelDisplayName, settingDisplayName } from '@/lib/model-presentation';
import { isNeutral, modelRows } from '@/lib/model-index';
import { applyAppearance, savedAppearance } from '@/lib/appearance';
import type { ConfigOption } from '@/lib/desktop-state';
import type { ModelShortcut } from '@/lib/model-shortcuts';

/** How far each permission mode lets it go alone, from only planning to never asking. */
const REACH: Record<string, { icon: typeof Hand; reach: number; tone?: 'danger' }> = {
  plan: { icon: ListChecks, reach: 1 }, default: { icon: Hand, reach: 2 }, acceptEdits: { icon: PencilLine, reach: 3 },
  auto: { icon: Sparkles, reach: 4 }, bypassPermissions: { icon: ShieldOff, reach: 5, tone: 'danger' },
};
function permissionReach(choice: ConfigOption['options'][number]) {
  const key = choice.permissionMode ?? choice.value;
  if (Object.hasOwn(REACH, key)) return REACH[key];
  // Engines with their own modes get a sign for them, but no scale: nothing says how they compare.
  return { icon: /plan/i.test(key) ? ListChecks : /ask|manual/i.test(key) ? Hand : /edit/i.test(key) ? PencilLine : /bypass|yolo|full/i.test(key) ? CircleAlert : SquareTerminal, reach: 0, tone: undefined };
}

export function ConfigChoice({ option, disabled, onChange, compact = false }: { option: ConfigOption; disabled: boolean; compact?: boolean; onChange: (value: string) => void }) {
  return <Select value={option.currentValue} onValueChange={value => { if (value) onChange(value); }} disabled={disabled}>
    <SelectTrigger aria-label={option.name || option.id} size="sm" variant={compact ? "text" : "outline"}><SelectValue>{`${compact ? "" : `${option.name || option.id}: `}${choiceLabel(option)}`}</SelectValue></SelectTrigger>
    <SelectContent>{option.options.map(choice => <SelectItem key={choice.value} value={choice.value}>{displayChoice(option.id, choice.name)}</SelectItem>)}</SelectContent>
  </Select>;
}

function choiceLabel(option: ConfigOption): string {
  return displayChoice(option.id, option.options.find(choice => choice.value === option.currentValue)?.name || option.currentValue);
}

function displayChoice(id: string, name: string): string {
  return id === 'model' ? modelDisplayName(name) : id === 'provider' ? name : settingDisplayName(name);
}

/** Menu labels in sentence case, as every other label in the app; acronyms keep their capitals. */
function optionName(option: ConfigOption): string {
  const name = option.name || option.id.replace(/[-_]+/g, ' ');
  return name.split(' ').map((word, index) => index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : /^[A-Z0-9]{2,}$/.test(word) ? word : word.toLowerCase()).join(' ');
}

/** A two-state setting, shown as a switch. */
const isSwitch = (option: ConfigOption) => option.id === 'fast_mode' && option.options.length === 2 && option.options.some(choice => choice.value === 'on') && option.options.some(choice => choice.value === 'off');

function OptionSubmenu({ option, disabled, browsingOnly = false, onChange }: { option: ConfigOption; disabled: boolean; browsingOnly?: boolean; onChange: (value: string) => void }) {
  return <MenuSub>
    {option.id === 'provider'
      ? <MenuSubTrigger disabled={disabled && !browsingOnly} className="handwork-option-row handwork-provider-header" aria-label={`Provider: ${choiceLabel(option)}`}>
        <span className="handwork-provider-mark"><ProviderLogo provider={option.currentValue} size={15} /></span><span className="handwork-provider-current">{choiceLabel(option)}</span><span className="handwork-option-value">Switch</span>
      </MenuSubTrigger>
      : <MenuSubTrigger disabled={disabled} className="handwork-option-row" aria-label={optionName(option)}>
        <span>{optionName(option)}</span><span className="handwork-option-value">{choiceLabel(option)}</span>
      </MenuSubTrigger>}
    <MenuSubPopup className="handwork-option-submenu" aria-label={option.name || option.id}>
      <MenuRadioGroup value={option.currentValue} onValueChange={value => onChange(String(value))}>
        {option.options.map(choice => <MenuRadioItem key={choice.value} value={choice.value} disabled={disabled} closeOnClick>
          <span className="handwork-provider-choice">{option.id === 'provider' && <ProviderLogo provider={choice.value} />}<span className="handwork-option-name">{displayChoice(option.id, choice.name)}</span></span>
          {choice.description && <span className="handwork-option-description">{choice.description}</span>}
        </MenuRadioItem>)}
      </MenuRadioGroup>
    </MenuSubPopup>
  </MenuSub>;
}

/** Effort, as a scale you can see all of: low at the start, the provider's own choice set apart. */
function EffortScale({ option, disabled, onChange }: { option: ConfigOption; disabled: boolean; onChange: (value: string) => void }) {
  const neutral = option.options.find(isNeutral);
  const steps = option.options.filter(choice => choice !== neutral);
  const level = steps.findIndex(choice => choice.value === option.currentValue);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemradio"]'));
    const next = items[items.indexOf(document.activeElement as HTMLElement) + (event.key === 'ArrowRight' ? 1 : -1)];
    event.preventDefault(); event.stopPropagation();
    next?.focus();
  };
  return <MenuPrimitive.RadioGroup className="handwork-scale" aria-label={optionName(option)} value={option.currentValue} onValueChange={value => onChange(String(value))} disabled={disabled} onKeyDown={onKeyDown}>
    <span className="handwork-scale-head" aria-hidden><span>{optionName(option)}</span>{level >= 0 && <b key={option.currentValue}>{choiceLabel(option)}</b>}</span>
    <span className="handwork-scale-row">
      {neutral && <MenuPrimitive.RadioItem value={neutral.value} closeOnClick={false} className="handwork-scale-auto" aria-label={displayChoice(option.id, neutral.name)} aria-description={neutral.description} >{displayChoice(option.id, neutral.name)}</MenuPrimitive.RadioItem>}
      <span className="handwork-scale-steps">
        {steps.map((choice, at) => <MenuPrimitive.RadioItem key={choice.value} value={choice.value} closeOnClick={false} className="handwork-scale-step" data-filled={at <= level || undefined} aria-label={displayChoice(option.id, choice.name)} aria-description={choice.description} title={displayChoice(option.id, choice.name)}><i aria-hidden /></MenuPrimitive.RadioItem>)}
      </span>
    </span>
  </MenuPrimitive.RadioGroup>;
}

const isScale = (option: ConfigOption) => option.id === 'effort' && option.options.filter(choice => !isNeutral(choice)).length > 1;

/** Opening the menu brings the current model into view, centered when the list scrolls. */
function revealCurrent(list: HTMLDivElement | null) {
  if (!list) return;
  window.requestAnimationFrame(() => {
    const current = list.querySelector<HTMLElement>('[aria-checked="true"]');
    if (current) list.scrollTop = Math.max(0, current.offsetTop - list.offsetTop - (list.clientHeight - current.offsetHeight) / 2);
  });
}

export function ComposerOptions({ options, disabled, browsingOnly = false, syncing = false, onChange }: {
  options: ConfigOption[]; disabled: boolean; browsingOnly?: boolean; syncing?: boolean; onChange: (id: string, value: string) => void;
  /** Accepted for callers that still pass them; the menu no longer shows shortcuts or a favorite toggle. */
  shortcuts?: { favorites: ModelShortcut[]; frequent: ModelShortcut[]; favorite: boolean };
  onChooseModel?: (model: ModelShortcut) => void; onFavorite?: (favorite: boolean) => void;
}) {
  const model = options.find(option => option.id === 'model');
  const mode = options.find(option => option.id === 'mode');
  const currentMode = mode?.options.find(choice => choice.value === mode.currentValue);
  const currentReach = currentMode && permissionReach(currentMode);
  const CurrentIcon = currentReach?.icon;
  const provider = options.find(option => option.id === 'provider');
  const modelLabel = model ? choiceLabel(model) : provider ? choiceLabel(provider) : 'Model';
  const settings = options.filter(option => !['mode', 'model', 'provider'].includes(option.id))
    .sort((a, b) => Number(a.id === 'fast_mode') - Number(b.id === 'fast_mode'));
  const rows = model ? modelRows(model.options, modelDisplayName) : [];
  const details = new Map(rows.map(({ choice }) => {
    const profile = modelProfile(provider?.currentValue || '', choice.value);
    return [choice.value, profile ? `${modelProfiles[profile].label}: ${modelProfiles[profile].detail}` : choice.description];
  }));
  // A note on every row or on none: a half-annotated list reads as broken.
  const annotated = rows.length > 0 && rows.every(({ choice }) => details.get(choice.value));
  const indexed = rows.some(row => row.version);
  const effort = settings.find(isScale);
  const effortChoice = effort?.options.find(choice => choice.value === effort.currentValue);
  const effortLabel = effort && effortChoice && !isNeutral(effortChoice) ? choiceLabel(effort) : '';
  return <>
    {(model || provider || settings.length > 0) && <Menu>
      <MenuTrigger render={<Button type="button" variant="ghost" size="sm" disabled={disabled && !browsingOnly} aria-label="Model options" className="handwork-model-trigger" />}>
        {provider && <ProviderLogo provider={provider.currentValue} size={14} />}<span>{modelLabel}</span>{effortLabel && <span className="handwork-trigger-effort">{effortLabel}</span>}<ChevronDown aria-hidden width={14} height={14} />
      </MenuTrigger>
      <MenuPopup side="top" align="end" sideOffset={12} className="handwork-model-options" aria-label="Model options">
        {provider && <OptionSubmenu option={provider} disabled={disabled} browsingOnly={browsingOnly} onChange={value => onChange(provider.id, value)} />}
        {model && <div className="handwork-model-scroll" ref={revealCurrent}>
          <MenuGroup aria-label="Models">
            <MenuRadioGroup className="handwork-model-list" data-indexed={indexed || undefined} value={model.currentValue} onValueChange={value => onChange(model.id, String(value))}>
              {rows.map(({ choice, label, name, version, opens }) =>
                <MenuRadioItem key={choice.value} value={choice.value} label={label} aria-label={label} aria-description={details.get(choice.value)} disabled={disabled || syncing} closeOnClick className="handwork-model-item" data-opens={opens || undefined}>
                  <span className="handwork-model-choice">
                    {version && <span className="handwork-model-version" aria-hidden>{version}</span>}
                    <span className="handwork-model-text"><span className="handwork-option-name">{name}</span>{annotated && <span className="handwork-option-description">{details.get(choice.value)}</span>}</span>
                  </span>
                </MenuRadioItem>)}
            </MenuRadioGroup>
          </MenuGroup>
        </div>}
        {settings.length > 0 && <div className="handwork-model-footer">
          {settings.filter(option => !isSwitch(option)).map(option => isScale(option) ? <EffortScale key={option.id} option={option} disabled={disabled} onChange={value => onChange(option.id, value)} /> : <OptionSubmenu key={option.id} option={option} disabled={disabled || syncing} onChange={value => onChange(option.id, value)} />)}
          {settings.filter(isSwitch).map(option => <MenuCheckboxItem key={option.id} disabled={disabled || syncing} checked={option.currentValue === 'on'} onCheckedChange={checked => onChange(option.id, checked ? 'on' : 'off')} closeOnClick={false} className="handwork-option-row handwork-model-switch-row" aria-label={optionName(option)}>
            <span>{optionName(option)}</span><span className="handwork-menu-switch" data-on={option.currentValue === 'on' || undefined} aria-hidden />
          </MenuCheckboxItem>)}
        </div>}
      </MenuPopup>
    </Menu>}
    {mode && <Menu>
      <MenuTrigger render={<Button type="button" variant="ghost" size="sm" className="handwork-permission-trigger" data-tone={currentReach?.tone} disabled={disabled || syncing} aria-label={`Permissions: ${choiceLabel(mode)}`} />}>
        {CurrentIcon && <CurrentIcon aria-hidden width={14} height={14} strokeWidth={1.75} />}<span>{choiceLabel(mode)}</span><ChevronDown aria-hidden width={14} height={14} />
      </MenuTrigger>
      <MenuPopup side="top" align="end" sideOffset={12} aria-label="Permissions" className="handwork-permission-options">
        <MenuGroup aria-label="Permissions for this session">
          <div className="handwork-permission-head"><span>Permissions</span><span>This chat only</span></div>
          <MenuRadioGroup value={mode.currentValue} onValueChange={value => onChange(mode.id, String(value))}>
            {mode.options.map(choice => {
              const { icon: Icon, reach, tone } = permissionReach(choice);
              return <MenuRadioItem key={choice.value} value={choice.value} disabled={disabled || syncing} closeOnClick data-tone={tone} aria-label={choice.name} aria-description={choice.description}>
                <span className="handwork-permission-choice">
                  <span className="handwork-permission-icon" aria-hidden><Icon width={17} height={17} strokeWidth={1.75} /></span>
                  <span className="handwork-permission-text"><span>{choice.name}</span>{choice.description && <span className="handwork-option-description">{choice.description}</span>}</span>
                  {reach > 0 && <span className="handwork-permission-reach" aria-hidden>{[1, 2, 3, 4, 5].map(step => <i key={step} data-lit={step <= reach || undefined} />)}</span>}
                </span>
              </MenuRadioItem>;
            })}
          </MenuRadioGroup>
        </MenuGroup>
      </MenuPopup>
    </Menu>}
  </>;
}

export async function chooseTheme(next: 'system' | 'light' | 'dark') {
  if (window.handwork?.updateSettings) {
    try { const result = await window.handwork.updateSettings('app', { theme: next }); applyAppearance(result.app); }
    catch (error) { window.dispatchEvent(new CustomEvent('handwork:settings-error', { detail: String(error) })); }
  } else applyAppearance({ ...savedAppearance(), theme: next });
}

export function HandworkTheme({ compact = true }: { compact?: boolean }) {
  const readTheme = () => typeof document !== 'undefined' ? savedAppearance().theme : 'system';
  const [theme, setTheme] = useState(readTheme);
  useEffect(() => {
    const sync = () => setTheme(readTheme());
    window.addEventListener('handwork:theme', sync);
    return () => window.removeEventListener('handwork:theme', sync);
  }, []);
  const choose = chooseTheme;
  return <div className="handwork-theme-switcher" role="group" aria-label="Color theme">
    {[{ id: 'system' as const, label: 'System theme', Icon: Monitor }, { id: 'light' as const, label: 'Light theme', Icon: Sun }, { id: 'dark' as const, label: 'Dark theme', Icon: Moon }].map(({ id, label, Icon }) =>
      <Button key={id} type="button" variant={theme === id ? 'secondary' : 'ghost'} size={compact ? 'icon-sm' : 'sm'} aria-label={label} title={label} aria-pressed={theme === id} onClick={() => choose(id)}>
        <Icon aria-hidden width={16} height={16} />{!compact && <span>{id === 'light' ? 'Light' : id === 'dark' ? 'Dark' : 'System'}</span>}
      </Button>)}
  </div>;
}
