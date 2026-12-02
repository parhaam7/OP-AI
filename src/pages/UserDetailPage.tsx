import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  buildAuditCsv,
  buildTimeSeriesBuckets,
  computeDistribution,
  computeTotals,
  defaultGranularityForPeriod,
  getEffectiveRpm,
  getKeyModels,
  getKeyRuleIds,
  getKeyState,
  getMemberCloudSpend,
  getMemberLocalRequests,
  getMemberLocalTokens,
  getPeriodBounds,
  getRoleModels,
  getUserAuditEvents,
  getUserRankInRole,
  roleHasCloudModels,
  roleHasLocalModels,
} from '../domain/logic.ts';
import { DAY, HOUR } from '../domain/seed.ts';
import {
  ACCOUNT_ROLE_LABELS,
  formatCompact,
  formatDate,
  formatNum,
  formatRelativeTime,
  formatUsd,
  PERIOD_OPTIONS,
} from '../domain/i18n.ts';
import type { AccountRole, ChartMetric, PeriodPreset } from '../domain/types.ts';
import {
  Drawer,
  EmptyState,
  ModelChips,
  PageHeader,
  SegmentedControl,
  Switch,
  UsageBar,
} from '../components/ui/Primitives.tsx';
import { DistributionChart, TimeSeriesChart } from '../components/ui/Charts.tsx';
import { UserPresenceStatus } from '../components/ui/UserPresenceStatus.tsx';
import { RoleScheduleBadge } from '../components/ui/RoleScheduleBadge.tsx';
import { TablePagination, usePagination } from '../components/ui/Pagination.tsx';

type DetailTab = 'access' | 'activity' | 'roles' | 'keys' | 'security';

