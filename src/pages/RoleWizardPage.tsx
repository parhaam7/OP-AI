import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cloud,
  Cpu,
  DollarSign,
  Plus,
  Search,
  Sparkles,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  calendarKey,
  computeLocalCapacityLoad,
  computeRuleBudgetSummary,
  dateAt,
  deriveRoleType,
  estimateTokensForUsd,
  estimateTypicalTurns,
  getRoleModels,
  getUniqueAvailableModelsCatalog,
  LOCAL_LIMIT_TIERS,
  matchUsersForRoleAssignment,
  reconcileMemberPriorityTiers,
  roleHasCloudModels,
  roleHasLocalModels,
  validateRoleSchedule,
} from '../domain/logic.ts';
import { DAY } from '../domain/seed.ts';
import { ACCOUNT_ROLE_LABELS, formatCompact, formatNum, formatUsd } from '../domain/i18n.ts';
import type {
  AccessRole,
  LocalLimitTier,
  ModelBudgetLimit,
  RoleAssignmentRule,
  RoleSchedule,
} from '../domain/types.ts';
import { PageHeader, Switch } from '../components/ui/Primitives.tsx';
import { RoleScheduleEditor } from '../components/ui/RoleScheduleEditor.tsx';
import { MemberPriorityEditor } from '../components/ui/MemberPriorityEditor.tsx';
import { TablePagination, usePagination } from '../components/ui/Pagination.tsx';

