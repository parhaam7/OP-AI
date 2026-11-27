import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Cloud,
  Cpu,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  calendarKey,
  computeLocalCapacityLoad,
  dateAt,
  deriveRoleType,
  estimateTokensForUsd,
  estimateTypicalTurns,
  formatRoleScheduleSummary,
  getAvailableModelsCatalog,
  getRoleModels,
  LOCAL_LIMIT_TIERS,
  matchUsersForRoleAssignment,
  reconcileLocalPriorityOrder,
  roleHasCloudModels,
  roleHasLocalModels,
  validateRoleSchedule,
} from '../domain/logic.ts';
import { DAY } from '../domain/seed.ts';
import {
  ACCOUNT_ROLE_LABELS,
  formatCompact,
  formatNum,
  formatUsd,
  pickText,
  WEEKDAY_LABELS,
  WEEKDAY_ORDER,
} from '../domain/i18n.ts';
import type {
  AccessRole,
  LocalLimitTier,
  RoleAssignmentRule,
  RoleSchedule,
  TimeWindowSlot,
} from '../domain/types.ts';
import { PageHeader, Switch } from '../components/ui/Primitives.tsx';
import { LocalPriorityList } from '../components/ui/LocalPriorityList.tsx';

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
        ? db.memberships.filter((m) => m.roleId === existing.id && m.via === 'direct').map((m) => m.user)
        : [],
    [existing, db.memberships]
  );

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Name & Models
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

  const catalog = useMemo(() => getAvailableModelsCatalog(db), [db]);

  // Step 2: Smart Dual Limits (Cloud USD vs Local Calibrated Token Tiers)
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

  // Step 2: Active Calendar Date Range & Recurring Weekly Schedule
  const defaultStartIso = calendarKey(Date.now());
  const defaultEndIso = calendarKey(Date.now() + 30 * DAY);
  const [startDate, setStartDate] = useState(existing?.schedule?.startDate || defaultStartIso);
  const [endDate, setEndDate] = useState(existing?.schedule?.endDate || defaultEndIso);
  const [repeatEnabled, setRepeatEnabled] = useState(existing?.schedule?.repeatEnabled ?? false);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(
    existing?.schedule?.daysOfWeek?.length ? existing.schedule.daysOfWeek : [6, 0, 3]
  );
  const [timeSlots, setTimeSlots] = useState<TimeWindowSlot[]>(
    existing?.schedule?.timeSlots?.length
      ? existing.schedule.timeSlots
      : [{ start: '09:00', end: '18:00' }]
  );

  const [rpm, setRpm] = useState(existing ? String(existing.rpm) : '30');
  const [active, setActive] = useState(existing ? existing.active : true);

  // Step 3: Flexible Assignment (Groups + Users + User-page Parameter Rules + Local-Only Priority Order)
  const [assignedGroupIds, setAssignedGroupIds] = useState<string[]>(
    existing?.assignedGroupIds || []
  );
  const [assignedUserIds, setAssignedUserIds] = useState<string[]>(existingUserIds);
  const [rules, setRules] = useState<RoleAssignmentRule[]>(existing?.assignmentRules || []);
  const [priorityOrderState, setPriorityOrderState] = useState<string[]>(
    existing?.localPriorityOrder || []
  );

  // Derive selected sources from chosen models + patterns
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
  const hasCloud = useMemo(() => roleHasCloudModels(db, draftRoleSlice), [db, draftRoleSlice]);
  const hasLocal = useMemo(() => roleHasLocalModels(db, draftRoleSlice), [db, draftRoleSlice]);
  const roleType = useMemo(() => deriveRoleType(db, derivedSources), [db, derivedSources]);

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

  // Reconcile local priority order whenever matched users change, preserving admin's manual rank
  const resolvedPriorityOrder = useMemo(
    () =>
      reconcileLocalPriorityOrder(
        matchedUsers.map((u) => u.id),
        priorityOrderState
      ),
    [matchedUsers, priorityOrderState]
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

  const draftSchedule: RoleSchedule = useMemo(
    () => ({
      startDate,
      endDate,
      repeatEnabled,
      daysOfWeek,
      timeSlots,
    }),
    [startDate, endDate, repeatEnabled, daysOfWeek, timeSlots]
  );

  const scheduleCheck = useMemo(() => validateRoleSchedule(draftSchedule), [draftSchedule]);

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

  const toggleWeekday = (dow: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(dow) ? prev.filter((d) => d !== dow) : [...prev, dow]
    );
  };

  const addTimeSlot = () => {
    const last = timeSlots[timeSlots.length - 1];
    const nextSlot: TimeWindowSlot =
      last && last.end <= '17:00'
        ? { start: '18:00', end: '22:00' }
        : { start: '12:00', end: '16:00' };
    setTimeSlots((prev) => [...prev, nextSlot]);
  };

  const toggleModel = (modelId: string) => {
    setSelectedModels((prev) =>
      prev.includes(modelId) ? prev.filter((id) => id !== modelId) : [...prev, modelId]
    );
  };

  const toggleSourceSuite = (sourceId: string) => {
    const src = db.sources.find((s) => s.id === sourceId);
    if (!src) return;
    const ids = src.models.map((m) => m.id);
    const allIn = ids.every((id) => selectedModels.includes(id));
    setSelectedModels((prev) =>
      allIn ? prev.filter((id) => !ids.includes(id)) : [...new Set([...prev, ...ids])]
    );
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
      showToast(tr('Select at least one model or suite.', 'حداقل یک مدل یا مجموعه مدل انتخاب کنید.'), {
        problem: true,
      });
      setStep(1);
      return;
    }
    if (!scheduleCheck.valid) {
      const msg =
        scheduleCheck.reason === 'invalid_dates'
          ? tr('End date must be on or after the start date.', 'تاریخ پایان باید برابر یا بعد از تاریخ شروع باشد.')
          : scheduleCheck.reason === 'no_days'
          ? tr('Select at least one repeat day of the week.', 'حداقل یک روز هفته را برای تکرار انتخاب کنید.')
          : scheduleCheck.reason === 'overlap_slots'
          ? tr('Time windows cannot overlap each other.', 'بازه‌های ساعتی نباید با یکدیگر هم‌پوشانی داشته باشند.')
          : tr('Each time window end must be after its start.', 'ساعت پایان هر بازه باید بعد از ساعت شروع باشد.');
      showToast(msg, { problem: true });
      setStep(2);
      return;
    }

    const roleId = existing?.id || `role-${Date.now()}`;
    const now = Date.now();
    const endTs = dateAt(draftSchedule.endDate, true);
    const computedValidityDays = Math.max(
      1,
      Math.round((endTs - dateAt(draftSchedule.startDate, false)) / DAY)
    );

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
      // Strictly local-models-only: omit priority queue completely on cloud-only roles
      localPriorityOrder: hasLocal ? resolvedPriorityOrder : undefined,
      schedule: draftSchedule,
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
    showToast(existing ? tr('Rule updated', 'قانون به‌روزرسانی شد') : tr('Rule created', 'قانون جدید ساخته شد'));
    navigate('role-detail', roleId);
  };

  const availableCloudSources = db.sources.filter(
    (s) => s.type === 'internet' && s.active && s.healthy
  );
  const availableLocalSources = db.sources.filter(
    (s) => s.type === 'local' && s.active && s.healthy
  );
  const unavailableSources = db.sources.filter((s) => !s.active || !s.healthy);

  const queryLower = modelSearch.trim().toLowerCase();
  const matchesSearch = (modelId: string, sourceName: string, provider: string) => {
    if (!queryLower) return true;
    return `${modelId} ${sourceName} ${provider}`.toLowerCase().includes(queryLower);
  };

  const selectAllAvailable = () => {
    const allIds = [
      ...catalog.availableLocal.map((m) => m.modelId),
      ...catalog.availableCloud.map((m) => m.modelId),
    ];
    setSelectedModels((prev) => [...new Set([...prev, ...allIds])]);
  };

  const availableIdSet = useMemo(
    () =>
      new Set([
        ...catalog.availableLocal.map((m) => m.modelId),
        ...catalog.availableCloud.map((m) => m.modelId),
      ]),
    [catalog]
  );

  const selectedAvailableCount = resolvedModels.filter((id) => availableIdSet.has(id)).length;
  const selectedUnavailableCount = resolvedModels.length - selectedAvailableCount;

  const steps = [
    { num: 1 as const, label: tr('1. Name & Models', '۱. نام و مدل‌ها') },
    { num: 2 as const, label: tr('2. Limits & Schedule', '۲. محدودیت و زمان‌بندی') },
    { num: 3 as const, label: tr('3. Users & Priority', '۳. کاربران و اولویت') },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        backLabel={tr('Back to Rules', 'بازگشت به قوانین')}
        onBack={() => navigate('roles')}
        title={existing ? tr(`Edit Rule · ${loc(existing.name)}`, `ویرایش قانون · ${loc(existing.name)}`) : tr('Create New Rule', 'ساخت قانون دسترسی جدید')}
        subtitle={tr(
          'Grant access to any cloud model, full model suite, or local GPU model with clear guardrails.',
          'دسترسی به هر مدل ابری، مجموعه کامل یک ارائه‌دهنده یا مدل‌های محلی GPU را در سه گام ساده تعریف کنید.'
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

      {/* STEP 1: NAME & CURRENTLY AVAILABLE MODELS */}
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
                placeholder={tr('e.g. Engineering Hybrid, Claude Suite, ASTRA Pilot', 'مثلاً تیم مهندسی، مجموعه Claude، آزمایشی ASTRA')}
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

          {/* LIVE CURRENTLY AVAILABLE MODELS OVERVIEW */}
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
                      `${formatNum(catalog.counts.totalAvailable, lang, latinDigits)} models currently available`,
                      `${formatNum(catalog.counts.totalAvailable, lang, latinDigits)} مدل هم‌اکنون در دسترس است`
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--m3-text-secondary)] tabular-nums">
                    {formatNum(catalog.counts.localAvailable, lang, latinDigits)}{' '}
                    {tr('on local GPU hardware', 'روی سخت‌افزار محلی GPU')} ·{' '}
                    {formatNum(catalog.counts.cloudAvailable, lang, latinDigits)}{' '}
                    {tr('via cloud providers', 'از سرویس‌های ابری')}
                    {catalog.counts.unavailable > 0 && (
                      <span className="text-[var(--m3-warning)]">
                        {' · '}
                        {formatNum(catalog.counts.unavailable, lang, latinDigits)}{' '}
                        {tr('currently offline', 'هم‌اکنون آفلاین')}
                      </span>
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

            {/* Filter & Search Bar */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-0.5 text-[11px] font-semibold">
                {(
                  [
                    {
                      id: 'all',
                      label: `${tr('All Available', 'همه آماده')} (${formatNum(
                        catalog.counts.totalAvailable,
                        lang,
                        latinDigits
                      )})`,
                    },
                    {
                      id: 'local',
                      label: `${tr('Local GPU', 'محلی GPU')} (${formatNum(
                        catalog.counts.localAvailable,
                        lang,
                        latinDigits
                      )})`,
                    },
                    {
                      id: 'cloud',
                      label: `${tr('Cloud API', 'ابری')} (${formatNum(
                        catalog.counts.cloudAvailable,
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
                  placeholder={tr('Search available models...', 'جست‌وجوی مدل‌های در دسترس...')}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] py-1.5 ps-8 pe-3 text-xs outline-none focus:border-[var(--m3-primary)]"
                />
              </div>
            </div>
          </div>

          {/* AVAILABLE LOCAL GPU MODELS */}
          {(availFilter === 'all' || availFilter === 'local') && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-text)]">
                  <Cpu className="h-4 w-4 text-[var(--m3-success)]" />
                  <span>
                    {tr(
                      'Available Local GPU Models ($0 API spend · Token-governed)',
                      'مدل‌های محلی GPU در دسترس (بدون هزینه دلاری · سهمیه توکن)'
                    )}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-[var(--m3-success)] tabular-nums">
                  {formatNum(catalog.counts.localAvailable, lang, latinDigits)}{' '}
                  {tr('ready', 'آماده')}
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {availableLocalSources.map((src) => {
                  const visibleModels = src.models.filter((m) =>
                    matchesSearch(m.id, loc(src.name), src.provider)
                  );
                  if (queryLower && visibleModels.length === 0) return null;
                  const allSelected =
                    src.models.length > 0 && src.models.every((m) => selectedModels.includes(m.id));
                  const hw = src.hardwareSpec;
                  return (
                    <div
                      key={src.id}
                      className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-3.5"
                    >
                      <div className="mb-2.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--m3-success)]" />
                            <span className="truncate text-xs font-semibold text-[var(--m3-text)]">
                              {loc(src.name)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                            {hw
                              ? `${hw.gpuCount}× ${hw.gpuModel} · ${hw.vramGb} GB VRAM`
                              : src.provider}
                            {src.capacityBenchmark &&
                              ` · ${formatCompact(
                                src.capacityBenchmark.hourlyTokenPool,
                                lang,
                                latinDigits
                              )} tok/hr`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSourceSuite(src.id)}
                          className="shrink-0 text-[11px] font-semibold text-[var(--m3-primary)] hover:underline"
                        >
                          {allSelected ? tr('Unselect all', 'حذف همه') : tr('Select all', 'انتخاب همه')}
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {visibleModels.map((m) => {
                          const checked = selectedModels.includes(m.id);
                          return (
                            <label
                              key={m.id}
                              className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                                checked
                                  ? 'border-[var(--m3-primary)] bg-[var(--m3-surface)]'
                                  : 'border-transparent hover:bg-[var(--m3-surface)]/70'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleModel(m.id)}
                                  className="accent-[var(--m3-primary)]"
                                />
                                <span className="truncate font-mono text-[11.5px] ltr-isolate">
                                  {m.id}
                                </span>
                              </span>
                              <span className="shrink-0 text-[10.5px] font-medium text-[var(--m3-success)]">
                                {tr('Available', 'آماده')}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* AVAILABLE CLOUD MODELS */}
          {(availFilter === 'all' || availFilter === 'cloud') && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-text)]">
                  <Cloud className="h-4 w-4 text-[var(--m3-primary)]" />
                  <span>
                    {tr(
                      'Available Cloud AI Providers & Suites',
                      'سرویس‌های ابری و مجموعه‌مدل‌های در دسترس'
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => addPattern('claude-*')}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--m3-violet-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--m3-violet)] hover:opacity-90"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{tr('+ Full Claude Suite (claude-*)', '+ کل مجموعه Claude (claude-*)')}</span>
                </button>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {availableCloudSources.map((src) => {
                  const visibleModels = src.models.filter((m) =>
                    matchesSearch(m.id, loc(src.name), src.provider)
                  );
                  if (queryLower && visibleModels.length === 0) return null;
                  const allSelected =
                    src.models.length > 0 && src.models.every((m) => selectedModels.includes(m.id));
                  return (
                    <div
                      key={src.id}
                      className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-3.5"
                    >
                      <div className="mb-2.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--m3-success)]" />
                            <span className="truncate text-xs font-semibold text-[var(--m3-text)]">
                              {loc(src.name)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--m3-text-muted)]">
                            {src.provider} · {formatNum(src.models.length, lang, latinDigits)}{' '}
                            {tr(
                              src.models.length === 1 ? 'model online' : 'models online',
                              'مدل آنلاین'
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSourceSuite(src.id)}
                          className="shrink-0 text-[11px] font-semibold text-[var(--m3-primary)] hover:underline"
                        >
                          {allSelected
                            ? tr('Unselect all', 'حذف همه')
                            : tr('Select full suite', 'انتخاب کل مجموعه')}
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {visibleModels.map((m) => {
                          const checked = selectedModels.includes(m.id);
                          return (
                            <label
                              key={m.id}
                              className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                                checked
                                  ? 'border-[var(--m3-primary)] bg-[var(--m3-surface)]'
                                  : 'border-transparent hover:bg-[var(--m3-surface)]/70'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleModel(m.id)}
                                  className="accent-[var(--m3-primary)]"
                                />
                                <span className="truncate font-mono text-[11.5px] ltr-isolate">
                                  {m.id}
                                </span>
                              </span>
                              <span className="shrink-0 font-mono text-[10.5px] text-[var(--m3-text-muted)] ltr-isolate">
                                ${m.input ?? 0} / ${m.output ?? 0}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* CURRENTLY UNAVAILABLE / OFFLINE SOURCES (Collapsible so admins know what is offline) */}
          {unavailableSources.length > 0 && (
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
                      `Currently Unavailable / Offline Sources (${formatNum(
                        catalog.counts.unavailable,
                        lang,
                        latinDigits
                      )} ${catalog.counts.unavailable === 1 ? 'model' : 'models'})`,
                      `منابع هم‌اکنون آفلاین / در دسترس نیست (${formatNum(
                        catalog.counts.unavailable,
                        lang,
                        latinDigits
                      )} مدل)`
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
                <div className="mt-3 space-y-2.5 border-t border-[var(--m3-outline-subtle)] pt-3">
                  <p className="text-[11px] text-[var(--m3-text-muted)]">
                    {tr(
                      'These hardware units or providers are currently offline or paused. You can still pre-assign them if you plan to bring them online later.',
                      'این واحدهای سخت‌افزاری یا سرویس‌ها هم‌اکنون آفلاین یا متوقف هستند. در صورت تمایل می‌توانید از پیش انتخاب کنید.'
                    )}
                  </p>
                  {unavailableSources.map((src) => (
                    <div
                      key={src.id}
                      className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-3"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-[var(--m3-text)]">
                          {loc(src.name)}
                        </div>
                        <span className="text-[11px] font-semibold text-[var(--m3-error)]">
                          {!src.healthy
                            ? tr('Offline · Unreachable', 'آفلاین · قطع')
                            : tr('Paused', 'متوقف')}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {src.models.map((m) => {
                          const checked = selectedModels.includes(m.id);
                          return (
                            <label
                              key={m.id}
                              className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--m3-surface-low)]"
                            >
                              <span className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleModel(m.id)}
                                  className="accent-[var(--m3-primary)]"
                                />
                                <span className="font-mono text-[11.5px] text-[var(--m3-text-secondary)] ltr-isolate">
                                  {m.id}
                                </span>
                              </span>
                              <span className="text-[10.5px] text-[var(--m3-text-muted)]">
                                {tr('Offline', 'آفلاین')}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Live Selection Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--m3-surface-low)] px-4 py-2.5 text-xs">
            <span className="font-medium text-[var(--m3-text)] tabular-nums">
              {tr(
                `Selected for this rule: ${formatNum(
                  resolvedModels.length,
                  lang,
                  latinDigits
                )} ${resolvedModels.length === 1 ? 'model' : 'models'} (${formatNum(
                  selectedAvailableCount,
                  lang,
                  latinDigits
                )} available right now)`,
                `انتخاب‌شده برای این قانون: ${formatNum(
                  resolvedModels.length,
                  lang,
                  latinDigits
                )} مدل (${formatNum(selectedAvailableCount, lang, latinDigits)} مدل هم‌اکنون آماده)`
              )}
            </span>
            {selectedUnavailableCount > 0 && (
              <span className="text-[11px] font-semibold text-[var(--m3-warning)]">
                {tr(
                  `${formatNum(selectedUnavailableCount, lang, latinDigits)} selected offline`,
                  `${formatNum(selectedUnavailableCount, lang, latinDigits)} مدل انتخاب‌شده آفلاین است`
                )}
              </span>
            )}
          </div>

          {/* Wildcard Patterns */}
          <div className="rounded-xl border border-[var(--m3-outline-subtle)] p-4">
            <div className="text-xs font-semibold text-[var(--m3-text)]">
              {tr('Optional Suite Wildcards (auto-matches new versions)', 'الگوهای اختیاری مجموعه (تطبیق خودکار نسخه‌های جدید)')}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={patternInput}
                onChange={(e) => setPatternInput(e.target.value)}
                placeholder="claude-* or gpt-4*"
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

      {/* STEP 2: SMART DUAL LIMITS + CALENDAR & RECURRING SCHEDULE */}
      {step === 2 && (
        <div className="space-y-5 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-6">
          <div className="rounded-xl bg-[var(--m3-surface-low)] px-4 py-3 text-xs text-[var(--m3-text-secondary)]">
            {hasCloud && hasLocal
              ? tr(
                  'This hybrid rule includes both Cloud and Local models — set USD spend limits for Cloud models and calibrated Token Compute Allowances for Local GPU servers.',
                  'این قانون ترکیبی شامل مدل‌های ابری و محلی است — برای مدل‌های ابری سقف دلاری و برای سرورهای محلی سهمیه توکن کالیبره‌شده تنظیم کنید.'
                )
              : hasCloud
              ? tr(
                  'Cloud models selected — set USD spend limits per user with live blended token estimates.',
                  'مدل‌های ابری انتخاب شده‌اند — سقف هزینه دلاری به ازای هر کاربر همراه با برآورد توکن تعیین کنید.'
                )
              : tr(
                  'Local GPU models selected — governed by intuitive hourly & daily token allowances calibrated to your server hardware (no dollar billing).',
                  'مدل‌های محلی GPU انتخاب شده‌اند — محدودیت بر اساس سهمیه ساعتی و روزانه توکن متناسب با سخت‌افزار سرور است (بدون هزینه دلاری).'
                )}
          </div>

          <div className={`grid gap-5 ${hasCloud && hasLocal ? 'lg:grid-cols-2' : ''}`}>
            {hasCloud && (
              <div className="space-y-3.5 rounded-xl border border-[var(--m3-outline-subtle)] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-text)]">
                  <Cloud className="h-4 w-4 text-[var(--m3-primary)]" />
                  <span>{tr('Cloud Spend & Token Guard (per user)', 'سقف هزینه و توکن ابری (به ازای هر کاربر)')}</span>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Daily Cap (USD)', 'سقف روزانه (دلار)')}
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
                      {tr('Monthly Cap (USD)', 'سقف ماهانه (دلار)')}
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
                    <span>{tr('Local Compute Allowance (per user)', 'سهمیه پردازش محلی (به ازای هر کاربر)')}</span>
                  </div>
                  <span className="text-[11px] font-medium text-[var(--m3-success)]">
                    {tr('No $ billing · Hardware-governed', 'بدون هزینه دلاری')}
                  </span>
                </div>

                {/* One-Click Plain-Language Compute Tiers */}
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

                {/* Tokens / Hour & Tokens / Day */}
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
                    {tr('typical coding or chat turns / day per user', 'نوبت گفت‌وگو یا کدنویسی روزانه برای هر کاربر')}
                  </p>
                )}

                {/* Live Calibrated Server Capacity Gauge */}
                {capacityLoad && capacityLoad.serverHourlyPool > 0 && (
                  <div className="space-y-1.5 rounded-xl bg-[var(--m3-surface-low)] p-3">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-[var(--m3-text-secondary)]">
                        {tr('Projected Peak vs. Local Server Pool', 'اوج مصرف در برابر ظرفیت سرور محلی')}
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          capacityLoad.status === 'oversubscribed'
                            ? 'text-[var(--m3-warning)]'
                            : capacityLoad.status === 'busy'
                            ? 'text-[var(--m3-primary)]'
                            : 'text-[var(--m3-success)]'
                        }`}
                      >
                        {formatNum(capacityLoad.peakPercent, lang, latinDigits)}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--m3-surface-high)]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          capacityLoad.status === 'oversubscribed'
                            ? 'bg-[var(--m3-warning)]'
                            : capacityLoad.status === 'busy'
                            ? 'bg-[var(--m3-primary)]'
                            : 'bg-[var(--m3-success)]'
                        }`}
                        style={{ width: `${Math.min(100, capacityLoad.peakPercent)}%` }}
                      />
                    </div>
                    <p className="text-[10.5px] leading-snug text-[var(--m3-text-muted)] tabular-nums">
                      {capacityLoad.status === 'oversubscribed'
                        ? tr(
                            `${Math.max(1, matchedUsers.length || 3)} users × ${formatCompact(localTokHourNum, lang, latinDigits)}/hr = ${formatCompact(capacityLoad.projectedHourlyPeak, lang, latinDigits)}/hr peak vs ${formatCompact(capacityLoad.serverHourlyPool, lang, latinDigits)}/hr pool — Priority Order in Step 3 will decide who goes first during busy periods.`,
                            `اوج مصرف (${formatCompact(capacityLoad.projectedHourlyPeak, lang, latinDigits)} توکن/ساعت) از ظرفیت سرور (${formatCompact(capacityLoad.serverHourlyPool, lang, latinDigits)}) بیشتر است — ترتیب اولویت در گام ۳ تعیین می‌کند کدام کاربران در اولویت باشند.`
                          )
                        : tr(
                            `${Math.max(1, matchedUsers.length || 3)} users × ${formatCompact(localTokHourNum, lang, latinDigits)}/hr = ${formatCompact(capacityLoad.projectedHourlyPeak, lang, latinDigits)}/hr peak (${capacityLoad.peakPercent}% of ${formatCompact(capacityLoad.serverHourlyPool, lang, latinDigits)}/hr calibrated pool).`,
                            `${formatNum(Math.max(1, matchedUsers.length || 3), lang, latinDigits)} کاربر × ${formatCompact(localTokHourNum, lang, latinDigits)}/ساعت (${formatNum(capacityLoad.peakPercent, lang, latinDigits)}٪ از ظرفیت ${formatCompact(capacityLoad.serverHourlyPool, lang, latinDigits)}/ساعت سرور).`
                          )}
                    </p>
                  </div>
                )}

                {/* Optional Advanced Local Caps (Progressive Disclosure) */}
                <div className="border-t border-[var(--m3-outline-subtle)] pt-2.5">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedLocal((v) => !v)}
                    className="flex w-full items-center justify-between text-[11.5px] font-medium text-[var(--m3-text-secondary)] hover:text-[var(--m3-text)]"
                  >
                    <span>{tr('Advanced Local Caps (optional)', 'محدودیت‌های پیشرفته محلی (اختیاری)')}</span>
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
                          {tr('Max Concurrent Streams / User', 'حداکثر هم‌زمانی هر کاربر')}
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

          {/* ACTIVE DATE RANGE & RECURRING WEEKLY SCHEDULE (Replaces flat "30 days") */}
          <div className="space-y-4 rounded-xl border border-[var(--m3-outline-subtle)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-text)]">
                <CalendarClock className="h-4 w-4 text-[var(--m3-primary)]" />
                <span>{tr('Active Date Range & Repeat Schedule', 'بازه تاریخی و زمان‌بندی تکرار')}</span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--m3-text-secondary)]">
                  {tr('Repeat on selected days & hours', 'تکرار در روزها و ساعات مشخص')}
                </span>
                <Switch
                  size="sm"
                  checked={repeatEnabled}
                  ariaLabel={tr('Toggle recurring weekly schedule', 'فعال‌سازی زمان‌بندی تکرار هفتگی')}
                  onChange={setRepeatEnabled}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                  {tr('Start Date', 'تاریخ شروع')}
                </label>
                <input
                  type="date"
                  dir="ltr"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                  {tr('End Date', 'تاریخ پایان')}
                </label>
                <input
                  type="date"
                  dir="ltr"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                  {tr('Rate Limit (RPM per user)', 'نرخ مجاز (درخواست در دقیقه)')}
                </label>
                <input
                  type="number"
                  min={1}
                  dir="ltr"
                  value={rpm}
                  onChange={(e) => setRpm(e.target.value)}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>

            {repeatEnabled && (
              <div className="space-y-4 rounded-xl bg-[var(--m3-surface-low)] p-4">
                {/* Day-of-Week Toggles */}
                <div>
                  <div className="mb-2 text-xs font-medium text-[var(--m3-text-secondary)]">
                    {tr('Active Days of Week', 'روزهای فعال هفته')}
                  </div>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={tr('Days of week', 'روزهای هفته')}>
                    {WEEKDAY_ORDER.map((dow) => {
                      const on = daysOfWeek.includes(dow);
                      return (
                        <button
                          key={dow}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggleWeekday(dow)}
                          className={`min-w-[54px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                            on
                              ? 'border-[var(--m3-primary)] bg-[var(--m3-primary)] text-white'
                              : 'border-[var(--m3-outline)] bg-[var(--m3-surface)] text-[var(--m3-text-secondary)] hover:border-[var(--m3-primary)]'
                          }`}
                        >
                          {pickText(WEEKDAY_LABELS[dow].short, lang)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Multiple Daily Time Windows */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--m3-text-secondary)]">
                      <Clock className="h-3.5 w-3.5" />
                      <span>{tr('Daily Active Time Windows', 'بازه‌های ساعتی مجاز در روز')}</span>
                    </div>
                    <button
                      type="button"
                      onClick={addTimeSlot}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--m3-primary)] hover:border-[var(--m3-primary)]"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{tr('Add Time Window', 'افزودن بازه ساعتی')}</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {timeSlots.map((slot, idx) => (
                      <div key={idx} className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] text-[var(--m3-text-muted)]">
                          {tr(`Window ${idx + 1}`, `بازه ${formatNum(idx + 1, lang, latinDigits)}`)}:
                        </span>
                        <input
                          type="time"
                          dir="ltr"
                          aria-label={tr(`Window ${idx + 1} start`, `شروع بازه ${idx + 1}`)}
                          value={slot.start}
                          onChange={(e) =>
                            setTimeSlots((prev) =>
                              prev.map((s, i) => (i === idx ? { ...s, start: e.target.value } : s))
                            )
                          }
                          className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-2.5 py-1.5 font-mono text-xs tabular-nums"
                        />
                        <span className="text-xs text-[var(--m3-text-muted)]">→</span>
                        <input
                          type="time"
                          dir="ltr"
                          aria-label={tr(`Window ${idx + 1} end`, `پایان بازه ${idx + 1}`)}
                          value={slot.end}
                          onChange={(e) =>
                            setTimeSlots((prev) =>
                              prev.map((s, i) => (i === idx ? { ...s, end: e.target.value } : s))
                            )
                          }
                          className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-2.5 py-1.5 font-mono text-xs tabular-nums"
                        />
                        {timeSlots.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setTimeSlots((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label={tr(`Remove window ${idx + 1}`, `حذف بازه ${idx + 1}`)}
                            className="rounded-lg p-1.5 text-[var(--m3-text-muted)] hover:bg-[var(--m3-error-bg)] hover:text-[var(--m3-error)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Schedule Validation Error or Live Plain-Language Readback */}
            {!scheduleCheck.valid ? (
              <div className="flex items-center gap-2 rounded-xl bg-[var(--m3-error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--m3-error)]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {scheduleCheck.reason === 'invalid_dates'
                    ? tr('End date must be on or after the start date.', 'تاریخ پایان باید برابر یا بعد از تاریخ شروع باشد.')
                    : scheduleCheck.reason === 'no_days'
                    ? tr('Select at least one day of the week.', 'حداقل یک روز هفته را انتخاب کنید.')
                    : scheduleCheck.reason === 'overlap_slots'
                    ? tr('Time windows overlap — adjust the hours so each window is separate.', 'بازه‌های ساعتی هم‌پوشانی دارند — ساعات را طوری تنظیم کنید که جدا باشند.')
                    : tr('Each time window must end after its start time.', 'ساعت پایان هر بازه باید بعد از ساعت شروع باشد.')}
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--m3-primary-container)] px-4 py-3 text-xs text-[var(--m3-on-primary-container)]">
                <div>
                  <strong>{tr('Schedule readback:', 'خلاصه زمان‌بندی:')}</strong>{' '}
                  <span className="tabular-nums">
                    {formatRoleScheduleSummary(draftSchedule, lang, latinDigits)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-medium">{tr('Active immediately', 'فعال بلافاصله')}</span>
                  <Switch size="sm" checked={active} onChange={setActive} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: WHO GETS THIS ROLE? (Groups + Specific Users + Parameter Rules) */}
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
                const count = db.users.filter((u) => u.active && u.groupId === grp.id && u.role !== 'admin').length;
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
                            e.target.checked ? [...prev, grp.id] : prev.filter((id) => id !== grp.id)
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
                      <span className="flex items-center gap-2.5 min-w-0">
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

          {/* 3C: Dynamic User-Page Parameter Rules */}
          <div className="space-y-2.5 rounded-xl border border-[var(--m3-outline-subtle)] p-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-semibold text-[var(--m3-text)]">
                  {tr('3. Match by Users-Page Parameters (optional)', '۳. تطبیق بر اساس پارامترهای صفحه کاربران (اختیاری)')}
                </h2>
                <p className="text-[11px] text-[var(--m3-text-muted)]">
                  {tr(
                    'Automatically include users matching Account Rule, 2FA status, Online state, Group, or Custom Attributes.',
                    'افزودن خودکار کاربران بر اساس سطح حساب، وضعیت 2FA، وضعیت آنلاین، گروه یا فیلدهای سفارشی.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setRules((prev) => [...prev, { field: 'mfa', value: 'true' }])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--m3-outline)] px-2.5 py-1.5 text-xs font-medium hover:border-[var(--m3-primary)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{tr('Add Rule', 'افزودن شرط')}</span>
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
                                f === 'mfa' || f === 'online'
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
                  <option value="mfa">{tr('2FA Enabled', 'وضعیت 2FA')}</option>
                  <option value="role">{tr('Account Rule', 'سطح حساب')}</option>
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

                {rule.field === 'mfa' || rule.field === 'online' ? (
                  <select
                    value={rule.value}
                    onChange={(e) =>
                      setRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                      )
                    }
                    className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 text-xs"
                  >
                    <option value="true">{tr('Yes / True', 'بله / فعال')}</option>
                    <option value="false">{tr('No / False', 'خیر / غیرفعال')}</option>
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

          {/* Live Matched Users Preview OR Local-Model-Only Priority Reorderer */}
          {hasLocal ? (
            <LocalPriorityList
              order={resolvedPriorityOrder}
              users={matchedUsers}
              sourceLabels={Object.fromEntries(
                matchedUsers.map((u) => [
                  u.id,
                  assignedUserIds.includes(u.id)
                    ? tr('Direct', 'مستقیم')
                    : assignedGroupIds.includes(u.groupId)
                    ? tr('Via Group', 'از طریق گروه')
                    : tr('Via Rule', 'از طریق شرط'),
                ])
              )}
              onChange={setPriorityOrderState}
            />
          ) : (
            <div className="rounded-xl bg-[var(--m3-surface-low)] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-text)]">
                <Users className="h-4 w-4 text-[var(--m3-primary)]" />
                <span>
                  {tr(
                    `Live preview: ${matchedUsers.length} user(s) will receive this cloud rule`,
                    `پیش‌نمایش زنده: ${formatNum(matchedUsers.length, lang, latinDigits)} کاربر این قانون ابری را دریافت می‌کنند`
                  )}
                </span>
              </div>
              {matchedUsers.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs text-[var(--m3-text-secondary)]">
                  {matchedUsers.map((u) => (
                    <span
                      key={u.id}
                      className="rounded-lg border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] px-2.5 py-1 text-[11px]"
                    >
                      {loc(u.name)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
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
            <span>{existing ? tr('Save Rule Changes', 'ذخیره تغییرات قانون') : tr('Create Rule', 'ایجاد قانون')}</span>
          </button>
        )}
      </div>
    </div>
  );
};
