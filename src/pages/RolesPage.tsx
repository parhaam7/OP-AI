import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Cloud,
  Cpu,
  Layers,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  computeTotals,
  getRoleModels,
  getRoleStats,
  moveRolePriority,
  roleHasCloudModels,
  roleHasLocalModels,
  sortRolesByPriority,
} from '../domain/logic.ts';
import { DAY } from '../domain/seed.ts';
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
import { TablePagination, usePagination } from '../components/ui/Pagination.tsx';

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

  const orderedRoles = useMemo(() => sortRolesByPriority(db.roles), [db.roles]);

  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orderedRoles.filter((r) => {
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (sourceFilter !== 'all' && !r.sources.includes(sourceFilter)) return false;
      if (statusFilter === 'active' && !r.active) return false;
      if (statusFilter === 'paused' && r.active) return false;
      if (!q) return true;
      const nameStr = Array.isArray(r.name) ? r.name.join(' ').toLowerCase() : r.name.toLowerCase();
      const models = getRoleModels(db, r).join(' ').toLowerCase();
      return nameStr.includes(q) || models.includes(q) || r.notes.toLowerCase().includes(q);
    });
  }, [db, orderedRoles, search, typeFilter, sourceFilter, statusFilter]);

  const rolesPagination = usePagination(filteredRoles);

  const handleMovePriority = (role: AccessRole, direction: 'up' | 'down') => {
    updateDb((prev) => ({
      ...prev,
      roles: moveRolePriority(prev.roles, role.id, direction),
    }));
    addAudit('rule.priority_order', [
      `Moved rule "${loc(role.name)}" ${direction} in global rule priority`,
      `تغییر اولویت قانون «${loc(role.name)}» (${direction === 'up' ? 'بالاتر' : 'پایین‌تر'})`,
    ]);
    showToast(tr('Rule priority updated', 'اولویت قانون به‌روزرسانی شد'));
  };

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
    addAudit(
      'rule.delete',
      [`Deleted rule "${loc(deleteTarget.name)}"`, `حذف قانون «${loc(deleteTarget.name)}»`],
      { method: 'DELETE' }
    );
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
          `${formatNum(db.roles.length, lang, latinDigits)} rules ordered by priority · ${formatNum(
            totalOnlineInRoles,
            lang,
            latinDigits
          )} assigned users online`,
          `${formatNum(db.roles.length, lang, latinDigits)} قانون مرتب‌شده بر اساس اولویت · ${formatNum(
            totalOnlineInRoles,
            lang,
            latinDigits
          )} کاربر متصل`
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

      {/* Filter Bar */}
      <div className="m3-card flex flex-wrap items-center gap-2.5 p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--m3-text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr(
              'Search rule name or model (e.g. gpt-4o, claude, gemini, qwen)…',
              'جستجوی نام قانون یا مدل (مثلاً gpt-4o، claude، gemini، qwen)…'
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
          <option value="local">{tr('Local Only', 'فقط محلی')}</option>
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

      {/* Rules Table */}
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
                  <th className="px-3 py-3 text-start">{tr('Priority', 'اولویت')}</th>
                  <th className="px-3 py-3 text-start">{tr('Rule', 'قانون')}</th>
                  <th className="px-2.5 py-3 text-start">{tr('Models Included', 'مدل‌های مجاز')}</th>
                  <th className="px-2.5 py-3 text-start">{tr('Limits (Cloud / Local)', 'محدودیت‌ها')}</th>
                  <th className="px-2.5 py-3 text-start">{tr('Schedule', 'زمان‌بندی')}</th>
                  <th className="px-2.5 py-3 text-start">{tr('Members & Groups', 'اعضا و گروه‌ها')}</th>
                  <th className="px-2.5 py-3 text-end">{tr('Today Usage ($ / Tokens)', 'مصرف امروز ($ / توکن)')}</th>
                  <th className="px-3 py-3 text-end">{tr('Status & Actions', 'وضعیت و اقدام')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                {rolesPagination.items.map((role) => {
                  const globalIdx = orderedRoles.findIndex((r) => r.id === role.id);
                  const isFirst = globalIdx === 0;
                  const isLast = globalIdx === orderedRoles.length - 1;
                  const stats = getRoleStats(db, role, now);
                  const models = getRoleModels(db, role);
                  const hasCloud = roleHasCloudModels(db, role);
                  const hasLocal = roleHasLocalModels(db, role);
                  const todayTotals = computeTotals(
                    db.usage.filter((u) => u.roleId === role.id && u.time >= now - DAY)
                  );
                  const groupNames = stats.groupIds
                    .map((gid) => loc(db.groups.find((g) => g.id === gid)?.name))
                    .filter(Boolean);
                  const hasTiers = Boolean(
                    role.memberPriorityTiers && Object.keys(role.memberPriorityTiers).length > 0
                  );

                  const TypeIcon =
                    role.type === 'mixed' ? Layers : role.type === 'local' ? Cpu : Cloud;

                  return (
                    <tr
                      key={role.id}
                      onClick={() => navigate('role-detail', role.id)}
                      className="cursor-pointer transition-colors hover:bg-[var(--m3-surface-low)]"
                    >
                      {/* Rule Priority Rank + Reorder Buttons */}
                      <td
                        className="px-3 py-3 align-top whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <span
                            className={`inline-flex min-w-[26px] items-center justify-center rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                              isFirst
                                ? 'bg-[var(--m3-primary)] text-white'
                                : 'bg-[var(--m3-surface-low)] text-[var(--m3-text-secondary)]'
                            }`}
                          >
                            #{formatNum(globalIdx + 1, lang, latinDigits)}
                          </span>
                          <div className="flex flex-col gap-0.5">
                            <button
                              type="button"
                              disabled={isFirst}
                              onClick={() => handleMovePriority(role, 'up')}
                              aria-label={tr(
                                `Raise priority of ${loc(role.name)}`,
                                `افزایش اولویت ${loc(role.name)}`
                              )}
                              className="rounded border border-[var(--m3-outline-subtle)] p-0.5 text-[var(--m3-text-secondary)] hover:border-[var(--m3-primary)] hover:text-[var(--m3-primary)] disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={isLast}
                              onClick={() => handleMovePriority(role, 'down')}
                              aria-label={tr(
                                `Lower priority of ${loc(role.name)}`,
                                `کاهش اولویت ${loc(role.name)}`
                              )}
                              className="rounded border border-[var(--m3-outline-subtle)] p-0.5 text-[var(--m3-text-secondary)] hover:border-[var(--m3-primary)] hover:text-[var(--m3-primary)] disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* Rule Name + Type + Warnings */}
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
                                ? tr('Local Model', 'مدل محلی')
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
                      <td className="max-w-[190px] px-2.5 py-3 align-top">
                        <ModelChips models={models} patterns={role.patterns} max={2} />
                      </td>

                      {/* Limits Summary */}
                      <td className="px-2.5 py-3 align-top">
                        <div className="space-y-0.5 text-[11px]">
                          {hasCloud && (
                            <div className="flex flex-wrap items-center gap-1 text-[var(--m3-text)]">
                              <span className="text-[var(--m3-text-muted)]">
                                {tr('Cloud', 'ابری')}:
                              </span>
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                <span className="ltr-isolate">
                                  {role.daily
                                    ? formatUsd(role.daily, lang, latinDigits, 0)
                                    : tr('No cap', 'نامحدود')}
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
                              <span className="text-[var(--m3-text-muted)]">
                                {tr('Local', 'محلی')}:
                              </span>
                              <span className="inline-flex flex-wrap items-center gap-1 font-mono tabular-nums text-[var(--m3-success)]">
                                {role.localLimits?.tokensPerDay ? (
                                  <span className="whitespace-nowrap">
                                    {formatCompact(role.localLimits.tokensPerDay, lang, latinDigits)}
                                    {tr('/day', '/روز')}
                                  </span>
                                ) : (
                                  tr('Unlimited', 'نامحدود')
                                )}
                              </span>
                            </div>
                          )}
                          <div className="font-mono text-[10.5px] text-[var(--m3-text-muted)]">
                            {formatNum(role.rpm, lang, latinDigits)} RPM
                            {hasTiers ? ` · ${tr('Tiered priority', 'اولویت سطح‌بندی‌شده')}` : ''}
                          </div>
                        </div>
                      </td>

                      {/* Schedule */}
                      <td className="max-w-[205px] px-2.5 py-3 align-top">
                        <RoleScheduleBadge schedule={role.schedule} roleActive={role.active} />
                      </td>

                      {/* Members & Groups */}
                      <td className="px-2.5 py-3 align-top" title={groupNames.join(', ')}>
                        <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap text-[11.5px]">
                          <span className="font-mono font-semibold tabular-nums text-[var(--m3-text)]">
                            {formatNum(stats.assignedUsersCount, lang, latinDigits)}
                          </span>
                          <span className="text-[var(--m3-text-secondary)]">
                            {tr('users', 'کاربر')}
                          </span>
                          <span className="text-[var(--m3-text-muted)]" aria-hidden="true">
                            ·
                          </span>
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
                              {formatNum(stats.onlineUsersCount, lang, latinDigits)}{' '}
                              {tr('online', 'آنلاین')}
                            </span>
                          </span>
                        </div>
                        <div className="mt-0.5 max-w-[160px] truncate text-[10.5px] text-[var(--m3-text-muted)]">
                          {formatNum(stats.assignedGroupsCount, lang, latinDigits)}{' '}
                          {tr('groups', 'گروه')}
                          {groupNames[0] ? ` · ${groupNames[0]}` : ''}
                        </div>
                      </td>

                      {/* Dual Today Usage: USD + Tokens */}
                      <td className="px-2.5 py-3 text-end align-top whitespace-nowrap">
                        {hasCloud ? (
                          <>
                            <div className="font-mono text-xs font-semibold tabular-nums ltr-isolate">
                              {formatUsd(todayTotals.cost, lang, latinDigits)}
                            </div>
                            <div className="font-mono text-[10.5px] text-[var(--m3-text-muted)] tabular-nums">
                              {formatCompact(todayTotals.tokens, lang, latinDigits)}{' '}
                              {tr('tok', 'توکن')}
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="font-mono text-xs font-semibold tabular-nums text-[var(--m3-text)]">
                              {formatCompact(todayTotals.tokens, lang, latinDigits)}{' '}
                              {tr('tok', 'توکن')}
                            </div>
                            <div className="text-[10.5px] font-medium text-[var(--m3-success)]">
                              {tr('Local · $0', 'محلی · ۰$')}
                            </div>
                          </>
                        )}
                      </td>

                      {/* Status & Actions */}
                      <td
                        className="px-3 py-3 text-end align-top whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2">
                          <Switch
                            size="sm"
                            checked={role.active}
                            ariaLabel={tr(
                              `Toggle ${loc(role.name)}`,
                              `تغییر وضعیت ${loc(role.name)}`
                            )}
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
        <TablePagination
          page={rolesPagination.page}
          totalPages={rolesPagination.totalPages}
          totalItems={rolesPagination.totalItems}
          startIndex={rolesPagination.startIndex}
          endIndex={rolesPagination.endIndex}
          pageSize={rolesPagination.pageSize}
          onPageChange={rolesPagination.setPage}
        />
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={tr(
          `Delete rule "${loc(deleteTarget?.name)}"?`,
          `حذف قانون «${loc(deleteTarget?.name)}»؟`
        )}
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
