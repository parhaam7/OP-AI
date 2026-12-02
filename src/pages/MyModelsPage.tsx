import React, { useMemo, useState } from 'react';
import {
  Cloud,
  Copy,
  Cpu,
  KeyRound,
  Search,
  Shield,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  getActiveRolesForUser,
  getUserModelAccessRows,
  getUserTotalAllocatedBudget,
} from '../domain/logic.ts';
import { formatCompact, formatNum, formatUsd } from '../domain/i18n.ts';
import {
  EmptyState,
  PageHeader,
  SegmentedControl,
} from '../components/ui/Primitives.tsx';
import { TablePagination, usePagination } from '../components/ui/Pagination.tsx';

export const MyModelsPage: React.FC = () => {
  const {
    db,
    currentUser,
    navigate,
    copyToClipboard,
    lang,
    latinDigits,
    tr,
    loc,
  } = useApp();

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'internet' | 'local'>('all');
  const [ruleFilter, setRuleFilter] = useState('all');

  const now = Date.now();

  const allRows = useMemo(
    () => (currentUser ? getUserModelAccessRows(db, currentUser.id, now) : []),
    [db, currentUser, now]
  );

  const activeRoles = useMemo(
    () => (currentUser ? getActiveRolesForUser(db, currentUser.id, now) : []),
    [db, currentUser, now]
  );

  const budgetSummary = useMemo(
    () => (currentUser ? getUserTotalAllocatedBudget(db, currentUser.id, now) : null),
    [db, currentUser, now]
  );

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRows.filter((row) => {
      if (typeFilter !== 'all' && row.modelType !== typeFilter) return false;
      if (ruleFilter !== 'all' && row.roleId !== ruleFilter) return false;
      if (!q) return true;
      return (
        row.modelId.toLowerCase().includes(q) ||
        loc(row.roleName).toLowerCase().includes(q)
      );
    });
  }, [allRows, typeFilter, ruleFilter, query, loc]);

  const modelsPagination = usePagination(filteredRows);

  const uniqueModelCount = useMemo(
    () => new Set(allRows.map((r) => r.modelId)).size,
    [allRows]
  );

  const totalTodayTokens = useMemo(
    () => allRows.reduce((s, r) => s + r.modelTokensToday, 0),
    [allRows]
  );
  const totalTodayCost = useMemo(
    () => allRows.reduce((s, r) => s + r.modelCostToday, 0),
    [allRows]
  );

  const statusMeta = (status: 'ok' | 'near_cap' | 'at_cap' | 'idle') => {
    if (status === 'at_cap') {
      return {
        dot: 'bg-[var(--m3-error)]',
        text: 'text-[var(--m3-error)]',
        label: tr('At cap', 'تکمیل سقف'),
      };
    }
    if (status === 'near_cap') {
      return {
        dot: 'bg-[var(--m3-warning)]',
        text: 'text-[var(--m3-warning)]',
        label: tr('Near cap', 'نزدیک سقف'),
      };
    }
    if (status === 'ok') {
      return {
        dot: 'bg-[var(--m3-success)]',
        text: 'text-[var(--m3-success)]',
        label: tr('Active', 'فعال'),
      };
    }
    return {
      dot: 'bg-[var(--m3-text-muted)]',
      text: 'text-[var(--m3-text-secondary)]',
      label: tr('Ready · Idle', 'آماده'),
    };
  };

  if (!currentUser) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={tr('My Models', 'مدل‌های من')}
        subtitle={tr(
          'Every AI model accessible to your account, its linked rule, visual rule budget utilization, and per-model consumption in tokens and USD.',
          'مدل‌های قابل دسترس برای حساب شما، قانون مرتبط با هر مدل، وضعیت بصری بودجه قانون و میزان مصرف هر مدل به توکن و دلار.'
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('my-rules')}
              className="m3-btn-outlined text-xs"
            >
              <Shield className="h-4 w-4 text-[var(--m3-primary)]" />
              <span>{tr('My Rules', 'قوانین من')}</span>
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

      {/* Summary Strip */}
      <section className="m3-card grid divide-y divide-[var(--m3-outline-subtle)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x rtl:lg:divide-x-reverse">
        <div className="p-5">
          <div className="text-xs text-[var(--m3-text-secondary)]">
            {tr('Accessible Models', 'مدل‌های مجاز')}
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--m3-text)]">
            {formatNum(uniqueModelCount, lang, latinDigits)}
          </div>
          <div className="mt-1 text-xs text-[var(--m3-text-muted)] tabular-nums">
            {formatNum(allRows.length, lang, latinDigits)}{' '}
            {tr('rule-linked rows', 'ردیف متصل به قانون')}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-[var(--m3-text-secondary)]">
            {tr('Linked Rules', 'قوانین مرتبط')}
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--m3-text)]">
            {formatNum(activeRoles.length, lang, latinDigits)}
          </div>
          <div className="mt-1 text-xs text-[var(--m3-text-muted)]">
            {tr('Active access policies', 'سیاست‌های دسترسی فعال')}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-[var(--m3-text-secondary)]">
            {tr('Total Daily Budget', 'مجموع بودجه روزانه')}
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--m3-text)] ltr-isolate">
            {budgetSummary && budgetSummary.totalDailyUsd > 0
              ? formatUsd(budgetSummary.totalDailyUsd, lang, latinDigits)
              : tr('Unlimited', 'نامحدود')}
          </div>
          <div className="mt-1 text-xs text-[var(--m3-text-muted)] tabular-nums ltr-isolate">
            {budgetSummary
              ? `${formatUsd(budgetSummary.usedDailyUsd, lang, latinDigits)} ${tr(
                  'consumed today',
                  'مصرف امروز'
                )}`
              : '–'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-[var(--m3-text-secondary)]">
            {tr("Today's Model Usage", 'مصرف امروز مدل‌ها')}
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--m3-text)]">
            {formatCompact(totalTodayTokens, lang, latinDigits)}{' '}
            <span className="text-xs font-medium text-[var(--m3-text-muted)]">
              {tr('tok', 'توکن')}
            </span>
          </div>
          <div className="mt-1 text-xs text-[var(--m3-text-muted)] tabular-nums ltr-isolate">
            {formatUsd(totalTodayCost, lang, latinDigits)} {tr('cloud spend', 'هزینه ابری')}
          </div>
        </div>
      </section>

      {/* Filters */}
      <div className="m3-card flex flex-wrap items-center gap-3 p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--m3-text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr('Search models or rules…', 'جستجوی مدل یا قانون…')}
            className="w-full rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] py-2 ps-9 pe-3 text-xs outline-none focus:border-[var(--m3-primary)]"
          />
        </div>
        <SegmentedControl
          size="sm"
          value={typeFilter}
          onChange={setTypeFilter}
          options={[
            { id: 'all', label: tr('All', 'همه') },
            { id: 'internet', label: tr('Cloud', 'ابری') },
            { id: 'local', label: tr('Local', 'محلی') },
          ]}
        />
        <select
          value={ruleFilter}
          onChange={(e) => setRuleFilter(e.target.value)}
          aria-label={tr('Filter by rule', 'فیلتر بر اساس قانون')}
          className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
        >
          <option value="all">{tr('All My Rules', 'همه قوانین من')}</option>
          {activeRoles.map((r) => (
            <option key={r.id} value={r.id}>
              {loc(r.name)}
            </option>
          ))}
        </select>
      </div>

      {/* My Models Table */}
      <div data-testid="my-models-table" className="m3-card overflow-hidden">
        {filteredRows.length === 0 ? (
          <EmptyState
            title={tr('No accessible models match your filter', 'مدلی با این فیلتر یافت نشد')}
            description={tr(
              'Clear filters or review your assigned rules to see available models.',
              'فیلترها را پاک کنید یا قوانین اختصاص‌یافته خود را بررسی کنید.'
            )}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[11px] text-[var(--m3-text-secondary)]">
                  <th className="px-4 py-3 text-start">{tr('Model', 'مدل')}</th>
                  <th className="px-3 py-3 text-start">{tr('Linked Rule', 'قانون مرتبط')}</th>
                  <th className="min-w-[220px] px-3 py-3 text-start">
                    {tr('Rule Budget (Consumed vs. Total)', 'بودجه قانون (مصرف‌شده از کل)')}
                  </th>
                  <th className="px-3 py-3 text-end">
                    {tr('Model Consumption (Today)', 'مصرف مدل (امروز)')}
                  </th>
                  <th className="px-3 py-3 text-end">
                    {tr('30-Day Usage', 'مصرف ۳۰ روزه')}
                  </th>
                  <th className="px-4 py-3 text-end">{tr('Status', 'وضعیت')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                {modelsPagination.items.map((row) => {
                  const st = statusMeta(row.status);
                  const barTone =
                    row.roleBudgetPct >= 100
                      ? 'bg-[var(--m3-error)]'
                      : row.roleBudgetPct >= 80
                      ? 'bg-[var(--m3-warning)]'
                      : 'bg-[var(--m3-primary)]';

                  return (
                    <tr key={row.rowKey} className="hover:bg-[var(--m3-surface-low)]/60">
                      {/* Model */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          {row.modelType === 'local' ? (
                            <Cpu className="h-3.5 w-3.5 shrink-0 text-[var(--m3-success)]" />
                          ) : (
                            <Cloud className="h-3.5 w-3.5 shrink-0 text-[var(--m3-primary)]" />
                          )}
                          <button
                            type="button"
                            onClick={() => copyToClipboard(row.modelId)}
                            title={tr('Click to copy model ID', 'برای کپی کلیک کنید')}
                            className="group inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[var(--m3-text)] hover:text-[var(--m3-primary)] ltr-isolate"
                          >
                            <span>{row.modelId}</span>
                            <Copy className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                          </button>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--m3-text-muted)]">
                          {row.modelType === 'local'
                            ? tr('Local · $0', 'محلی · ۰$')
                            : tr('Cloud API', 'ابری')}
                          {row.modelDailyCapUsd
                            ? ` · ${tr('Model cap:', 'سقف مدل:')} ${formatUsd(
                                row.modelDailyCapUsd,
                                lang,
                                latinDigits
                              )}/${tr('day', 'روز')}`
                            : row.modelDailyCapTokens
                            ? ` · ${tr('Model cap:', 'سقف مدل:')} ${formatCompact(
                                row.modelDailyCapTokens,
                                lang,
                                latinDigits
                              )} ${tr('tok/day', 'توکن/روز')}`
                            : ''}
                        </div>
                      </td>

                      {/* Linked Rule */}
                      <td className="px-3 py-3.5">
                        <button
                          type="button"
                          onClick={() => navigate('my-rules')}
                          className="font-semibold text-[var(--m3-text)] hover:text-[var(--m3-primary)] hover:underline text-start"
                        >
                          {loc(row.roleName)}
                        </button>
                      </td>

                      {/* Rule Budget Visual Progress Bar */}
                      <td className="px-3 py-3.5">
                        {row.roleBudgetCap && row.roleBudgetCap > 0 ? (
                          <div className="space-y-1.5">
                            <div className="flex items-baseline justify-between gap-2 font-mono text-[11px] tabular-nums">
                              <span className="text-[var(--m3-text)] ltr-isolate">
                                {row.roleBudgetUnit === 'usd'
                                  ? `${formatUsd(row.roleBudgetUsed, lang, latinDigits)} / ${formatUsd(
                                      row.roleBudgetCap,
                                      lang,
                                      latinDigits
                                    )}`
                                  : `${formatCompact(row.roleBudgetUsed, lang, latinDigits)} / ${formatCompact(
                                      row.roleBudgetCap,
                                      lang,
                                      latinDigits
                                    )} ${tr('tok', 'توکن')}`}
                              </span>
                              <span
                                className={`font-semibold ${
                                  row.roleBudgetPct >= 100
                                    ? 'text-[var(--m3-error)]'
                                    : row.roleBudgetPct >= 80
                                    ? 'text-[var(--m3-warning)]'
                                    : 'text-[var(--m3-primary)]'
                                }`}
                              >
                                {formatNum(row.roleBudgetPct, lang, latinDigits)}%
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--m3-surface-high)]">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${barTone}`}
                                style={{ width: `${Math.max(2, Math.min(100, row.roleBudgetPct))}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[var(--m3-text-muted)]">
                            {tr('Unlimited rule budget', 'بودجه نامحدود')}
                          </span>
                        )}
                      </td>

                      {/* Model Consumption Today (Tokens + USD) */}
                      <td className="px-3 py-3.5 text-end font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-[var(--m3-text)]">
                          {formatCompact(row.modelTokensToday, lang, latinDigits)}{' '}
                          <span className="font-sans text-[10.5px] font-normal text-[var(--m3-text-muted)]">
                            {tr('tok', 'توکن')}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--m3-text-secondary)] ltr-isolate">
                          {row.modelType === 'local'
                            ? tr('Local ($0)', 'محلی')
                            : formatUsd(row.modelCostToday, lang, latinDigits, 3)}
                          {' · '}
                          {formatNum(row.modelRequestsToday, lang, latinDigits)}{' '}
                          {tr('req', 'درخواست')}
                        </div>
                      </td>

                      {/* 30d Usage */}
                      <td className="px-3 py-3.5 text-end font-mono tabular-nums whitespace-nowrap">
                        <div className="text-[var(--m3-text)]">
                          {formatCompact(row.modelTokens30d, lang, latinDigits)}{' '}
                          <span className="font-sans text-[10.5px] text-[var(--m3-text-muted)]">
                            {tr('tok', 'توکن')}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                          {row.modelType === 'local'
                            ? tr('Local ($0)', 'محلی')
                            : formatUsd(row.modelCost30d, lang, latinDigits)}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3.5 text-end whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${st.text}`}
                        >
                          <span className={`h-2 w-2 rounded-full ${st.dot}`} />
                          <span>{st.label}</span>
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
          page={modelsPagination.page}
          totalPages={modelsPagination.totalPages}
          totalItems={modelsPagination.totalItems}
          startIndex={modelsPagination.startIndex}
          endIndex={modelsPagination.endIndex}
          pageSize={modelsPagination.pageSize}
          onPageChange={modelsPagination.setPage}
        />
      </div>
    </div>
  );
};
