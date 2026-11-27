import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  computeDistribution,
  computeLocalCapacityLoad,
  computeTotals,
  dateAt,
  estimateTypicalTurns,
  formatRoleScheduleSummary,
  getMemberCloudSpend,
  getMemberLocalRequests,
  getMemberLocalTokens,
  getRoleModels,
  getRoleSources,
  getRoleStats,
  LOCAL_LIMIT_TIERS,
  reconcileLocalPriorityOrder,
  roleHasCloudModels,
  roleHasLocalModels,
} from '../domain/logic.ts';
import { DAY } from '../domain/seed.ts';
import { formatCompact, formatDate, formatNum, formatUsd } from '../domain/i18n.ts';
import {
  Drawer,
  EmptyState,
  ModelChips,
  PageHeader,
  SegmentedControl,
  Switch,
  UsageBar,
} from '../components/ui/Primitives.tsx';
import { DistributionChart } from '../components/ui/Charts.tsx';
import { UserPresenceStatus } from '../components/ui/UserPresenceStatus.tsx';
import { RoleScheduleBadge } from '../components/ui/RoleScheduleBadge.tsx';
import { LocalPriorityList } from '../components/ui/LocalPriorityList.tsx';

type RoleTab = 'summary' | 'members' | 'models' | 'limits' | 'usage' | 'history';