export const UserDetailPage: React.FC<{ userId: string }> = ({ userId }) => {
  const {
    db,
    updateDb,
    currentUser,
    navigate,
    addAudit,
    showToast,
    downloadFile,
    lang,
    latinDigits,
    tr,
    loc,
  } = useApp();

  const user = db.users.find((u) => u.id === userId);
  const [tab, setTab] = useState<DetailTab>('access');

  // Activity chart state (supports 1m, 5m, 15m, 1h, 24h, 7d, 30d, custom + multiple chart types)
  const [period, setPeriod] = useState<PeriodPreset>('1h');
  const [customSince, setCustomSince] = useState('');
  const [customUntil, setCustomUntil] = useState('');
  const [chartType, setChartType] = useState<'area' | 'bar' | 'donut'>('area');
  const [metric, setMetric] = useState<ChartMetric>('requests');

  // Profile / Security edit state
  const [notesDraft, setNotesDraft] = useState(user?.notes || '');
  const [handleDraft, setHandleDraft] = useState(user?.handle || '');
  const [rpmDraft, setRpmDraft] = useState(String(user?.rpm || 0));
  const [concurrencyDraft, setConcurrencyDraft] = useState(String(user?.concurrency || 0));
  const [showAdvancedFinance, setShowAdvancedFinance] = useState(false);
  const [balanceDelta, setBalanceDelta] = useState('');
  const [balanceNote, setBalanceNote] = useState('');
  const [assignRoleId, setAssignRoleId] = useState(db.roles[0]?.id || '');

  // Group Management drawer (moved out of Settings into User Details)
  const [groupDrawerOpen, setGroupDrawerOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');

  const now = Date.now();

  const userUsageAll = useMemo(
    () => (user ? db.usage.filter((r) => r.user === user.id) : []),
    [db.usage, user]
  );

  const [start, end] = useMemo(
    () =>
      getPeriodBounds(
        period,
        period === 'custom' && customSince && customUntil
          ? { since: customSince, until: customUntil }
          : undefined,
        now
      ),
    [period, customSince, customUntil, now]
  );

  const scopedUsage = useMemo(
    () => userUsageAll.filter((r) => r.time >= start && r.time <= end),
    [userUsageAll, start, end]
  );

  const overallTotals = useMemo(() => computeTotals(userUsageAll), [userUsageAll]);
  const periodTotals = useMemo(() => computeTotals(scopedUsage), [scopedUsage]);
  const granularity = defaultGranularityForPeriod(period);
  const buckets = useMemo(
    () => buildTimeSeriesBuckets(scopedUsage, start, end, granularity),
    [scopedUsage, start, end, granularity]
  );
  const modelDistribution = useMemo(
    () => computeDistribution(db, scopedUsage, 'model', metric, lang),
    [db, scopedUsage, metric, lang]
  );

  const userAuditEvents = useMemo(
    () => (user ? getUserAuditEvents(db, user) : []),
    [db, user]
  );

  const membershipsList = useMemo(
    () => (user ? db.memberships.filter((m) => m.user === user.id) : []),
    [db.memberships, user]
  );
  const userKeysList = useMemo(
    () => (user ? db.keys.filter((k) => k.user === user.id) : []),
    [db.keys, user]
  );

  const membershipsPager = usePagination(membershipsList);
  const userKeysPager = usePagination(userKeysList);
  const userAuditPager = usePagination(userAuditEvents);

  if (!user) {
    return (
      <EmptyState
        title={tr('User not found', 'کاربر یافت نشد')}
        action={
          <button
            type="button"
            onClick={() => navigate('users')}
            className="rounded-xl bg-[var(--m3-primary)] px-4 py-2 text-xs font-semibold text-white"
          >
            {tr('Back to Users', 'بازگشت به کاربران')}
          </button>
        }
      />
    );
  }

  const memberships = membershipsList;
  const userKeys = userKeysList;

  // Diagnostic check: "Why isn't this user's access working?"
  const diagnostics: string[] = [];
  if (!user.active) {
    diagnostics.push(
      tr('Account access is currently revoked via the master toggle.', 'دسترسی این حساب توسط کلید اصلی مسدود شده است.')
    );
  }
  for (const mem of memberships) {
    const role = db.roles.find((r) => r.id === mem.roleId);
    if (!role) continue;
    if (!role.active) {
      diagnostics.push(tr(`Rule "${loc(role.name)}" is paused.`, `قانون «${loc(role.name)}» متوقف شده است.`));
    } else if (mem.expires <= now) {
      diagnostics.push(
        tr(`Membership in "${loc(role.name)}" has expired.`, `عضویت در قانون «${loc(role.name)}» منقضی شده است.`)
      );
    } else if (role.daily && getMemberCloudSpend(db, user.id, role.id, DAY, now) >= role.daily) {
      diagnostics.push(
        tr(
          `Reached daily cloud spend cap ($${role.daily}) in "${loc(role.name)}".`,
          `به سقف مصرف روزانه (${formatUsd(role.daily, lang, latinDigits)}) در قانون «${loc(role.name)}» رسیده است.`
        )
      );
    }
  }

  const updateUserField = (patch: Partial<typeof user>, auditAction: string, summary: [string, string]) => {
    updateDb((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === user.id ? { ...u, ...patch } : u)),
    }));
    addAudit(auditAction, summary, { targetUserId: user.id });
  };

  const handleToggleAccess = (next: boolean) => {
    if (user.id === currentUser?.id && !next) {
      showToast(tr('Cannot revoke your own account.', 'امکان لغو دسترسی حساب خودتان وجود ندارد.'), {
        problem: true,
      });
      return;
    }
    const prevVal = user.active;
    updateUserField(
      { active: next, online: next ? user.online : false },
      next ? 'user.enable' : 'user.revoke',
      [
        `${next ? 'Re-enabled' : 'Revoked'} workspace access for ${user.email}`,
        `${next ? 'فعال‌سازی مجدد' : 'لغو کامل'} دسترسی ${user.email}`,
      ]
    );
    showToast(
      next ? tr('User access re-enabled', 'دسترسی کاربر فعال شد') : tr('User access revoked', 'دسترسی کاربر لغو شد'),
      {
        undo: () =>
          updateDb((prev) => ({
            ...prev,
            users: prev.users.map((u) => (u.id === user.id ? { ...u, active: prevVal } : u)),
          })),
      }
    );
  };

  const handleExportAudit = (format: 'csv' | 'json') => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'csv') {
      downloadFile(
        `audit-${user.handle}-${stamp}.csv`,
        buildAuditCsv(userAuditEvents, lang),
        'text/csv;charset=utf-8'
      );
    } else {
      downloadFile(
        `audit-${user.handle}-${stamp}.json`,
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            user: { id: user.id, email: user.email, name: loc(user.name) },
            eventCount: userAuditEvents.length,
            events: userAuditEvents,
          },
          null,
          2
        ),
        'application/json'
      );
    }
    addAudit('audit.export_user', [
      `Exported ${format.toUpperCase()} audit log for ${user.email}`,
      `خروجی ${format.toUpperCase()} گزارش ممیزی برای ${user.email}`,
    ], { targetUserId: user.id });
    showToast(tr(`Exported ${format.toUpperCase()} audit log`, `فایل ${format.toUpperCase()} ممیزی دریافت شد`));
  };

  const handleAssignRole = () => {
    const role = db.roles.find((r) => r.id === assignRoleId);
    if (!role) return;
    if (memberships.some((m) => m.roleId === role.id)) {
      showToast(tr('User is already in this rule.', 'کاربر هم‌اکنون عضو این قانون است.'), { problem: true });
      return;
    }
    updateDb((prev) => ({
      ...prev,
      memberships: [
        ...prev.memberships,
        {
          id: `mem-${user.id}-${role.id}-${Date.now()}`,
          user: user.id,
          roleId: role.id,
          expires: Date.now() + (role.validity || 30) * DAY,
          rpm: null,
          created: Date.now(),
          via: 'direct',
        },
      ],
    }));
    addAudit('rule.assign', [
      `Assigned ${user.email} to ${loc(role.name)}`,
      `اختصاص ${user.email} به قانون ${loc(role.name)}`,
    ], { targetUserId: user.id });
    showToast(tr('Rule assigned', 'قانون اختصاص یافت'));
  };

  const handleRenewMembership = (memId: string, days = 30) => {
    updateDb((prev) => ({
      ...prev,
      memberships: prev.memberships.map((m) =>
        m.id === memId ? { ...m, expires: Math.max(now, m.expires) + days * DAY } : m
      ),
    }));
    addAudit('rule.renew', [`Extended membership +${days}d for ${user.email}`, `تمدید ${days} روزه عضویت ${user.email}`], {
      targetUserId: user.id,
    });
    showToast(tr(`Extended by ${days} days`, `${days} روز تمدید شد`));
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateUserField(
      {
        handle: handleDraft.trim() || user.handle,
        notes: notesDraft,
        rpm: Math.max(0, Number(rpmDraft) || 0),
        concurrency: Math.max(0, Number(concurrencyDraft) || 0),
      },
      'user.update',
      [`Updated profile settings for ${user.email}`, `ویرایش تنظیمات پروفایل ${user.email}`]
    );
    showToast(tr('User details saved', 'اطلاعات کاربر ذخیره شد'));
  };

  const handleAdjustBalance = () => {
    const delta = Number(balanceDelta);
    if (!delta || Number.isNaN(delta)) return;
    updateDb((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === user.id
          ? {
              ...u,
              balance: +(u.balance + delta).toFixed(2),
              ledger: [
                { time: Date.now(), amount: delta, note: balanceNote.trim() || 'Manual adjustment' },
                ...u.ledger,
              ],
            }
          : u
      ),
    }));
    addAudit('user.balance', [
      `Adjusted balance by ${delta > 0 ? '+' : ''}$${delta} for ${user.email}`,
      `تغییر اعتبار ${user.email} به میزان ${delta} دلار`,
    ], { targetUserId: user.id });
    setBalanceDelta('');
    setBalanceNote('');
    showToast(tr('Balance updated', 'اعتبار به‌روزرسانی شد'));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        backLabel={tr('Back to Users', 'بازگشت به کاربران')}
        onBack={() => navigate('users')}
        title={loc(user.name)}
        subtitle={`${user.email} · ${tr('Last activity', 'آخرین فعالیت')}: ${formatRelativeTime(
          user.lastActivity,
          lang,
          latinDigits,
          now
        )}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExportAudit('csv')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 text-xs font-medium text-[var(--m3-text)] hover:border-[var(--m3-primary)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{tr('Export Audit CSV', 'خروجی CSV ممیزی')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportAudit('json')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 text-xs font-medium text-[var(--m3-text)] hover:border-[var(--m3-primary)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>JSON</span>
            </button>
          </div>
        }
      />

      {/* Quick Control Strip: Online Status, Group, User Role, Master Access Toggle */}
      <section className="grid gap-3 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col justify-center">
          <span className="mb-1 text-[11px] font-medium text-[var(--m3-text-muted)]">
            {tr('Live Presence & Activity', 'وضعیت لحظه‌ای و آخرین فعالیت')}
          </span>
          <UserPresenceStatus
            online={user.online}
            active={user.active}
            lastActivity={user.lastActivity}
            variant="stacked"
            showExact
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label className="block text-[11px] font-medium text-[var(--m3-text-muted)]">
              {tr('Assigned Group', 'گروه کاربری')}
            </label>
            <button
              type="button"
              data-testid="manage-groups-btn"
              onClick={() => setGroupDrawerOpen(true)}
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--m3-primary)] hover:underline"
            >
              <Plus className="h-3 w-3" />
              <span>{tr('New / Manage', 'جدید / مدیریت')}</span>
            </button>
          </div>
          <select
            aria-label={tr('Assigned Group', 'گروه کاربری')}
            value={user.groupId}
            onChange={(e) => {
              const g = db.groups.find((x) => x.id === e.target.value);
              updateUserField({ groupId: e.target.value }, 'user.group_change', [
                `Moved ${user.email} to group ${loc(g?.name)}`,
                `انتقال ${user.email} به گروه ${loc(g?.name)}`,
              ]);
              showToast(tr('Group updated', 'گروه کاربر تغییر یافت'));
            }}
            className="mt-1 w-full rounded-lg border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 text-xs font-medium outline-none focus:border-[var(--m3-primary)]"
          >
            {db.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {loc(g.name)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[var(--m3-text-muted)]">
            {tr('User Role', 'نقش کاربری')}
          </label>
          <select
            value={user.role}
            disabled={user.id === currentUser?.id}
            onChange={(e) => {
              const nextRole = e.target.value as AccountRole;
              updateUserField({ role: nextRole }, 'user.role_change', [
                `Changed user role of ${user.email} to ${nextRole}`,
                `تغییر نقش کاربری ${user.email} به ${loc(ACCOUNT_ROLE_LABELS[nextRole])}`,
              ]);
              showToast(tr('User role updated', 'نقش کاربری تغییر کرد'));
            }}
            className="mt-1 w-full rounded-lg border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 text-xs font-medium outline-none focus:border-[var(--m3-primary)] disabled:opacity-50"
          >
            <option value="admin">{loc(ACCOUNT_ROLE_LABELS.admin)}</option>
            <option value="manager">{loc(ACCOUNT_ROLE_LABELS.manager)}</option>
            <option value="user">{loc(ACCOUNT_ROLE_LABELS.user)}</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--m3-surface-low)] px-3 py-2">
          <div>
            <div className="text-[11px] font-medium text-[var(--m3-text-muted)]">
              {tr('Master Access', 'دسترسی کل')}
            </div>
            <div
              className={`text-xs font-semibold ${
                user.active ? 'text-[var(--m3-success)]' : 'text-[var(--m3-error)]'
              }`}
            >
              {user.active ? tr('Enabled', 'مجاز') : tr('Revoked', 'مسدود')}
            </div>
          </div>
          <Switch
            size="sm"
            checked={user.active}
            disabled={user.id === currentUser?.id}
            ariaLabel={tr('Revoke or enable access', 'لغو یا فعال‌سازی دسترسی')}
            onChange={handleToggleAccess}
          />
        </div>
      </section>

      {/* Navigation Tabs */}
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { id: 'access', label: tr('Effective Access', 'دسترسی مؤثر') },
          { id: 'activity', label: tr('Activity & Usage Charts', 'فعالیت و نمودار مصرف') },
          { id: 'roles', label: tr(`AI Rules (${memberships.length})`, `قوانین AI (${formatNum(memberships.length, lang, latinDigits)})`) },
          { id: 'keys', label: tr(`API Keys (${userKeys.length})`, `کلیدهای API (${formatNum(userKeys.length, lang, latinDigits)})`) },
          { id: 'security', label: tr('Account, Security & Audit', 'حساب، امنیت و ممیزی') },
        ]}
      />

      {/* TAB 1: EFFECTIVE ACCESS */}
      {tab === 'access' && (
        <div className="space-y-4">
          {diagnostics.length > 0 ? (
            <div className="rounded-2xl border border-[var(--m3-warning)]/40 bg-[var(--m3-warning-bg)] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-warning)]">
                <AlertTriangle className="h-4 w-4" />
                <span>{tr('Access Diagnostic Notice', 'تشخیص محدودیت دسترسی')}</span>
              </div>
              <ul className="mt-2 list-disc space-y-1 ps-5 text-xs text-[var(--m3-text)]">
                {diagnostics.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4 text-xs text-[var(--m3-success)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="font-medium">
                {tr(
                  'All active rules and gateway limits for this user are healthy.',
                  'تمامی قوانین فعال و محدودیت‌های درگاه برای این کاربر سالم هستند.'
                )}
              </span>
            </div>
          )}

          {memberships.length === 0 ? (
            <EmptyState
              title={tr('No AI Rules assigned', 'هیچ قانون AI اختصاص نیافته است')}
              description={tr(
                'Assign an AI Rule so this user can create keys and run models.',
                'یک قانون AI اختصاص دهید تا این کاربر بتواند کلید بسازد و از مدل‌ها استفاده کند.'
              )}
              action={
                <button
                  type="button"
                  onClick={() => setTab('roles')}
                  className="rounded-xl bg-[var(--m3-primary)] px-4 py-2 text-xs font-semibold text-white"
                >
                  {tr('Assign a Rule', 'اختصاص قانون')}
                </button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {memberships.map((mem) => {
                const role = db.roles.find((r) => r.id === mem.roleId);
                if (!role) return null;
                const models = getRoleModels(db, role);
                const hasCloud = roleHasCloudModels(db, role);
                const hasLocal = roleHasLocalModels(db, role);
                const spent = getMemberCloudSpend(db, user.id, role.id, DAY, now);
                const localTokensDay = getMemberLocalTokens(db, user.id, role.id, DAY, now);
                const localTokensHour = getMemberLocalTokens(db, user.id, role.id, HOUR, now);
                const localReqs = getMemberLocalRequests(db, user.id, role.id, DAY, now);
                const effRpm = getEffectiveRpm(user, role, mem);
                const priorityRank = getUserRankInRole(role, user.id) ?? 0;
                return (
                  <div
                    key={mem.id}
                    className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => navigate('role-detail', role.id)}
                            className="text-sm font-semibold text-[var(--m3-text)] hover:text-[var(--m3-primary)]"
                          >
                            {loc(role.name)}
                          </button>
                          {priorityRank > 0 && (
                            <span className="rounded-md bg-[var(--m3-primary-container)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--m3-on-primary-container)]">
                              {tr(
                                `Priority Rank #${priorityRank}`,
                                `رتبه اولویت #${formatNum(priorityRank, lang, latinDigits)}`
                              )}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--m3-text-muted)]">
                          <span>
                            {tr('Effective RPM', 'سقف مؤثر RPM')}:{' '}
                            <span className="font-mono">{formatNum(effRpm, lang, latinDigits)}</span>
                          </span>
                          <span>·</span>
                          <RoleScheduleBadge schedule={role.schedule} roleActive={role.active} variant="compact" />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRenewMembership(mem.id, 30)}
                        className="rounded-lg border border-[var(--m3-outline)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--m3-primary)]"
                      >
                        +30d
                      </button>
                    </div>

                    <ModelChips models={models} max={5} />

                    <div className="space-y-3">
                      {hasCloud && (
                        <UsageBar
                          label={tr('Cloud spend today', 'مصرف ابری امروز')}
                          used={spent}
                          cap={role.daily}
                          unit="usd"
                        />
                      )}
                      {hasLocal && role.localLimits?.tokensPerDay ? (
                        <>
                          <UsageBar
                            label={tr('Local compute today', 'سهمیه محلی امروز')}
                            used={localTokensDay}
                            cap={role.localLimits.tokensPerDay}
                            unit="tokens"
                            windowType="daily"
                          />
                          {role.localLimits.tokensPerHour && (
                            <UsageBar
                              label={tr('Local compute this hour', 'سهمیه محلی این ساعت')}
                              used={localTokensHour}
                              cap={role.localLimits.tokensPerHour}
                              unit="tokens"
                              windowType="hourly"
                              compact
                            />
                          )}
                        </>
                      ) : hasLocal ? (
                        <UsageBar
                          label={tr('Local requests today', 'درخواست محلی امروز')}
                          used={localReqs}
                          cap={role.localDailyRequests}
                          unit="requests"
                        />
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ACTIVITY & USAGE CHARTS (1m, 5m, 15m, 1h, 24h, 7d, 30d, custom + Area/Bar/Donut) */}
      {tab === 'activity' && (
        <div className="space-y-5">
          {/* Overall Lifetime vs Selected Window KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
              <div className="text-xs text-[var(--m3-text-secondary)]">
                {tr('Overall Requests (All-Time)', 'کل درخواست‌ها (کلی)')}
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold tabular-nums">
                {formatNum(overallTotals.count, lang, latinDigits)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--m3-text-muted)]">
                {tr('In selected window', 'در بازه انتخابی')}:{' '}
                <strong>{formatNum(periodTotals.count, lang, latinDigits)}</strong>
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
              <div className="text-xs text-[var(--m3-text-secondary)]">
                {tr('Overall Tokens', 'کل توکن‌ها')}
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold tabular-nums">
                {formatCompact(overallTotals.tokens, lang, latinDigits)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--m3-text-muted)]">
                {tr('In selected window', 'در بازه انتخابی')}:{' '}
                <strong>{formatCompact(periodTotals.tokens, lang, latinDigits)}</strong>
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
              <div className="text-xs text-[var(--m3-text-secondary)]">
                {tr('Overall Cloud Spend', 'کل هزینه ابری')}
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold tabular-nums ltr-isolate">
                {formatUsd(overallTotals.cost, lang, latinDigits)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--m3-text-muted)]">
                {tr('In selected window', 'در بازه انتخابی')}:{' '}
                <strong className="ltr-isolate">{formatUsd(periodTotals.cost, lang, latinDigits)}</strong>
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
              <div className="text-xs text-[var(--m3-text-secondary)]">
                {tr('Avg Latency (Window)', 'میانگین زمان پاسخ')}
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold tabular-nums ltr-isolate">
                {formatNum(periodTotals.latency, lang, latinDigits)} ms
              </div>
              <div className="mt-1 text-[11px] text-[var(--m3-text-muted)]">
                {formatNum(periodTotals.errors, lang, latinDigits)} {tr('errors in window', 'خطا در بازه')}
              </div>
            </div>
          </div>

          {/* Timeframe & Chart Switcher Card */}
          <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as PeriodPreset)}
                  aria-label={tr('Select timeframe', 'انتخاب بازه زمانی')}
                  className="rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-1.5 text-xs font-medium outline-none focus:border-[var(--m3-primary)]"
                >
                  {PERIOD_OPTIONS.map(([id, label]) => (
                    <option key={id} value={id}>
                      {loc(label)}
                    </option>
                  ))}
                </select>
                {period === 'custom' && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={customSince}
                      onChange={(e) => setCustomSince(e.target.value)}
                      className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2 py-1 text-xs"
                    />
                    <span className="text-xs text-[var(--m3-text-muted)]">→</span>
                    <input
                      type="date"
                      value={customUntil}
                      onChange={(e) => setCustomUntil(e.target.value)}
                      className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2 py-1 text-xs"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl
                  size="sm"
                  value={metric}
                  onChange={setMetric}
                  options={[
                    { id: 'requests', label: tr('Requests', 'درخواست') },
                    { id: 'tokens', label: tr('Tokens', 'توکن') },
                    { id: 'cost', label: tr('USD', 'دلار') },
                    { id: 'latency', label: tr('Latency', 'تأخیر') },
                  ]}
                />
                <SegmentedControl
                  size="sm"
                  value={chartType}
                  onChange={setChartType}
                  options={[
                    { id: 'area', label: tr('Line / Area', 'خطی') },
                    { id: 'bar', label: tr('Bar', 'ستونی') },
                    { id: 'donut', label: tr('Model Donut', 'دایره‌ای مدل') },
                  ]}
                />
              </div>
            </div>

            {chartType === 'donut' ? (
              <div className="mx-auto max-w-md py-2">
                <DistributionChart items={modelDistribution} metric={metric} mode="donut" />
              </div>
            ) : (
              <TimeSeriesChart
                buckets={buckets}
                metric={metric}
                chartType={chartType}
                granularity={granularity}
                height={260}
              />
            )}
          </div>
        </div>
      )}

      {/* TAB 3: AI ROLES & GROUP */}
      {tab === 'roles' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
            <select
              value={assignRoleId}
              onChange={(e) => setAssignRoleId(e.target.value)}
              className="min-w-[200px] flex-1 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs outline-none focus:border-[var(--m3-primary)]"
            >
              {db.roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {loc(r.name)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAssignRole}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--m3-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--m3-primary-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{tr('Assign Rule', 'اختصاص قانون')}</span>
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)]">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[11px] text-[var(--m3-text-secondary)]">
                  <th className="px-4 py-3 text-start">{tr('Rule', 'قانون')}</th>
                  <th className="px-3 py-3 text-start">{tr('Source', 'منبع اختصاص')}</th>
                  <th className="px-3 py-3 text-start">{tr('RPM Override', 'سقف RPM')}</th>
                  <th className="px-3 py-3 text-start">{tr('Expires', 'تاریخ انقضا')}</th>
                  <th className="px-4 py-3 text-end">{tr('Actions', 'اقدامات')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                {membershipsPager.items.map((mem) => {
                  const role = db.roles.find((r) => r.id === mem.roleId);
                  if (!role) return null;
                  return (
                    <tr key={mem.id}>
                      <td className="px-4 py-3 font-semibold">{loc(role.name)}</td>
                      <td className="px-3 py-3 text-[var(--m3-text-secondary)]">
                        {mem.via === 'group'
                          ? tr('Via Group', 'از طریق گروه')
                          : mem.via === 'rule'
                          ? tr('Via Rule', 'از طریق قاعده')
                          : tr('Direct', 'مستقیم')}
                      </td>
                      <td className="px-3 py-3 font-mono">
                        {mem.rpm ? `${mem.rpm} RPM` : tr('Rule default', 'پیش‌فرض قانون')}
                      </td>
                      <td className="px-3 py-3">
                        {formatDate(mem.expires, lang, latinDigits, db.settings.timezone)}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleRenewMembership(mem.id, 30)}
                            className="rounded-lg border border-[var(--m3-outline)] px-2.5 py-1 text-[11px] hover:border-[var(--m3-primary)]"
                          >
                            {tr('Renew +30d', 'تمدید ۳۰ روزه')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateDb((prev) => ({
                                ...prev,
                                memberships: prev.memberships.filter((m) => m.id !== mem.id),
                              }));
                              addAudit('rule.unassign', [
                                `Removed ${user.email} from ${loc(role.name)}`,
                                `حذف ${user.email} از قانون ${loc(role.name)}`,
                              ], { targetUserId: user.id });
                              showToast(tr('Rule removed', 'قانون حذف شد'));
                            }}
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
            <TablePagination
              page={membershipsPager.page}
              totalPages={membershipsPager.totalPages}
              totalItems={membershipsPager.totalItems}
              startIndex={membershipsPager.startIndex}
              endIndex={membershipsPager.endIndex}
              onPageChange={membershipsPager.setPage}
            />
          </div>
        </div>
      )}

      {/* TAB 4: PERSONAL API KEYS (Masked, Admin can Revoke but NEVER reveal full secret) */}
      {tab === 'keys' && (
        <div className="overflow-hidden rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)]">
          {userKeys.length === 0 ? (
            <EmptyState
              title={tr('No personal API keys', 'کلید شخصی API ثبت نشده')}
              description={tr(
                'Users create their own personal API keys from their My Keys page.',
                'کاربران کلیدهای شخصی خود را از صفحه «کلیدهای من» می‌سازند.'
              )}
            />
          ) : (
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[11px] text-[var(--m3-text-secondary)]">
                  <th className="px-4 py-3 text-start">{tr('Key Name', 'نام کلید')}</th>
                  <th className="px-3 py-3 text-start">{tr('Secret (Masked)', 'مقدار کلید')}</th>
                  <th className="px-3 py-3 text-start">{tr('Rule', 'قانون')}</th>
                  <th className="px-3 py-3 text-start">{tr('Models', 'مدل‌ها')}</th>
                  <th className="px-3 py-3 text-start">{tr('Status', 'وضعیت')}</th>
                  <th className="px-4 py-3 text-end">{tr('Action', 'اقدام')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                {userKeysPager.items.map((k) => {
                  const ruleNames = getKeyRuleIds(k)
                    .map((rid) => loc(db.roles.find((r) => r.id === rid)?.name))
                    .filter(Boolean);
                  const state = getKeyState(db, k, now);
                  const tail = k.secret.slice(-4);
                  return (
                    <tr key={k.id}>
                      <td className="px-4 py-3 font-semibold">{k.name}</td>
                      <td className="px-3 py-3 font-mono text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                        sk-•••• {tail}
                      </td>
                      <td className="px-3 py-3">{ruleNames.join(' · ') || '–'}</td>
                      <td className="px-3 py-3">{formatNum(getKeyModels(db, k).length, lang, latinDigits)}</td>
                      <td className="px-3 py-3">
                        <span
                          className={
                            state === 'active'
                              ? 'font-medium text-[var(--m3-success)]'
                              : state === 'revoked'
                              ? 'font-medium text-[var(--m3-text-muted)]'
                              : 'text-[var(--m3-warning)]'
                          }
                        >
                          {state === 'active'
                            ? tr('Active', 'فعال')
                            : state === 'revoked'
                            ? tr('Disabled', 'غیرفعال')
                            : state === 'expired'
                            ? tr('Expired', 'منقضی')
                            : tr('Paused', 'متوقف')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-2">
                          <Switch
                            size="sm"
                            checked={k.active}
                            ariaLabel={tr(
                              `Toggle API key "${k.name}"`,
                              `تغییر وضعیت کلید «${k.name}»`
                            )}
                            onChange={(next) => {
                              const prevVal = k.active;
                              updateDb((prev) => ({
                                ...prev,
                                keys: prev.keys.map((x) =>
                                  x.id === k.id ? { ...x, active: next } : x
                                ),
                              }));
                              addAudit(
                                next ? 'key.enable' : 'key.disable',
                                [
                                  `Admin ${next ? 'activated' : 'disabled'} key "${k.name}" belonging to ${user.email}`,
                                  `${next ? 'فعال‌سازی' : 'غیرفعال‌سازی'} کلید «${k.name}» متعلق به ${user.email}`,
                                ],
                                { targetUserId: user.id }
                              );
                              showToast(
                                next
                                  ? tr('API key activated', 'کلید API فعال شد')
                                  : tr('API key disabled', 'کلید API غیرفعال شد'),
                                {
                                  undo: () =>
                                    updateDb((prev) => ({
                                      ...prev,
                                      keys: prev.keys.map((x) =>
                                        x.id === k.id ? { ...x, active: prevVal } : x
                                      ),
                                    })),
                                }
                              );
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <TablePagination
            page={userKeysPager.page}
            totalPages={userKeysPager.totalPages}
            totalItems={userKeysPager.totalItems}
            startIndex={userKeysPager.startIndex}
            endIndex={userKeysPager.endIndex}
            onPageChange={userKeysPager.setPage}
          />
        </div>
      )}

      {/* TAB 5: ACCOUNT, SECURITY & INDIVIDUAL AUDIT LOG */}
      {tab === 'security' && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <form
              onSubmit={handleSaveProfile}
              className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-5 space-y-4"
            >
              <h2 className="text-sm font-semibold">{tr('Profile & Rate Guardrails', 'پروفایل و محدودیت‌ها')}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Username', 'نام کاربری')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={handleDraft}
                    onChange={(e) => setHandleDraft(e.target.value)}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Joined', 'تاریخ عضویت')}
                  </label>
                  <div className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs text-[var(--m3-text-secondary)]">
                    {formatDate(user.created, lang, latinDigits, db.settings.timezone)}
                  </div>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('User Max RPM (0 = default)', 'سقف RPM کاربر (۰ = پیش‌فرض)')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    dir="ltr"
                    value={rpmDraft}
                    onChange={(e) => setRpmDraft(e.target.value)}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Max Concurrency (0 = default)', 'هم‌زمانی مجاز (۰ = پیش‌فرض)')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    dir="ltr"
                    value={concurrencyDraft}
                    onChange={(e) => setConcurrencyDraft(e.target.value)}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              {/* Custom Attributes */}
              {db.attributes.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {db.attributes.map((attr) => (
                    <div key={attr.id}>
                      <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                        {attr.label}
                      </label>
                      <input
                        type="text"
                        value={user.attributes[attr.id] || ''}
                        onChange={(e) =>
                          updateDb((prev) => ({
                            ...prev,
                            users: prev.users.map((u) =>
                              u.id === user.id
                                ? { ...u, attributes: { ...u.attributes, [attr.id]: e.target.value } }
                                : u
                            ),
                          }))
                        }
                        className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                  {tr('Admin Notes', 'یادداشت مدیر')}
                </label>
                <textarea
                  rows={2}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                className="rounded-xl bg-[var(--m3-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--m3-primary-hover)]"
              >
                {tr('Save profile', 'ذخیره تغییرات')}
              </button>
            </form>

            {/* Security & Authentication Card */}
            <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-5 space-y-4">
              <h2 className="text-sm font-semibold">{tr('Security & Authentication', 'امنیت و احراز هویت')}</h2>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between rounded-xl border border-[var(--m3-outline-subtle)] p-3">
                  <div className="flex items-center gap-2.5">
                    <Building2 className="h-4 w-4 text-[var(--m3-primary)]" />
                    <div>
                      <div className="text-xs font-semibold">
                        {tr('Organizational SSO (Enterprise Auth)', 'ورود سازمانی (SSO)')}
                      </div>
                      <div className="text-[11px] text-[var(--m3-text-muted)]">
                        {user.oidcLinked
                          ? tr('Linked to organization identity provider', 'متصل به سرویس احراز هویت سازمانی')
                          : tr('Not yet linked to organizational SSO', 'هنوز به ورود سازمانی متصل نشده')}
                      </div>
                    </div>
                  </div>
                  <Switch
                    checked={Boolean(user.oidcLinked)}
                    onChange={(next) => {
                      updateUserField({ oidcLinked: next }, 'user.sso', [
                        `${next ? 'Linked' : 'Unlinked'} Organizational SSO for ${user.email}`,
                        `${next ? 'اتصال' : 'قطع اتصال'} ورود سازمانی برای ${user.email}`,
                      ]);
                      showToast(
                        next
                          ? tr('Organizational SSO linked', 'ورود سازمانی متصل شد')
                          : tr('Organizational SSO unlinked', 'اتصال ورود سازمانی قطع شد')
                      );
                    }}
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[var(--m3-outline-subtle)] p-3">
                  <div>
                    <div className="text-xs font-semibold">{tr('Temporary Password Reset', 'بازنشانی رمز موقت')}</div>
                    <div className="text-[11px] text-[var(--m3-text-muted)]">
                      {tr('Force password change on next sign-in', 'الزام تغییر رمز در ورود بعدی')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const temp = `Reset-${Math.random().toString(36).slice(2, 8)}!`;
                      updateUserField(
                        { password: temp, mustChangePassword: true },
                        'user.reset_password',
                        [`Issued temporary password for ${user.email}`, `صدور رمز موقت برای ${user.email}`]
                      );
                      showToast(
                        tr(`Temporary password set: ${temp}`, `رمز موقت تنظیم شد: ${temp}`)
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--m3-outline)] px-3 py-1.5 text-xs font-medium hover:border-[var(--m3-primary)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{tr('Reset', 'بازنشانی')}</span>
                  </button>
                </div>
              </div>

              {/* Collapsible sub2api Balance Ledger & Platform Quotas */}
              <div className="border-t border-[var(--m3-outline-subtle)] pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdvancedFinance((v) => !v)}
                  className="flex w-full items-center justify-between text-xs font-semibold text-[var(--m3-text-secondary)] hover:text-[var(--m3-text)]"
                >
                  <span>
                    {tr(
                      `Advanced: Balance (${formatUsd(user.balance, lang, latinDigits)}) & Platform Quotas`,
                      `پیشرفته: اعتبار (${formatUsd(user.balance, lang, latinDigits)}) و سهمیه پلتفرم`
                    )}
                  </span>
                  {showAdvancedFinance ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
                {showAdvancedFinance && (
                  <div className="mt-3 space-y-3 rounded-xl bg-[var(--m3-surface-low)] p-3.5">
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="number"
                        step="0.5"
                        dir="ltr"
                        value={balanceDelta}
                        onChange={(e) => setBalanceDelta(e.target.value)}
                        placeholder="+25.00"
                        className="w-28 rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-2.5 py-1.5 font-mono text-xs"
                      />
                      <input
                        type="text"
                        value={balanceNote}
                        onChange={(e) => setBalanceNote(e.target.value)}
                        placeholder={tr('Ledger note', 'توضیح تراکنش')}
                        className="flex-1 rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleAdjustBalance}
                        className="rounded-lg bg-[var(--m3-primary)] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        {tr('Apply', 'اعمال')}
                      </button>
                    </div>
                    {user.ledger.length > 0 && (
                      <div className="space-y-1 text-[11px]">
                        {user.ledger.slice(0, 4).map((entry, idx) => (
                          <div key={idx} className="flex justify-between text-[var(--m3-text-secondary)]">
                            <span>{entry.note}</span>
                            <span className="font-mono ltr-isolate">
                              {entry.amount >= 0 ? '+' : ''}
                              {formatUsd(entry.amount, lang, latinDigits)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Individual User Audit Log */}
          <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">
                  {tr('Individual User Audit Log', 'گزارش ممیزی اختصاصی کاربر')}
                </h2>
                <p className="text-xs text-[var(--m3-text-muted)]">
                  {formatNum(userAuditEvents.length, lang, latinDigits)}{' '}
                  {tr('events recorded for this account', 'رویداد ثبت‌شده برای این حساب')}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleExportAudit('csv')}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--m3-outline)] px-3 py-1.5 text-xs font-medium hover:border-[var(--m3-primary)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportAudit('json')}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--m3-outline)] px-3 py-1.5 text-xs font-medium hover:border-[var(--m3-primary)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>JSON</span>
                </button>
              </div>
            </div>

            {userAuditEvents.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--m3-text-muted)]">
                {tr('No audit events found for this user.', 'رویداد ممیزی برای این کاربر ثبت نشده است.')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="border-b border-[var(--m3-outline-subtle)] text-[11px] text-[var(--m3-text-muted)]">
                      <th className="py-2 text-start">{tr('Time', 'زمان')}</th>
                      <th className="py-2 text-start">{tr('Action', 'عملیات')}</th>
                      <th className="py-2 text-start">{tr('Summary', 'خلاصه')}</th>
                      <th className="py-2 text-start">{tr('IP', 'آی‌پی')}</th>
                      <th className="py-2 text-end">{tr('Result', 'نتیجه')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                    {userAuditPager.items.map((evt) => (
                      <tr key={evt.id}>
                        <td className="py-2.5 whitespace-nowrap text-[var(--m3-text-secondary)]">
                          {formatRelativeTime(evt.time, lang, latinDigits, now)}
                        </td>
                        <td className="py-2.5 font-mono text-[11px] ltr-isolate">{evt.action}</td>
                        <td className="py-2.5">{loc(evt.summary)}</td>
                        <td className="py-2.5 font-mono text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                          {evt.ip}
                        </td>
                        <td className="py-2.5 text-end font-medium">
                          <span
                            className={
                              evt.result === 'success'
                                ? 'text-[var(--m3-success)]'
                                : 'text-[var(--m3-error)]'
                            }
                          >
                            {evt.result}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <TablePagination
              page={userAuditPager.page}
              totalPages={userAuditPager.totalPages}
              totalItems={userAuditPager.totalItems}
              startIndex={userAuditPager.startIndex}
              endIndex={userAuditPager.endIndex}
              onPageChange={userAuditPager.setPage}
              className="-mx-5 -mb-5 mt-3 rounded-b-2xl"
            />
          </div>
        </div>
      )}

      {/* Group Management Drawer (Select existing group, create new & assign immediately, or delete) */}
      <Drawer
        open={groupDrawerOpen}
        onClose={() => setGroupDrawerOpen(false)}
        title={tr('Manage User Groups', 'مدیریت گروه‌های کاربری')}
        subtitle={tr(
          `Select an existing group for ${loc(user.name)} or create a new group right here.`,
          `گروه موجود را برای ${loc(user.name)} انتخاب کنید یا همین‌جا گروه جدیدی بسازید.`
        )}
      >
        <div className="space-y-5">
          {/* Create & Immediately Assign New Group */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cleanName = newGroupName.trim();
              if (!cleanName) return;
              const id = `grp-${Date.now()}`;
              const cleanDesc = newGroupDesc.trim();
              updateDb((prev) => ({
                ...prev,
                groups: [
                  ...prev.groups,
                  {
                    id,
                    name: [cleanName, cleanName],
                    description: [cleanDesc, cleanDesc],
                    created: Date.now(),
                  },
                ],
                users: prev.users.map((u) =>
                  u.id === user.id ? { ...u, groupId: id } : u
                ),
              }));
              addAudit(
                'group.create',
                [
                  `Created group "${cleanName}" and assigned ${user.email}`,
                  `ایجاد گروه «${cleanName}» و انتساب ${user.email}`,
                ],
                { method: 'POST', targetUserId: user.id }
              );
              setNewGroupName('');
              setNewGroupDesc('');
              showToast(
                tr(
                  `Group "${cleanName}" created and assigned`,
                  `گروه «${cleanName}» ساخته و اختصاص داده شد`
                )
              );
            }}
            className="space-y-3 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-4"
          >
            <div className="text-xs font-semibold text-[var(--m3-text)]">
              {tr('Create New Group & Assign', 'ایجاد گروه جدید و انتساب به کاربر')}
            </div>
            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--m3-text-secondary)]">
                  {tr('Group Name', 'نام گروه')}
                </label>
                <input
                  type="text"
                  required
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder={tr('e.g. Security Engineering', 'مثلاً مهندسی امنیت')}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 text-xs outline-none focus:border-[var(--m3-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--m3-text-secondary)]">
                  {tr('Description (optional)', 'توضیح کوتاه (اختیاری)')}
                </label>
                <input
                  type="text"
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  placeholder={tr('Short description of this team', 'توضیح کوتاه درباره این تیم')}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 text-xs outline-none focus:border-[var(--m3-primary)]"
                />
              </div>
              <button
                type="submit"
                data-testid="create-assign-group-btn"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--m3-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--m3-primary-hover)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{tr('Create Group & Assign to User', 'ایجاد گروه و اختصاص به این کاربر')}</span>
              </button>
            </div>
          </form>

          {/* Existing Groups List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--m3-text)]">
              <span>
                {tr('Existing Groups', 'گروه‌های موجود')} (
                {formatNum(db.groups.length, lang, latinDigits)})
              </span>
              <span className="text-[11px] font-normal text-[var(--m3-text-muted)]">
                {tr('Click to assign', 'برای انتخاب کلیک کنید')}
              </span>
            </div>

            <div className="divide-y divide-[var(--m3-outline-subtle)] rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)]">
              {db.groups.map((g) => {
                const isSelected = user.groupId === g.id;
                const memberCount = db.users.filter((u) => u.groupId === g.id).length;
                return (
                  <div
                    key={g.id}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs transition-colors ${
                      isSelected ? 'bg-[var(--m3-primary-container)]/35' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (isSelected) return;
                        updateUserField({ groupId: g.id }, 'user.group_change', [
                          `Moved ${user.email} to group ${loc(g.name)}`,
                          `انتقال ${user.email} به گروه ${loc(g.name)}`,
                        ]);
                        showToast(
                          tr(`Assigned to "${loc(g.name)}"`, `به گروه «${loc(g.name)}» منتقل شد`)
                        );
                      }}
                      className="flex min-w-0 flex-1 items-start gap-2 text-start"
                    >
                      <span
                        className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full border ${
                          isSelected
                            ? 'border-[var(--m3-primary)] bg-[var(--m3-primary)]'
                            : 'border-[var(--m3-outline)]'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 font-semibold text-[var(--m3-text)]">
                          <span className="truncate">{loc(g.name)}</span>
                          <span className="shrink-0 text-[10.5px] font-normal text-[var(--m3-text-muted)] tabular-nums">
                            {formatNum(memberCount, lang, latinDigits)}{' '}
                            {tr(memberCount === 1 ? 'member' : 'members', 'عضو')}
                          </span>
                        </div>
                        {loc(g.description) && (
                          <div className="truncate text-[11px] text-[var(--m3-text-muted)]">
                            {loc(g.description)}
                          </div>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={db.groups.length <= 1}
                      aria-label={tr(`Delete group "${loc(g.name)}"`, `حذف گروه «${loc(g.name)}»`)}
                      onClick={() => {
                        const fallback = db.groups.find((x) => x.id !== g.id);
                        if (!fallback) return;
                        updateDb((prev) => ({
                          ...prev,
                          groups: prev.groups.filter((x) => x.id !== g.id),
                          users: prev.users.map((u) =>
                            u.groupId === g.id ? { ...u, groupId: fallback.id } : u
                          ),
                          roles: prev.roles.map((r) => ({
                            ...r,
                            assignedGroupIds: r.assignedGroupIds.filter((id) => id !== g.id),
                          })),
                        }));
                        addAudit(
                          'group.delete',
                          [
                            `Deleted group "${loc(g.name)}"`,
                            `حذف گروه «${loc(g.name)}»`,
                          ],
                          { method: 'DELETE' }
                        );
                        showToast(tr('Group deleted', 'گروه حذف شد'));
                      }}
                      className="rounded-lg p-1.5 text-[var(--m3-text-muted)] hover:bg-[var(--m3-error-bg)] hover:text-[var(--m3-error)] disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
