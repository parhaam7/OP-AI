import React, { useMemo } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  KeyRound,
  Layers,
  Shield,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  computeTotals,
  getActiveRolesForUser,
  getKeyRuleIds,
  getMemberCloudSpend,
  getMemberLocalTokens,
  getRoleModels,
  getUserRankInRole,
  getUserTotalAllocatedBudget,
  roleHasCloudModels,
  roleHasLocalModels,
  sortUserRolesByPriority,
} from '../domain/logic.ts';
import { DAY } from '../domain/seed.ts';
import { formatCompact, formatNum, formatUsd } from '../domain/i18n.ts';
import {
  EmptyState,
  ModelChips,
  PageHeader,
  UsageBar,
} from '../components/ui/Primitives.tsx';
import { RoleScheduleBadge } from '../components/ui/RoleScheduleBadge.tsx';

export const MyRulesPage: React.FC = () => {
  const {
    db,
    updateDb,
    currentUser,
    navigate,
    addAudit,
    showToast,
    lang,
    latinDigits,
    tr,
    loc,
  } = useApp();

  const now = Date.now();

  const orderedRoles = useMemo(() => {
    if (!currentUser) return [];
    const active = getActiveRolesForUser(db, currentUser.id, now);
    return sortUserRolesByPriority(active, currentUser.rulePriorityOrder);
  }, [db, currentUser, now]);

  const myKeys = useMemo(
    () => (currentUser ? db.keys.filter((k) => k.user === currentUser.id) : []),
    [db.keys, currentUser]
  );

  const budgetSummary = useMemo(
    () => (currentUser ? getUserTotalAllocatedBudget(db, currentUser.id, now) : null),
    [db, currentUser, now]
  );

  const my30dTotals = useMemo(() => {
    if (!currentUser) return computeTotals([]);
    return computeTotals(
      db.usage.filter((r) => r.user === currentUser.id && r.time >= now - 30 * DAY)
    );
  }, [db.usage, currentUser, now]);

  const movePersonalPriority = (roleId: string, direction: 'up' | 'down') => {
    if (!currentUser) return;
    const currentOrder = orderedRoles.map((r) => r.id);
    const idx = currentOrder.indexOf(roleId);
    if (idx === -1) return;
    const targetIdx =
      direction === 'up'
        ? Math.max(0, idx - 1)
        : Math.min(currentOrder.length - 1, idx + 1);
    if (targetIdx === idx) return;

    const nextOrder = [...currentOrder];
    const [moved] = nextOrder.splice(idx, 1);
    nextOrder.splice(targetIdx, 0, moved);

    updateDb((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === currentUser.id ? { ...u, rulePriorityOrder: nextOrder } : u
      ),
    }));
    const role = orderedRoles.find((r) => r.id === roleId);
    addAudit(
      'user.rule_priority',
      [
        `Updated personal rule priority for "${loc(role?.name)}" to #${targetIdx + 1}`,
        `اولویت شخصی قانون «${loc(role?.name)}» به رتبه #${targetIdx + 1} تغییر یافت`,
      ],
      { method: 'PATCH', targetUserId: currentUser.id }
    );
    showToast(
      tr(
        `Priority updated: "${loc(role?.name)}" is now #${targetIdx + 1}`,
        `اولویت به‌روزرسانی شد: «${loc(role?.name)}» اکنون #${formatNum(
          targetIdx + 1,
          lang,
          latinDigits
        )} است`
      )
    );
  };

  if (!currentUser) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={tr('My Rules', 'قوانین من')}
        subtitle={tr(
          'Inspect every AI rule assigned to your account, review budgets, schedules, linked API keys, and set your preferred rule priority order.',
          'تمامی قوانین اختصاص‌یافته به حساب خود، بودجه‌ها، زمان‌بندی، تعداد کلیدهای API و ترتیب اولویت دلخواه قوانین را مدیریت کنید.'
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('my-models')}
              className="m3-btn-outlined text-xs"
            >
              <Box className="h-4 w-4 text-[var(--m3-primary)]" />
              <span>{tr('My Models', 'مدل‌های من')}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('keys', undefined, 'create')}
              className="m3-btn-filled text-xs"
            >
              <KeyRound className="h-4 w-4" />
              <span>{tr('Create API Key', 'ساخت کلید API')}</span>
            </button>
          </div>
        }
      />

      {/* Personal Summary Strip */}
      <section className="m3-card grid divide-y divide-[var(--m3-outline-subtle)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x rtl:lg:divide-x-reverse">
        <div className="p-5">
          <div className="text-xs text-[var(--m3-text-secondary)]">
            {tr('Assigned Rules', 'قوانین اختصاص‌یافته')}
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--m3-text)]">
            {formatNum(orderedRoles.length, lang, latinDigits)}
          </div>
          <div className="mt-1 text-xs text-[var(--m3-text-muted)]">
            {tr('Ordered by your priority', 'مرتب‌شده بر اساس اولویت شما')}
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate('keys')}
          className="p-5 text-start transition-colors hover:bg-[var(--m3-surface-low)]/70"
        >
          <div className="text-xs text-[var(--m3-text-secondary)]">
            {tr('My API Keys', 'کلیدهای API من')}
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--m3-text)]">
            {formatNum(myKeys.filter((k) => k.active).length, lang, latinDigits)}
            <span className="text-sm font-medium text-[var(--m3-text-muted)]">
              {' '}
              / {formatNum(myKeys.length, lang, latinDigits)} {tr('total', 'کل')}
            </span>
          </div>
          <div className="mt-1 text-xs text-[var(--m3-primary)]">
            {tr('Manage keys →', 'مدیریت کلیدها ←')}
          </div>
        </button>

        <div className="p-5">
          <div className="text-xs text-[var(--m3-text-secondary)]">
            {tr('Total Allocated Daily Budget', 'مجموع بودجه روزانه')}
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--m3-text)] ltr-isolate">
            {budgetSummary && budgetSummary.totalDailyUsd > 0
              ? formatUsd(budgetSummary.totalDailyUsd, lang, latinDigits)
              : tr('Unlimited', 'نامحدود')}
          </div>
          <div className="mt-1 text-xs text-[var(--m3-text-muted)] tabular-nums ltr-isolate">
            {budgetSummary
              ? `${formatUsd(budgetSummary.usedDailyUsd, lang, latinDigits)} ${tr(
                  'spent today',
                  'مصرف امروز'
                )}`
              : '–'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-[var(--m3-text-secondary)]">
            {tr('30-Day Usage (Tokens & $)', 'مصرف ۳۰ روزه (توکن و دلار)')}
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--m3-text)]">
            {formatCompact(my30dTotals.tokens, lang, latinDigits)}{' '}
            <span className="text-xs font-medium text-[var(--m3-text-muted)]">
              {tr('tok', 'توکن')}
            </span>
          </div>
          <div className="mt-1 text-xs text-[var(--m3-text-muted)] tabular-nums ltr-isolate">
            {formatUsd(my30dTotals.cost, lang, latinDigits)} ·{' '}
            {formatNum(my30dTotals.count, lang, latinDigits)} {tr('req', 'درخواست')}
          </div>
        </div>
      </section>

      {orderedRoles.length === 0 ? (
        <div className="m3-card">
          <EmptyState
            title={tr('No active rules assigned', 'قانون فعالی به شما اختصاص نیافته است')}
            description={tr(
              'Contact your workspace administrator to be assigned to one or more AI access rules.',
              'برای دریافت دسترسی به قوانین هوش مصنوعی با مدیر سامانه تماس بگیرید.'
            )}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {orderedRoles.map((role, idx) => {
            const models = getRoleModels(db, role);
            const hasCloud = roleHasCloudModels(db, role);
            const hasLocal = roleHasLocalModels(db, role);
            const spentToday = getMemberCloudSpend(db, currentUser.id, role.id, DAY, now);
            const spent30d = getMemberCloudSpend(db, currentUser.id, role.id, 30 * DAY, now);
            const localTokensToday = getMemberLocalTokens(db, currentUser.id, role.id, DAY, now);

            const todayUsage = computeTotals(
              db.usage.filter(
                (r) => r.user === currentUser.id && r.roleId === role.id && r.time >= now - DAY
              )
            );
            const monthUsage = computeTotals(
              db.usage.filter(
                (r) =>
                  r.user === currentUser.id && r.roleId === role.id && r.time >= now - 30 * DAY
              )
            );
            const linkedKeys = myKeys.filter((k) => getKeyRuleIds(k).includes(role.id));
            const activeLinkedKeys = linkedKeys.filter((k) => k.active);
            const myTierRank = getUserRankInRole(role, currentUser.id);
            const membership = db.memberships.find(
              (m) => m.user === currentUser.id && m.roleId === role.id
            );

            return (
              <article
                key={role.id}
                data-testid={`my-rule-card-${role.id}`}
                className="m3-card p-5 space-y-4"
              >
                {/* Card Header + Priority Controls */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Priority Order Control */}
                    <div className="flex flex-col items-center gap-0.5 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2 py-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => movePersonalPriority(role.id, 'up')}
                        aria-label={tr(
                          `Move "${loc(role.name)}" higher priority`,
                          `افزایش اولویت «${loc(role.name)}»`
                        )}
                        className="rounded p-0.5 text-[var(--m3-text-secondary)] hover:bg-[var(--m3-surface)] hover:text-[var(--m3-primary)] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <span className="font-mono text-xs font-bold text-[var(--m3-primary)]">
                        #{formatNum(idx + 1, lang, latinDigits)}
                      </span>
                      <button
                        type="button"
                        disabled={idx === orderedRoles.length - 1}
                        onClick={() => movePersonalPriority(role.id, 'down')}
                        aria-label={tr(
                          `Move "${loc(role.name)}" lower priority`,
                          `کاهش اولویت «${loc(role.name)}»`
                        )}
                        className="rounded p-0.5 text-[var(--m3-text-secondary)] hover:bg-[var(--m3-surface)] hover:text-[var(--m3-primary)] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Shield className="h-4 w-4 shrink-0 text-[var(--m3-primary)]" />
                        <h2 className="font-display text-base font-semibold text-[var(--m3-text)]">
                          {loc(role.name)}
                        </h2>
                        <span className="rounded-md bg-[var(--m3-surface-high)] px-2 py-0.5 text-[11px] font-medium text-[var(--m3-text-secondary)]">
                          {role.type === 'mixed'
                            ? tr('Cloud + Local', 'ابری + محلی')
                            : role.type === 'local'
                            ? tr('Local Model', 'مدل محلی')
                            : tr('Cloud AI', 'هوش مصنوعی ابری')}
                        </span>
                        {myTierRank && (
                          <span className="rounded-md bg-[var(--m3-primary-container)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--m3-primary)]">
                            {tr(
                              `Member Tier #${myTierRank}`,
                              `رتبه عضویت #${formatNum(myTierRank, lang, latinDigits)}`
                            )}
                          </span>
                        )}
                      </div>
                      {role.notes && (
                        <p className="text-xs text-[var(--m3-text-secondary)]">
                          {role.notes}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[var(--m3-text-muted)]">
                        <span>
                          {formatNum(role.rpm, lang, latinDigits)} {tr('RPM', 'درخواست/دقیقه')}
                        </span>
                        <span>·</span>
                        <span>
                          {formatNum(models.length, lang, latinDigits)}{' '}
                          {tr('models', 'مدل')}
                        </span>
                        <span>·</span>
                        <span className="font-medium text-[var(--m3-text)]">
                          {formatNum(activeLinkedKeys.length, lang, latinDigits)}{' '}
                          {tr(
                            activeLinkedKeys.length === 1 ? 'API key linked' : 'API keys linked',
                            'کلید API متصل'
                          )}
                        </span>
                        {membership && (
                          <>
                            <span>·</span>
                            <span>
                              {tr('Expires', 'انقضا')}:{' '}
                              {new Date(membership.expires).toLocaleDateString()}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate('my-models')}
                      className="m3-btn-outlined px-3 py-1.5 text-xs"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>{tr('View Models', 'مشاهده مدل‌ها')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('keys')}
                      className="m3-btn-tonal px-3 py-1.5 text-xs"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>
                        {tr('Keys', 'کلیدها')} ({formatNum(linkedKeys.length, lang, latinDigits)})
                      </span>
                    </button>
                  </div>
                </div>

                {/* Schedule + Dual Usage Metrics */}
                <div className="grid gap-4 border-y border-[var(--m3-outline-subtle)] py-4 md:grid-cols-3">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--m3-text-muted)]">
                      {tr('Schedule Window', 'زمان‌بندی دسترسی')}
                    </div>
                    <RoleScheduleBadge
                      schedule={role.schedule}
                      roleActive={role.active}
                      variant="full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--m3-text-muted)]">
                      {tr("Today's Usage", 'مصرف امروز')}
                    </div>
                    <div className="font-mono text-sm font-semibold tabular-nums text-[var(--m3-text)]">
                      {formatCompact(todayUsage.tokens, lang, latinDigits)}{' '}
                      <span className="font-sans text-xs font-normal text-[var(--m3-text-muted)]">
                        {tr('tokens', 'توکن')}
                      </span>
                    </div>
                    <div className="font-mono text-xs text-[var(--m3-text-secondary)] tabular-nums ltr-isolate">
                      {formatUsd(todayUsage.cost, lang, latinDigits)} ·{' '}
                      {formatNum(todayUsage.count, lang, latinDigits)} {tr('req', 'درخواست')}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--m3-text-muted)]">
                      {tr('30-Day Usage', 'مصرف ۳۰ روزه')}
                    </div>
                    <div className="font-mono text-sm font-semibold tabular-nums text-[var(--m3-text)]">
                      {formatCompact(monthUsage.tokens, lang, latinDigits)}{' '}
                      <span className="font-sans text-xs font-normal text-[var(--m3-text-muted)]">
                        {tr('tokens', 'توکن')}
                      </span>
                    </div>
                    <div className="font-mono text-xs text-[var(--m3-text-secondary)] tabular-nums ltr-isolate">
                      {formatUsd(monthUsage.cost, lang, latinDigits)} ·{' '}
                      {formatNum(monthUsage.count, lang, latinDigits)} {tr('req', 'درخواست')}
                    </div>
                  </div>
                </div>

                {/* Budget Progress Bars */}
                <div className="grid gap-4 md:grid-cols-2">
                  {hasCloud && (
                    <UsageBar
                      label={tr('Cloud daily budget', 'بودجه روزانه ابری')}
                      used={spentToday}
                      cap={role.daily}
                      unit="usd"
                      windowType="daily"
                    />
                  )}
                  {hasCloud && role.monthly && (
                    <UsageBar
                      label={tr('Cloud monthly budget', 'بودجه ماهانه ابری')}
                      used={spent30d}
                      cap={role.monthly}
                      unit="usd"
                      windowType="monthly"
                    />
                  )}
                  {hasLocal && role.localLimits?.tokensPerDay && (
                    <UsageBar
                      label={tr('Local daily token quota', 'سهمیه روزانه توکن محلی')}
                      used={localTokensToday}
                      cap={role.localLimits.tokensPerDay}
                      unit="tokens"
                      windowType="daily"
                    />
                  )}
                </div>

                {/* Associated Models */}
                <div>
                  <div className="mb-1.5 text-[11px] font-medium text-[var(--m3-text-muted)]">
                    {tr('Models in this rule (click to copy ID)', 'مدل‌های این قانون (برای کپی کلیک کنید)')}
                  </div>
                  <ModelChips models={models} max={8} />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
