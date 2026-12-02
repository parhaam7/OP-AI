import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Filter,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  buildTimeSeriesBuckets,
  buildUsageCsv,
  computeDistribution,
  computeTotals,
  defaultGranularityForPeriod,
  getActiveRolesForUser,
  getPeriodBounds,
  rankUsers,
} from '../domain/logic.ts';
import {
  formatCompact,
  formatDate,
  formatNum,
  formatUsd,
  PERIOD_OPTIONS,
} from '../domain/i18n.ts';
import type {
  ChartGranularity,
  ChartMetric,
  DistributionDimension,
  PeriodPreset,
  UsageRecord,
} from '../domain/types.ts';
import {
  ConfirmModal,
  Drawer,
  EmptyState,
  PageHeader,
  SegmentedControl,
} from '../components/ui/Primitives.tsx';
import { DistributionChart, TimeSeriesChart } from '../components/ui/Charts.tsx';
import { TablePagination, usePagination } from '../components/ui/Pagination.tsx';

export const UsagePage: React.FC<{ initialKeyId?: string }> = ({ initialKeyId }) => {
  const {
    db,
    updateDb,
    currentUser,
    isAdmin,
    isManagerOrAdmin,
    navigate,
    addAudit,
    showToast,
    downloadFile,
    lang,
    latinDigits,
    tr,
    loc,
  } = useApp();

  // Timeframe & chart controls
  const [period, setPeriod] = useState<PeriodPreset>('7d');
  const [customSince, setCustomSince] = useState('');
  const [customUntil, setCustomUntil] = useState('');
  const [granularityOverride, setGranularityOverride] = useState<ChartGranularity | null>(null);
  const [metric, setMetric] = useState<ChartMetric>('tokens');
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const [distDim, setDistDim] = useState<DistributionDimension>('model');
  const [distMode, setDistMode] = useState<'donut' | 'bars'>('donut');

  // Two-tier filters (Tier 1 primary + Tier 2 expandable granular sub2api filters)
  const [userFilter, setUserFilter] = useState('all');
  const [groupFilter, setGroupFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [modelFilter, setModelFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [keyFilter, setKeyFilter] = useState(initialKeyId || 'all');

  useEffect(() => {
    if (initialKeyId) {
      setKeyFilter(initialKeyId);
    }
  }, [initialKeyId]);

  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [reqTypeFilter, setReqTypeFilter] = useState<'all' | 'stream' | 'sync'>('all');
  const [reqKindFilter, setReqKindFilter] = useState<'all' | 'inference' | 'compaction'>('all');
  const [billingModeFilter, setBillingModeFilter] = useState<'all' | 'cloud' | 'local'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | '200' | '429' | '503'>('all');
  const [ipQuery, setIpQuery] = useState('');
  const [minLatency, setMinLatency] = useState('');

  // Tabs & Drawers
  const [tab, setTab] = useState<'requests' | 'errors' | 'ranking'>('requests');
  const [rankSort, setRankSort] = useState<'tokens' | 'requests' | 'cost'>('tokens');
  const [rankLimit, setRankLimit] = useState(20);
  const [inspectRow, setInspectRow] = useState<UsageRecord | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const now = Date.now();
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

  const granularity = granularityOverride || defaultGranularityForPeriod(period);

  const allModels = useMemo(() => {
    const scoped = isManagerOrAdmin
      ? db.usage
      : db.usage.filter((r) => r.user === currentUser?.id);
    return [...new Set(scoped.map((r) => r.model))].sort();
  }, [db.usage, isManagerOrAdmin, currentUser?.id]);

  const filterableKeys = useMemo(() => {
    if (!isManagerOrAdmin) {
      return db.keys.filter((k) => k.user === currentUser?.id);
    }
    if (userFilter !== 'all') {
      return db.keys.filter((k) => k.user === userFilter);
    }
    return db.keys;
  }, [db.keys, isManagerOrAdmin, currentUser?.id, userFilter]);

  const filterableRoles = useMemo(() => {
    if (isManagerOrAdmin) return db.roles;
    if (!currentUser) return [];
    const active = getActiveRolesForUser(db, currentUser.id, now);
    const activeIds = new Set(active.map((r) => r.id));
    const usedIds = new Set(
      db.usage.filter((r) => r.user === currentUser.id).map((r) => r.roleId)
    );
    return db.roles.filter((r) => activeIds.has(r.id) || usedIds.has(r.id));
  }, [db, isManagerOrAdmin, currentUser, now]);

  const filteredRows = useMemo(() => {
    const minLat = Number(minLatency) || 0;
    const ipQ = ipQuery.trim().toLowerCase();
    return db.usage.filter((r) => {
      if (!isManagerOrAdmin && r.user !== currentUser?.id) return false;
      if (r.time < start || r.time > end) return false;
      if (userFilter !== 'all' && r.user !== userFilter) return false;
      if (groupFilter !== 'all') {
        const u = db.users.find((x) => x.id === r.user);
        if (u?.groupId !== groupFilter) return false;
      }
      if (roleFilter !== 'all' && r.roleId !== roleFilter) return false;
      if (modelFilter !== 'all' && r.model !== modelFilter) return false;
      if (sourceFilter !== 'all' && r.source !== sourceFilter) return false;
      if (keyFilter !== 'all' && r.key !== keyFilter) return false;
      if (reqTypeFilter !== 'all' && r.type !== reqTypeFilter) return false;
      if (reqKindFilter !== 'all' && r.kind !== reqKindFilter) return false;
      if (billingModeFilter === 'cloud' && r.sourceType !== 'internet') return false;
      if (billingModeFilter === 'local' && r.sourceType !== 'local') return false;
      if (statusFilter !== 'all' && String(r.status) !== statusFilter) return false;
      if (ipQ && !r.ip.toLowerCase().includes(ipQ)) return false;
      if (minLat > 0 && r.latency < minLat) return false;
      return true;
    });
  }, [
    db.usage,
    db.users,
    isManagerOrAdmin,
    currentUser?.id,
    start,
    end,
    userFilter,
    groupFilter,
    roleFilter,
    modelFilter,
    sourceFilter,
    keyFilter,
    reqTypeFilter,
    reqKindFilter,
    billingModeFilter,
    statusFilter,
    ipQuery,
    minLatency,
  ]);

  const errorRows = useMemo(() => filteredRows.filter((r) => r.status !== 200), [filteredRows]);
  const totals = useMemo(() => computeTotals(filteredRows), [filteredRows]);
  const buckets = useMemo(
    () => buildTimeSeriesBuckets(filteredRows, start, end, granularity),
    [filteredRows, start, end, granularity]
  );
  const distItems = useMemo(
    () => computeDistribution(db, filteredRows, distDim, metric, lang),
    [db, filteredRows, distDim, metric, lang]
  );
  const ranked = useMemo(
    () =>
      rankUsers(filteredRows, rankSort === 'requests' ? 'count' : rankSort).slice(0, rankLimit),
    [filteredRows, rankSort, rankLimit]
  );

  const activeRequestRows = tab === 'errors' ? errorRows : filteredRows;
  const requestsPagination = usePagination(activeRequestRows);
  const rankingPagination = usePagination(ranked);

  const handleExport = (ext: 'csv' | 'xls') => {
    const csv = buildUsageCsv(db, filteredRows, isManagerOrAdmin, lang);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(
      `usage-${stamp}.${ext === 'xls' ? 'csv' : 'csv'}`,
      csv,
      'text/csv;charset=utf-8'
    );
    showToast(tr(`Exported ${filteredRows.length} usage records`, `${formatNum(filteredRows.length, lang, latinDigits)} رکورد مصرف ذخیره شد`));
  };

  const handleClearMatching = () => {
    const ids = new Set(filteredRows.map((r) => r.id));
    updateDb((prev) => ({
      ...prev,
      usage: prev.usage.filter((r) => !ids.has(r.id)),
    }));
    addAudit('usage.clear', [
      `Cleared ${ids.size} matching usage record(s)`,
      `پاکسازی ${ids.size} رکورد مصرف`,
    ], { method: 'DELETE' });
    showToast(tr(`Cleared ${ids.size} records`, `${formatNum(ids.size, lang, latinDigits)} رکورد پاک شد`));
    setClearConfirmOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={isManagerOrAdmin ? tr('Current Usage', 'مصرف جاری') : tr('My Usage', 'مصرف من')}
        subtitle={tr(
          'Transparent minute-to-month analytics across models, rules, groups, and live requests.',
          'تحلیل شفاف مصرف از مقیاس دقیقه‌ای تا ماهانه بر اساس مدل، قانون، گروه و درخواست‌ها.'
        )}
        actions={
          <>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="m3-btn-outlined inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{tr('Export CSV / Excel', 'خروجی CSV / اکسل')}</span>
            </button>
            {isAdmin && filteredRows.length > 0 && (
              <button
                type="button"
                onClick={() => setClearConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--m3-error)]/40 px-3.5 py-2 text-xs font-medium text-[var(--m3-error)] transition-colors hover:bg-[var(--m3-error-bg)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{tr('Clear Matching', 'پاکسازی موارد')}</span>
              </button>
            )}
          </>
        }
      />

      {/* Two-Tier Filter Bar */}
      <div className="m3-card space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value as PeriodPreset);
              setGranularityOverride(null);
            }}
            aria-label={tr('Timeframe', 'بازه زمانی')}
            className="rounded-full border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3.5 py-2 text-xs font-semibold outline-none focus:border-[var(--m3-primary)]"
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
                className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2 py-1.5 text-xs"
              />
              <span className="text-xs text-[var(--m3-text-muted)]">→</span>
              <input
                type="date"
                value={customUntil}
                onChange={(e) => setCustomUntil(e.target.value)}
                className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2 py-1.5 text-xs"
              />
            </div>
          )}

          {isManagerOrAdmin && (
            <>
              <select
                value={userFilter}
                onChange={(e) => {
                  setUserFilter(e.target.value);
                  setKeyFilter('all');
                }}
                aria-label={tr('Filter by user', 'فیلتر بر اساس کاربر')}
                className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
              >
                <option value="all">{tr('All Users', 'همه کاربران')}</option>
                {db.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {loc(u.name)}
                  </option>
                ))}
              </select>

              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                aria-label={tr('Filter by group', 'فیلتر بر اساس گروه')}
                className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
              >
                <option value="all">{tr('All Groups', 'همه گروه‌ها')}</option>
                {db.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {loc(g.name)}
                  </option>
                ))}
              </select>
            </>
          )}

          <select
            data-testid="usage-key-filter"
            value={keyFilter}
            onChange={(e) => setKeyFilter(e.target.value)}
            aria-label={tr('Filter by API key', 'فیلتر بر اساس کلید API')}
            className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs font-medium"
          >
            <option value="all">
              {isManagerOrAdmin ? tr('All API Keys', 'همه کلیدهای API') : tr('All My Keys', 'همه کلیدهای من')}
            </option>
            {filterableKeys.map((k) => {
              const owner = isManagerOrAdmin ? db.users.find((u) => u.id === k.user) : null;
              const suffix = k.secret.slice(-4);
              const statusTag = !k.active ? ` (${tr('Revoked', 'لغوشده')})` : '';
              return (
                <option key={k.id} value={k.id}>
                  {owner ? `${loc(owner.name)} · ` : ''}
                  {k.name} (••••{suffix}){statusTag}
                </option>
              );
            })}
          </select>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label={tr('Filter by rule', 'فیلتر بر اساس قانون')}
            className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
          >
            <option value="all">
              {isManagerOrAdmin ? tr('All Rules', 'همه قوانین') : tr('All My Rules', 'همه قوانین من')}
            </option>
            {filterableRoles.map((r) => (
              <option key={r.id} value={r.id}>
                {loc(r.name)}
              </option>
            ))}
          </select>

          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            aria-label={tr('Filter by model', 'فیلتر بر اساس مدل')}
            className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
          >
            <option value="all">{tr('All Models', 'همه مدل‌ها')}</option>
            {allModels.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          {isManagerOrAdmin && (
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              aria-label={tr('Filter by source', 'فیلتر بر اساس منبع')}
              className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
            >
              <option value="all">{tr('All Sources', 'همه منابع')}</option>
              {db.sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {loc(s.name)}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setMoreFiltersOpen((v) => !v)}
            className="ms-auto inline-flex items-center gap-1.5 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs font-medium text-[var(--m3-text-secondary)] hover:text-[var(--m3-text)]"
          >
            <Filter className="h-3.5 w-3.5" />
            <span>{tr('More Filters', 'فیلترهای بیشتر')}</span>
            {moreFiltersOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Tier 2 Granular sub2api Filters */}
        {moreFiltersOpen && (
          <div className="grid gap-2.5 border-t border-[var(--m3-outline-subtle)] pt-3 sm:grid-cols-3 lg:grid-cols-6">
            <select
              value={reqTypeFilter}
              onChange={(e) => setReqTypeFilter(e.target.value as 'all' | 'stream' | 'sync')}
              className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 text-xs"
            >
              <option value="all">{tr('All Request Types', 'نوع درخواست')}</option>
              <option value="stream">Stream</option>
              <option value="sync">Sync</option>
            </select>

            <select
              value={reqKindFilter}
              onChange={(e) => setReqKindFilter(e.target.value as 'all' | 'inference' | 'compaction')}
              className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 text-xs"
            >
              <option value="all">{tr('All Request Kinds', 'ماهیت درخواست')}</option>
              <option value="inference">Inference</option>
              <option value="compaction">Compaction</option>
            </select>

            <select
              value={billingModeFilter}
              onChange={(e) => setBillingModeFilter(e.target.value as 'all' | 'cloud' | 'local')}
              className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 text-xs"
            >
              <option value="all">{tr('All Billing Modes', 'حالت محاسبه')}</option>
              <option value="cloud">{tr('Cloud (USD)', 'ابری (دلاری)')}</option>
              <option value="local">{tr('Local ($0)', 'محلی')}</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | '200' | '429' | '503')}
              className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 text-xs"
            >
              <option value="all">{tr('All HTTP Statuses', 'همه کدهای HTTP')}</option>
              <option value="200">200 OK</option>
              <option value="429">429 Rate / Cap</option>
              <option value="503">503 Upstream Error</option>
            </select>

            <input
              type="text"
              dir="ltr"
              value={ipQuery}
              onChange={(e) => setIpQuery(e.target.value)}
              placeholder={tr('IP contains…', 'فیلتر IP…')}
              className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 font-mono text-xs"
            />

            <input
              type="number"
              dir="ltr"
              value={minLatency}
              onChange={(e) => setMinLatency(e.target.value)}
              placeholder={tr('Min latency (ms)', 'حداقل تأخیر ms')}
              className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="m3-card p-5">
          <div className="text-xs text-[var(--m3-text-muted)]">{tr('Matching Requests', 'درخواست‌های منطبق')}</div>
          <div className="font-display mt-1.5 text-2xl font-bold tabular-nums">{formatNum(totals.count, lang, latinDigits)}</div>
          <div className="text-[11px] text-[var(--m3-text-muted)]">
            {formatNum(totals.ok, lang, latinDigits)} OK · {formatNum(totals.errors, lang, latinDigits)}{' '}
            {tr('errors', 'خطا')}
          </div>
        </div>
        <div className="m3-card p-5">
          <div className="text-xs text-[var(--m3-text-muted)]">{tr('Total Tokens', 'مجموع توکن')}</div>
          <div className="font-display mt-1.5 text-2xl font-bold tabular-nums">{formatCompact(totals.tokens, lang, latinDigits)}</div>
          <div className="text-[11px] text-[var(--m3-text-muted)]">
            {tr('Cache', 'کش')}: {formatCompact(totals.cache, lang, latinDigits)}
          </div>
        </div>
        <div className="m3-card p-5">
          <div className="text-xs text-[var(--m3-text-muted)]">{tr('Cloud Spend', 'هزینه ابری')}</div>
          <div className="font-display mt-1.5 text-2xl font-bold tabular-nums ltr-isolate">{formatUsd(totals.cost, lang, latinDigits)}</div>
          <div className="text-[11px] text-[var(--m3-text-muted)]">
            {formatNum(totals.localRequests, lang, latinDigits)} {tr('local req', 'درخواست محلی')}
          </div>
        </div>
        <div className="m3-card p-5">
          <div className="text-xs text-[var(--m3-text-muted)]">{tr('Avg Latency', 'میانگین زمان پاسخ')}</div>
          <div className="font-display mt-1.5 text-2xl font-bold tabular-nums ltr-isolate">
            {formatNum(totals.latency, lang, latinDigits)} ms
          </div>
        </div>
      </div>

      {/* Multi-Chart Visualization Grid */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="m3-card p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl
              size="sm"
              value={metric}
              onChange={setMetric}
              options={[
                { id: 'tokens', label: tr('Tokens', 'توکن') },
                { id: 'requests', label: tr('Requests', 'درخواست') },
                { id: 'cost', label: tr('USD', 'دلار') },
                { id: 'latency', label: tr('Latency', 'تأخیر') },
              ]}
            />
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl
                size="sm"
                value={granularity}
                onChange={(g) => setGranularityOverride(g)}
                options={[
                  { id: 'minute', label: tr('Min', 'دقیقه') },
                  { id: 'hour', label: tr('Hour', 'ساعت') },
                  { id: 'day', label: tr('Day', 'روز') },
                ]}
              />
              <SegmentedControl
                size="sm"
                value={chartType}
                onChange={setChartType}
                options={[
                  { id: 'area', label: tr('Area', 'خطی') },
                  { id: 'bar', label: tr('Bar', 'ستونی') },
                ]}
              />
            </div>
          </div>
          <TimeSeriesChart
            buckets={buckets}
            metric={metric}
            chartType={chartType}
            granularity={granularity}
          />
        </div>

        <div className="m3-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <select
              value={distDim}
              onChange={(e) => setDistDim(e.target.value as DistributionDimension)}
              className="rounded-lg border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="model">{tr('By Model', 'بر اساس مدل')}</option>
              <option value="roleId">{tr('By Rule', 'بر اساس قانون')}</option>
              {isManagerOrAdmin && <option value="groupId">{tr('By Group', 'بر اساس گروه')}</option>}
              {isManagerOrAdmin && <option value="source">{tr('By Source', 'بر اساس منبع')}</option>}
              <option value="endpoint">{tr('By Endpoint', 'بر اساس مسیر API')}</option>
            </select>
            <SegmentedControl
              size="sm"
              value={distMode}
              onChange={setDistMode}
              options={[
                { id: 'donut', label: tr('Donut', 'دایره‌ای') },
                { id: 'bars', label: tr('Bars', 'میله‌ای') },
              ]}
            />
          </div>
          <DistributionChart items={distItems} metric={metric} mode={distMode} />
        </div>
      </div>

      {/* Tabs: Requests | Errors | User Ranking */}
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { id: 'requests', label: tr(`Requests (${filteredRows.length})`, `درخواست‌ها (${formatNum(filteredRows.length, lang, latinDigits)})`) },
          { id: 'errors', label: tr(`Errors (${errorRows.length})`, `خطاها (${formatNum(errorRows.length, lang, latinDigits)})`) },
          ...(isManagerOrAdmin
            ? [{ id: 'ranking' as const, label: tr('User Ranking', 'رتبه‌بندی کاربران') }]
            : []),
        ]}
      />

      {/* Requests / Errors Table */}
      {(tab === 'requests' || tab === 'errors') && (
        <div className="m3-card overflow-hidden">
          {(tab === 'errors' ? errorRows : filteredRows).length === 0 ? (
            <EmptyState title={tr('No matching requests', 'درخواستی با این فیلترها یافت نشد')} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[11px] text-[var(--m3-text-secondary)]">
                    <th className="px-4 py-3 text-start">{tr('Time', 'زمان')}</th>
                    {isManagerOrAdmin && <th className="px-3 py-3 text-start">{tr('User', 'کاربر')}</th>}
                    <th className="px-3 py-3 text-start">{tr('API Key', 'کلید API')}</th>
                    <th className="px-3 py-3 text-start">{tr('Model', 'مدل')}</th>
                    <th className="px-3 py-3 text-start">{tr('Rule', 'قانون')}</th>
                    <th className="px-3 py-3 text-end">{tr('In / Out', 'ورودی / خروجی')}</th>
                    <th className="px-3 py-3 text-end">{tr('Cost', 'هزینه')}</th>
                    <th className="px-3 py-3 text-end">{tr('Latency', 'تأخیر')}</th>
                    <th className="px-4 py-3 text-end">{tr('Status', 'وضعیت')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                  {requestsPagination.items.map((row) => {
                    const u = db.users.find((x) => x.id === row.user);
                    const k = db.keys.find((x) => x.id === row.key);
                    const r = db.roles.find((x) => x.id === row.roleId);
                    return (
                      <tr
                        key={row.id}
                        onClick={() => setInspectRow(row)}
                        className="cursor-pointer hover:bg-[var(--m3-surface-low)]"
                      >
                        <td className="px-4 py-2.5 whitespace-nowrap text-[var(--m3-text-secondary)]">
                          {formatDate(row.time, lang, latinDigits, db.settings.timezone, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        {isManagerOrAdmin && (
                          <td className="px-3 py-2.5 whitespace-nowrap font-medium">{loc(u?.name)}</td>
                        )}
                        <td className="px-3 py-2.5 whitespace-nowrap text-[var(--m3-text-secondary)]">
                          {k ? (
                            <span className="font-medium text-[var(--m3-text)]">{k.name}</span>
                          ) : (
                            <span className="font-mono text-[11px] text-[var(--m3-text-muted)]">
                              {row.key}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11.5px] ltr-isolate whitespace-nowrap">
                          {row.model}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-[var(--m3-text-secondary)]">
                          {loc(r?.name)}
                        </td>
                        <td className="px-3 py-2.5 text-end font-mono tabular-nums whitespace-nowrap">
                          {formatCompact(row.input, lang, latinDigits)} /{' '}
                          {formatCompact(row.output, lang, latinDigits)}
                        </td>
                        <td className="px-3 py-2.5 text-end font-mono tabular-nums ltr-isolate">
                          {row.sourceType === 'local'
                            ? tr('Local', 'محلی')
                            : formatUsd(row.cost, lang, latinDigits, 3)}
                        </td>
                        <td className="px-3 py-2.5 text-end font-mono tabular-nums ltr-isolate">
                          {formatNum(row.latency, lang, latinDigits)} ms
                        </td>
                        <td className="px-4 py-2.5 text-end font-mono">
                          <span
                            className={
                              row.status === 200
                                ? 'text-[var(--m3-success)]'
                                : row.status === 429
                                ? 'text-[var(--m3-warning)]'
                                : 'text-[var(--m3-error)]'
                            }
                          >
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <TablePagination
            page={requestsPagination.page}
            totalPages={requestsPagination.totalPages}
            totalItems={requestsPagination.totalItems}
            startIndex={requestsPagination.startIndex}
            endIndex={requestsPagination.endIndex}
            pageSize={requestsPagination.pageSize}
            onPageChange={requestsPagination.setPage}
          />
        </div>
      )}

      {/* User Ranking Tab */}
      {tab === 'ranking' && isManagerOrAdmin && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl
              size="sm"
              value={rankSort}
              onChange={setRankSort}
              options={[
                { id: 'tokens', label: tr('Sort by Tokens', 'بر اساس توکن') },
                { id: 'requests', label: tr('Sort by Requests', 'بر اساس درخواست') },
                { id: 'cost', label: tr('Sort by Spend', 'بر اساس هزینه') },
              ]}
            />
            <select
              value={rankLimit}
              onChange={(e) => setRankLimit(Number(e.target.value))}
              className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] px-3 py-1.5 text-xs"
            >
              {[20, 50, 100, 200].map((n) => (
                <option key={n} value={n}>
                  Top {n}
                </option>
              ))}
            </select>
          </div>
          <div className="m3-card overflow-hidden">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[11px] text-[var(--m3-text-secondary)]">
                  <th className="px-4 py-3 text-start">#</th>
                  <th className="px-3 py-3 text-start">{tr('User', 'کاربر')}</th>
                  <th className="px-3 py-3 text-start">{tr('Group', 'گروه')}</th>
                  <th className="px-3 py-3 text-end">{tr('Requests', 'درخواست')}</th>
                  <th className="px-3 py-3 text-end">{tr('Tokens', 'توکن')}</th>
                  <th className="px-4 py-3 text-end">{tr('Cloud Spend', 'هزینه ابری')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                {rankingPagination.items.map(({ userId, aggregate }, idx) => {
                  const u = db.users.find((x) => x.id === userId);
                  const g = db.groups.find((x) => x.id === u?.groupId);
                  if (!u) return null;
                  const globalRank =
                    (rankingPagination.page - 1) * rankingPagination.pageSize + idx + 1;
                  return (
                    <tr
                      key={userId}
                      onClick={() => navigate('user-detail', u.id)}
                      className="cursor-pointer hover:bg-[var(--m3-surface-low)]"
                    >
                      <td className="px-4 py-3 font-mono text-[var(--m3-text-muted)]">
                        {globalRank}
                      </td>
                      <td className="px-3 py-3 font-semibold">{loc(u.name)}</td>
                      <td className="px-3 py-3 text-[var(--m3-text-secondary)]">{loc(g?.name)}</td>
                      <td className="px-3 py-3 text-end font-mono">{formatNum(aggregate.count, lang, latinDigits)}</td>
                      <td className="px-3 py-3 text-end font-mono">{formatCompact(aggregate.tokens, lang, latinDigits)}</td>
                      <td className="px-4 py-3 text-end font-mono ltr-isolate">
                        {formatUsd(aggregate.cost, lang, latinDigits)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <TablePagination
              page={rankingPagination.page}
              totalPages={rankingPagination.totalPages}
              totalItems={rankingPagination.totalItems}
              startIndex={rankingPagination.startIndex}
              endIndex={rankingPagination.endIndex}
              pageSize={rankingPagination.pageSize}
              onPageChange={rankingPagination.setPage}
            />
          </div>
        </div>
      )}

      {/* Request Details Drawer */}
      <Drawer
        open={Boolean(inspectRow)}
        onClose={() => setInspectRow(null)}
        title={tr('Request Details', 'جزئیات درخواست')}
        subtitle={inspectRow?.id}
      >
        {inspectRow && (
          <div className="space-y-3 text-xs">
            {[
              [tr('Timestamp', 'زمان'), formatDate(inspectRow.time, lang, latinDigits, db.settings.timezone, { dateStyle: 'medium', timeStyle: 'medium' })],
              [tr('API Key', 'کلید API'), db.keys.find((x) => x.id === inspectRow.key)?.name || inspectRow.key],
              [tr('Model', 'مدل'), inspectRow.model],
              [tr('Endpoint', 'مسیر API'), inspectRow.endpoint],
              [tr('Request Type / Kind', 'نوع درخواست'), `${inspectRow.type} · ${inspectRow.kind}`],
              [tr('Billing Mode', 'حالت محاسبه'), inspectRow.sourceType === 'local' ? 'Local ($0)' : 'Cloud USD'],
              [tr('Input / Output / Cache', 'ورودی / خروجی / کش'), `${inspectRow.input} / ${inspectRow.output} / ${inspectRow.cache}`],
              [tr('USD Cost', 'هزینه دلاری'), formatUsd(inspectRow.cost, lang, latinDigits, 4)],
              [tr('Latency', 'زمان پاسخ'), `${inspectRow.latency} ms`],
              [tr('HTTP Status', 'وضعیت HTTP'), String(inspectRow.status)],
              [tr('Client IP', 'آی‌پی کلاینت'), inspectRow.ip],
            ].map(([label, val]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-4 border-b border-[var(--m3-outline-subtle)] py-2"
              >
                <span className="text-[var(--m3-text-muted)]">{label}</span>
                <span className="font-mono font-medium text-[var(--m3-text)] ltr-isolate">{val}</span>
              </div>
            ))}
          </div>
        )}
      </Drawer>

      <ConfirmModal
        open={clearConfirmOpen}
        title={tr('Clear matching usage records?', 'پاکسازی رکوردهای مصرف منطبق؟')}
        impact={tr(
          `${filteredRows.length} usage record(s) matching your current filter will be permanently removed.`,
          `${formatNum(filteredRows.length, lang, latinDigits)} رکورد مصرف منطبق با فیلتر فعلی حذف خواهد شد.`
        )}
        description={tr('This action cannot be undone.', 'این عملیات قابل بازگشت نیست.')}
        confirmLabel={tr('Clear records', 'پاکسازی')}
        onConfirm={handleClearMatching}
        onCancel={() => setClearConfirmOpen(false)}
      />
    </div>
  );
};
