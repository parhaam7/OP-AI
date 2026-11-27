import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  Cpu,
  Layers,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  getRoleModels,
  getRoleStats,
  roleHasCloudModels,
  roleHasLocalModels,
} from '../domain/logic.ts';
import { formatCompact, formatNum, formatUsd } from '../domain/i18n.ts';
import type { AccessRole, AccessRoleType } from '../domain/types.ts';
import {
  ConfirmModal,
  EmptyState,
  ModelChips,
  PageHeader,
  Switch,
} from '../components/ui/Primitives.tsx';
import { RoleScheduleBadge } from '../components/ui/RoleScheduleBadge.tsx';

export const RolesPage: React.FC = () => {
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

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | AccessRoleType>('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [deleteTarget, setDeleteTarget] = useState<AccessRole | null>(null);

  const now = Date.now();

  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.roles.filter((r) => {
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (sourceFilter !== 'all' && !r.sources.includes(sourceFilter)) return false;
      if (statusFilter === 'active' && !r.active) return false;
      if (statusFilter === 'paused' && r.active) return false;
      if (!q) return true;
      const nameStr = Array.isArray(r.name) ? r.name.join(' ').toLowerCase() : r.name.toLowerCase();
      const models = getRoleModels(db, r).join(' ').toLowerCase();
      return nameStr.includes(q) || models.includes(q) || r.notes.toLowerCase().includes(q);
    });
  }, [db, search, typeFilter, sourceFilter, statusFilter]);

  const toggleRoleActive = (role: AccessRole, next: boolean) => {
    const prevVal = role.active;
    updateDb((prev) => ({
      ...prev,
      roles: prev.roles.map((r) => (r.id === role.id ? { ...r, active: next } : r)),
    }));
    addAudit(next ? 'rule.enable' : 'rule.pause', [
      `${next ? 'Activated' : 'Paused'} rule "${loc(role.name)}"`,
      `${next ? 'فعال‌سازی' : 'توقف'} قانون «${loc(role.name)}»`,
    ]);
    showToast(
      next
        ? tr(`Rule "${loc(role.name)}" enabled`, `قانون «${loc(role.name)}» فعال شد`)
        : tr(`Rule "${loc(role.name)}" paused`, `قانون «${loc(role.name)}» متوقف شد`),
      {
        undo: () =>
          updateDb((prev) => ({
            ...prev,
            roles: prev.roles.map((r) => (r.id === role.id ? { ...r, active: prevVal } : r)),
          })),
      }
    );
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    updateDb((prev) => ({
      ...prev,
      roles: prev.roles.filter((r) => r.id !== deleteTarget.id),
      memberships: prev.memberships.filter((m) => m.roleId !== deleteTarget.id),
      keys: prev.keys.map((k) => (k.roleId === deleteTarget.id ? { ...k, active: false } : k)),
    }));
    addAudit('rule.delete', [`Deleted rule "${loc(deleteTarget.name)}"`, `حذف قانون «${loc(deleteTarget.name)}»`], {
      method: 'DELETE',
    });
    showToast(tr('Rule deleted', 'قانون حذف شد'));
    setDeleteTarget(null);
  };

  const totalOnlineInRoles = useMemo(() => {
    const ids = new Set<string>();
    for (const m of db.memberships) {
      const u = db.users.find((x) => x.id === m.user);
      if (u?.active && u.online && m.expires > now) ids.add(u.id);
    }
    return ids.size;
  }, [db.memberships, db.users, now]);

  return (
    <div className="space-y-5">
      <PageHeader
        title={tr('Rules', 'قوانین دسترسی')}
        subtitle={tr(
          `${formatNum(db.roles.length, lang, latinDigits)} rules · ${formatNum(totalOnlineInRoles, lang, latinDigits)} assigned users online right now`,
          `${formatNum(db.roles.length, lang, latinDigits)} قانون · ${formatNum(totalOnlineInRoles, lang, latinDigits)} کاربر متصل در همین لحظه`
        )}
        actions={
          <button
            type="button"
            onClick={() => navigate('role-wizard')}
            className="m3-btn-filled text-xs"
          >
            <Plus className="h-4 w-4" />
            <span>{tr('New Rule', 'ساخت قانون جدید')}</span>
          </button>
        }
      />

      {/* Filter Bar (M3 Tonal Card with Pill Search) */}
      <div className="m3-card flex flex-wrap items-center gap-2.5 p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--m3-text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr(
              'Search rule name or model (e.g. gpt-4o, claude, qwen)…',
              'جستجوی نام قانون یا مدل (مثلاً gpt-4o، claude، qwen)…'
            )}
            className="w-full rounded-full border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] py-2 ps-10 pe-4 text-xs outline-none focus:border-[var(--m3-primary)]"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | AccessRoleType)}
          className="rounded-full border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3.5 py-2 text-xs font-medium outline-none focus:border-[var(--m3-primary)]"
        >
          <option value="all">{tr('All Types', 'همه نوع‌ها')}</option>
          <option value="internet">{tr('Cloud Only', 'فقط ابری')}</option>
          <option value="local">{tr('Local GPU Only', 'فقط محلی')}</option>
          <option value="mixed">{tr('Cloud + Local', 'ترکیبی (ابری + محلی)')}</option>
        </select>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="rounded-full border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3.5 py-2 text-xs font-medium outline-none focus:border-[var(--m3-primary)]"
        >
          <option value="all">{tr('All Model Sources', 'همه منابع مدل')}</option>
          {db.sources.map((s) => (
            <option key={s.id} value={s.id}>
              {loc(s.name)}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'paused')}
          className="rounded-full border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3.5 py-2 text-xs font-medium outline-none focus:border-[var(--m3-primary)]"
        >
          <option value="all">{tr('All Statuses', 'همه وضعیت‌ها')}</option>
          <option value="active">{tr('Active', 'فعال')}</option>
          <option value="paused">{tr('Paused', 'متوقف')}</option>
        </select>
      </div>

      {/* Roles Table */}
      <div className="m3-card overflow-hidden">
        {filteredRoles.length === 0 ? (
          <EmptyState
            title={tr('No rules match your filters', 'قانونی با این فیلترها پیدا نشد')}
            action={
              <button
                type="button"
                onClick={() => navigate('role-wizard')}
                className="m3-btn-filled text-xs"
              >
                {tr('Create your first rule', 'ساخت اولین قانون')}
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[11px] font-semibold text-[var(--m3-text-secondary)]">
                  <th className="px-3 py-3 text-start">{tr('Rule', 'قانون')}</th>
                  <th className="px-2.5 py-3 text-start">{tr('Models Included', 'مدل‌های مجاز')}</th>
                  <th className="px-2.5 py-3 text-start">{tr('Limits (Cloud / Local)', 'محدودیت‌ها')}</th>
                  <th className="px-2.5 py-3 text-start">{tr('Schedule', 'زمان‌بندی')}</th>
                  <th className="px-2.5 py-3 text-start">{tr('Members & Groups', 'اعضا و گروه‌ها')}</th>
                  <th className="px-2.5 py-3 text-end">{tr('Today Usage', 'مصرف امروز')}</th>
                  <th className="px-3 py-3 text-end">{tr('Status & Actions', 'وضعیت و اقدام')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                {filteredRoles.map((role) => {
                  const stats = getRoleStats(db, role, now);
                  const models = getRoleModels(db, role);
                  const hasCloud = roleHasCloudModels(db, role);
                  const hasLocal = roleHasLocalModels(db, role);
                  const groupNames = stats.groupIds
                    .map((gid) => loc(db.groups.find((g) => g.id === gid)?.name))
                    .filter(Boolean);

                  const TypeIcon =
                    role.type === 'mixed' ? Layers : role.type === 'local' ? Cpu : Cloud;

                  return (
                    <tr
                      key={role.id}
                      onClick={() => navigate('role-detail', role.id)}
                      className="cursor-pointer transition-colors hover:bg-[var(--m3-surface-low)]"
                    >
                      {/* Role Name + Type + Warnings */}
                      <td className="px-3 py-3 align-top">
                        <div className="flex items-start gap-2">
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--m3-surface-low)] text-[var(--m3-primary)]">
                            <TypeIcon className="h-3.5 w-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--m3-text)]">
                              {loc(role.name)}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[var(--m3-text-muted)]">
                              {role.type === 'mixed'
                                ? tr('Cloud + Local', 'ابری + محلی')
                                : role.type === 'local'
                                ? tr('Local GPU', 'محلی GPU')
                                : tr('Cloud API', 'سرویس ابری')}
                            </div>
                            {stats.warnings.length > 0 && (
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {stats.warnings.map((w, i) => (
                                  <span
                                    key={i}
                                    className={`inline-flex items-center gap-1 text-[10.5px] font-medium ${
                                      w.tone === 'red'
                                        ? 'text-[var(--m3-error)]'
                                        : 'text-[var(--m3-warning)]'
                                    }`}
                                  >
                                    <AlertTriangle className="h-3 w-3 shrink-0" />
                                    {lang === 'fa' ? w.fa : w.en}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Models Included */}
                      <td className="max-w-[195px] px-2.5 py-3 align-top">
                        <ModelChips models={models} patterns={role.patterns} max={2} />
                      </td>

                      {/* Smart Dual Limits Summary */}
                      <td className="px-2.5 py-3 align-top">
                        <div className="space-y-0.5 text-[11px]">
                          {hasCloud && (
                            <div className="flex flex-wrap items-center gap-1 text-[var(--m3-text)]">
                              <span className="text-[var(--m3-text-muted)]">{tr('Cloud', 'ابری')}:</span>
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                <span className="ltr-isolate">
                                  {role.daily ? formatUsd(role.daily, lang, latinDigits, 0) : tr('No cap', 'نامحدود')}
                                </span>
                                {role.daily ? <span>{tr('/d', '/روز')}</span> : null}
                                {role.monthly ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="ltr-isolate">
                                      {formatUsd(role.monthly, lang, latinDigits, 0)}
                                    </span>
                                    <span>{tr('/mo', '/ماه')}</span>
                                  </>
                                ) : null}
                              </span>
                            </div>
                          )}
                          {hasLocal && (
                            <div className="flex flex-wrap items-center gap-1 text-[var(--m3-text)]">
                              <span className="text-[var(--m3-text-muted)]">{tr('Local', 'محلی')}:</span>
                              <span className="inline-flex flex-wrap items-center gap-1 font-mono tabular-nums text-[var(--m3-success)]">
                                {role.localLimits?.tokensPerHour || role.localLimits?.tokensPerDay ? (
                                  <>
                                    <span className="whitespace-nowrap">
                                      {formatCompact(role.localLimits.tokensPerHour || 0, lang, latinDigits)}
                                      {tr('/hr', '/ساعت')}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="whitespace-nowrap">
                                      {formatCompact(role.localLimits.tokensPerDay || 0, lang, latinDigits)}
                                      {tr('/day', '/روز')}
                                    </span>
                                  </>
                                ) : role.localDailyRequests ? (
                                  <span>
                                    {formatNum(role.localDailyRequests, lang, latinDigits)}{' '}
                                    {tr('req/d', 'درخواست/روز')}
                                  </span>
                                ) : (
                                  tr('Unlimited', 'نامحدود')
                                )}
                              </span>
                            </div>
                          )}
                          <div className="font-mono text-[10.5px] text-[var(--m3-text-muted)]">
                            {formatNum(role.rpm, lang, latinDigits)} RPM
                            {hasLocal && role.localPriorityOrder && role.localPriorityOrder.length > 0
                              ? ` · ${tr('Priority queue', 'صف اولویت')}`
                              : ''}
                          </div>
                        </div>
                      </td>

                      {/* Calendar & Recurring Schedule */}
                      <td className="max-w-[205px] px-2.5 py-3 align-top">
                        <RoleScheduleBadge schedule={role.schedule} roleActive={role.active} />
                      </td>

                      {/* Consolidated Members, Online & Groups */}
                      <td
                        className="px-2.5 py-3 align-top"
                        title={groupNames.join(', ')}
                      >
                        <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap text-[11.5px]">
                          <span className="font-mono font-semibold tabular-nums text-[var(--m3-text)]">
                            {formatNum(stats.assignedUsersCount, lang, latinDigits)}
                          </span>
                          <span className="text-[var(--m3-text-secondary)]">{tr('users', 'کاربر')}</span>
                          <span className="text-[var(--m3-text-muted)]" aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                stats.onlineUsersCount > 0
                                  ? 'bg-[var(--m3-success)]'
                                  : 'bg-[var(--m3-text-muted)]/40'
                              }`}
                            />
                            <span
                              className={
                                stats.onlineUsersCount > 0
                                  ? 'text-[var(--m3-success)]'
                                  : 'text-[var(--m3-text-muted)]'
                              }
                            >
                              {formatNum(stats.onlineUsersCount, lang, latinDigits)} {tr('online', 'آنلاین')}
                            </span>
                          </span>
                        </div>
                        <div className="mt-0.5 max-w-[165px] truncate text-[10.5px] text-[var(--m3-text-muted)]">
                          {formatNum(stats.assignedGroupsCount, lang, latinDigits)}{' '}
                          {tr('groups', 'گروه')}
                          {groupNames[0] ? ` · ${groupNames[0]}` : ''}
                        </div>
                      </td>

                      {/* Today's Usage (Cloud $ or Local-only requests without $0.00) */}
                      <td className="px-2.5 py-3 text-end align-top whitespace-nowrap">
                        {hasCloud ? (
                          <>
                            <div className="font-mono text-xs font-semibold tabular-nums ltr-isolate">
                              {formatUsd(stats.todayCost, lang, latinDigits)}
                            </div>
                            <div className="font-mono text-[10.5px] text-[var(--m3-text-muted)] tabular-nums">
                              {formatNum(stats.todayRequests, lang, latinDigits)} {tr('req', 'درخواست')}
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="font-mono text-xs font-semibold tabular-nums text-[var(--m3-text)]">
                              {formatNum(stats.todayRequests, lang, latinDigits)} {tr('req', 'درخواست')}
                            </div>
                            <div className="text-[10.5px] font-medium text-[var(--m3-success)]">
                              {tr('Local GPU · No $', 'محلی · بدون هزینه دلاری')}
                            </div>
                          </>
                        )}
                      </td>

                      {/* Status Switch & Actions */}
                      <td
                        className="px-3 py-3 text-end align-top whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2">
                          <Switch
                            size="sm"
                            checked={role.active}
                            ariaLabel={tr(`Toggle ${loc(role.name)}`, `تغییر وضعیت ${loc(role.name)}`)}
                            onChange={(next) => toggleRoleActive(role, next)}
                          />
                          <button
                            type="button"
                            onClick={() => navigate('role-wizard', role.id)}
                            className="rounded-full border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--m3-primary)] transition-colors hover:border-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/40"
                          >
                            {tr('Edit', 'ویرایش')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(role)}
                            aria-label={tr('Delete rule', 'حذف قانون')}
                            className="m3-icon-btn h-7 w-7 hover:bg-[var(--m3-error-bg)] hover:text-[var(--m3-error)]"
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
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={tr(`Delete rule "${loc(deleteTarget?.name)}"?`, `حذف قانون «${loc(deleteTarget?.name)}»؟`)}
        impact={tr(
          'All memberships and personal API keys bound to this rule will stop working immediately.',
          'تمامی عضویت‌ها و کلیدهای شخصی API متصل به این قانون فوراً متوقف خواهند شد.'
        )}
        description={tr(
          'Historical usage records remain preserved.',
          'سوابق مصرف گذشته حفظ خواهند شد.'
        )}
        confirmLabel={tr('Delete rule', 'حذف قانون')}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
