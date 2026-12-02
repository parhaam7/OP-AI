import React from 'react';
import { Award, Cloud, Cpu, Info, Layers, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  groupMembersByPriorityTier,
  reconcileMemberPriorityTiers,
  setMemberPriorityTier,
} from '../../domain/logic.ts';
import { formatNum } from '../../domain/i18n.ts';
import type { AccessRoleType, User } from '../../domain/types.ts';

export interface MemberPriorityEditorProps {
  /** Rule scope (Cloud, Local, or Hybrid) — priority applies across ALL types in v1.3 */
  roleType: AccessRoleType;
  /** Map of userId -> priority tier rank (1 = highest; equal numbers = shared equal-priority tier) */
  tiers: Record<string, number>;
  /** Matched or assigned users */
  users: User[];
  /** Optional map of userId -> membership source label */
  sourceLabels?: Record<string, string>;
  onChange: (nextTiers: Record<string, number>) => void;
  compact?: boolean;
}

/**
 * Tiered member priority ranking editor supporting equal-priority ties
 * (e.g. Parham and Sara both at Rank #1 share top priority, followed by Nima at Rank #2).
 * Applies to Cloud, Local, and Hybrid rules alike.
 */
export const MemberPriorityEditor: React.FC<MemberPriorityEditorProps> = ({
  roleType,
  tiers,
  users,
  sourceLabels,
  onChange,
  compact = false,
}) => {
  const { db, lang, latinDigits, tr, loc } = useApp();

  const userIds = users.map((u) => u.id);
  const reconciled = reconcileMemberPriorityTiers(userIds, tiers);
  const tierGroups = groupMembersByPriorityTier(reconciled, userIds);
  const maxRank = Math.max(1, tierGroups.length);
  const rankChoices = Array.from({ length: Math.min(users.length, maxRank + 1) }, (_, i) => i + 1);

  const ScopeIcon = roleType === 'mixed' ? Layers : roleType === 'local' ? Cpu : Cloud;
  const scopeLabel =
    roleType === 'mixed'
      ? tr('Cloud + Local Models', 'مدل‌های ابری و محلی')
      : roleType === 'local'
      ? tr('Local Models', 'مدل‌های محلی')
      : tr('Cloud AI Models', 'مدل‌های ابری');

  const handleRankSelect = (userId: string, rank: number) => {
    onChange(setMemberPriorityTier(reconciled, userId, rank));
  };

  return (
    <div
      data-testid="member-priority-editor"
      className="space-y-3.5 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Award className="h-4 w-4 text-[var(--m3-primary)]" />
            <h3 className="text-xs font-semibold text-[var(--m3-text)]">
              {tr('Member Priority Tiers (Supports Equal Ties)', 'رتبه‌بندی اولویت اعضا (با پشتیبانی از هم‌رتبگی)')}
            </h3>
            <span className="inline-flex items-center gap-1 rounded-md border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--m3-text-secondary)]">
              <ScopeIcon className="h-3 w-3 text-[var(--m3-primary)]" />
              <span>{scopeLabel}</span>
            </span>
          </div>
          <p className="flex items-start gap-1.5 text-[11.5px] text-[var(--m3-text-secondary)]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--m3-text-muted)]" />
            <span>
              {tr(
                'Assign each member a priority rank (#1 is highest). Placing two users at the same rank puts them in the same equal-priority tier ahead of lower ranks — applies to both Cloud rate pools and Local model queues.',
                'برای هر کاربر رتبه اولویت (#۱ بالاترین) تعیین کنید. قرار دادن دو کاربر در یک رتبه به معنای اولویت برابر در همان سطح پیش از رتبه‌های پایین‌تر است — برای مدل‌های ابری و محلی اعمال می‌شود.'
              )}
            </span>
          </p>
        </div>
      </div>

      {users.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--m3-outline)] bg-[var(--m3-surface)] px-4 py-5 text-center text-xs text-[var(--m3-text-muted)]">
          {tr(
            'Select at least one group, user, or dynamic condition above to assign member priority tiers.',
            'برای تنظیم رتبه‌بندی اولویت اعضا، ابتدا حداقل یک گروه، کاربر یا شرط در بالا انتخاب کنید.'
          )}
        </div>
      ) : (
        <>
          {/* Live Tier Summary Bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] px-3 py-2 text-[11px]">
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--m3-text-secondary)]">
              <Users className="h-3.5 w-3.5 text-[var(--m3-primary)]" />
              <span>{tr('Tier preview:', 'پیش‌نمایش سطوح:')}</span>
            </span>
            {tierGroups.map((tg) => {
              const names = tg.userIds
                .map((uid) => {
                  const u = users.find((x) => x.id === uid);
                  return u ? loc(u.name) : uid;
                })
                .join(lang === 'fa' ? '، ' : ', ');
              return (
                <span
                  key={tg.rank}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-medium ${
                    tg.rank === 1
                      ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                      : 'bg-[var(--m3-surface-low)] text-[var(--m3-text-secondary)]'
                  }`}
                >
                  <strong className="font-mono tabular-nums">
                    #{formatNum(tg.rank, lang, latinDigits)}
                  </strong>
                  <span>{names}</span>
                  {tg.userIds.length > 1 && (
                    <span className="text-[10px] opacity-80">
                      ({tr('equal', 'برابر')})
                    </span>
                  )}
                </span>
              );
            })}
          </div>

          {/* Tiered Member Rows */}
          <div className="space-y-2.5">
            {tierGroups.map((group) => (
              <div
                key={group.rank}
                className="overflow-hidden rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)]"
              >
                <div className="flex items-center justify-between border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)]/75 px-3.5 py-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex min-w-[28px] items-center justify-center rounded-md px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                        group.rank === 1
                          ? 'bg-[var(--m3-primary)] text-white'
                          : group.rank === 2
                          ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                          : 'bg-[var(--m3-surface-high)] text-[var(--m3-text-secondary)]'
                      }`}
                    >
                      #{formatNum(group.rank, lang, latinDigits)}
                    </span>
                    <span className="font-semibold text-[var(--m3-text)]">
                      {group.rank === 1
                        ? tr('Rank 1 · Top Priority Tier', 'رتبه ۱ · بالاترین سطح اولویت')
                        : tr(
                            `Rank ${formatNum(group.rank, lang, latinDigits)} · Priority Tier`,
                            `رتبه ${formatNum(group.rank, lang, latinDigits)} · سطح اولویت`
                          )}
                    </span>
                  </div>
                  <span className="text-[var(--m3-text-muted)]">
                    {group.userIds.length > 1
                      ? tr(
                          `${formatNum(group.userIds.length, lang, latinDigits)} members · equal priority`,
                          `${formatNum(group.userIds.length, lang, latinDigits)} عضو · اولویت برابر`
                        )
                      : tr('1 member', '۱ عضو')}
                  </span>
                </div>

                <ul className="divide-y divide-[var(--m3-outline-subtle)]">
                  {group.userIds.map((uid) => {
                    const user = users.find((u) => u.id === uid);
                    if (!user) return null;
                    const grp = db.groups.find((g) => g.id === user.groupId);
                    const userName = loc(user.name);
                    const currentRank = reconciled[user.id] || 1;
                    return (
                      <li
                        key={user.id}
                        className={`flex flex-wrap items-center justify-between gap-2.5 ${
                          compact ? 'px-3.5 py-2' : 'px-3.5 py-2.5'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              user.active && user.online
                                ? 'bg-[var(--m3-success)]'
                                : 'bg-[var(--m3-text-muted)]/40'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-[var(--m3-text)]">
                              {userName}
                            </div>
                            <div className="truncate text-[11px] text-[var(--m3-text-muted)]">
                              {loc(grp?.name) || tr('No group', 'بدون گروه')}
                              {sourceLabels?.[user.id] ? ` · ${sourceLabels[user.id]}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <label className="flex items-center gap-1.5 text-[11px] text-[var(--m3-text-secondary)]">
                            <span>{tr('Rank', 'رتبه')}</span>
                            <select
                              aria-label={tr(`Priority rank for ${userName}`, `رتبه اولویت ${userName}`)}
                              value={currentRank}
                              onChange={(e) => handleRankSelect(user.id, Number(e.target.value))}
                              className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--m3-text)] outline-none focus:border-[var(--m3-primary)]"
                            >
                              {rankChoices.map((r) => (
                                <option key={r} value={r}>
                                  {tr(`Rank #${r}`, `رتبه #${formatNum(r, lang, latinDigits)}`)}
                                  {r > maxRank ? ` (${tr('new tier', 'سطح جدید')})` : ''}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
