import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Cloud,
  Cpu,
  KeyRound,
  Plus,
  Server,
  Terminal,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  buildTimeSeriesBuckets,
  computeFleetResourceSummary,
  computeTotals,
  getActiveRolesForUser,
  getMemberCloudSpend,
  getMemberLocalRequests,
  getMemberLocalTokens,
  getPeriodBounds,
  getRoleModels,
  roleHasCloudModels,
  roleHasLocalModels,
} from '../domain/logic.ts';
import { DAY, HOUR } from '../domain/seed.ts';
import { formatCompact, formatNum, formatUsd } from '../domain/i18n.ts';
import type { HardwareUnitUtilization } from '../domain/logic.ts';
import {
  CopyField,
  ModelChips,
  PageHeader,
  SegmentedControl,
  UsageBar,
} from '../components/ui/Primitives.tsx';
import { TimeSeriesChart } from '../components/ui/Charts.tsx';
import { RoleScheduleBadge } from '../components/ui/RoleScheduleBadge.tsx';

type UnitFilter = 'all' | 'online' | 'offline';

const MeterRow: React.FC<{
  label: string;
  valueText: string;
  pct: number;
  tone?: 'primary' | 'success' | 'warning' | 'error' | 'muted';
}> = ({ label, valueText, pct, tone = 'primary' }) => {
  const clamped = Math.max(0, Math.min(100, pct));
  const fillClass =
    tone === 'error'
      ? 'bg-[var(--m3-error)]'
      : tone === 'warning'
      ? 'bg-[var(--m3-warning)]'
      : tone === 'success'
      ? 'bg-[var(--m3-success)]'
      : tone === 'muted'
      ? 'bg-[var(--m3-text-muted)]/35'
      : 'bg-[var(--m3-primary)]';

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-[var(--m3-text-secondary)]">{label}</span>
        <span className="font-mono text-[11.5px] font-semibold tabular-nums text-[var(--m3-text)] ltr-isolate">
          {valueText}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--m3-surface-high)]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${fillClass}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
};