export const RoleWizardPage: React.FC<{ editRoleId?: string }> = ({ editRoleId }) => {
  const {
    db,
    updateDb,
    navigate,
    addAudit,
    showToast,
    lang,
    latinDigits,
    tr,
    loc,
  } = useApp();

  const existing = editRoleId ? db.roles.find((r) => r.id === editRoleId) : undefined;
  const existingUserIds = useMemo(
    () =>
      existing
        ? db.memberships
            .filter((m) => m.roleId === existing.id && m.via === 'direct')
            .map((m) => m.user)
        : [],
    [existing, db.memberships]
  );

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Name & Deduplicated Unique Models
  const [name, setName] = useState(existing ? loc(existing.name) : '');
  const [notes, setNotes] = useState(existing?.notes || '');
  const [selectedModels, setSelectedModels] = useState<string[]>(() =>
    existing ? getRoleModels(db, existing) : ['gpt-4o (ASTRA)']
  );
  const [patterns, setPatterns] = useState<string[]>(existing?.patterns || []);
  const [patternInput, setPatternInput] = useState('');
  const [availFilter, setAvailFilter] = useState<'all' | 'local' | 'cloud'>('all');
  const [modelSearch, setModelSearch] = useState('');
  const [showOfflineSources, setShowOfflineSources] = useState(false);

  const uniqueCatalog = useMemo(() => getUniqueAvailableModelsCatalog(db), [db]);

  // Step 2: Per-Model Budgets + Rule-Level Limits + Unlimited/Multi-Condition Schedule
  const [modelBudgets, setModelBudgets] = useState<Record<string, ModelBudgetLimit>>(
    existing?.modelBudgets || {}
  );
  const [fiveCap, setFiveCap] = useState(existing?.five ? String(existing.five) : '');
  const [dailyUsd, setDailyUsd] = useState(existing?.daily ? String(existing.daily) : '15');
  const [weeklyUsd, setWeeklyUsd] = useState(existing?.weekly ? String(existing.weekly) : '75');
  const [monthlyUsd, setMonthlyUsd] = useState(existing?.monthly ? String(existing.monthly) : '240');

  const initialLocalLimits = existing?.localLimits || LOCAL_LIMIT_TIERS.standard.limits;
  const [localTier, setLocalTier] = useState<LocalLimitTier>(initialLocalLimits.tier);
  const [localTokHour, setLocalTokHour] = useState(
    initialLocalLimits.tokensPerHour ? String(initialLocalLimits.tokensPerHour) : '40000'
  );
  const [localTokDay, setLocalTokDay] = useState(
    initialLocalLimits.tokensPerDay ? String(initialLocalLimits.tokensPerDay) : '500000'
  );
  const [localDailyReq, setLocalDailyReq] = useState(
    initialLocalLimits.maxRequestsPerDay
      ? String(initialLocalLimits.maxRequestsPerDay)
      : existing?.localDailyRequests
      ? String(existing.localDailyRequests)
      : '250'
  );
  const [localConcurrentPerUser, setLocalConcurrentPerUser] = useState(
    initialLocalLimits.maxConcurrentPerUser ? String(initialLocalLimits.maxConcurrentPerUser) : '2'
  );
  const [showAdvancedLocal, setShowAdvancedLocal] = useState(false);

  // Schedule state (supports unlimited + multi-condition per-day/all-day)
  const defaultStartIso = calendarKey(Date.now());
  const defaultEndIso = calendarKey(Date.now() + 30 * DAY);
  const [schedule, setSchedule] = useState<RoleSchedule>(() => {
    if (existing?.schedule) {
      return existing.schedule;
    }
    return {
      unlimited: true,
      startDate: defaultStartIso,
      endDate: defaultEndIso,
      repeatEnabled: false,
      daysOfWeek: [6, 0, 1, 2, 3],
      timeSlots: [{ start: '09:00', end: '18:00' }],
      conditions: [
        {
          id: 'cond-init-1',
          daysOfWeek: [6, 0, 1, 2, 3],
          allDay: false,
          timeSlots: [{ start: '09:00', end: '18:00' }],
        },
      ],
    };
  });

  const [rpm, setRpm] = useState(existing ? String(existing.rpm) : '30');
  const [active, setActive] = useState(existing ? existing.active : true);

  // Step 3: Assignment + Tiered Member Priority (for Cloud, Local & Hybrid)
  const [assignedGroupIds, setAssignedGroupIds] = useState<string[]>(
    existing?.assignedGroupIds || []
  );
  const [assignedUserIds, setAssignedUserIds] = useState<string[]>(existingUserIds);
  const [rules, setRules] = useState<RoleAssignmentRule[]>(existing?.assignmentRules || []);
  const [priorityTiersState, setPriorityTiersState] = useState<Record<string, number>>(
    existing?.memberPriorityTiers || {}
  );

  // Derive all active (or matching) sources that serve the chosen unique models / patterns
  const derivedSources = useMemo(() => {
    const srcIds = new Set<string>();
    for (const src of db.sources) {
      const hit = src.models.some(
        (m) =>
          selectedModels.includes(m.id) ||
          patterns.some((p) => {
            const esc = p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
            return new RegExp(`^${esc}$`, 'i').test(m.id);
          })
      );
      if (hit) srcIds.add(src.id);
    }
    return [...srcIds];
  }, [db.sources, selectedModels, patterns]);

  const draftRoleSlice = useMemo(
    () => ({
      sources: derivedSources,
      mode: 'pick' as const,
      models: selectedModels,
      patterns,
    }),
    [derivedSources, selectedModels, patterns]
  );

  const resolvedModels = useMemo(() => getRoleModels(db, draftRoleSlice), [db, draftRoleSlice]);
  const budgetModelsPagination = usePagination(resolvedModels);
  const hasCloud = useMemo(() => roleHasCloudModels(db, draftRoleSlice), [db, draftRoleSlice]);
  const hasLocal = useMemo(() => roleHasLocalModels(db, draftRoleSlice), [db, draftRoleSlice]);
  const roleType = useMemo(() => deriveRoleType(db, derivedSources), [db, derivedSources]);

  const modelTypeLookup = useMemo(() => {
    const map = new Map<string, 'local' | 'internet'>();
    for (const e of uniqueCatalog.local) map.set(e.modelId, 'local');
    for (const e of uniqueCatalog.cloud) map.set(e.modelId, 'internet');
    for (const e of uniqueCatalog.unavailable) {
      if (!map.has(e.modelId)) map.set(e.modelId, e.sourceType);
    }
    return map;
  }, [uniqueCatalog]);

  const budgetSummary = useMemo(
    () => computeRuleBudgetSummary(modelBudgets, resolvedModels),
    [modelBudgets, resolvedModels]
  );

  const dailyUsdNum = Number(dailyUsd) || 0;
  const estTokensDaily = useMemo(
    () => (hasCloud ? estimateTokensForUsd(db, draftRoleSlice, dailyUsdNum) : null),
    [db, draftRoleSlice, hasCloud, dailyUsdNum]
  );

  const matchedUsers = useMemo(
    () =>
      matchUsersForRoleAssignment(db.users, {
        groupIds: assignedGroupIds,
        userIds: assignedUserIds,
        rules,
      }),
    [db.users, assignedGroupIds, assignedUserIds, rules]
  );

  const resolvedPriorityTiers = useMemo(
    () =>
      reconcileMemberPriorityTiers(
        matchedUsers.map((u) => u.id),
        priorityTiersState,
        existing?.localPriorityOrder
      ),
    [matchedUsers, priorityTiersState, existing?.localPriorityOrder]
  );

  const localTokHourNum = Math.max(0, Number(localTokHour) || 0);
  const localTokDayNum = Math.max(0, Number(localTokDay) || 0);
  const capacityLoad = useMemo(
    () =>
      hasLocal
        ? computeLocalCapacityLoad(
            db,
            derivedSources,
            localTokHourNum,
            Math.max(1, matchedUsers.length || 3)
          )
        : null,
    [db, derivedSources, hasLocal, localTokHourNum, matchedUsers.length]
  );

  const scheduleCheck = useMemo(() => validateRoleSchedule(schedule), [schedule]);

  const applyLocalTier = (tier: LocalLimitTier) => {
    setLocalTier(tier);
    if (tier !== 'custom') {
      const preset = LOCAL_LIMIT_TIERS[tier].limits;
      setLocalTokHour(String(preset.tokensPerHour ?? 40_000));
      setLocalTokDay(String(preset.tokensPerDay ?? 500_000));
      setLocalDailyReq(String(preset.maxRequestsPerDay ?? 250));
      setLocalConcurrentPerUser(String(preset.maxConcurrentPerUser ?? 2));
    }
  };

  const toggleModel = (modelId: string) => {
    setSelectedModels((prev) =>
      prev.includes(modelId) ? prev.filter((id) => id !== modelId) : [...prev, modelId]
    );
  };

  const updateModelBudget = (modelId: string, patch: Partial<ModelBudgetLimit>) => {
    setModelBudgets((prev) => ({
      ...prev,
      [modelId]: {
        ...(prev[modelId] || {}),
        ...patch,
      },
    }));
  };

  const syncRollupToRuleCaps = () => {
    if (budgetSummary.totalDailyUsd > 0) setDailyUsd(String(budgetSummary.totalDailyUsd));
    if (budgetSummary.totalMonthlyUsd > 0) setMonthlyUsd(String(budgetSummary.totalMonthlyUsd));
    if (budgetSummary.totalDailyTokens > 0) {
      setLocalTier('custom');
      setLocalTokDay(String(budgetSummary.totalDailyTokens));
    }
    showToast(tr('Synced per-model totals to rule caps', 'مجموع بودجه مدل‌ها روی سقف کل قانون اعمال شد'));
  };

  const addPattern = (pat?: string) => {
    const val = (pat ?? patternInput).trim();
    if (!val || patterns.includes(val)) return;
    setPatterns((prev) => [...prev, val]);
    if (!pat) setPatternInput('');
  };

  const handleSave = () => {
    if (!name.trim()) {
      showToast(tr('Please enter a rule name.', 'لطفاً نام قانون را وارد کنید.'), { problem: true });
      setStep(1);
      return;
    }
    if (resolvedModels.length === 0) {
      showToast(tr('Select at least one model.', 'حداقل یک مدل انتخاب کنید.'), { problem: true });
      setStep(1);
      return;
    }
    if (!scheduleCheck.valid) {
      showToast(
        tr('Please fix the schedule settings before saving.', 'لطفاً خطاهای بخش زمان‌بندی را برطرف کنید.'),
        { problem: true }
      );
      setStep(2);
      return;
    }

    const roleId = existing?.id || `role-${Date.now()}`;
    const now = Date.now();
    const endTs = schedule.unlimited
      ? now + 3650 * DAY
      : dateAt(schedule.endDate, true);
    const computedValidityDays = schedule.unlimited
      ? 3650
      : Math.max(1, Math.round((endTs - dateAt(schedule.startDate, false)) / DAY));

    // Clean per-model budgets to only selected models with positive values
    const cleanedModelBudgets: Record<string, ModelBudgetLimit> = {};
    for (const mId of resolvedModels) {
      const b = modelBudgets[mId];
      if (!b) continue;
      const entry: ModelBudgetLimit = {};
      if (b.dailyUsd && b.dailyUsd > 0) entry.dailyUsd = b.dailyUsd;
      if (b.monthlyUsd && b.monthlyUsd > 0) entry.monthlyUsd = b.monthlyUsd;
      if (b.dailyTokens && b.dailyTokens > 0) entry.dailyTokens = b.dailyTokens;
      if (Object.keys(entry).length > 0) cleanedModelBudgets[mId] = entry;
    }

    // Derive flat order sorted by tier rank for backwards compatibility
    const flatPriority = matchedUsers
      .map((u) => u.id)
      .sort((a, b) => (resolvedPriorityTiers[a] ?? 99) - (resolvedPriorityTiers[b] ?? 99));

    const nextRole: AccessRole = {
      id: roleId,
      name: existing
        ? Array.isArray(existing.name)
          ? lang === 'fa'
            ? [existing.name[0], name.trim()]
            : [name.trim(), existing.name[1]]
          : name.trim()
        : [name.trim(), name.trim()],
      type: roleType,
      sources: derivedSources,
      mode: 'pick',
      models: selectedModels,
      patterns,
      priority: existing?.priority ?? db.roles.length + 1,
      modelBudgets: Object.keys(cleanedModelBudgets).length > 0 ? cleanedModelBudgets : undefined,
      five: hasCloud && db.settings.fiveHourCapFlag && Number(fiveCap) > 0 ? Number(fiveCap) : null,
      daily: hasCloud && Number(dailyUsd) > 0 ? Number(dailyUsd) : null,
      weekly: hasCloud && Number(weeklyUsd) > 0 ? Number(weeklyUsd) : null,
      monthly: hasCloud && Number(monthlyUsd) > 0 ? Number(monthlyUsd) : null,
      localDailyRequests: hasLocal && Number(localDailyReq) > 0 ? Number(localDailyReq) : null,
      localWeeklyRequests:
        hasLocal && Number(localDailyReq) > 0 ? Number(localDailyReq) * 5 : null,
      localLimits: hasLocal
        ? {
            tier: localTier,
            tokensPerHour: localTokHourNum > 0 ? localTokHourNum : null,
            tokensPerDay: localTokDayNum > 0 ? localTokDayNum : null,
            maxRequestsPerDay: Number(localDailyReq) > 0 ? Number(localDailyReq) : null,
            maxConcurrentPerUser:
              Number(localConcurrentPerUser) > 0 ? Number(localConcurrentPerUser) : null,
          }
        : undefined,
      localPriorityOrder: flatPriority,
      memberPriorityTiers: resolvedPriorityTiers,
      schedule,
      rpm: Math.max(1, Number(rpm) || 30),
      validity: computedValidityDays,
      active,
      notes: notes.trim(),
      assignedGroupIds,
      assignmentRules: rules,
    };

    updateDb((prev) => {
      const roles = existing
        ? prev.roles.map((r) => (r.id === roleId ? nextRole : r))
        : [...prev.roles, nextRole];

      const keptMemberships = prev.memberships.filter((m) => m.roleId !== roleId);
      const newMemberships = matchedUsers.map((u) => {
        const old = prev.memberships.find((m) => m.roleId === roleId && m.user === u.id);
        const via: 'direct' | 'group' | 'rule' = assignedUserIds.includes(u.id)
          ? 'direct'
          : assignedGroupIds.includes(u.groupId)
          ? 'group'
          : 'rule';
        return old
          ? { ...old, expires: endTs, via }
          : {
              id: `mem-${u.id}-${roleId}-${now}`,
              user: u.id,
              roleId,
              expires: endTs,
              rpm: null,
              created: now,
              via,
            };
      });

      return { ...prev, roles, memberships: [...keptMemberships, ...newMemberships] };
    });

    addAudit(existing ? 'rule.update' : 'rule.create', [
      `${existing ? 'Updated' : 'Created'} rule "${name.trim()}" (${resolvedModels.length} models, ${matchedUsers.length} users)`,
      `${existing ? 'ویرایش' : 'ایجاد'} قانون «${name.trim()}» (${resolvedModels.length} مدل، ${matchedUsers.length} کاربر)`,
    ]);
    showToast(
      existing ? tr('Rule updated', 'قانون به‌روزرسانی شد') : tr('Rule created', 'قانون جدید ساخته شد')
    );
    navigate('role-detail', roleId);
  };

  const queryLower = modelSearch.trim().toLowerCase();
  const visibleLocalModels = uniqueCatalog.local.filter(
    (e) =>
      !queryLower || `${e.modelId} ${e.provider}`.toLowerCase().includes(queryLower)
  );
  const visibleCloudModels = uniqueCatalog.cloud.filter(
    (e) =>
      !queryLower || `${e.modelId} ${e.provider}`.toLowerCase().includes(queryLower)
  );

  const selectAllAvailable = () => {
    const allIds = [
      ...uniqueCatalog.local.map((m) => m.modelId),
      ...uniqueCatalog.cloud.map((m) => m.modelId),
    ];
    setSelectedModels((prev) => [...new Set([...prev, ...allIds])]);
  };

  const availableIdSet = useMemo(
    () =>
      new Set([
        ...uniqueCatalog.local.map((m) => m.modelId),
        ...uniqueCatalog.cloud.map((m) => m.modelId),
      ]),
    [uniqueCatalog]
  );

  const selectedAvailableCount = resolvedModels.filter((id) => availableIdSet.has(id)).length;
  const selectedUnavailableCount = resolvedModels.length - selectedAvailableCount;

  const steps = [
    { num: 1 as const, label: tr('1. Name & Models', '۱. نام و مدل‌ها') },
    { num: 2 as const, label: tr('2. Budgets & Schedule', '۲. بودجه و زمان‌بندی') },
    { num: 3 as const, label: tr('3. Users & Priority Tiers', '۳. کاربران و رتبه‌بندی') },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        backLabel={tr('Back to Rules', 'بازگشت به قوانین')}
        onBack={() => navigate('roles')}
        title={
          existing
            ? tr(`Edit Rule · ${loc(existing.name)}`, `ویرایش قانون · ${loc(existing.name)}`)
            : tr('Create New Rule', 'ساخت قانون دسترسی جدید')
        }
        subtitle={tr(
          'Select unique models, configure per-model budgets and multi-condition schedules, and rank members into priority tiers.',
          'مدل‌های یکتا را انتخاب کنید، بودجه هر مدل و زمان‌بندی چندشرطی را تعریف کنید و اعضا را در سطوح اولویت قرار دهید.'
        )}
      />

      {/* Stepper */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-2">
        {steps.map((s) => {
          const isCurrent = step === s.num;
          const isDone = step > s.num;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num)}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors ${
                isCurrent
                  ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                  : isDone
                  ? 'text-[var(--m3-success)] hover:bg-[var(--m3-surface-low)]'
                  : 'text-[var(--m3-text-secondary)] hover:bg-[var(--m3-surface-low)]'
              }`}
            >
              {isDone && <Check className="h-3.5 w-3.5" />}
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* STEP 1: NAME & DEDUPLICATED UNIQUE MODELS */}
      {step === 1 && (
        <div className="space-y-5 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--m3-text)]">
                {tr('Rule Name', 'نام قانون')}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={tr(
                  'e.g. Cloud Rule 2, Engineering Hybrid, Local Studio',
                  'مثلاً قانون ابری ۲، تیم مهندسی، استودیو محلی'
                )}
                className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--m3-primary)]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--m3-text)]">
                {tr('Short Description (optional)', 'توضیح کوتاه (اختیاری)')}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={tr('Who is this rule designed for?', 'این قانون برای چه کسانی طراحی شده است؟')}
                className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--m3-primary)]"
              />
            </div>
          </div>

          {/* Deduplicated Unique Models Header */}
          <div
            data-testid="available-models-overview"
            className="space-y-3 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)]/75 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--m3-success)]" />
                <div>
                  <div className="text-xs font-semibold text-[var(--m3-text)]">
                    {tr(
                      `${formatNum(uniqueCatalog.counts.totalAvailable, lang, latinDigits)} unique models available`,
                      `${formatNum(uniqueCatalog.counts.totalAvailable, lang, latinDigits)} مدل یکتا در دسترس است`
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--m3-text-secondary)] tabular-nums">
                    {tr(
                      'Each unique model appears once even when backed by multiple upstream accounts (e.g. Gemini or OpenAI pools).',
                      'هر مدل یکتا تنها یک بار نمایش داده می‌شود، حتی اگر چند حساب مجزا برای آن متصل باشد.'
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={selectAllAvailable}
                  className="text-[var(--m3-primary)] hover:underline"
                >
                  {tr('Select all available', 'انتخاب همه مدل‌های آماده')}
                </button>
                {selectedModels.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedModels([])}
                    className="text-[var(--m3-text-muted)] hover:text-[var(--m3-text)]"
                  >
                    {tr('Clear', 'پاک کردن')}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-0.5 text-[11px] font-semibold">
                {(
                  [
                    {
                      id: 'all',
                      label: `${tr('All Models', 'همه مدل‌ها')} (${formatNum(
                        uniqueCatalog.counts.totalAvailable,
                        lang,
                        latinDigits
                      )})`,
                    },
                    {
                      id: 'cloud',
                      label: `${tr('Cloud', 'ابری')} (${formatNum(
                        uniqueCatalog.counts.cloudAvailable,
                        lang,
                        latinDigits
                      )})`,
                    },
                    {
                      id: 'local',
                      label: `${tr('Local', 'محلی')} (${formatNum(
                        uniqueCatalog.counts.localAvailable,
                        lang,
                        latinDigits
                      )})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAvailFilter(tab.id)}
                    className={`rounded-lg px-3 py-1.5 transition-colors ${
                      availFilter === tab.id
                        ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                        : 'text-[var(--m3-text-secondary)] hover:text-[var(--m3-text)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="relative flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--m3-text-muted)]" />
                <input
                  type="text"
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder={tr('Search models (gemini, gpt, claude, qwen)…', 'جست‌وجوی مدل‌ها…')}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] py-1.5 ps-8 pe-3 text-xs outline-none focus:border-[var(--m3-primary)]"
                />
              </div>
            </div>
          </div>

          {/* UNIQUE CLOUD MODELS */}
          {(availFilter === 'all' || availFilter === 'cloud') && visibleCloudModels.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-text)]">
                  <Cloud className="h-4 w-4 text-[var(--m3-primary)]" />
                  <span>{tr('Cloud AI Models (Deduplicated)', 'مدل‌های ابری (یکتاسازی‌شده)')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => addPattern('claude-*')}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--m3-violet-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--m3-violet)] hover:opacity-90"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{tr('+ Claude Wildcard (claude-*)', '+ الگوی کامل Claude')}</span>
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {visibleCloudModels.map((entry) => {
                  const checked = selectedModels.includes(entry.modelId);
                  return (
                    <label
                      key={`cloud-${entry.modelId}`}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                        checked
                          ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)]/35'
                          : 'border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)]/60 hover:bg-[var(--m3-surface-low)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleModel(entry.modelId)}
                          className="accent-[var(--m3-primary)]"
                        />
                        <span className="min-w-0">
                          <span className="block truncate font-mono text-xs font-semibold text-[var(--m3-text)] ltr-isolate">
                            {entry.modelId}
                          </span>
                          <span className="block truncate text-[10.5px] text-[var(--m3-text-muted)]">
                            {entry.provider}
                            {entry.accountCount > 1
                              ? ` · ${formatNum(entry.accountCount, lang, latinDigits)} ${tr(
                                  'pooled accounts',
                                  'حساب تجمیع‌شده'
                                )}`
                              : ''}
                          </span>
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[10.5px] text-[var(--m3-text-muted)] ltr-isolate">
                        ${entry.inputPrice ?? 0} / ${entry.outputPrice ?? 0}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* UNIQUE LOCAL MODELS */}
          {(availFilter === 'all' || availFilter === 'local') && visibleLocalModels.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-text)]">
                  <Cpu className="h-4 w-4 text-[var(--m3-success)]" />
                  <span>
                    {tr(
                      'Local Models ($0 API spend · Token-governed)',
                      'مدل‌های محلی (بدون هزینه دلاری · سهمیه توکن)'
                    )}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-[var(--m3-success)] tabular-nums">
                  {formatNum(visibleLocalModels.length, lang, latinDigits)}{' '}
                  {tr('ready', 'آماده')}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {visibleLocalModels.map((entry) => {
                  const checked = selectedModels.includes(entry.modelId);
                  return (
                    <label
                      key={`local-${entry.modelId}`}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                        checked
                          ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)]/35'
                          : 'border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)]/60 hover:bg-[var(--m3-surface-low)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleModel(entry.modelId)}
                          className="accent-[var(--m3-primary)]"
                        />
                        <span className="min-w-0">
                          <span className="block truncate font-mono text-xs font-semibold text-[var(--m3-text)] ltr-isolate">
                            {entry.modelId}
                          </span>
                          <span className="block truncate text-[10.5px] text-[var(--m3-text-muted)]">
                            {entry.provider}
                            {entry.accountCount > 1
                              ? ` · ${formatNum(entry.accountCount, lang, latinDigits)} ${tr(
                                  'nodes',
                                  'سرور'
                                )}`
                              : ''}
                          </span>
                        </span>
                      </span>
                      <span className="shrink-0 text-[10.5px] font-semibold text-[var(--m3-success)]">
                        {tr('Local', 'محلی')}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Collapsible Offline Models */}
          {uniqueCatalog.unavailable.length > 0 && (
            <div className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)]/40 p-3.5">
              <button
                type="button"
                onClick={() => setShowOfflineSources((v) => !v)}
                className="flex w-full items-center justify-between gap-2 text-xs font-semibold text-[var(--m3-text-secondary)] hover:text-[var(--m3-text)]"
              >
                <span className="flex items-center gap-2">
                  <WifiOff className="h-3.5 w-3.5 text-[var(--m3-warning)]" />
                  <span>
                    {tr(
                      `Offline / Paused Models (${formatNum(
                        uniqueCatalog.counts.unavailable,
                        lang,
                        latinDigits
                      )})`,
                      `مدل‌های آفلاین / متوقف (${formatNum(
                        uniqueCatalog.counts.unavailable,
                        lang,
                        latinDigits
                      )})`
                    )}
                  </span>
                </span>
                {showOfflineSources ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {showOfflineSources && (
                <div className="mt-3 grid gap-2 border-t border-[var(--m3-outline-subtle)] pt-3 sm:grid-cols-2">
                  {uniqueCatalog.unavailable.map((entry) => {
                    const checked = selectedModels.includes(entry.modelId);
                    return (
                      <label
                        key={`off-${entry.modelId}`}
                        className="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] px-3 py-2 text-xs"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleModel(entry.modelId)}
                            className="accent-[var(--m3-primary)]"
                          />
                          <span className="font-mono text-[11.5px] text-[var(--m3-text-secondary)] ltr-isolate">
                            {entry.modelId}
                          </span>
                        </span>
                        <span className="text-[10.5px] text-[var(--m3-error)]">
                          {entry.unavailableReason === 'paused'
                            ? tr('Paused', 'متوقف')
                            : tr('Offline', 'آفلاین')}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Selection Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--m3-surface-low)] px-4 py-2.5 text-xs">
            <span className="font-medium text-[var(--m3-text)] tabular-nums">
              {tr(
                `Selected for this rule: ${formatNum(
                  resolvedModels.length,
                  lang,
                  latinDigits
                )} unique ${resolvedModels.length === 1 ? 'model' : 'models'} (${formatNum(
                  selectedAvailableCount,
                  lang,
                  latinDigits
                )} ready now)`,
                `انتخاب‌شده برای این قانون: ${formatNum(
                  resolvedModels.length,
                  lang,
                  latinDigits
                )} مدل یکتا (${formatNum(selectedAvailableCount, lang, latinDigits)} مدل آماده)`
              )}
            </span>
            {selectedUnavailableCount > 0 && (
              <span className="text-[11px] font-semibold text-[var(--m3-warning)]">
                {tr(
                  `${formatNum(selectedUnavailableCount, lang, latinDigits)} offline`,
                  `${formatNum(selectedUnavailableCount, lang, latinDigits)} آفلاین`
                )}
              </span>
            )}
          </div>

          {/* Optional Wildcard Patterns */}
          <div className="rounded-xl border border-[var(--m3-outline-subtle)] p-4">
            <div className="text-xs font-semibold text-[var(--m3-text)]">
              {tr(
                'Optional Model Wildcards (auto-matches new versions)',
                'الگوهای اختیاری مدل (تطبیق خودکار نسخه‌های جدید)'
              )}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={patternInput}
                onChange={(e) => setPatternInput(e.target.value)}
                placeholder="claude-* or gemini-*"
                className="flex-1 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--m3-primary)]"
              />
              <button
                type="button"
                onClick={() => addPattern()}
                className="rounded-xl border border-[var(--m3-outline)] px-3.5 py-2 text-xs font-semibold hover:border-[var(--m3-primary)]"
              >
                {tr('Add Pattern', 'افزودن الگو')}
              </button>
            </div>
            {patterns.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {patterns.map((p) => (
                  <span
                    key={p}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--m3-violet-bg)] px-2.5 py-1 font-mono text-xs text-[var(--m3-violet)] ltr-isolate"
                  >
                    {p}
                    <button
                      type="button"
                      onClick={() => setPatterns((prev) => prev.filter((x) => x !== p))}
                      className="hover:opacity-70"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 2: PER-MODEL BUDGETS + RULE TOTALS + UNLIMITED & MULTI-CONDITION SCHEDULE */}
      {step === 2 && (
        <div className="space-y-5 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-6">
          {/* Per-Model Budget Allocation Table + Total Rollup (Req #12) */}
          <div className="space-y-3 rounded-xl border border-[var(--m3-outline-subtle)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-text)]">
                <DollarSign className="h-4 w-4 text-[var(--m3-primary)]" />
                <span>
                  {tr(
                    'Per-Model Budget Allocations & Total Rule Budget',
                    'تخصیص بودجه به تفکیک هر مدل و مجموع بودجه قانون'
                  )}
                </span>
              </div>
              {budgetSummary.configuredModelsCount > 0 && (
                <button
                  type="button"
                  onClick={syncRollupToRuleCaps}
                  className="rounded-lg border border-[var(--m3-primary)]/40 bg-[var(--m3-primary-container)]/50 px-2.5 py-1 text-[11px] font-semibold text-[var(--m3-on-primary-container)] hover:bg-[var(--m3-primary-container)]"
                >
                  {tr('Apply sum to rule caps', 'اعمال مجموع روی سقف کل قانون')}
                </button>
              )}
            </div>

            <div className="overflow-x-auto rounded-xl border border-[var(--m3-outline-subtle)]">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[11px] text-[var(--m3-text-secondary)]">
                    <th className="px-3 py-2 text-start">{tr('Model', 'مدل')}</th>
                    <th className="px-3 py-2 text-start">{tr('Type', 'نوع')}</th>
                    <th className="px-3 py-2 text-start">{tr('Daily Limit', 'سقف روزانه')}</th>
                    <th className="px-3 py-2 text-start">{tr('Monthly Limit', 'سقف ماهانه')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                  {budgetModelsPagination.items.map((mId) => {
                    const isLocal = modelTypeLookup.get(mId) === 'local';
                    const b = modelBudgets[mId] || {};
                    return (
                      <tr key={mId}>
                        <td className="px-3 py-2 font-mono text-[11.5px] font-semibold text-[var(--m3-text)] ltr-isolate">
                          {mId}
                        </td>
                        <td className="px-3 py-2 text-[11px] text-[var(--m3-text-muted)]">
                          {isLocal ? tr('Local (Tokens)', 'محلی (توکن)') : tr('Cloud (USD)', 'ابری (دلار)')}
                        </td>
                        <td className="px-3 py-2">
                          {isLocal ? (
                            <input
                              type="number"
                              min={0}
                              step={10000}
                              dir="ltr"
                              aria-label={tr(`Daily token budget for ${mId}`, `سقف توکن روزانه ${mId}`)}
                              value={b.dailyTokens ?? ''}
                              onChange={(e) =>
                                updateModelBudget(mId, {
                                  dailyTokens: e.target.value ? Number(e.target.value) : null,
                                })
                              }
                              placeholder={tr('e.g. 300000 tok', 'مثلاً 300000 توکن')}
                              className="w-36 rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1 font-mono text-xs tabular-nums"
                            />
                          ) : (
                            <input
                              type="number"
                              min={0}
                              step={1}
                              dir="ltr"
                              aria-label={tr(`Daily USD budget for ${mId}`, `سقف دلاری روزانه ${mId}`)}
                              value={b.dailyUsd ?? ''}
                              onChange={(e) =>
                                updateModelBudget(mId, {
                                  dailyUsd: e.target.value ? Number(e.target.value) : null,
                                })
                              }
                              placeholder="$ / day"
                              className="w-28 rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1 font-mono text-xs tabular-nums"
                            />
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {isLocal ? (
                            <span className="text-[11px] text-[var(--m3-text-muted)]">
                              {tr('Governed daily', 'کنترل روزانه')}
                            </span>
                          ) : (
                            <input
                              type="number"
                              min={0}
                              step={5}
                              dir="ltr"
                              aria-label={tr(`Monthly USD budget for ${mId}`, `سقف دلاری ماهانه ${mId}`)}
                              value={b.monthlyUsd ?? ''}
                              onChange={(e) =>
                                updateModelBudget(mId, {
                                  monthlyUsd: e.target.value ? Number(e.target.value) : null,
                                })
                              }
                              placeholder="$ / mo"
                              className="w-28 rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1 font-mono text-xs tabular-nums"
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <TablePagination
                page={budgetModelsPagination.page}
                totalPages={budgetModelsPagination.totalPages}
                totalItems={budgetModelsPagination.totalItems}
                startIndex={budgetModelsPagination.startIndex}
                endIndex={budgetModelsPagination.endIndex}
                pageSize={budgetModelsPagination.pageSize}
                onPageChange={budgetModelsPagination.setPage}
              />
            </div>

            {/* Live Total Rule Budget Rollup Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--m3-surface-low)] px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-[var(--m3-text)]">
                {tr('Total Rule Budget Allocation', 'مجموع بودجه تخصیص‌یافته قانون')}
              </span>
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                {hasCloud && (
                  <>
                    <span>
                      <span className="text-[var(--m3-text-muted)]">{tr('Rule Daily', 'روزانه قانون')}:</span>{' '}
                      <strong className="ltr-isolate">
                        {formatUsd(Number(dailyUsd) || 0, lang, latinDigits, 0)}
                      </strong>
                      {budgetSummary.totalDailyUsd > 0 && (
                        <span className="ms-1 text-[11px] text-[var(--m3-primary)]">
                          ({tr('models sum', 'جمع مدل‌ها')}: {formatUsd(budgetSummary.totalDailyUsd, lang, latinDigits, 0)})
                        </span>
                      )}
                    </span>
                    <span>
                      <span className="text-[var(--m3-text-muted)]">{tr('Rule Monthly', 'ماهانه قانون')}:</span>{' '}
                      <strong className="ltr-isolate">
                        {formatUsd(Number(monthlyUsd) || 0, lang, latinDigits, 0)}
                      </strong>
                    </span>
                  </>
                )}
                {hasLocal && (
                  <span className="text-[var(--m3-success)]">
                    <span className="text-[var(--m3-text-muted)]">{tr('Local Daily', 'محلی روزانه')}:</span>{' '}
                    <strong>{formatCompact(localTokDayNum, lang, latinDigits)} tok</strong>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Rule-Level Cloud & Local Guardrails */}
          <div className={`grid gap-5 ${hasCloud && hasLocal ? 'lg:grid-cols-2' : ''}`}>
            {hasCloud && (
              <div className="space-y-3.5 rounded-xl border border-[var(--m3-outline-subtle)] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-text)]">
                  <Cloud className="h-4 w-4 text-[var(--m3-primary)]" />
                  <span>
                    {tr('Total Rule Cloud Budget (per user)', 'سقف کل هزینه ابری قانون (به ازای هر کاربر)')}
                  </span>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Daily Total Cap (USD)', 'سقف کل روزانه (دلار)')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    dir="ltr"
                    value={dailyUsd}
                    onChange={(e) => setDailyUsd(e.target.value)}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                  />
                  {estTokensDaily && (
                    <p className="mt-1 text-[11px] text-[var(--m3-primary)]">
                      ≈ {formatCompact(estTokensDaily, lang, latinDigits)}{' '}
                      {tr('estimated blended tokens / day', 'توکن تقریبی در روز')}
                    </p>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                      {tr('Weekly Cap (USD)', 'سقف هفتگی (دلار)')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      dir="ltr"
                      value={weeklyUsd}
                      onChange={(e) => setWeeklyUsd(e.target.value)}
                      className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                      {tr('Monthly Total Cap (USD)', 'سقف کل ماهانه (دلار)')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      dir="ltr"
                      value={monthlyUsd}
                      onChange={(e) => setMonthlyUsd(e.target.value)}
                      className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>
                {db.settings.fiveHourCapFlag && (
                  <div>
                    <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                      {tr('5-Hour Window Cap (USD, optional)', 'سقف پنجره ۵ ساعته (دلار، اختیاری)')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      dir="ltr"
                      value={fiveCap}
                      onChange={(e) => setFiveCap(e.target.value)}
                      placeholder={tr('Leave empty for none', 'خالی = بدون سقف')}
                      className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                    />
                  </div>
                )}
              </div>
            )}

            {hasLocal && (
              <div className="space-y-3.5 rounded-xl border border-[var(--m3-outline-subtle)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-text)]">
                    <Cpu className="h-4 w-4 text-[var(--m3-success)]" />
                    <span>
                      {tr('Local Compute Allowance (per user)', 'سهمیه پردازش محلی (به ازای هر کاربر)')}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-[var(--m3-success)]">
                    {tr('Token-governed · $0', 'سهمیه توکن · ۰$')}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {(['light', 'standard', 'power', 'custom'] as const).map((tierId) => {
                    const isSelected = localTier === tierId;
                    const tierMeta = tierId === 'custom' ? null : LOCAL_LIMIT_TIERS[tierId];
                    return (
                      <button
                        key={tierId}
                        type="button"
                        onClick={() => applyLocalTier(tierId)}
                        className={`rounded-xl border px-2.5 py-2 text-start transition-colors ${
                          isSelected
                            ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)]/50 text-[var(--m3-text)]'
                            : 'border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[var(--m3-text-secondary)] hover:border-[var(--m3-outline)]'
                        }`}
                      >
                        <div className="text-xs font-semibold">
                          {tierMeta ? loc(tierMeta.label) : tr('Custom', 'سفارشی')}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-[var(--m3-text-muted)] tabular-nums">
                          {tierMeta
                            ? `${formatCompact(tierMeta.limits.tokensPerHour || 0, lang, latinDigits)}/h`
                            : tr('Manual', 'دستی')}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                      {tr('Tokens / Hour', 'سقف توکن در ساعت')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={5000}
                      dir="ltr"
                      value={localTokHour}
                      onChange={(e) => {
                        setLocalTier('custom');
                        setLocalTokHour(e.target.value);
                      }}
                      className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                      {tr('Tokens / Day', 'سقف توکن در روز')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={25000}
                      dir="ltr"
                      value={localTokDay}
                      onChange={(e) => {
                        setLocalTier('custom');
                        setLocalTokDay(e.target.value);
                      }}
                      className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs tabular-nums"
                    />
                  </div>
                </div>

                {localTokDayNum > 0 && (
                  <p className="text-[11px] text-[var(--m3-success)]">
                    ≈ {formatNum(estimateTypicalTurns(localTokDayNum), lang, latinDigits)}{' '}
                    {tr('typical turns / day per user', 'نوبت گفت‌وگو یا کدنویسی روزانه')}
                  </p>
                )}

                {capacityLoad && capacityLoad.serverHourlyPool > 0 && (
                  <div className="space-y-1.5 rounded-xl bg-[var(--m3-surface-low)] p-3">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-[var(--m3-text-secondary)]">
                        {tr('Projected Peak vs. Local Pool', 'اوج مصرف در برابر ظرفیت محلی')}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-[var(--m3-primary)]">
                        {formatNum(capacityLoad.peakPercent, lang, latinDigits)}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--m3-surface-high)]">
                      <div
                        className="h-full rounded-full bg-[var(--m3-primary)]"
                        style={{ width: `${Math.min(100, capacityLoad.peakPercent)}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="border-t border-[var(--m3-outline-subtle)] pt-2.5">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedLocal((v) => !v)}
                    className="flex w-full items-center justify-between text-[11.5px] font-medium text-[var(--m3-text-secondary)] hover:text-[var(--m3-text)]"
                  >
                    <span>{tr('Advanced Local Caps (optional)', 'محدودیت‌های پیشرفته محلی')}</span>
                    {showAdvancedLocal ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                  {showAdvancedLocal && (
                    <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] text-[var(--m3-text-secondary)]">
                          {tr('Max Requests / Day', 'سقف درخواست روزانه')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          dir="ltr"
                          value={localDailyReq}
                          onChange={(e) => setLocalDailyReq(e.target.value)}
                          className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-1.5 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[var(--m3-text-secondary)]">
                          {tr('Max Concurrent / User', 'حداکثر هم‌زمانی هر کاربر')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={16}
                          dir="ltr"
                          value={localConcurrentPerUser}
                          onChange={(e) => setLocalConcurrentPerUser(e.target.value)}
                          className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-1.5 font-mono text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Rate limit & Active toggle */}
          <div className="grid gap-3 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--m3-text-secondary)]">
                {tr('Rate Limit (RPM per user)', 'نرخ مجاز (درخواست در دقیقه)')}
              </label>
              <input
                type="number"
                min={1}
                dir="ltr"
                value={rpm}
                onChange={(e) => setRpm(e.target.value)}
                className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 font-mono text-xs"
              />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] px-3.5 py-2.5">
              <div>
                <div className="text-xs font-semibold text-[var(--m3-text)]">
                  {tr('Rule Active Immediately', 'فعال‌سازی بلافاصله')}
                </div>
                <div className="text-[11px] text-[var(--m3-text-muted)]">
                  {tr('Members can use this rule as soon as saved', 'اعضا بلافاصله پس از ذخیره دسترسی می‌گیرند')}
                </div>
              </div>
              <Switch size="sm" checked={active} onChange={setActive} />
            </div>
          </div>

          {/* Unlimited + Multi-Condition Schedule Editor (Req #1) */}
          <RoleScheduleEditor value={schedule} onChange={setSchedule} />
        </div>
      )}

      {/* STEP 3: USERS, GROUPS, PARAMETER RULES & TIERED MEMBER PRIORITY (CLOUD + LOCAL) */}
      {step === 3 && (
        <div className="space-y-5 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-6">
          {/* 3A: Entire Group(s) */}
          <div className="space-y-2.5">
            <h2 className="text-xs font-semibold text-[var(--m3-text)]">
              {tr('1. Assign to Entire Group(s)', '۱. اختصاص به یک یا چند گروه کامل')}
            </h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {db.groups.map((grp) => {
                const checked = assignedGroupIds.includes(grp.id);
                const count = db.users.filter(
                  (u) => u.active && u.groupId === grp.id && u.role !== 'admin'
                ).length;
                return (
                  <label
                    key={grp.id}
                    className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 text-xs transition-colors ${
                      checked
                        ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)]/40'
                        : 'border-[var(--m3-outline-subtle)] hover:bg-[var(--m3-surface-low)]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setAssignedGroupIds((prev) =>
                            e.target.checked
                              ? [...prev, grp.id]
                              : prev.filter((id) => id !== grp.id)
                          )
                        }
                        className="accent-[var(--m3-primary)]"
                      />
                      <span className="font-medium">{loc(grp.name)}</span>
                    </span>
                    <span className="font-mono text-[11px] text-[var(--m3-text-muted)]">
                      {formatNum(count, lang, latinDigits)}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* 3B: Specific Individual Users */}
          <div className="space-y-2.5">
            <h2 className="text-xs font-semibold text-[var(--m3-text)]">
              {tr('2. Assign to Specific Individual Users', '۲. اختصاص به کاربران مشخص')}
            </h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {db.users
                .filter((u) => u.active && u.role !== 'admin')
                .map((u) => {
                  const checked = assignedUserIds.includes(u.id);
                  const grp = db.groups.find((g) => g.id === u.groupId);
                  return (
                    <label
                      key={u.id}
                      className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 text-xs ${
                        checked
                          ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)]/35'
                          : 'border-[var(--m3-outline-subtle)] hover:bg-[var(--m3-surface-low)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setAssignedUserIds((prev) =>
                              e.target.checked ? [...prev, u.id] : prev.filter((id) => id !== u.id)
                            )
                          }
                          className="accent-[var(--m3-primary)]"
                        />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{loc(u.name)}</span>
                          <span className="block truncate text-[11px] text-[var(--m3-text-muted)]">
                            {loc(grp?.name)} · {loc(ACCOUNT_ROLE_LABELS[u.role])}
                          </span>
                        </span>
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          u.online ? 'bg-[var(--m3-success)]' : 'bg-[var(--m3-text-muted)]/35'
                        }`}
                      />
                    </label>
                  );
                })}
            </div>
          </div>

          {/* 3C: Dynamic User-Page Parameter Rules (User Role, Online, Group, Attribute — 2FA removed) */}
          <div className="space-y-2.5 rounded-xl border border-[var(--m3-outline-subtle)] p-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-semibold text-[var(--m3-text)]">
                  {tr(
                    '3. Match by Users-Page Parameters (optional)',
                    '۳. تطبیق بر اساس پارامترهای صفحه کاربران (اختیاری)'
                  )}
                </h2>
                <p className="text-[11px] text-[var(--m3-text-muted)]">
                  {tr(
                    'Automatically include users matching User Role, Online presence, Group, or Custom Attributes.',
                    'افزودن خودکار کاربران بر اساس نقش کاربری، وضعیت آنلاین، گروه یا فیلدهای سفارشی.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRules((prev) => [...prev, { field: 'role', value: 'manager' }])}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--m3-outline)] px-2.5 py-1.5 text-xs font-medium hover:border-[var(--m3-primary)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{tr('Add Condition', 'افزودن شرط')}</span>
              </button>
            </div>

            {rules.map((rule, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2">
                <select
                  value={rule.field}
                  onChange={(e) => {
                    const f = e.target.value as RoleAssignmentRule['field'];
                    setRules((prev) =>
                      prev.map((r, i) =>
                        i === idx
                          ? {
                              field: f,
                              attributeId: f === 'attribute' ? db.attributes[0]?.id : undefined,
                              value:
                                f === 'online'
                                  ? 'true'
                                  : f === 'role'
                                  ? 'manager'
                                  : f === 'groupId'
                                  ? db.groups[0]?.id || ''
                                  : '',
                            }
                          : r
                      )
                    );
                  }}
                  className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 text-xs"
                >
                  <option value="role">{tr('User Role', 'نقش کاربری')}</option>
                  <option value="online">{tr('Online Presence', 'وضعیت آنلاین')}</option>
                  <option value="groupId">{tr('Group', 'گروه')}</option>
                  {db.attributes.length > 0 && (
                    <option value="attribute">{tr('Custom Attribute', 'فیلد سفارشی')}</option>
                  )}
                </select>

                {rule.field === 'attribute' && (
                  <select
                    value={rule.attributeId || ''}
                    onChange={(e) =>
                      setRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, attributeId: e.target.value } : r))
                      )
                    }
                    className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 text-xs"
                  >
                    {db.attributes.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                )}

                {rule.field === 'online' ? (
                  <select
                    value={rule.value}
                    onChange={(e) =>
                      setRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                      )
                    }
                    className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 text-xs"
                  >
                    <option value="true">{tr('Online', 'آنلاین')}</option>
                    <option value="false">{tr('Offline', 'آفلاین')}</option>
                  </select>
                ) : rule.field === 'role' ? (
                  <select
                    value={rule.value}
                    onChange={(e) =>
                      setRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                      )
                    }
                    className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 text-xs"
                  >
                    <option value="manager">{loc(ACCOUNT_ROLE_LABELS.manager)}</option>
                    <option value="user">{loc(ACCOUNT_ROLE_LABELS.user)}</option>
                  </select>
                ) : rule.field === 'groupId' ? (
                  <select
                    value={rule.value}
                    onChange={(e) =>
                      setRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                      )
                    }
                    className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 text-xs"
                  >
                    {db.groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {loc(g.name)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={rule.value}
                    onChange={(e) =>
                      setRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                      )
                    }
                    placeholder={tr('Contains value…', 'مقدار شامل…')}
                    className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 text-xs"
                  />
                )}

                <button
                  type="button"
                  onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}
                  className="rounded-lg p-1.5 text-[var(--m3-text-muted)] hover:bg-[var(--m3-error-bg)] hover:text-[var(--m3-error)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* 3D: Tiered Member Priority Editor — Applies to Cloud, Local AND Hybrid Rules (Reqs #14 & #15) */}
          <MemberPriorityEditor
            roleType={roleType}
            tiers={resolvedPriorityTiers}
            users={matchedUsers}
            sourceLabels={Object.fromEntries(
              matchedUsers.map((u) => [
                u.id,
                assignedUserIds.includes(u.id)
                  ? tr('Direct', 'مستقیم')
                  : assignedGroupIds.includes(u.groupId)
                  ? tr('Via Group', 'از طریق گروه')
                  : tr('Via Condition', 'از طریق شرط'),
              ])
            )}
            onChange={setPriorityTiersState}
          />
        </div>
      )}

      {/* Footer Navigation */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => (step > 1 ? setStep((step - 1) as 1 | 2) : navigate('roles'))}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--m3-text)] hover:border-[var(--m3-primary)]"
        >
          <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
          <span>{step === 1 ? tr('Cancel', 'انصراف') : tr('Back', 'مرحله قبل')}</span>
        </button>

        {step < 3 ? (
          <button
            type="button"
            onClick={() => setStep((step + 1) as 2 | 3)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--m3-primary)] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[var(--m3-primary-hover)]"
          >
            <span>{tr('Continue', 'ادامه')}</span>
            <ChevronRight className="h-4 w-4 rtl:rotate-180" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--m3-primary)] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[var(--m3-primary-hover)]"
          >
            <Check className="h-4 w-4" />
            <span>
              {existing ? tr('Save Rule Changes', 'ذخیره تغییرات قانون') : tr('Create Rule', 'ایجاد قانون')}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