export const RoleDetailPage: React.FC<{ roleId: string }> = ({ roleId }) => {
  const { db, updateDb, navigate, addAudit, showToast, lang, latinDigits, tr, loc } = useApp();
  const [tab, setTab] = useState<RoleTab>('summary');
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [pickUserId, setPickUserId] = useState('');
  const [rpmOverride, setRpmOverride] = useState('');

  const role = db.roles.find((r) => r.id === roleId);
  const now = Date.now();

  const roleUsage30d = useMemo(
    () => (role ? db.usage.filter((r) => r.roleId === role.id && r.time >= now - 30 * DAY) : []),
    [db.usage, role, now]
  );

  const totals30d = useMemo(() => computeTotals(roleUsage30d), [roleUsage30d]);
  const modelDist = useMemo(
    () => computeDistribution(db, roleUsage30d, 'model', 'tokens', lang),
    [db, roleUsage30d, lang]
  );

  if (!role) {
    return (
      <EmptyState
        title={tr('Rule not found', 'قانون پیدا نشد')}
        action={
          <button
            type="button"
            onClick={() => navigate('roles')}
            className="rounded-xl bg-[var(--m3-primary)] px-4 py-2 text-xs font-semibold text-white"
          >
            {tr('Back to Rules', 'بازگشت به قوانین')}
          </button>
        }
      />
    );
  }

  const stats = getRoleStats(db, role, now);
  const models = getRoleModels(db, role);
  const sources = getRoleSources(db, role);
  const hasCloud = roleHasCloudModels(db, role);
  const hasLocal = roleHasLocalModels(db, role);
  const members = db.memberships.filter((m) => m.roleId === role.id);
  const nonMembers = db.users.filter(
    (u) => u.active && u.role !== 'admin' && !members.some((m) => m.user === u.id)
  );
  const historyEvents = db.audit.filter((e) => {
    const en = Array.isArray(e.summary) ? e.summary[0] : e.summary;
    const rn = Array.isArray(role.name) ? role.name[0] : role.name;
    return en.toLowerCase().includes(rn.toLowerCase()) || e.action.startsWith('rule.') || e.action.startsWith('role.');
  });

  const memberUsers = members
    .map((m) => db.users.find((u) => u.id === m.user))
    .filter((u): u is NonNullable<typeof u> => Boolean(u));

  const priorityOrder = hasLocal
    ? reconcileLocalPriorityOrder(
        memberUsers.map((u) => u.id),
        role.localPriorityOrder
      )
    : [];

  const capacityLoad = hasLocal
    ? computeLocalCapacityLoad(
        db,
        role.sources,
        role.localLimits?.tokensPerHour || 0,
        Math.max(1, members.length)
      )
    : null;

  const handleUpdatePriorityOrder = (nextOrder: string[]) => {
    updateDb((prev) => ({
      ...prev,
      roles: prev.roles.map((r) =>
        r.id === role.id ? { ...r, localPriorityOrder: nextOrder } : r
      ),
    }));
    addAudit('rule.priority', [
      `Updated local model priority order for "${loc(role.name)}"`,
      `به‌روزرسانی ترتیب اولویت مدل‌های محلی برای قانون «${loc(role.name)}»`,
    ]);
    showToast(tr('Local priority order updated', 'ترتیب اولویت مدل‌های محلی ذخیره شد'));
  };

  const handleAddMember = () => {
    if (!pickUserId) return;
    const u = db.users.find((x) => x.id === pickUserId);
    const expiryTs = role.schedule?.endDate
      ? dateAt(role.schedule.endDate, true)
      : now + (role.validity || 30) * DAY;
    updateDb((prev) => ({
      ...prev,
      memberships: [
        ...prev.memberships,
        {
          id: `mem-${pickUserId}-${role.id}-${Date.now()}`,
          user: pickUserId,
          roleId: role.id,
          expires: expiryTs,
          rpm: Number(rpmOverride) > 0 ? Number(rpmOverride) : null,
          created: now,
          via: 'direct',
        },
      ],
      roles: hasLocal
        ? prev.roles.map((r) =>
            r.id === role.id
              ? {
                  ...r,
                  localPriorityOrder: reconcileLocalPriorityOrder(
                    [...memberUsers.map((x) => x.id), pickUserId],
                    r.localPriorityOrder
                  ),
                }
              : r
          )
        : prev.roles,
    }));
    addAudit('rule.assign', [
      `Added ${u?.email || pickUserId} to rule "${loc(role.name)}"`,
      `افزودن ${u?.email || pickUserId} به قانون «${loc(role.name)}»`,
    ], { targetUserId: pickUserId });
    showToast(tr('Member added to rule', 'کاربر به قانون اضافه شد'));
    setAddMemberOpen(false);
    setPickUserId('');
    setRpmOverride('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        backLabel={tr('Back to Rules', 'بازگشت به قوانین')}
        onBack={() => navigate('roles')}
        title={loc(role.name)}
        subtitle={role.notes || tr('Rule access definition and active memberships', 'تنظیمات دسترسی قانون و اعضای فعال')}
        actions={
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] px-3 py-1.5 text-xs">
              <span>{role.active ? tr('Active', 'فعال') : tr('Paused', 'متوقف')}</span>
              <Switch
                size="sm"
                checked={role.active}
                onChange={(next) => {
                  updateDb((prev) => ({
                    ...prev,
                    roles: prev.roles.map((r) => (r.id === role.id ? { ...r, active: next } : r)),
                  }));
                  showToast(next ? tr('Rule enabled', 'قانون فعال شد') : tr('Rule paused', 'قانون متوقف شد'));
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => navigate('role-wizard', role.id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--m3-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--m3-primary-hover)]"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>{tr('Edit Rule', 'ویرایش قانون')}</span>
            </button>
          </div>
        }
      />

      {/* Quick KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
          <div className="text-xs text-[var(--m3-text-secondary)]">{tr('Assigned Groups', 'گروه‌های متصل')}</div>
          <div className="mt-1 font-mono text-xl font-bold">{formatNum(stats.assignedGroupsCount, lang, latinDigits)}</div>
        </div>
        <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
          <div className="text-xs text-[var(--m3-text-secondary)]">{tr('Assigned Users', 'کاربران متصل')}</div>
          <div className="mt-1 font-mono text-xl font-bold">{formatNum(stats.assignedUsersCount, lang, latinDigits)}</div>
        </div>
        <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
          <div className="text-xs text-[var(--m3-text-secondary)]">{tr('Online Now', 'آنلاین در لحظه')}</div>
          <div className="mt-1 font-mono text-xl font-bold text-[var(--m3-success)]">
            {formatNum(stats.onlineUsersCount, lang, latinDigits)}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
          <div className="text-xs text-[var(--m3-text-secondary)]">
            {hasCloud ? tr('30d Usage', 'مصرف ۳۰ روزه') : tr('30d Local Compute', 'پردازش محلی ۳۰ روزه')}
          </div>
          {hasCloud ? (
            <div className="mt-1 font-mono text-xl font-bold ltr-isolate">
              {formatUsd(totals30d.cost, lang, latinDigits)}
            </div>
          ) : (
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[var(--m3-success)]">
              {formatCompact(totals30d.tokens, lang, latinDigits)}{' '}
              <span className="text-xs font-medium">{tr('tokens', 'توکن')}</span>
            </div>
          )}
          <div className="text-[11px] text-[var(--m3-text-muted)]">
            {formatNum(totals30d.count, lang, latinDigits)} {tr('requests', 'درخواست')}
            {!hasCloud ? ` · ${tr('No $ billing', 'بدون هزینه دلاری')}` : ''}
          </div>
        </div>
      </div>

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { id: 'summary', label: tr('Summary', 'خلاصه') },
          { id: 'members', label: tr(`Members (${members.length})`, `اعضا (${formatNum(members.length, lang, latinDigits)})`) },
          { id: 'models', label: tr(`Models (${models.length})`, `مدل‌ها (${formatNum(models.length, lang, latinDigits)})`) },
          { id: 'limits', label: tr('Limits', 'محدودیت‌ها') },
          { id: 'usage', label: tr('Usage 30d', 'مصرف ۳۰ روزه') },
          { id: 'history', label: tr('History', 'تاریخچه') },
        ]}
      />

      {tab === 'summary' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-5 space-y-3">
            <h2 className="text-sm font-semibold">{tr('Included Models', 'مدل‌های شامل‌شده')}</h2>
            <ModelChips models={models} patterns={role.patterns} max={20} />
          </div>
          <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold">{tr('Active Schedule & Groups', 'زمان‌بندی و گروه‌های متصل')}</h2>
            <div className="rounded-xl bg-[var(--m3-surface-low)] p-3">
              <RoleScheduleBadge schedule={role.schedule} roleActive={role.active} />
            </div>
            {stats.groupIds.length === 0 ? (
              <p className="text-[var(--m3-text-muted)]">{tr('No groups assigned.', 'گروهی اختصاص نیافته است.')}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {stats.groupIds.map((gid) => {
                  const g = db.groups.find((x) => x.id === gid);
                  return (
                    <span
                      key={gid}
                      className="rounded-lg border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-1.5 font-medium"
                    >
                      {loc(g?.name)}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'members' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setPickUserId(nonMembers[0]?.id || '');
                setAddMemberOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--m3-primary)] px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{tr('Add Member', 'افزودن عضو')}</span>
            </button>
          </div>
          <div className="overflow-hidden rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)]">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[11px] text-[var(--m3-text-secondary)]">
                  <th className="px-4 py-3 text-start">{tr('User', 'کاربر')}</th>
                  {hasLocal && (
                    <th className="px-3 py-3 text-start">{tr('Local Priority', 'اولویت محلی')}</th>
                  )}
                  <th className="px-3 py-3 text-start">{tr('Status & Activity', 'وضعیت و فعالیت')}</th>
                  <th className="px-3 py-3 text-start">{tr('Today Usage', 'مصرف امروز')}</th>
                  <th className="px-3 py-3 text-start">{tr('Expires', 'انقضا')}</th>
                  <th className="px-4 py-3 text-end">{tr('Actions', 'اقدام')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                {members.map((mem) => {
                  const u = db.users.find((x) => x.id === mem.user);
                  if (!u) return null;
                  const spent = getMemberCloudSpend(db, u.id, role.id, DAY, now);
                  const localTokens = getMemberLocalTokens(db, u.id, role.id, DAY, now);
                  const localReqs = getMemberLocalRequests(db, u.id, role.id, DAY, now);
                  const rank = hasLocal ? priorityOrder.indexOf(u.id) + 1 : 0;
                  return (
                    <tr key={mem.id}>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => navigate('user-detail', u.id)}
                          className="font-semibold hover:text-[var(--m3-primary)]"
                        >
                          {loc(u.name)}
                        </button>
                        <div className="font-mono text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                          {u.email}
                        </div>
                      </td>
                      {hasLocal && (
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                              rank === 1
                                ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                                : 'bg-[var(--m3-surface-low)] text-[var(--m3-text-secondary)]'
                            }`}
                          >
                            #{formatNum(rank || members.length, lang, latinDigits)}
                          </span>
                        </td>
                      )}
                      <td className="px-3 py-3">
                        <UserPresenceStatus
                          online={u.online}
                          active={u.active}
                          lastActivity={u.lastActivity}
                          variant="stacked"
                        />
                      </td>
                      <td className="min-w-[190px] px-3 py-3 space-y-1.5">
                        {hasCloud && <UsageBar used={spent} cap={role.daily} unit="usd" compact />}
                        {hasLocal &&
                          (role.localLimits?.tokensPerDay ? (
                            <UsageBar
                              used={localTokens}
                              cap={role.localLimits.tokensPerDay}
                              unit="tokens"
                              compact
                            />
                          ) : (
                            <UsageBar
                              used={localReqs}
                              cap={role.localDailyRequests}
                              unit="requests"
                              compact
                            />
                          ))}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {formatDate(mem.expires, lang, latinDigits, db.settings.timezone)}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              updateDb((prev) => ({
                                ...prev,
                                memberships: prev.memberships.map((m) =>
                                  m.id === mem.id ? { ...m, expires: Math.max(now, m.expires) + 30 * DAY } : m
                                ),
                              }));
                              showToast(tr('Renewed +30 days', '۳۰ روز تمدید شد'));
                            }}
                            className="rounded-lg border border-[var(--m3-outline)] px-2.5 py-1 text-[11px]"
                          >
                            +30d
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateDb((prev) => ({
                                ...prev,
                                memberships: prev.memberships.filter((m) => m.id !== mem.id),
                                roles: hasLocal
                                  ? prev.roles.map((r) =>
                                      r.id === role.id
                                        ? {
                                            ...r,
                                            localPriorityOrder: (r.localPriorityOrder || []).filter(
                                              (id) => id !== mem.user
                                            ),
                                          }
                                        : r
                                    )
                                  : prev.roles,
                              }));
                              showToast(tr('Member removed', 'عضو حذف شد'));
                            }}
                            className="rounded-lg p-1.5 text-[var(--m3-text-muted)] hover:text-[var(--m3-error)]"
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

          {/* Local-Model-Only Priority Queue Reorderer (strictly hidden on Cloud-only roles) */}
          {hasLocal && (
            <LocalPriorityList
              order={priorityOrder}
              users={memberUsers}
              sourceLabels={Object.fromEntries(
                members.map((m) => [
                  m.user,
                  m.via === 'group'
                    ? tr('Via Group', 'از طریق گروه')
                    : m.via === 'rule'
                    ? tr('Via Rule', 'از طریق شرط')
                    : tr('Direct', 'مستقیم'),
                ])
              )}
              onChange={handleUpdatePriorityOrder}
              compact
            />
          )}
        </div>
      )}

      {tab === 'models' && (
        <div className="space-y-4">
          {sources.map((src) => (
            <div
              key={src.id}
              className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-5"
            >
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <button
                    type="button"
                    onClick={() => navigate('model-detail', src.id)}
                    className="text-sm font-semibold hover:text-[var(--m3-primary)]"
                  >
                    {loc(src.name)}
                  </button>
                  <div className="font-mono text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                    {src.url}
                  </div>
                </div>
                <span className="text-xs text-[var(--m3-text-secondary)]">
                  {src.type === 'local' ? tr('Local GPU', 'محلی GPU') : tr('Cloud API', 'ابری')}
                </span>
              </div>
              {src.type === 'local' ? (
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="border-b border-[var(--m3-outline-subtle)] text-[11px] text-[var(--m3-text-muted)]">
                      <th className="py-2 text-start">{tr('Model ID', 'شناسه مدل')}</th>
                      <th className="py-2 text-end">{tr('Server Pool', 'ظرفیت سرور')}</th>
                      <th className="py-2 text-end">{tr('Governance', 'سیاست سهمیه')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                    {src.models
                      .filter((m) => models.includes(m.id))
                      .map((m) => (
                        <tr key={m.id}>
                          <td className="py-2 font-mono ltr-isolate">{m.id}</td>
                          <td className="py-2 text-end font-mono tabular-nums text-[var(--m3-success)]">
                            {src.capacityBenchmark
                              ? `${formatCompact(src.capacityBenchmark.hourlyTokenPool, lang, latinDigits)}${tr('/hr', '/ساعت')}`
                              : tr('Calibrate in Models', 'نیاز به سنجش ظرفیت')}
                          </td>
                          <td className="py-2 text-end text-[11px] text-[var(--m3-text-secondary)]">
                            {tr('On-premise GPU · Token quota', 'پردازش محلی · سهمیه توکن')}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="border-b border-[var(--m3-outline-subtle)] text-[11px] text-[var(--m3-text-muted)]">
                      <th className="py-2 text-start">{tr('Model ID', 'شناسه مدل')}</th>
                      <th className="py-2 text-end">{tr('Input / 1M', 'ورودی / ۱M')}</th>
                      <th className="py-2 text-end">{tr('Output / 1M', 'خروجی / ۱M')}</th>
                      <th className="py-2 text-end">{tr('Cache / 1M', 'کش / ۱M')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                    {src.models
                      .filter((m) => models.includes(m.id))
                      .map((m) => (
                        <tr key={m.id}>
                          <td className="py-2 font-mono ltr-isolate">{m.id}</td>
                          <td className="py-2 text-end font-mono ltr-isolate">
                            {formatUsd(m.input ?? 0, lang, latinDigits)}
                          </td>
                          <td className="py-2 text-end font-mono ltr-isolate">
                            {formatUsd(m.output ?? 0, lang, latinDigits)}
                          </td>
                          <td className="py-2 text-end font-mono ltr-isolate">
                            {formatUsd(m.cache ?? 0, lang, latinDigits)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'limits' && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {hasCloud && (
              <>
                <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
                  <div className="text-xs text-[var(--m3-text-muted)]">{tr('Daily Cloud Cap', 'سقف روزانه ابری')}</div>
                  <div className="mt-1 font-mono text-lg font-bold ltr-isolate">
                    {role.daily ? formatUsd(role.daily, lang, latinDigits) : tr('Unlimited', 'نامحدود')}
                  </div>
                </div>
                <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
                  <div className="text-xs text-[var(--m3-text-muted)]">{tr('Weekly Cloud Cap', 'سقف هفتگی ابری')}</div>
                  <div className="mt-1 font-mono text-lg font-bold ltr-isolate">
                    {role.weekly ? formatUsd(role.weekly, lang, latinDigits) : tr('Unlimited', 'نامحدود')}
                  </div>
                </div>
                <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
                  <div className="text-xs text-[var(--m3-text-muted)]">{tr('Monthly Cloud Cap', 'سقف ماهانه ابری')}</div>
                  <div className="mt-1 font-mono text-lg font-bold ltr-isolate">
                    {role.monthly ? formatUsd(role.monthly, lang, latinDigits) : tr('Unlimited', 'نامحدود')}
                  </div>
                </div>
              </>
            )}
            {hasLocal && (
              <>
                <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
                  <div className="text-xs text-[var(--m3-text-muted)]">
                    {tr('Local Compute Tier', 'سطح پردازش محلی')}
                  </div>
                  <div className="mt-1 text-lg font-bold text-[var(--m3-success)]">
                    {role.localLimits?.tier && role.localLimits.tier !== 'custom'
                      ? loc(LOCAL_LIMIT_TIERS[role.localLimits.tier].label)
                      : tr('Custom', 'سفارشی')}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--m3-text-muted)]">
                    {tr('No dollar caps · Hardware-governed', 'بدون هزینه دلاری · مبتنی بر سخت‌افزار')}
                  </div>
                </div>
                <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
                  <div className="text-xs text-[var(--m3-text-muted)]">
                    {tr('Local Tokens / Hour', 'سهمیه محلی ساعتی')}
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums">
                    {role.localLimits?.tokensPerHour
                      ? formatCompact(role.localLimits.tokensPerHour, lang, latinDigits)
                      : tr('Unlimited', 'نامحدود')}
                  </div>
                  {capacityLoad && capacityLoad.serverHourlyPool > 0 && (
                    <div className="mt-0.5 text-[11px] text-[var(--m3-text-muted)] tabular-nums">
                      {tr('Peak load', 'اوج بار')}: {formatNum(capacityLoad.peakPercent, lang, latinDigits)}%{' '}
                      {tr('of server pool', 'از ظرفیت سرور')}
                    </div>
                  )}
                </div>
                <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
                  <div className="text-xs text-[var(--m3-text-muted)]">
                    {tr('Local Tokens / Day', 'سهمیه محلی روزانه')}
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums">
                    {role.localLimits?.tokensPerDay
                      ? formatCompact(role.localLimits.tokensPerDay, lang, latinDigits)
                      : tr('Unlimited', 'نامحدود')}
                  </div>
                  {role.localLimits?.tokensPerDay && (
                    <div className="mt-0.5 text-[11px] text-[var(--m3-text-muted)]">
                      ≈ {formatNum(estimateTypicalTurns(role.localLimits.tokensPerDay), lang, latinDigits)}{' '}
                      {tr('turns/day', 'نوبت/روز')}
                    </div>
                  )}
                </div>
              </>
            )}
            <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
              <div className="text-xs text-[var(--m3-text-muted)]">{tr('Rate Limit', 'نرخ مجاز')}</div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums">
                {formatNum(role.rpm, lang, latinDigits)} RPM
              </div>
              {hasLocal && role.localLimits?.maxConcurrentPerUser && (
                <div className="mt-0.5 text-[11px] text-[var(--m3-text-muted)]">
                  {tr('Max concurrent', 'هم‌زمانی مجاز')}: {formatNum(role.localLimits.maxConcurrentPerUser, lang, latinDigits)} / {tr('user', 'کاربر')}
                </div>
              )}
            </div>
          </div>

          {/* Active Schedule Card */}
          <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">
                {tr('Active Calendar & Repeat Schedule', 'بازه تاریخی و زمان‌بندی تکرار')}
              </h3>
              <button
                type="button"
                onClick={() => navigate('role-wizard', role.id)}
                className="text-xs font-medium text-[var(--m3-primary)] hover:underline"
              >
                {tr('Modify schedule', 'ویرایش زمان‌بندی')}
              </button>
            </div>
            <RoleScheduleBadge schedule={role.schedule} roleActive={role.active} />
            <p className="text-xs text-[var(--m3-text-secondary)]">
              {formatRoleScheduleSummary(role.schedule, lang, latinDigits)}
            </p>
          </div>
        </div>
      )}

      {tab === 'usage' && (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-5 space-y-2 text-xs">
            <h2 className="text-sm font-semibold">{tr('30-Day Totals', 'جمع ۳۰ روزه')}</h2>
            <div className="flex justify-between py-1">
              <span className="text-[var(--m3-text-secondary)]">{tr('Requests', 'درخواست‌ها')}</span>
              <strong className="font-mono">{formatNum(totals30d.count, lang, latinDigits)}</strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[var(--m3-text-secondary)]">{tr('Tokens', 'توکن‌ها')}</span>
              <strong className="font-mono">{formatCompact(totals30d.tokens, lang, latinDigits)}</strong>
            </div>
            {hasCloud ? (
              <div className="flex justify-between py-1">
                <span className="text-[var(--m3-text-secondary)]">{tr('Cloud Spend', 'هزینه ابری')}</span>
                <strong className="font-mono ltr-isolate">{formatUsd(totals30d.cost, lang, latinDigits)}</strong>
              </div>
            ) : (
              <div className="flex justify-between py-1">
                <span className="text-[var(--m3-text-secondary)]">{tr('Billing Model', 'مدل محاسبه')}</span>
                <strong className="text-[var(--m3-success)]">
                  {tr('On-premise GPU · No $ spend', 'سخت‌افزار محلی · بدون هزینه دلاری')}
                </strong>
              </div>
            )}
          </div>
          <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-5">
            <h2 className="mb-3 text-sm font-semibold">{tr('Model Share (30d)', 'سهم مدل‌ها (۳۰ روز)')}</h2>
            <DistributionChart items={modelDist} metric="tokens" mode="bars" />
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-5">
          <div className="divide-y divide-[var(--m3-outline-subtle)] text-xs">
            {historyEvents.slice(0, 12).map((evt) => (
              <div key={evt.id} className="flex items-center justify-between py-2.5">
                <div>
                  <div className="font-medium">{loc(evt.summary)}</div>
                  <div className="font-mono text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                    {evt.email} · {evt.action}
                  </div>
                </div>
                <span className="text-[11px] text-[var(--m3-text-muted)]">
                  {formatDate(evt.time, lang, latinDigits, db.settings.timezone)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <Drawer
        open={addMemberOpen}
        onClose={() => setAddMemberOpen(false)}
        title={tr('Add Member to Rule', 'افزودن عضو به قانون')}
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddMemberOpen(false)}
              className="rounded-xl px-4 py-2 text-xs font-medium text-[var(--m3-text-secondary)]"
            >
              {tr('Cancel', 'انصراف')}
            </button>
            <button
              type="button"
              onClick={handleAddMember}
              disabled={!pickUserId}
              className="rounded-xl bg-[var(--m3-primary)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
            >
              {tr('Add Member', 'افزودن')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {nonMembers.length === 0 ? (
            <p className="text-xs text-[var(--m3-text-muted)]">
              {tr('All active non-admin users are already members of this rule.', 'تمامی کاربران فعال هم‌اکنون عضو این قانون هستند.')}
            </p>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium">{tr('Select User', 'انتخاب کاربر')}</label>
                <select
                  value={pickUserId}
                  onChange={(e) => setPickUserId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
                >
                  {nonMembers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {loc(u.name)} ({u.email})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  {tr('Optional RPM Override', 'سقف RPM سفارشی (اختیاری)')}
                </label>
                <input
                  type="number"
                  min={1}
                  dir="ltr"
                  value={rpmOverride}
                  onChange={(e) => setRpmOverride(e.target.value)}
                  placeholder={`${role.rpm}`}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                />
              </div>
            </>
          )}
        </div>
      </Drawer>
    </div>
  );
};
