import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Pencil,
  Plus,
  Save,
  Shield,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  buildInitialRuleModelSelection,
  computeTotals,
  getActiveRolesForUser,
  getKeyModels,
  getKeyRuleIds,
  getKeyState,
  getRoleModels,
  getUserTotalAllocatedBudget,
  roleHasCloudModels,
  roleHasLocalModels,
  sortUserRolesByPriority,
} from '../domain/logic.ts';
import { DAY } from '../domain/seed.ts';
import { formatCompact, formatDate, formatNum, formatUsd } from '../domain/i18n.ts';
import type { ApiKey } from '../domain/types.ts';
import {
  ConfirmModal,
  CopyField,
  Drawer,
  EmptyState,
  ModelChips,
  PageHeader,
  SegmentedControl,
  Switch,
} from '../components/ui/Primitives.tsx';
import { TablePagination, usePagination } from '../components/ui/Pagination.tsx';

type CliClient = 'claude' | 'codex' | 'opencode';
type OsKind = 'unix' | 'cmd' | 'ps';

export const KeysPage: React.FC<{ initialTab?: string }> = ({ initialTab }) => {
  const {
    db,
    updateDb,
    currentUser,
    navigate,
    addAudit,
    showToast,
    copyToClipboard,
    lang,
    latinDigits,
    tr,
    loc,
  } = useApp();

  const now = Date.now();
  const activeRoles = useMemo(
    () =>
      currentUser
        ? sortUserRolesByPriority(
            getActiveRolesForUser(db, currentUser.id, now),
            currentUser.rulePriorityOrder
          )
        : [],
    [db, currentUser, now]
  );

  const myKeys = useMemo(
    () => (currentUser ? db.keys.filter((k) => k.user === currentUser.id) : []),
    [db.keys, currentUser]
  );

  const keysPagination = usePagination(myKeys);

  const totalBudget = useMemo(
    () => (currentUser ? getUserTotalAllocatedBudget(db, currentUser.id, now) : null),
    [db, currentUser, now]
  );

  // Create / Edit Key Drawer — v1.3 Multi-Rule Grouped Model Selection
  const [createOpen, setCreateOpen] = useState(initialTab === 'create');
  const [editingKey, setEditingKey] = useState<ApiKey | null>(null);
  const [keyName, setKeyName] = useState('');
  const [selectedRuleModels, setSelectedRuleModels] = useState<Record<string, string[]>>({});
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [showLimits, setShowLimits] = useState(false);
  const [dailyCap, setDailyCap] = useState('');
  const [weeklyCap, setWeeklyCap] = useState('');
  const [totalCap, setTotalCap] = useState('');
  const [expiryDays, setExpiryDays] = useState('90');
  const [expiryDate, setExpiryDate] = useState('');
  const [newKeySecret, setNewKeySecret] = useState<string | null>(null);
  const [deleteKeyTarget, setDeleteKeyTarget] = useState<ApiKey | null>(null);

  // Use Key Guide Drawer
  const [guideKey, setGuideKey] = useState<ApiKey | null>(null);
  const [cliClient, setCliClient] = useState<CliClient>('claude');
  const [osKind, setOsKind] = useState<OsKind>('unix');

  useEffect(() => {
    if (initialTab === 'use-guide' && myKeys[0]) {
      setGuideKey(myKeys[0]);
    }
  }, [initialTab, myKeys]);

  // Seed initial selection when opening the drawer in Create mode
  const initDefaultRuleSelection = () => {
    const initial: Record<string, string[]> = {};
    if (activeRoles[0]) {
      initial[activeRoles[0].id] = getRoleModels(db, activeRoles[0]);
    }
    setSelectedRuleModels(initial);
    setSelectionError(null);
  };

  const openCreateDrawer = () => {
    setEditingKey(null);
    setNewKeySecret(null);
    setKeyName('');
    setDailyCap('');
    setWeeklyCap('');
    setTotalCap('');
    setExpiryDays('90');
    setExpiryDate('');
    setShowLimits(false);
    initDefaultRuleSelection();
    setCreateOpen(true);
  };

  const openEditDrawer = (key: ApiKey) => {
    setEditingKey(key);
    setNewKeySecret(null);
    setKeyName(key.name);
    setSelectedRuleModels(
      buildInitialRuleModelSelection(
        db,
        key,
        activeRoles.map((r) => r.id)
      )
    );
    setDailyCap(key.daily ? String(key.daily) : '');
    setWeeklyCap(key.weekly ? String(key.weekly) : '');
    setTotalCap(key.total ? String(key.total) : '');
    setExpiryDate(key.expires ? new Date(key.expires).toISOString().slice(0, 10) : '');
    setShowLimits(Boolean(key.daily || key.weekly || key.total || key.expires));
    setSelectionError(null);
    setCreateOpen(true);
  };

  useEffect(() => {
    if (
      createOpen &&
      !editingKey &&
      Object.keys(selectedRuleModels).length === 0 &&
      activeRoles.length > 0 &&
      !newKeySecret
    ) {
      initDefaultRuleSelection();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createOpen, editingKey, activeRoles.length]);

  const toggleModelInRule = (ruleId: string, modelId: string) => {
    setSelectionError(null);
    setSelectedRuleModels((prev) => {
      const list = prev[ruleId] || [];
      const exists = list.includes(modelId);
      const nextList = exists ? list.filter((x) => x !== modelId) : [...list, modelId];
      const next = { ...prev };
      if (nextList.length === 0) {
        delete next[ruleId];
      } else {
        next[ruleId] = nextList;
      }
      return next;
    });
  };

  const toggleAllInRule = (ruleId: string, allRuleModels: string[]) => {
    setSelectionError(null);
    setSelectedRuleModels((prev) => {
      const current = prev[ruleId] || [];
      const allSelected =
        allRuleModels.length > 0 && allRuleModels.every((m) => current.includes(m));
      const next = { ...prev };
      if (allSelected) {
        delete next[ruleId];
      } else {
        next[ruleId] = [...allRuleModels];
      }
      return next;
    });
  };

  const selectAllAcrossRules = () => {
    setSelectionError(null);
    const all: Record<string, string[]> = {};
    for (const r of activeRoles) {
      const ms = getRoleModels(db, r);
      if (ms.length > 0) all[r.id] = ms;
    }
    setSelectedRuleModels(all);
  };

  const clearAllSelections = () => {
    setSelectedRuleModels({});
  };

  const selectionStats = useMemo(() => {
    let totalChecks = 0;
    let rulesCount = 0;
    const unique = new Set<string>();
    for (const [, models] of Object.entries(selectedRuleModels)) {
      if (models.length > 0) {
        rulesCount++;
        totalChecks += models.length;
        models.forEach((m) => unique.add(m));
      }
    }
    return { totalChecks, rulesCount, uniqueCount: unique.size };
  }, [selectedRuleModels]);

  const handleToggleKeyActive = (key: ApiKey, nextActive: boolean) => {
    if (!currentUser) return;
    const prevActive = key.active;
    updateDb((prev) => ({
      ...prev,
      keys: prev.keys.map((x) => (x.id === key.id ? { ...x, active: nextActive } : x)),
    }));
    addAudit(
      nextActive ? 'key.enable' : 'key.disable',
      [
        `${nextActive ? 'Activated' : 'Disabled'} personal API key "${key.name}"`,
        `${nextActive ? 'فعال‌سازی' : 'غیرفعال‌سازی'} کلید شخصی «${key.name}»`,
      ],
      {
        method: 'PATCH',
        targetUserId: currentUser.id,
      }
    );
    showToast(
      nextActive
        ? tr(`Key "${key.name}" activated`, `کلید «${key.name}» فعال شد`)
        : tr(`Key "${key.name}" disabled`, `کلید «${key.name}» غیرفعال شد`),
      {
        undo: () => {
          updateDb((prev) => ({
            ...prev,
            keys: prev.keys.map((x) => (x.id === key.id ? { ...x, active: prevActive } : x)),
          }));
        },
      }
    );
  };

  const handleConfirmDeleteKey = () => {
    if (!deleteKeyTarget || !currentUser) return;
    const target = deleteKeyTarget;
    updateDb((prev) => ({
      ...prev,
      keys: prev.keys.filter((x) => x.id !== target.id),
    }));
    addAudit(
      'key.delete',
      [
        `Deleted personal API key "${target.name}"`,
        `حذف دائم کلید شخصی «${target.name}»`,
      ],
      {
        method: 'DELETE',
        targetUserId: currentUser.id,
      }
    );
    showToast(tr(`Key "${target.name}" deleted`, `کلید «${target.name}» حذف شد`));
    setDeleteKeyTarget(null);
  };

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !keyName.trim()) return;

    const cleanedRuleModels: Record<string, string[]> = {};
    const flatModels: string[] = [];
    for (const r of activeRoles) {
      const picked = (selectedRuleModels[r.id] || []).filter(Boolean);
      if (picked.length > 0) {
        cleanedRuleModels[r.id] = picked;
        for (const m of picked) {
          if (!flatModels.includes(m)) flatModels.push(m);
        }
      }
    }

    const selectedRuleIds = Object.keys(cleanedRuleModels);
    if (selectedRuleIds.length === 0 || flatModels.length === 0) {
      setSelectionError(
        tr(
          'Select at least one model from your assigned rules.',
          'حداقل یک مدل از قوانین خود انتخاب کنید.'
        )
      );
      return;
    }

    const parsedDaily = Number(dailyCap) > 0 ? Number(dailyCap) : null;
    const parsedWeekly = Number(weeklyCap) > 0 ? Number(weeklyCap) : null;
    const parsedTotal = Number(totalCap) > 0 ? Number(totalCap) : null;

    if (editingKey) {
      let nextExpires: number | null = null;
      if (expiryDate.trim()) {
        const parsedTs = new Date(`${expiryDate.trim()}T23:59:59`).getTime();
        if (!Number.isNaN(parsedTs)) nextExpires = parsedTs;
      }

      const updatedName = keyName.trim();
      updateDb((prev) => ({
        ...prev,
        keys: prev.keys.map((k) =>
          k.id === editingKey.id
            ? {
                ...k,
                name: updatedName,
                roleId: selectedRuleIds[0],
                ruleModels: cleanedRuleModels,
                mode: 'pick',
                models: flatModels,
                daily: parsedDaily,
                weekly: parsedWeekly,
                total: parsedTotal,
                expires: nextExpires,
              }
            : k
        ),
      }));
      addAudit(
        'key.update',
        [
          `Updated personal API key "${updatedName}" (${selectedRuleIds.length} rule(s), ${flatModels.length} model(s))`,
          `ویرایش کلید شخصی «${updatedName}» (${selectedRuleIds.length} قانون، ${flatModels.length} مدل)`,
        ],
        {
          method: 'PATCH',
          targetUserId: currentUser.id,
        }
      );
      showToast(tr('API key updated', 'کلید API به‌روزرسانی شد'));
      setCreateOpen(false);
      setEditingKey(null);
      setSelectionError(null);
      return;
    }

    const rand = Array.from({ length: 24 }, () =>
      'abcdef0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 42)]
    ).join('');
    const secret = `sk-onprem-${rand}`;
    const exp = Number(expiryDays) > 0 ? Date.now() + Number(expiryDays) * DAY : null;
    const newKey: ApiKey = {
      id: `key-${Date.now()}`,
      user: currentUser.id,
      roleId: selectedRuleIds[0],
      ruleModels: cleanedRuleModels,
      name: keyName.trim(),
      mode: 'pick',
      models: flatModels,
      total: parsedTotal,
      five: null,
      daily: parsedDaily,
      weekly: parsedWeekly,
      active: true,
      secret,
      created: Date.now(),
      expires: exp,
    };

    updateDb((prev) => ({ ...prev, keys: [newKey, ...prev.keys] }));
    addAudit(
      'key.create',
      [
        `Created personal API key "${newKey.name}" across ${selectedRuleIds.length} rule(s) (${flatModels.length} model(s))`,
        `ساخت کلید شخصی «${newKey.name}» برای ${selectedRuleIds.length} قانون (${flatModels.length} مدل)`,
      ],
      {
        method: 'POST',
        targetUserId: currentUser.id,
      }
    );
    setNewKeySecret(secret);
    setKeyName('');
    setSelectedRuleModels({});
    setSelectionError(null);
  };

  const buildCliSnippet = (key: ApiKey): string => {
    const models = getKeyModels(db, key);
    const firstModel = models[0] || 'gpt-4o';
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
          'Create personal keys with any combination of models across all your assigned AI rules.',
          'کلیدهای شخصی با ترکیب دلخواه مدل‌ها از تمام قوانین اختصاص‌یافته خود بسازید.'
        )}
        actions={
          <button
            type="button"
            disabled={activeRoles.length === 0}
            onClick={openCreateDrawer}
            className="m3-btn-filled inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold disabled:opacity-45"
          >
            <Plus className="h-4 w-4" />
            <span>{tr('Create API Key', 'ساخت کلید جدید')}</span>
          </button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="m3-card p-5 lg:col-span-2">
          <CopyField label={tr('Gateway Base URL', 'نشانی پایه درگاه')} value={db.settings.gateway} />
        </div>
        {totalBudget && (
          <div
            data-testid="my-keys-budget-summary"
            className="m3-card flex flex-col justify-center gap-2 p-5"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--m3-text-secondary)]">
              <span>{tr('Your Usage & Allocated Limit', 'مصرف و سقف بودجه شما')}</span>
              {totalBudget.totalDailyUsd > 0 && (
                <span className="font-mono text-[11px] font-semibold text-[var(--m3-primary)] tabular-nums">
                  {formatNum(
                    Math.min(
                      100,
                      Math.round((totalBudget.usedDailyUsd / totalBudget.totalDailyUsd) * 100)
                    ),
                    lang,
                    latinDigits
                  )}
                  %
                </span>
              )}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-lg font-bold tabular-nums text-[var(--m3-text)] ltr-isolate">
                {formatUsd(totalBudget.usedDailyUsd, lang, latinDigits)}
              </span>
              <span className="font-mono text-xs text-[var(--m3-text-muted)] ltr-isolate">
                /{' '}
                {totalBudget.totalDailyUsd > 0
                  ? `${formatUsd(totalBudget.totalDailyUsd, lang, latinDigits)} ${tr('daily', 'روزانه')}`
                  : tr('Unlimited', 'نامحدود')}
              </span>
            </div>
            {totalBudget.totalDailyUsd > 0 && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--m3-surface-high)]">
                <div
                  className={`h-full rounded-full transition-all ${
                    totalBudget.usedDailyUsd >= totalBudget.totalDailyUsd
                      ? 'bg-[var(--m3-error)]'
                      : totalBudget.usedDailyUsd >= totalBudget.totalDailyUsd * 0.8
                      ? 'bg-[var(--m3-warning)]'
                      : 'bg-[var(--m3-primary)]'
                  }`}
                  style={{
                    width: `${Math.max(
                      2,
                      Math.min(
                        100,
                        Math.round((totalBudget.usedDailyUsd / totalBudget.totalDailyUsd) * 100)
                      )
                    )}%`,
                  }}
                />
              </div>
            )}
            <div className="text-[11px] text-[var(--m3-text-muted)] tabular-nums">
              {totalBudget.totalDailyLocalTokens > 0
                ? `${formatCompact(totalBudget.usedDailyLocalTokens, lang, latinDigits)} / ${formatCompact(
                    totalBudget.totalDailyLocalTokens,
                    lang,
                    latinDigits
                  )} ${tr('local tok today', 'توکن محلی امروز')}`
                : `${formatNum(totalBudget.activeRulesCount, lang, latinDigits)} ${tr(
                    'assigned rules',
                    'قانون فعال'
                  )}`}
              {totalBudget.totalMonthlyUsd > 0 && (
                <span className="ltr-isolate">
                  {' '}
                  · {formatUsd(totalBudget.totalMonthlyUsd, lang, latinDigits)}/{tr('mo', 'ماه')}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="m3-card overflow-hidden">
        {myKeys.length === 0 ? (
          <EmptyState
            title={tr('No personal API keys yet', 'هنوز کلید API نساخته‌اید')}
            description={tr(
              'Create a key to start using models from one or more of your assigned rules.',
              'یک کلید بسازید تا از مدل‌های یک یا چند قانون مجاز خود استفاده کنید.'
            )}
          />
        ) : (
          <div className="overflow-x-auto">
            <table data-testid="my-keys-table" className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[11px] text-[var(--m3-text-secondary)]">
                  <th className="px-4 py-3 text-start">{tr('Name', 'نام کلید')}</th>
                  <th className="px-3 py-3 text-start">{tr('Linked Rules', 'قوانین متصل')}</th>
                  <th className="min-w-[220px] px-3 py-3 text-start">
                    {tr('Usage & Defined Limit', 'مصرف و سقف تعریف‌شده')}
                  </th>
                  <th className="px-3 py-3 text-start">{tr('Expires', 'انقضا')}</th>
                  <th className="px-3 py-3 text-start">{tr('Status', 'وضعیت')}</th>
                  <th className="px-4 py-3 text-end">{tr('Actions', 'اقدامات')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                {keysPagination.items.map((k) => {
                  const ruleIds = getKeyRuleIds(k);
                  const linkedRoles = ruleIds
                    .map((id) => db.roles.find((r) => r.id === id))
                    .filter((r): r is NonNullable<typeof r> => Boolean(r));
                  const ruleNames = linkedRoles.map((r) => loc(r.name));
                  const state = getKeyState(db, k, now);

                  const keyAllRecords = db.usage.filter((r) => r.key === k.id);
                  const keyToday = computeTotals(
                    keyAllRecords.filter((r) => r.time >= now - DAY)
                  );
                  const keyWeek = computeTotals(
                    keyAllRecords.filter((r) => r.time >= now - 7 * DAY)
                  );
                  const key30d = computeTotals(
                    keyAllRecords.filter((r) => r.time >= now - 30 * DAY)
                  );
                  const keyTotal = computeTotals(keyAllRecords);

                  // Effective inherited rule limits when no per-key cap is set
                  const hasCustomKeyCap = Boolean(k.daily || k.weekly || k.total || k.five);
                  const inheritedDailyUsd = linkedRoles.reduce((sum, r) => sum + (r.daily || 0), 0);
                  const inheritedDailyLocalTok = linkedRoles.reduce(
                    (sum, r) => sum + (r.localLimits?.tokensPerDay || 0),
                    0
                  );

                  // Primary progress bar metric for this key
                  let barLabel = '';
                  let barUsedText = '';
                  let barCapText = '';
                  let barPct: number | null = null;
                  if (k.daily) {
                    barLabel = tr('Key daily limit', 'سقف روزانه کلید');
                    barUsedText = formatUsd(keyToday.cost, lang, latinDigits);
                    barCapText = formatUsd(k.daily, lang, latinDigits);
                    barPct = Math.min(100, Math.round((keyToday.cost / k.daily) * 100));
                  } else if (k.weekly) {
                    barLabel = tr('Key weekly limit', 'سقف هفتگی کلید');
                    barUsedText = formatUsd(keyWeek.cost, lang, latinDigits);
                    barCapText = formatUsd(k.weekly, lang, latinDigits);
                    barPct = Math.min(100, Math.round((keyWeek.cost / k.weekly) * 100));
                  } else if (k.total) {
                    barLabel = tr('Key total limit', 'سقف کل کلید');
                    barUsedText = formatUsd(keyTotal.cost, lang, latinDigits);
                    barCapText = formatUsd(k.total, lang, latinDigits);
                    barPct = Math.min(100, Math.round((keyTotal.cost / k.total) * 100));
                  } else if (inheritedDailyUsd > 0) {
                    barLabel = tr('Rule daily limit', 'سقف روزانه قانون');
                    barUsedText = formatUsd(keyToday.cost, lang, latinDigits);
                    barCapText = formatUsd(inheritedDailyUsd, lang, latinDigits);
                    barPct = Math.min(100, Math.round((keyToday.cost / inheritedDailyUsd) * 100));
                  } else if (inheritedDailyLocalTok > 0) {
                    barLabel = tr('Rule local token limit', 'سقف توکن محلی قانون');
                    barUsedText = formatCompact(keyToday.tokens, lang, latinDigits);
                    barCapText = `${formatCompact(inheritedDailyLocalTok, lang, latinDigits)} ${tr(
                      'tok',
                      'توکن'
                    )}`;
                    barPct = Math.min(
                      100,
                      Math.round((keyToday.tokens / inheritedDailyLocalTok) * 100)
                    );
                  }

                  return (
                    <tr key={k.id} data-testid={`my-key-row-${k.id}`}>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{k.name}</div>
                        <div className="font-mono text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                          sk-•••• {k.secret.slice(-4)}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {ruleNames.map((name, idx) => (
                            <span
                              key={`${k.id}-r-${idx}`}
                              className="inline-flex items-center rounded-md bg-[var(--m3-surface-high)] px-2 py-0.5 text-[11px] font-medium text-[var(--m3-text)]"
                            >
                              {name}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="space-y-1.5">
                          <div className="flex items-baseline justify-between gap-2 text-[11px]">
                            <span className="font-medium text-[var(--m3-text-secondary)]">
                              {barLabel || tr('Unlimited', 'نامحدود')}
                            </span>
                            {barPct !== null && (
                              <span
                                className={`font-mono font-semibold tabular-nums ${
                                  barPct >= 100
                                    ? 'text-[var(--m3-error)]'
                                    : barPct >= 80
                                    ? 'text-[var(--m3-warning)]'
                                    : 'text-[var(--m3-primary)]'
                                }`}
                              >
                                {formatNum(barPct, lang, latinDigits)}%
                              </span>
                            )}
                          </div>
                          {barPct !== null && (
                            <>
                              <div className="font-mono text-[11.5px] font-semibold tabular-nums text-[var(--m3-text)] ltr-isolate">
                                {barUsedText}{' '}
                                <span className="font-normal text-[var(--m3-text-muted)]">
                                  / {barCapText}
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--m3-surface-high)]">
                                <div
                                  className={`h-full rounded-full ${
                                    barPct >= 100
                                      ? 'bg-[var(--m3-error)]'
                                      : barPct >= 80
                                      ? 'bg-[var(--m3-warning)]'
                                      : 'bg-[var(--m3-primary)]'
                                  }`}
                                  style={{ width: `${Math.max(2, barPct)}%` }}
                                />
                              </div>
                            </>
                          )}
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] text-[var(--m3-text-muted)] tabular-nums">
                            <span>
                              {tr('Today:', 'امروز:')}{' '}
                              {formatCompact(keyToday.tokens, lang, latinDigits)} {tr('tok', 'توکن')}
                            </span>
                            <span>·</span>
                            <span className="ltr-isolate">
                              {tr('30d:', '۳۰روز:')}{' '}
                              {formatCompact(key30d.tokens, lang, latinDigits)} /{' '}
                              {formatUsd(key30d.cost, lang, latinDigits)}
                            </span>
                            {hasCustomKeyCap && k.total && k.daily && (
                              <>
                                <span>·</span>
                                <span className="ltr-isolate">
                                  {tr('Total cap:', 'سقف کل:')}{' '}
                                  {formatUsd(keyTotal.cost, lang, latinDigits)}/
                                  {formatUsd(k.total, lang, latinDigits)}
                                </span>
                              </>
                            )}
                            {hasCustomKeyCap && k.weekly && k.daily && (
                              <>
                                <span>·</span>
                                <span className="ltr-isolate">
                                  {tr('Weekly cap:', 'سقف هفتگی:')}{' '}
                                  {formatUsd(keyWeek.cost, lang, latinDigits)}/
                                  {formatUsd(k.weekly, lang, latinDigits)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-[var(--m3-text-secondary)]">
                        {k.expires
                          ? formatDate(k.expires, lang, latinDigits, db.settings.timezone)
                          : tr('Never', 'بدون انقضا')}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <Switch
                            size="sm"
                            checked={k.active}
                            ariaLabel={tr(
                              `Toggle active status for "${k.name}"`,
                              `تغییر وضعیت فعال بودن کلید «${k.name}»`
                            )}
                            onChange={(next) => handleToggleKeyActive(k, next)}
                          />
                          <span
                            className={`text-[11px] font-semibold ${
                              state === 'active'
                                ? 'text-[var(--m3-success)]'
                                : state === 'revoked'
                                ? 'text-[var(--m3-text-muted)]'
                                : 'text-[var(--m3-warning)]'
                            }`}
                          >
                            {state === 'active'
                              ? tr('Active', 'فعال')
                              : state === 'revoked'
                              ? tr('Disabled', 'غیرفعال')
                              : state === 'expired'
                              ? tr('Expired', 'منقضی')
                              : tr('Paused', 'متوقف')}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditDrawer(k)}
                            aria-label={tr(`Edit key "${k.name}"`, `ویرایش کلید «${k.name}»`)}
                            className="m3-btn-outlined inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-[11px]"
                          >
                            <Pencil className="h-3.5 w-3.5 shrink-0 text-[var(--m3-primary)]" />
                            <span>{tr('Edit', 'ویرایش')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate('usage', k.id)}
                            className="m3-btn-outlined inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-[11px]"
                            title={tr('Filter usage by this key', 'مشاهده مصرف این کلید')}
                          >
                            <BarChart3 className="h-3.5 w-3.5 shrink-0 text-[var(--m3-primary)]" />
                            <span>{tr('Usage', 'مصرف')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setGuideKey(k)}
                            className="m3-btn-tonal inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-[11px]"
                          >
                            <Terminal className="h-3.5 w-3.5 shrink-0" />
                            <span>{tr('Use Key', 'اتصال')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteKeyTarget(k)}
                            aria-label={tr(`Delete key "${k.name}"`, `حذف کلید «${k.name}»`)}
                            title={tr('Delete API key', 'حذف دائم کلید')}
                            className="rounded-lg p-1.5 text-[var(--m3-text-muted)] hover:bg-[var(--m3-error-bg)] hover:text-[var(--m3-error)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <TablePagination
          page={keysPagination.page}
          totalPages={keysPagination.totalPages}
          totalItems={keysPagination.totalItems}
          startIndex={keysPagination.startIndex}
          endIndex={keysPagination.endIndex}
          pageSize={keysPagination.pageSize}
          onPageChange={keysPagination.setPage}
        />
      </div>

      {/* Create / Edit Key Drawer — Multi-Rule Grouped Models + Total Allocated Budget */}
      <Drawer
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setEditingKey(null);
        }}
        title={
          editingKey
            ? tr(`Edit API Key · ${editingKey.name}`, `ویرایش کلید API · ${editingKey.name}`)
            : tr('Create Personal API Key', 'ساخت کلید شخصی API')
        }
        subtitle={
          editingKey
            ? tr(
                'Update key name, allowed rules/models, limits, or expiration without rotating the secret.',
                'نام کلید، قوانین و مدل‌های مجاز، سقف‌ها یا انقضا را بدون تغییر کلید مخفی ویرایش کنید.'
              )
            : tr(
                'Select any number of models across your assigned rules. Your full secret key is shown once.',
                'تعداد دلخواهی از مدل‌ها را از بین تمام قوانین خود انتخاب کنید. کلید کامل تنها یک بار نمایش داده می‌شود.'
              )
        }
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
          <form onSubmit={handleSaveKey} className="space-y-4">
            {/* Total Allocated Budget Summary */}
            {totalBudget && (
              <div
                data-testid="key-total-allocated-budget"
                className="rounded-2xl border border-[var(--m3-primary)]/25 bg-[var(--m3-primary-container)]/35 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--m3-text)]">
                    {tr('Total Allocated Budget', 'مجموع بودجه تخصیص‌یافته')}
                  </span>
                  <span className="font-mono font-bold text-[var(--m3-primary)] ltr-isolate">
                    {totalBudget.totalDailyUsd > 0
                      ? `${formatUsd(totalBudget.totalDailyUsd, lang, latinDigits)} / ${tr('day', 'روز')}`
                      : tr('Unlimited', 'نامحدود')}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--m3-text-secondary)] tabular-nums">
                  <span>
                    {formatNum(totalBudget.activeRulesCount, lang, latinDigits)}{' '}
                    {tr('assigned rules', 'قانون مجاز')}
                  </span>
                  {totalBudget.totalMonthlyUsd > 0 && (
                    <span className="ltr-isolate">
                      · {formatUsd(totalBudget.totalMonthlyUsd, lang, latinDigits)}/{tr('mo', 'ماه')}
                    </span>
                  )}
                  {totalBudget.totalDailyLocalTokens > 0 && (
                    <span>
                      · {formatCompact(totalBudget.totalDailyLocalTokens, lang, latinDigits)}{' '}
                      {tr('local tok/day', 'توکن محلی/روز')}
                    </span>
                  )}
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="new-api-key-name"
                className="mb-1 block text-xs font-medium"
              >
                {tr('Key Name', 'نام کلید')}
              </label>
              <input
                id="new-api-key-name"
                type="text"
                required
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                placeholder={tr('e.g. MacBook Multi-Rule Workspace', 'مثلاً کلید ترکیبی لپ‌تاپ کاری')}
                className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
              />
            </div>

            {/* Multi-Rule Grouped Model Selector */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--m3-text)]">
                    {tr('Select Models Across Your Rules', 'انتخاب مدل‌ها از قوانین شما')}
                  </div>
                  <div className="text-[11px] text-[var(--m3-text-muted)]">
                    {tr(
                      'Pick any number of models from one or multiple rules — grouped under each rule label.',
                      'هر تعداد مدل را از یک یا چند قانون انتخاب کنید؛ مدل‌ها زیر برچسب هر قانون نمایش داده می‌شوند.'
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={selectAllAcrossRules}
                    className="font-semibold text-[var(--m3-primary)] hover:underline"
                  >
                    {tr('Select all', 'انتخاب همه')}
                  </button>
                  <span className="text-[var(--m3-text-muted)]">·</span>
                  <button
                    type="button"
                    onClick={clearAllSelections}
                    className="text-[var(--m3-text-secondary)] hover:underline"
                  >
                    {tr('Clear', 'پاک کردن')}
                  </button>
                </div>
              </div>

              <div className="max-h-[320px] space-y-3 overflow-y-auto pe-1">
                {activeRoles.map((role) => {
                  const ruleModels = getRoleModels(db, role);
                  const picked = selectedRuleModels[role.id] || [];
                  const allSelected =
                    ruleModels.length > 0 && ruleModels.every((m) => picked.includes(m));
                  const hasCloud = roleHasCloudModels(db, role);
                  const hasLocal = roleHasLocalModels(db, role);

                  return (
                    <div
                      key={role.id}
                      data-testid={`key-rule-group-${role.id}`}
                      className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)]/60 p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--m3-outline-subtle)] pb-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Shield className="h-3.5 w-3.5 shrink-0 text-[var(--m3-primary)]" />
                            <span className="text-xs font-semibold text-[var(--m3-text)]">
                              {loc(role.name)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[10.5px] text-[var(--m3-text-muted)] tabular-nums ltr-isolate">
                            {hasCloud && role.daily
                              ? `${formatUsd(role.daily, lang, latinDigits)}/${tr('day', 'روز')}`
                              : hasCloud
                              ? tr('Unlimited USD', 'دلار نامحدود')
                              : ''}
                            {hasCloud && hasLocal ? ' · ' : ''}
                            {hasLocal && role.localLimits?.tokensPerDay
                              ? `${formatCompact(role.localLimits.tokensPerDay, lang, latinDigits)} ${tr(
                                  'local tok/day',
                                  'توکن محلی/روز'
                                )}`
                              : hasLocal
                              ? tr('Local Model', 'مدل محلی')
                              : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleAllInRule(role.id, ruleModels)}
                          className="rounded-lg bg-[var(--m3-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]"
                        >
                          {allSelected
                            ? tr('Unselect rule', 'لغو انتخاب')
                            : tr('All in rule', 'همه این قانون')}{' '}
                          ({formatNum(picked.length, lang, latinDigits)}/
                          {formatNum(ruleModels.length, lang, latinDigits)})
                        </button>
                      </div>

                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {ruleModels.map((modelId) => {
                          const checked = picked.includes(modelId);
                          return (
                            <label
                              key={`${role.id}::${modelId}`}
                              className={`flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs transition-colors ${
                                checked
                                  ? 'border-[var(--m3-primary)]/50 bg-[var(--m3-primary-container)]/30 text-[var(--m3-text)]'
                                  : 'border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] text-[var(--m3-text-secondary)]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleModelInRule(role.id, modelId)}
                                className="accent-[var(--m3-primary)]"
                              />
                              <span className="truncate font-mono text-[11px] ltr-isolate">
                                {modelId}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between rounded-xl bg-[var(--m3-surface-low)] px-3 py-2 text-[11px] text-[var(--m3-text-secondary)]">
                <span>
                  {tr(
                    `${selectionStats.totalChecks} model selection(s) across ${selectionStats.rulesCount} rule(s)`,
                    `${formatNum(selectionStats.totalChecks, lang, latinDigits)} انتخاب مدل در ${formatNum(
                      selectionStats.rulesCount,
                      lang,
                      latinDigits
                    )} قانون`
                  )}
                </span>
                <span className="font-mono font-semibold text-[var(--m3-primary)]">
                  {formatNum(selectionStats.uniqueCount, lang, latinDigits)}{' '}
                  {tr('unique', 'یکتا')}
                </span>
              </div>

              {selectionError && (
                <p className="text-xs font-medium text-[var(--m3-error)]">{selectionError}</p>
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
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="api-key-daily-cap"
                      className="mb-1 block text-[11px]"
                    >
                      {tr('Daily USD', 'روزانه دلار')}
                    </label>
                    <input
                      id="api-key-daily-cap"
                      type="number"
                      min={0}
                      step="any"
                      dir="ltr"
                      value={dailyCap}
                      onChange={(e) => setDailyCap(e.target.value)}
                      placeholder={tr('Rule default', 'پیش‌فرض قانون')}
                      className="w-full rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="api-key-weekly-cap"
                      className="mb-1 block text-[11px]"
                    >
                      {tr('Weekly USD', 'هفتگی دلار')}
                    </label>
                    <input
                      id="api-key-weekly-cap"
                      type="number"
                      min={0}
                      step="any"
                      dir="ltr"
                      value={weeklyCap}
                      onChange={(e) => setWeeklyCap(e.target.value)}
                      placeholder={tr('Rule default', 'پیش‌فرض قانون')}
                      className="w-full rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="api-key-total-cap"
                      className="mb-1 block text-[11px]"
                    >
                      {tr('Total USD cap', 'سقف کل دلار')}
                    </label>
                    <input
                      id="api-key-total-cap"
                      type="number"
                      min={0}
                      step="any"
                      dir="ltr"
                      value={totalCap}
                      onChange={(e) => setTotalCap(e.target.value)}
                      placeholder={tr('Unlimited', 'نامحدود')}
                      className="w-full rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    {editingKey ? (
                      <>
                        <label
                          htmlFor="api-key-expiry-date"
                          className="mb-1 block text-[11px]"
                        >
                          {tr('Expires on (blank = Never)', 'تاریخ انقضا (خالی = بدون انقضا)')}
                        </label>
                        <input
                          id="api-key-expiry-date"
                          type="date"
                          dir="ltr"
                          value={expiryDate}
                          onChange={(e) => setExpiryDate(e.target.value)}
                          className="w-full rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 font-mono text-xs"
                        />
                      </>
                    ) : (
                      <>
                        <label
                          htmlFor="api-key-expiry-days"
                          className="mb-1 block text-[11px]"
                        >
                          {tr('Expires (days)', 'انقضا (روز)')}
                        </label>
                        <input
                          id="api-key-expiry-days"
                          type="number"
                          min={0}
                          dir="ltr"
                          value={expiryDays}
                          onChange={(e) => setExpiryDays(e.target.value)}
                          className="w-full rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 font-mono text-xs"
                        />
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  setEditingKey(null);
                }}
                className="rounded-xl px-4 py-2 text-xs text-[var(--m3-text-secondary)]"
              >
                {tr('Cancel', 'انصراف')}
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--m3-primary)] px-4 py-2 text-xs font-semibold text-white"
              >
                {editingKey ? (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    <span>{tr('Save Changes', 'ذخیره تغییرات')}</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>{tr('Create Key', 'ایجاد کلید')}</span>
                  </>
                )}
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

      <ConfirmModal
        open={Boolean(deleteKeyTarget)}
        title={tr(
          `Delete API key "${deleteKeyTarget?.name || ''}"?`,
          `حذف دائم کلید «${deleteKeyTarget?.name || ''}»؟`
        )}
        impact={tr(
          'Any client or script using this key will immediately stop authenticating. To pause temporarily, use the status toggle instead.',
          'هر کلاینت یا اسکریپتی که از این کلید استفاده می‌کند فوراً متوقف می‌شود. برای توقف موقت می‌توانید از کلید وضعیت استفاده کنید.'
        )}
        description={tr(
          'Past usage history remains intact for reporting.',
          'تاریخچهٔ مصرف قبلی برای گزارش‌گیری حفظ می‌شود.'
        )}
        confirmLabel={tr('Delete Key', 'حذف کلید')}
        onConfirm={handleConfirmDeleteKey}
        onCancel={() => setDeleteKeyTarget(null)}
      />
    </div>
  );
};