export const DashboardPage: React.FC = () => {
  const {
    db,
    currentUser,
    isManagerOrAdmin,
    navigate,
    lang,
    latinDigits,
    tr,
    loc,
  } = useApp();

  const [unitFilter, setUnitFilter] = useState<UnitFilter>('all');
  const [activityMetric, setActivityMetric] = useState<'tokens' | 'requests'>('tokens');

  const now = Date.now();
  const [start7d, end7d] = useMemo(() => getPeriodBounds('7d', undefined, now), [now]);

  const fleet = useMemo(() => computeFleetResourceSummary(db, now), [db, now]);

  const scopedUsage7d = useMemo(() => {
    const base = isManagerOrAdmin
      ? db.usage
      : db.usage.filter((r) => r.user === currentUser?.id);
    return base.filter((r) => r.time >= start7d && r.time <= end7d);
  }, [db.usage, isManagerOrAdmin, currentUser?.id, start7d, end7d]);

  const totals7d = useMemo(() => computeTotals(scopedUsage7d), [scopedUsage7d]);
  const buckets7d = useMemo(
    () => buildTimeSeriesBuckets(scopedUsage7d, start7d, end7d, 'day'),
    [scopedUsage7d, start7d, end7d]
  );

  const cloudSources = useMemo(
    () =>
      db.sources
        .filter((s) => s.type === 'internet')
        .map((src) => {
          const rows = scopedUsage7d.filter((r) => r.source === src.id);
          const spend7d = rows.reduce((sum, r) => sum + r.cost, 0);
          const requests7d = rows.length;
          return { src, spend7d, requests7d };
        }),
    [db.sources, scopedUsage7d]
  );

  const filteredUnits = useMemo(() => {
    if (unitFilter === 'online') return fleet.units.filter((u) => u.isOperational);
    if (unitFilter === 'offline') return fleet.units.filter((u) => !u.isOperational);
    return fleet.units;
  }, [fleet.units, unitFilter]);

  /* Compact actionable alerts for Admins */
  const attentionItems = useMemo(() => {
    if (!isManagerOrAdmin) return [];
    const items: Array<{
      id: string;
      tone: 'error' | 'warn';
      title: string;
      detail: string;
      actionLabel: string;
      onAction: () => void;
    }> = [];

    for (const src of db.sources) {
      if (!src.healthy || !src.active) {
        items.push({
          id: `src-${src.id}`,
          tone: 'error',
          title: `${loc(src.name)} ${
            !src.healthy ? tr('is unreachable', 'در دسترس نیست') : tr('is paused', 'متوقف است')
          }`,
          detail: src.notes || src.url,
          actionLabel: tr('Inspect', 'بررسی'),
          onAction: () => navigate('model-detail', src.id),
        });
      }
    }

    for (const mem of db.memberships) {
      const role = db.roles.find((r) => r.id === mem.roleId);
      const user = db.users.find((u) => u.id === mem.user);
      if (!role || !user || !user.active || !role.active || mem.expires <= now) continue;
      if (role.daily) {
        const spent = getMemberCloudSpend(db, user.id, role.id, DAY, now);
        if (spent >= role.daily) {
          items.push({
            id: `cap-${mem.id}`,
            tone: 'warn',
            title: `${loc(user.name)} ${tr('reached daily spend cap', 'به سقف مصرف روزانه رسید')}`,
            detail: `${loc(role.name)} · ${formatUsd(spent, lang, latinDigits)} / ${formatUsd(
              role.daily,
              lang,
              latinDigits
            )}`,
            actionLabel: tr('View user', 'مشاهده کاربر'),
            onAction: () => navigate('user-detail', user.id),
          });
        }
      }
    }
    return items.slice(0, 2);
  }, [isManagerOrAdmin, db, loc, tr, navigate, now, lang, latinDigits]);

  const userActiveRoles = useMemo(
    () => (currentUser ? getActiveRolesForUser(db, currentUser.id, now) : []),
    [db, currentUser, now]
  );

  const onlineUsers = db.users.filter((u) => u.active && u.online).length;
  const activeUsers = db.users.filter((u) => u.active).length;
  const activeRolesCount = db.roles.filter((r) => r.active).length;

  const statusMeta = (status: HardwareUnitUtilization['status']) => {
    if (status === 'offline') {
      return {
        dot: 'bg-[var(--m3-error)]',
        text: 'text-[var(--m3-error)]',
        label: tr('Offline · Maintenance', 'آفلاین · در تعمیر'),
      };
    }
    if (status === 'standby') {
      return {
        dot: 'bg-[var(--m3-text-muted)]',
        text: 'text-[var(--m3-text-secondary)]',
        label: tr('Standby', 'آماده‌باش'),
      };
    }
    if (status === 'high') {
      return {
        dot: 'bg-[var(--m3-warning)]',
        text: 'text-[var(--m3-warning)]',
        label: tr('High load', 'بار بالا'),
      };
    }
    if (status === 'busy') {
      return {
        dot: 'bg-[var(--m3-primary)]',
        text: 'text-[var(--m3-primary)]',
        label: tr('Active · Balanced', 'فعال · متعادل'),
      };
    }
    return {
      dot: 'bg-[var(--m3-success)]',
      text: 'text-[var(--m3-success)]',
      label: tr('Online · Healthy', 'آنلاین · سالم'),
    };
  };

  /* ============================================================
     REGULAR USER VIEW ("My Home") — Preserved clean & action-first
     ============================================================ */
  if (!isManagerOrAdmin && currentUser) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={tr(
            `Welcome back, ${loc(currentUser.name)}`,
            `خوش آمدید، ${loc(currentUser.name)}`
          )}
          subtitle={tr(
            'Your assigned AI access, personal gateway endpoint, and live usage.',
            'دسترسی‌های هوش مصنوعی، نشانی درگاه شخصی و مصرف لحظه‌ای شما.'
          )}
          actions={
            <button
              type="button"
              onClick={() => navigate('keys')}
              className="m3-btn-filled text-xs"
            >
              <KeyRound className="h-4 w-4" />
              <span>{tr('My API Keys', 'کلیدهای من')}</span>
            </button>
          }
        />

        <section className="space-y-4">
          <div className="m3-card p-5">
            <div className="grid gap-4 lg:grid-cols-[1.2fr_auto] lg:items-end">
              <CopyField
                label={tr(
                  'Your On-Premise API Gateway Base URL',
                  'نشانی پایه درگاه API درون‌سازمانی شما'
                )}
                value={db.settings.gateway}
                hint={tr(
                  'Use this Base URL with any of your personal API keys in Claude Code, Codex CLI, or OpenCode.',
                  'از این نشانی همراه با کلید شخصی خود در ابزارهایی مثل Claude Code، Codex CLI یا OpenCode استفاده کنید.'
                )}
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('keys', undefined, 'use-guide')}
                  className="m3-btn-outlined text-xs"
                >
                  <Terminal className="h-4 w-4 text-[var(--m3-primary)]" />
                  <span>{tr('Use Key Guide', 'راهنمای اتصال')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('keys', undefined, 'create')}
                  className="m3-btn-filled text-xs"
                >
                  <Plus className="h-4 w-4" />
                  <span>{tr('Create API Key', 'ساخت کلید API')}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {userActiveRoles.map((role) => {
              const models = getRoleModels(db, role);
              const hasCloud = roleHasCloudModels(db, role);
              const hasLocal = roleHasLocalModels(db, role);
              const spentToday = getMemberCloudSpend(db, currentUser.id, role.id, DAY, now);
              const localTokensDay = getMemberLocalTokens(db, currentUser.id, role.id, DAY, now);
              const localTokensHour = getMemberLocalTokens(db, currentUser.id, role.id, HOUR, now);
              const localReqToday = getMemberLocalRequests(db, currentUser.id, role.id, DAY, now);
              const myPriority =
                hasLocal && role.localPriorityOrder
                  ? role.localPriorityOrder.indexOf(currentUser.id) + 1
                  : 0;
              return (
                <div key={role.id} className="m3-card p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-base font-semibold text-[var(--m3-text)]">
                          {loc(role.name)}
                        </h2>
                        {myPriority > 0 && (
                          <span className="font-mono text-[11px] font-semibold text-[var(--m3-success)]">
                            ·{' '}
                            {tr(
                              `Priority #${myPriority}`,
                              `اولویت #${formatNum(myPriority, lang, latinDigits)}`
                            )}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--m3-text-secondary)]">
                        {role.type === 'mixed'
                          ? tr('Cloud + Local Models', 'مدل‌های ابری و محلی')
                          : role.type === 'local'
                          ? tr('Local GPU Models', 'مدل‌های محلی GPU')
                          : tr('Cloud AI Models', 'مدل‌های ابری')}
                        {' · '}
                        {formatNum(role.rpm, lang, latinDigits)} {tr('RPM', 'درخواست/دقیقه')}
                      </p>
                      <div className="mt-1">
                        <RoleScheduleBadge
                          schedule={role.schedule}
                          roleActive={role.active}
                          variant="compact"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('keys')}
                      className="text-xs font-semibold text-[var(--m3-primary)] hover:underline"
                    >
                      {tr('Keys →', 'کلیدها ←')}
                    </button>
                  </div>

                  <div>
                    <div className="mb-1.5 text-[11px] font-medium text-[var(--m3-text-muted)]">
                      {tr('Allowed models (click to copy ID)', 'مدل‌های مجاز (برای کپی کلیک کنید)')}
                    </div>
                    <ModelChips models={models} max={5} />
                  </div>

                  <div className="space-y-3 pt-1">
                    {hasCloud && (
                      <UsageBar
                        label={tr('Cloud spend today', 'مصرف ابری امروز')}
                        used={spentToday}
                        cap={role.daily}
                        unit="usd"
                        windowType="daily"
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
                        used={localReqToday}
                        cap={role.localDailyRequests}
                        unit="requests"
                        windowType="daily"
                      />
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="m3-card p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--m3-text)]">
                {tr('Your 7-Day Activity', 'فعالیت ۷ روزه شما')}
              </h2>
              <p className="text-xs text-[var(--m3-text-muted)]">
                {formatNum(totals7d.count, lang, latinDigits)} {tr('requests', 'درخواست')} ·{' '}
                {formatCompact(totals7d.tokens, lang, latinDigits)} {tr('tokens', 'توکن')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('usage')}
              className="text-xs font-semibold text-[var(--m3-primary)] hover:underline"
            >
              {tr('Full usage →', 'گزارش کامل ←')}
            </button>
          </div>
          <TimeSeriesChart
            buckets={buckets7d}
            metric="tokens"
            chartType="area"
            granularity="day"
          />
        </section>
      </div>
    );
  }

  /* ============================================================
     ADMIN / MANAGER VIEW — Minimal Conceptual Resource Overview
     ============================================================ */
  const fleetHealthTone =
    fleet.onlineUnits === 0
      ? 'text-[var(--m3-error)]'
      : fleet.avgComputePct >= 80 || fleet.vramUtilizationPct >= 85
      ? 'text-[var(--m3-warning)]'
      : fleet.avgComputePct >= 55
      ? 'text-[var(--m3-primary)]'
      : 'text-[var(--m3-success)]';

  const fleetHealthLabel =
    fleet.onlineUnits === 0
      ? tr('Offline', 'آفلاین')
      : fleet.avgComputePct >= 80 || fleet.vramUtilizationPct >= 85
      ? tr('High Load', 'بار بالا')
      : fleet.avgComputePct >= 55
      ? tr('Balanced', 'متعادل')
      : tr('Healthy', 'سالم');

  return (
    <div className="space-y-6">
      <PageHeader
        title={tr('Resource Overview', 'نمای کلی منابع')}
        subtitle={tr(
          'Monitor available hardware units, live utilization, and the model classes your infrastructure can run.',
          'واحدهای سخت‌افزاری، میزان استفاده لحظه‌ای و رده مدل‌هایی که زیرساخت شما قادر به اجرای آن است را رصد کنید.'
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('models', undefined, 'add')}
              className="m3-btn-tonal text-xs"
            >
              <Server className="h-4 w-4" />
              <span>{tr('Add Hardware', 'افزودن سخت‌افزار')}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('role-wizard')}
              className="m3-btn-filled text-xs"
            >
              <Plus className="h-4 w-4" />
              <span>{tr('New Rule', 'قانون جدید')}</span>
            </button>
          </div>
        }
      />

      {/* 1. CONCEPTUAL RESOURCE STATUS STRIP (Single calm M3 surface, 4 hairline-divided metrics) */}
      <section
        data-testid="resource-overview-strip"
        className="m3-card grid divide-y divide-[var(--m3-outline-subtle)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x rtl:lg:divide-x-reverse"
      >
        <div className="p-5">
          <div className="text-xs font-medium text-[var(--m3-text-secondary)]">
            {tr('Hardware Fleet', 'ناوگان سخت‌افزاری')}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold tabular-nums text-[var(--m3-text)]">
              {formatNum(fleet.onlineUnits, lang, latinDigits)}
              <span className="text-base font-medium text-[var(--m3-text-muted)]">
                /{formatNum(fleet.totalUnits, lang, latinDigits)}
              </span>
            </span>
            <span className="text-xs font-medium text-[var(--m3-success)]">
              {tr('units online', 'واحد آنلاین')}
            </span>
          </div>
          <div className="mt-1.5 text-xs text-[var(--m3-text-muted)] tabular-nums">
            {formatNum(fleet.onlineGpus, lang, latinDigits)} {tr('GPUs', 'GPU')} ·{' '}
            {formatNum(fleet.onlineVramGb, lang, latinDigits)} GB {tr('active VRAM', 'VRAM فعال')}
          </div>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--m3-text-secondary)]">
            <span>{tr('Live Utilization', 'میزان استفاده لحظه‌ای')}</span>
            <span className={`font-semibold ${fleetHealthTone}`}>{fleetHealthLabel}</span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-2.5">
            <span className="font-display text-2xl font-bold tabular-nums text-[var(--m3-text)]">
              {formatNum(fleet.avgComputePct, lang, latinDigits)}%
            </span>
            <span className="text-xs text-[var(--m3-text-muted)] tabular-nums">
              {tr('GPU', 'پردازنده')} · {formatNum(fleet.vramUtilizationPct, lang, latinDigits)}% VRAM
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--m3-surface-high)]">
            <div
              className="h-full rounded-full bg-[var(--m3-primary)] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(fleet.avgComputePct, fleet.vramUtilizationPct))}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate('models')}
          className="group p-5 text-start transition-colors hover:bg-[var(--m3-surface-low)]/70"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--m3-text-secondary)]">
            <span>{tr('Available Models', 'مدل‌های در دسترس')}</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[var(--m3-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold tabular-nums text-[var(--m3-text)]">
              {formatNum(fleet.availableModelsCount, lang, latinDigits)}
            </span>
            <span className="text-xs text-[var(--m3-text-muted)]">
              {tr('ready now', 'آماده استفاده')}
            </span>
          </div>
          <div className="mt-1.5 text-xs text-[var(--m3-text-muted)] tabular-nums">
            {formatNum(fleet.availableLocalModelsCount, lang, latinDigits)} {tr('local', 'محلی')} ·{' '}
            {formatNum(fleet.availableCloudModelsCount, lang, latinDigits)} {tr('cloud', 'ابری')}
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('users')}
          className="group p-5 text-start transition-colors hover:bg-[var(--m3-surface-low)]/70"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--m3-text-secondary)]">
            <span>{tr('Workspace Pulse', 'نبض فضای کاری')}</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[var(--m3-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold tabular-nums text-[var(--m3-text)]">
              {formatNum(onlineUsers, lang, latinDigits)}
              <span className="text-base font-medium text-[var(--m3-text-muted)]">
                /{formatNum(activeUsers, lang, latinDigits)}
              </span>
            </span>
            <span className="text-xs text-[var(--m3-text-muted)]">
              {tr('users online', 'کاربر آنلاین')}
            </span>
          </div>
          <div className="mt-1.5 text-xs text-[var(--m3-text-muted)] tabular-nums">
            {formatNum(activeRolesCount, lang, latinDigits)} {tr('active rules', 'قانون فعال')} ·{' '}
            <span className="ltr-isolate">{formatUsd(totals7d.cost, lang, latinDigits)}</span>{' '}
            {tr('7d cloud', 'ابری ۷روز')}
          </div>
        </button>
      </section>

      {/* 2. COMPACT ATTENTION NOTICE (Only shown when action is needed) */}
      {attentionItems.length > 0 && (
        <section className="m3-card px-5 py-3.5">
          <div className="divide-y divide-[var(--m3-outline-subtle)]">
            {attentionItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-2 py-2 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertTriangle
                    className={`h-4 w-4 shrink-0 ${
                      item.tone === 'error'
                        ? 'text-[var(--m3-error)]'
                        : 'text-[var(--m3-warning)]'
                    }`}
                  />
                  <div className="min-w-0 text-xs">
                    <span className="font-semibold text-[var(--m3-text)]">{item.title}</span>
                    <span className="mx-1.5 text-[var(--m3-text-muted)]">·</span>
                    <span className="text-[var(--m3-text-secondary)]">{item.detail}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={item.onAction}
                  className="shrink-0 self-start text-xs font-semibold text-[var(--m3-primary)] hover:underline sm:self-center"
                >
                  {item.actionLabel} →
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. PRIMARY FOCAL SECTION: HARDWARE UNITS, UTILIZATION & MODEL CAPABILITIES */}
      <section data-testid="hardware-fleet-section" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--m3-text)]">
              {tr('Hardware Units & Model Capabilities', 'واحدهای سخت‌افزاری و توانمندی اجرای مدل')}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--m3-text-secondary)]">
              {tr(
                'Live resource utilization alongside the model classes each hardware unit is capable of running.',
                'میزان مصرف لحظه‌ای هر واحد سخت‌افزاری در کنار رده مدل‌هایی که این سخت‌افزار توان اجرای آن‌ها را دارد.'
              )}
            </p>
          </div>
          <SegmentedControl
            size="sm"
            value={unitFilter}
            onChange={setUnitFilter}
            options={[
              {
                id: 'all',
                label: `${tr('All', 'همه')} (${formatNum(fleet.totalUnits, lang, latinDigits)})`,
              },
              {
                id: 'online',
                label: `${tr('Online', 'آنلاین')} (${formatNum(fleet.onlineUnits, lang, latinDigits)})`,
              },
              {
                id: 'offline',
                label: `${tr('Offline', 'آفلاین')} (${formatNum(fleet.offlineUnits, lang, latinDigits)})`,
              },
            ]}
          />
        </div>

        {filteredUnits.length === 0 ? (
          <div className="m3-card p-8 text-center">
            <p className="text-sm font-medium text-[var(--m3-text)]">
              {tr('No hardware units match this filter.', 'واحد سخت‌افزاری با این فیلتر یافت نشد.')}
            </p>
            <button
              type="button"
              onClick={() => setUnitFilter('all')}
              className="mt-3 text-xs font-semibold text-[var(--m3-primary)] hover:underline"
            >
              {tr('Show all hardware units', 'نمایش همه واحدهای سخت‌افزاری')}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredUnits.map((unit) => {
              const meta = statusMeta(unit.status);
              const gpuLabel =
                unit.spec.gpuCount > 0
                  ? `${formatNum(unit.spec.gpuCount, lang, latinDigits)}× ${unit.spec.gpuModel}`
                  : unit.spec.gpuModel;
              const computeTone = !unit.isOperational
                ? 'muted'
                : unit.gpuUtilizationPct >= 80
                ? 'warning'
                : 'primary';
              const vramTone = !unit.isOperational
                ? 'muted'
                : unit.vramPct >= 85
                ? 'warning'
                : 'success';

              return (
                <article
                  key={unit.source.id}
                  data-testid={`hardware-unit-${unit.source.id}`}
                  className="m3-card overflow-hidden"
                >
                  <div className="grid divide-y divide-[var(--m3-outline-subtle)] lg:grid-cols-[1fr_1.15fr] lg:divide-x lg:divide-y-0 rtl:lg:divide-x-reverse">
                    {/* LEFT: Hardware Specs + Live Resource Utilization + Currently Running */}
                    <div className="flex flex-col justify-between gap-5 p-5 sm:p-6">
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Cpu className="h-4 w-4 shrink-0 text-[var(--m3-primary)]" />
                              <h3 className="font-display text-base font-semibold text-[var(--m3-text)]">
                                {loc(unit.source.name)}
                              </h3>
                            </div>
                            <p className="mt-1 text-xs text-[var(--m3-text-secondary)] ltr-isolate">
                              {gpuLabel} · {formatNum(unit.spec.vramGb, lang, latinDigits)} GB VRAM ·{' '}
                              {formatNum(unit.spec.cpuCores, lang, latinDigits)} vCPU ·{' '}
                              {formatNum(unit.spec.ramGb, lang, latinDigits)} GB RAM
                            </p>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold ${meta.text}`}
                          >
                            <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                            <span>{meta.label}</span>
                          </span>
                        </div>

                        {/* Live Utilization Meters */}
                        <div className="space-y-3 pt-1">
                          <MeterRow
                            label={tr('Compute (GPU)', 'پردازش (GPU)')}
                            valueText={
                              unit.isOperational
                                ? `${formatNum(unit.gpuUtilizationPct, lang, latinDigits)}%`
                                : tr('0% (offline)', '۰٪ (آفلاین)')
                            }
                            pct={unit.gpuUtilizationPct}
                            tone={computeTone}
                          />
                          <MeterRow
                            label={tr('VRAM Memory', 'حافظه VRAM')}
                            valueText={
                              unit.vramTotalGb > 0
                                ? `${formatNum(unit.vramUsedGb, lang, latinDigits)} / ${formatNum(
                                    unit.vramTotalGb,
                                    lang,
                                    latinDigits
                                  )} GB (${formatNum(unit.vramPct, lang, latinDigits)}%)`
                                : tr('CPU-only node', 'فقط CPU')
                            }
                            pct={unit.vramPct}
                            tone={vramTone}
                          />
                          <MeterRow
                            label={tr('Host RAM & Streams', 'رم میزبان و هم‌زمانی')}
                            valueText={`${formatNum(unit.activeStreams, lang, latinDigits)}/${formatNum(
                              unit.maxStreams,
                              lang,
                              latinDigits
                            )} ${tr('streams', 'جریان')} · ${formatNum(
                              unit.ramPct,
                              lang,
                              latinDigits
                            )}% RAM`}
                            pct={
                              unit.isOperational
                                ? Math.round((unit.activeStreams / Math.max(1, unit.maxStreams)) * 100)
                                : 0
                            }
                            tone={unit.isOperational ? 'primary' : 'muted'}
                          />
                        </div>
                      </div>

                      {/* Quiet footer: Currently running models (distinct from potential capabilities) */}
                      <div className="border-t border-[var(--m3-outline-subtle)] pt-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                          <span className="font-medium text-[var(--m3-text-muted)]">
                            {unit.isOperational
                              ? tr('Currently running', 'در حال اجرا')
                              : tr('Configured (paused)', 'پیکربندی‌شده (متوقف)')}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--m3-text-muted)] tabular-nums ltr-isolate">
                            {formatCompact(unit.benchmark.hourlyTokenPool, lang, latinDigits)}{' '}
                            {tr('tok/hr pool', 'توکن/ساعت')}
                          </span>
                        </div>
                        <div className="mt-1.5 font-mono text-xs text-[var(--m3-text)] ltr-isolate">
                          {unit.runningModels.length > 0
                            ? unit.runningModels.join('  ·  ')
                            : tr('No models loaded', 'مدلی بارگذاری نشده')}
                        </div>
                      </div>
                    </div>

                    {/* RIGHT: Potential Capabilities — What Types of Models This Hardware Can Run */}
                    <div className="flex flex-col justify-between gap-4 bg-[var(--m3-surface-low)]/45 p-5 sm:p-6">
                      <div className="space-y-3.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--m3-text-muted)]">
                            {tr('What this hardware can run', 'توانمندی اجرای مدل روی این سخت‌افزار')}
                          </span>
                          <span className="font-display text-sm font-semibold text-[var(--m3-primary)]">
                            {loc(unit.capabilities.maxModelClass)}
                          </span>
                        </div>

                        <p className="text-xs leading-relaxed text-[var(--m3-text-secondary)]">
                          {loc(unit.capabilities.summary)}
                        </p>

                        <div className="divide-y divide-[var(--m3-outline-subtle)] border-t border-[var(--m3-outline-subtle)]">
                          {unit.capabilities.capabilities.map((cap) => (
                            <div
                              key={cap.id}
                              className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-[var(--m3-text)]">
                                  {loc(cap.label)}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                                  {cap.examples}
                                </div>
                              </div>
                              <div className="shrink-0 font-mono text-[11px] font-semibold text-[var(--m3-text-secondary)] tabular-nums ltr-isolate">
                                {loc(cap.sizeRange)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1 text-xs">
                        <span className="text-[var(--m3-text-muted)]">
                          {unit.source.provider}
                        </span>
                        <button
                          type="button"
                          onClick={() => navigate('model-detail', unit.source.id)}
                          className="inline-flex items-center gap-1 font-semibold text-[var(--m3-primary)] hover:underline"
                        >
                          <span>{tr('Inspect & calibrate', 'بررسی و کالیبراسیون')}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. CONCEPTUAL SECONDARY ROW: Cloud Providers + Minimal 7-Day Activity */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Cloud Providers Conceptual Summary */}
        <div className="m3-card flex flex-col justify-between p-6 lg:col-span-5">
          <div>
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cloud className="h-4 w-4 text-[var(--m3-primary)]" />
                <h2 className="font-display text-base font-semibold text-[var(--m3-text)]">
                  {tr('Cloud Providers', 'سرویس‌های ابری')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('models')}
                className="text-xs font-semibold text-[var(--m3-primary)] hover:underline"
              >
                {tr('Manage', 'مدیریت')} →
              </button>
            </div>

            <div className="divide-y divide-[var(--m3-outline-subtle)]">
              {cloudSources.map(({ src, spend7d, requests7d }) => {
                const isReady = src.active && src.healthy;
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => navigate('model-detail', src.id)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-[var(--m3-surface-low)]/70 -mx-2 px-2 rounded-xl"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            isReady ? 'bg-[var(--m3-success)]' : 'bg-[var(--m3-error)]'
                          }`}
                        />
                        <span className="truncate text-sm font-semibold text-[var(--m3-text)]">
                          {loc(src.name)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--m3-text-muted)]">
                        {formatNum(src.models.length, lang, latinDigits)}{' '}
                        {tr(
                          src.models.length === 1 ? 'model ready' : 'models ready',
                          'مدل آماده'
                        )}{' '}
                        · {formatNum(requests7d, lang, latinDigits)} {tr('req (7d)', 'درخواست')}
                      </div>
                    </div>
                    <div className="shrink-0 text-end">
                      <div className="font-mono text-xs font-semibold tabular-nums text-[var(--m3-text)] ltr-isolate">
                        {formatUsd(spend7d, lang, latinDigits)}
                      </div>
                      <div className="text-[11px] text-[var(--m3-text-muted)]">
                        {tr('7d spend', 'هزینه ۷روز')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 border-t border-[var(--m3-outline-subtle)] pt-3 text-xs text-[var(--m3-text-muted)]">
            {tr(
              `${fleet.cloudProvidersOnline} of ${fleet.cloudProvidersTotal} cloud providers connected for overflow & frontier access.`,
              `${formatNum(fleet.cloudProvidersOnline, lang, latinDigits)} از ${formatNum(
                fleet.cloudProvidersTotal,
                lang,
                latinDigits
              )} سرویس ابری برای ظرفیت مکمل متصل است.`
            )}
          </div>
        </div>

        {/* Minimal 7-Day Activity Overview */}
        <div className="m3-card p-6 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--m3-text)]">
                {tr('7-Day Resource Activity', 'روند ۷ روزه فعالیت منابع')}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--m3-text-muted)] tabular-nums">
                {formatNum(totals7d.count, lang, latinDigits)} {tr('requests', 'درخواست')} ·{' '}
                {formatCompact(totals7d.tokens, lang, latinDigits)} {tr('tokens', 'توکن')} ·{' '}
                <span className="ltr-isolate">
                  {formatNum(totals7d.latency, lang, latinDigits)} ms
                </span>{' '}
                {tr('avg', 'میانگین')}
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <SegmentedControl
                size="sm"
                value={activityMetric}
                onChange={setActivityMetric}
                options={[
                  { id: 'tokens', label: tr('Tokens', 'توکن') },
                  { id: 'requests', label: tr('Requests', 'درخواست') },
                ]}
              />
              <button
                type="button"
                onClick={() => navigate('usage')}
                className="text-xs font-semibold text-[var(--m3-primary)] hover:underline whitespace-nowrap"
              >
                {tr('Full analytics →', 'گزارش کامل ←')}
              </button>
            </div>
          </div>
          <TimeSeriesChart
            buckets={buckets7d}
            metric={activityMetric}
            chartType="area"
            granularity="day"
          />
        </div>
      </section>
    </div>
  );
};
