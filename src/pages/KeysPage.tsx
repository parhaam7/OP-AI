import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  KeyRound,
  Plus,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  getActiveRolesForUser,
  getKeyModels,
  getKeyState,
  getRoleModels,
} from '../domain/logic.ts';
import { DAY } from '../domain/seed.ts';
import { formatDate, formatNum } from '../domain/i18n.ts';
import type { ApiKey } from '../domain/types.ts';
import {
  CopyField,
  Drawer,
  EmptyState,
  ModelChips,
  PageHeader,
  SegmentedControl,
} from '../components/ui/Primitives.tsx';

type CliClient = 'claude' | 'codex' | 'opencode';
type OsKind = 'unix' | 'cmd' | 'ps';

export const KeysPage: React.FC<{ initialTab?: string }> = ({ initialTab }) => {
  const { db, updateDb, currentUser, addAudit, showToast, copyToClipboard, lang, latinDigits, tr, loc } =
    useApp();

  const now = Date.now();
  const activeRoles = useMemo(
    () => (currentUser ? getActiveRolesForUser(db, currentUser.id, now) : []),
    [db, currentUser, now]
  );
  const myKeys = useMemo(
    () => (currentUser ? db.keys.filter((k) => k.user === currentUser.id) : []),
    [db.keys, currentUser]
  );

  // Create Key Drawer
  const [createOpen, setCreateOpen] = useState(initialTab === 'create');
  const [keyName, setKeyName] = useState('');
  const [roleId, setRoleId] = useState(activeRoles[0]?.id || '');
  const [scopeMode, setScopeMode] = useState<'all' | 'pick'>('all');
  const [pickedModels, setPickedModels] = useState<string[]>([]);
  const [showLimits, setShowLimits] = useState(false);
  const [dailyCap, setDailyCap] = useState('');
  const [weeklyCap, setWeeklyCap] = useState('');
  const [expiryDays, setExpiryDays] = useState('90');
  const [newKeySecret, setNewKeySecret] = useState<string | null>(null);

  // Use Key Guide Drawer
  const [guideKey, setGuideKey] = useState<ApiKey | null>(null);
  const [cliClient, setCliClient] = useState<CliClient>('claude');
  const [osKind, setOsKind] = useState<OsKind>('unix');

  useEffect(() => {
    if (initialTab === 'use-guide' && myKeys[0]) {
      setGuideKey(myKeys[0]);
    }
  }, [initialTab, myKeys]);

  const selectedRole = activeRoles.find((r) => r.id === roleId) || activeRoles[0];
  const roleAllowedModels = selectedRole ? getRoleModels(db, selectedRole) : [];

  const handleCreateKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !selectedRole || !keyName.trim()) return;
    const rand = Array.from({ length: 24 }, () =>
      'abcdef0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 42)]
    ).join('');
    const secret = `sk-onprem-${rand}`;
    const exp = Number(expiryDays) > 0 ? Date.now() + Number(expiryDays) * DAY : null;
    const newKey: ApiKey = {
      id: `key-${Date.now()}`,
      user: currentUser.id,
      roleId: selectedRole.id,
      name: keyName.trim(),
      mode: scopeMode,
      models: scopeMode === 'pick' ? pickedModels : [],
      total: null,
      five: null,
      daily: Number(dailyCap) > 0 ? Number(dailyCap) : null,
      weekly: Number(weeklyCap) > 0 ? Number(weeklyCap) : null,
      active: true,
      secret,
      created: Date.now(),
      expires: exp,
    };
    updateDb((prev) => ({ ...prev, keys: [newKey, ...prev.keys] }));
    addAudit('key.create', [`Created personal API key "${newKey.name}"`, `ساخت کلید شخصی «${newKey.name}»`], {
      method: 'POST',
      targetUserId: currentUser.id,
    });
    setNewKeySecret(secret);
    setKeyName('');
    setPickedModels([]);
  };

  const buildCliSnippet = (key: ApiKey): string => {
    const models = getKeyModels(db, key);
    const firstModel = models[0] || 'gpt-4o (ASTRA)';
    const baseUrl = db.settings.gateway;
    const placeholder = `sk-onprem-...${key.secret.slice(-4)}`;

    if (cliClient === 'claude') {
      if (osKind === 'cmd') {
        return `set ANTHROPIC_BASE_URL=${baseUrl}\nset ANTHROPIC_API_KEY=${placeholder}\nclaude --model "${firstModel}"`;
      }
      if (osKind === 'ps') {
        return `$env:ANTHROPIC_BASE_URL="${baseUrl}"\n$env:ANTHROPIC_API_KEY="${placeholder}"\nclaude --model "${firstModel}"`;
      }
      return `export ANTHROPIC_BASE_URL="${baseUrl}"\nexport ANTHROPIC_API_KEY="${placeholder}"\nclaude --model "${firstModel}"`;
    }

    if (cliClient === 'codex') {
      if (osKind === 'cmd') {
        return `set OPENAI_BASE_URL=${baseUrl}\nset OPENAI_API_KEY=${placeholder}\ncodex --model "${firstModel}"`;
      }
      if (osKind === 'ps') {
        return `$env:OPENAI_BASE_URL="${baseUrl}"\n$env:OPENAI_API_KEY="${placeholder}"\ncodex --model "${firstModel}"`;
      }
      return `export OPENAI_BASE_URL="${baseUrl}"\nexport OPENAI_API_KEY="${placeholder}"\ncodex --model "${firstModel}"`;
    }

    // OpenCode config
    return JSON.stringify(
      {
        provider: {
          onprem: {
            baseURL: baseUrl,
            apiKey: placeholder,
            models: models.reduce<Record<string, { name: string }>>((acc, id) => {
              acc[id] = { name: id };
              return acc;
            }, {}),
          },
        },
        model: `onprem/${firstModel}`,
      },
      null,
      2
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={tr('My API Keys', 'کلیدهای API من')}
        subtitle={tr(
          'Create personal keys scoped to your assigned AI rules and connect them to your developer tools.',
          'کلیدهای شخصی متصل به قوانین مجاز خود بسازید و به ابزارهای برنامه‌نویسی متصل کنید.'
        )}
        actions={
            <button
              type="button"
              disabled={activeRoles.length === 0}
              onClick={() => {
                setNewKeySecret(null);
                setRoleId(activeRoles[0]?.id || '');
                setCreateOpen(true);
              }}
              className="m3-btn-filled inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold disabled:opacity-45"
            >
              <Plus className="h-4 w-4" />
              <span>{tr('Create API Key', 'ساخت کلید جدید')}</span>
            </button>
          }
        />

        <div className="m3-card p-5">
          <CopyField label={tr('Gateway Base URL', 'نشانی پایه درگاه')} value={db.settings.gateway} />
        </div>

        <div className="m3-card overflow-hidden">
        {myKeys.length === 0 ? (
          <EmptyState
            title={tr('No personal API keys yet', 'هنوز کلید API نساخته‌اید')}
            description={tr(
              'Create a key to start using your assigned AI models from terminal tools or SDKs.',
              'یک کلید بسازید تا از مدل‌های مجاز خود در ترمینال یا SDK استفاده کنید.'
            )}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[11px] text-[var(--m3-text-secondary)]">
                  <th className="px-4 py-3 text-start">{tr('Name', 'نام کلید')}</th>
                  <th className="px-3 py-3 text-start">{tr('Rule', 'قانون')}</th>
                  <th className="px-3 py-3 text-start">{tr('Allowed Models', 'مدل‌های مجاز')}</th>
                  <th className="px-3 py-3 text-start">{tr('Expires', 'انقضا')}</th>
                  <th className="px-3 py-3 text-start">{tr('Status', 'وضعیت')}</th>
                  <th className="px-4 py-3 text-end">{tr('Actions', 'اقدامات')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                {myKeys.map((k) => {
                  const role = db.roles.find((r) => r.id === k.roleId);
                  const state = getKeyState(db, k, now);
                  const models = getKeyModels(db, k);
                  return (
                    <tr key={k.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{k.name}</div>
                        <div className="font-mono text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                          sk-•••• {k.secret.slice(-4)}
                        </div>
                      </td>
                      <td className="px-3 py-3">{loc(role?.name)}</td>
                      <td className="max-w-[260px] px-3 py-3">
                        <ModelChips models={models} max={3} />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-[var(--m3-text-secondary)]">
                        {k.expires
                          ? formatDate(k.expires, lang, latinDigits, db.settings.timezone)
                          : tr('Never', 'بدون انقضا')}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={
                            state === 'active'
                              ? 'font-medium text-[var(--m3-success)]'
                              : state === 'revoked'
                              ? 'font-medium text-[var(--m3-error)]'
                              : 'text-[var(--m3-warning)]'
                          }
                        >
                          {state}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setGuideKey(k)}
                            className="m3-btn-tonal inline-flex items-center gap-1 px-3 py-1.5 text-[11px]"
                          >
                            <Terminal className="h-3.5 w-3.5" />
                            <span>{tr('Use Key', 'اتصال کلید')}</span>
                          </button>
                          {k.active && (
                            <button
                              type="button"
                              onClick={() => {
                                updateDb((prev) => ({
                                  ...prev,
                                  keys: prev.keys.map((x) =>
                                    x.id === k.id ? { ...x, active: false } : x
                                  ),
                                }));
                                showToast(tr('API key revoked', 'کلید لغو شد'));
                              }}
                              aria-label={tr('Revoke key', 'لغو کلید')}
                              className="rounded-lg p-1.5 text-[var(--m3-text-muted)] hover:bg-[var(--m3-error-bg)] hover:text-[var(--m3-error)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Key Drawer */}
      <Drawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={tr('Create Personal API Key', 'ساخت کلید شخصی API')}
        subtitle={tr(
          'Your full secret key is shown once upon creation.',
          'مقدار کامل کلید تنها یک بار هنگام ساخت نمایش داده می‌شود.'
        )}
      >
        {newKeySecret ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-[var(--m3-success-bg)] p-4 text-xs text-[var(--m3-success)]">
              <div className="font-semibold">{tr('Key created!', 'کلید با موفقیت ساخته شد!')}</div>
              <p className="mt-1">
                {tr(
                  'Copy and store this key safely now — for security, it will never be shown in full again.',
                  'این کلید را همین حالا کپی و ذخیره کنید؛ به دلایل امنیتی دیگر به صورت کامل نمایش داده نخواهد شد.'
                )}
              </p>
            </div>
            <CopyField label={tr('Your Personal API Key', 'کلید API شما')} value={newKeySecret} />
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="w-full rounded-xl bg-[var(--m3-primary)] py-2.5 text-xs font-semibold text-white"
            >
              {tr('I have saved my key', 'کلید را ذخیره کردم')}
            </button>
          </div>
        ) : (
          <form onSubmit={handleCreateKey} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium">{tr('Key Name', 'نام کلید')}</label>
              <input
                type="text"
                required
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                placeholder={tr('e.g. MacBook Claude Code', 'مثلاً لپ‌تاپ کاری')}
                className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">{tr('Bind to AI Rule', 'متصل به قانون')}</label>
              <select
                value={selectedRole?.id || ''}
                onChange={(e) => setRoleId(e.target.value)}
                className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
              >
                {activeRoles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {loc(r.name)} ({formatNum(getRoleModels(db, r).length, lang, latinDigits)}{' '}
                    {tr('models', 'مدل')})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium">{tr('Model Scope', 'محدوده مدل‌ها')}</div>
              <SegmentedControl
                size="sm"
                value={scopeMode}
                onChange={setScopeMode}
                options={[
                  { id: 'all', label: tr('All rule models', 'همه مدل‌های قانون') },
                  { id: 'pick', label: tr('Select subset', 'انتخاب زیرمجموعه') },
                ]}
              />
              {scopeMode === 'pick' && (
                <div className="space-y-1.5 pt-1">
                  {roleAllowedModels.map((m) => (
                    <label
                      key={m}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--m3-outline-subtle)] px-3 py-1.5 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={pickedModels.includes(m)}
                        onChange={(e) =>
                          setPickedModels((prev) =>
                            e.target.checked ? [...prev, m] : prev.filter((x) => x !== m)
                          )
                        }
                        className="accent-[var(--m3-primary)]"
                      />
                      <span className="font-mono ltr-isolate">{m}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[var(--m3-outline-subtle)] pt-3">
              <button
                type="button"
                onClick={() => setShowLimits((v) => !v)}
                className="flex w-full items-center justify-between text-xs font-semibold text-[var(--m3-text-secondary)]"
              >
                <span>{tr('Optional key limits & expiry', 'محدودیت و انقضای اختیاری کلید')}</span>
                {showLimits ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {showLimits && (
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px]">{tr('Daily USD', 'روزانه دلار')}</label>
                    <input
                      type="number"
                      dir="ltr"
                      value={dailyCap}
                      onChange={(e) => setDailyCap(e.target.value)}
                      className="w-full rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px]">{tr('Weekly USD', 'هفتگی دلار')}</label>
                    <input
                      type="number"
                      dir="ltr"
                      value={weeklyCap}
                      onChange={(e) => setWeeklyCap(e.target.value)}
                      className="w-full rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px]">{tr('Expires (days)', 'انقضا (روز)')}</label>
                    <input
                      type="number"
                      dir="ltr"
                      value={expiryDays}
                      onChange={(e) => setExpiryDays(e.target.value)}
                      className="w-full rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-xl px-4 py-2 text-xs text-[var(--m3-text-secondary)]"
              >
                {tr('Cancel', 'انصراف')}
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--m3-primary)] px-4 py-2 text-xs font-semibold text-white"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{tr('Create Key', 'ایجاد کلید')}</span>
              </button>
            </div>
          </form>
        )}
      </Drawer>

      {/* Interactive Use Key Guide Drawer */}
      <Drawer
        open={Boolean(guideKey)}
        onClose={() => setGuideKey(null)}
        title={tr(`Use Key · ${guideKey?.name || ''}`, `راهنمای اتصال · ${guideKey?.name || ''}`)}
        subtitle={tr(
          'Copy-ready setup using only the models allowed for this key.',
          'پیکربندی آماده کپی تنها با مدل‌های مجاز برای همین کلید.'
        )}
      >
        {guideKey && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl
                size="sm"
                value={cliClient}
                onChange={setCliClient}
                options={[
                  { id: 'claude', label: 'Claude Code' },
                  { id: 'codex', label: 'Codex CLI' },
                  { id: 'opencode', label: 'OpenCode' },
                ]}
              />
              {cliClient !== 'opencode' && (
                <SegmentedControl
                  size="sm"
                  value={osKind}
                  onChange={setOsKind}
                  options={[
                    { id: 'unix', label: 'macOS / Linux' },
                    { id: 'cmd', label: 'Windows CMD' },
                    { id: 'ps', label: 'PowerShell' },
                  ]}
                />
              )}
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-[var(--m3-text-secondary)]">
                {tr('Allowed models for this key', 'مدل‌های مجاز این کلید')}
              </div>
              <ModelChips models={getKeyModels(db, guideKey)} max={10} />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">
                  {cliClient === 'opencode'
                    ? 'opencode.json'
                    : tr('Terminal command', 'دستور ترمینال')}
                </span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(buildCliSnippet(guideKey))}
                  className="font-medium text-[var(--m3-primary)] hover:underline"
                >
                  {tr('Copy snippet', 'کپی کد')}
                </button>
              </div>
              <pre
                dir="ltr"
                className="overflow-x-auto rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-4 font-mono text-xs leading-relaxed text-[var(--m3-text)]"
              >
                {buildCliSnippet(guideKey)}
              </pre>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
