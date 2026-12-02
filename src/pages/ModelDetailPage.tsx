import React, { useMemo, useState } from 'react';
import { KeyRound, RefreshCw, ShieldCheck, Trash2, Wifi, WifiOff } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { computeTotals, estimateLocalCapacity } from '../domain/logic.ts';
import { DAY } from '../domain/seed.ts';
import { formatCompact, formatNum, formatUsd } from '../domain/i18n.ts';
import type { CloudAuthMethod } from '../domain/types.ts';
import { ConfirmModal, EmptyState, PageHeader, Switch } from '../components/ui/Primitives.tsx';
import { LocalCapacityCalibration } from '../components/ui/LocalCapacityCalibration.tsx';
import { TablePagination, usePagination } from '../components/ui/Pagination.tsx';

export const ModelDetailPage: React.FC<{ sourceId: string }> = ({ sourceId }) => {
  const { db, updateDb, navigate, addAudit, showToast, lang, latinDigits, tr, loc } = useApp();
  const [deleteOpen, setDeleteOpen] = useState(false);

  const src = db.sources.find((s) => s.id === sourceId);
  const now = Date.now();

  const usage24h = useMemo(
    () => (src ? db.usage.filter((r) => r.source === src.id && r.time >= now - DAY) : []),
    [db.usage, src, now]
  );
  const totals24h = useMemo(() => computeTotals(usage24h), [usage24h]);
  const servedModelsPager = usePagination(src?.models || []);

  if (!src) {
    return (
      <EmptyState
        title={tr('Model source not found', 'منبع مدل یافت نشد')}
        action={
          <button
            type="button"
            onClick={() => navigate('models')}
            className="rounded-xl bg-[var(--m3-primary)] px-4 py-2 text-xs font-semibold text-white"
          >
            {tr('Back to Models', 'بازگشت به مدل‌ها')}
          </button>
        }
      />
    );
  }

  const linkedRoles = db.roles.filter((r) => r.sources.includes(src.id));

  const switchCloudAuthMethod = (method: CloudAuthMethod) => {
    updateDb((prev) => ({
      ...prev,
      sources: prev.sources.map((s) =>
        s.id === src.id
          ? {
              ...s,
              authMethod: method,
              oauthAccountEmail:
                method === 'oauth'
                  ? s.oauthAccountEmail || `pool-${s.provider.toLowerCase()}@atlas.local`
                  : undefined,
            }
          : s
      ),
    }));
    addAudit('source.auth_method', [
      `Switched "${loc(src.name)}" authentication to ${method === 'oauth' ? 'OAuth' : 'API Key'}`,
      `تغییر روش احراز هویت «${loc(src.name)}» به ${method === 'oauth' ? 'OAuth' : 'کلید API'}`,
    ]);
    showToast(
      method === 'oauth'
        ? tr('Switched to OAuth authentication', 'روش احراز هویت به OAuth تغییر یافت')
        : tr('Switched to API Key authentication', 'روش احراز هویت به کلید API تغییر یافت')
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        backLabel={tr('Back to Models', 'بازگشت به مدل‌ها')}
        onBack={() => navigate('models')}
        title={loc(src.name)}
        subtitle={`${src.provider} · ${src.url}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                updateDb((prev) => ({
                  ...prev,
                  sources: prev.sources.map((s) => (s.id === src.id ? { ...s, healthy: true } : s)),
                }));
                showToast(tr('Health check succeeded', 'آزمون سلامت با موفقیت انجام شد'));
              }}
              className="m3-btn-tonal inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{tr('Test Connection', 'آزمون اتصال')}</span>
            </button>
            <div className="flex items-center gap-2 rounded-full border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] px-3.5 py-1.5 text-xs">
              <span>{src.active ? tr('Active', 'فعال') : tr('Paused', 'متوقف')}</span>
              <Switch
                size="sm"
                checked={src.active}
                onChange={(next) => {
                  updateDb((prev) => ({
                    ...prev,
                    sources: prev.sources.map((s) => (s.id === src.id ? { ...s, active: next } : s)),
                  }));
                  showToast(
                    next ? tr('Source enabled', 'منبع فعال شد') : tr('Source paused', 'منبع متوقف شد')
                  );
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--m3-error)]/40 px-3.5 py-2 text-xs font-medium text-[var(--m3-error)] transition-colors hover:bg-[var(--m3-error-bg)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{tr('Remove', 'حذف')}</span>
            </button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="m3-card p-5">
          <div className="text-xs text-[var(--m3-text-muted)]">
            {tr('Health Status', 'وضعیت سلامت')}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-sm font-semibold">
            {src.healthy ? (
              <span className="inline-flex items-center gap-1.5 text-[var(--m3-success)]">
                <Wifi className="h-4 w-4" />
                {tr('Healthy', 'سالم')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[var(--m3-error)]">
                <WifiOff className="h-4 w-4" />
                {tr('Unreachable', 'قطع')}
              </span>
            )}
          </div>
        </div>
        <div className="m3-card p-5">
          <div className="text-xs text-[var(--m3-text-muted)]">
            {tr('24h Requests', 'درخواست ۲۴ ساعته')}
          </div>
          <div className="font-display mt-1 text-2xl font-bold tabular-nums">
            {formatNum(totals24h.count, lang, latinDigits)}
          </div>
        </div>
        <div className="m3-card p-5">
          <div className="text-xs text-[var(--m3-text-muted)]">
            {tr('24h Usage (Tokens / $)', 'مصرف ۲۴ ساعته (توکن / $)')}
          </div>
          <div className="font-display mt-1 text-2xl font-bold tabular-nums">
            {formatCompact(totals24h.tokens, lang, latinDigits)}
          </div>
          {src.type === 'internet' && (
            <div className="mt-0.5 font-mono text-xs text-[var(--m3-text-secondary)] ltr-isolate">
              {formatUsd(totals24h.cost, lang, latinDigits)}
            </div>
          )}
        </div>
        <div className="m3-card p-5">
          <div className="text-xs text-[var(--m3-text-muted)]">
            {tr('Scheduling', 'زمان‌بندی')}
          </div>
          <div className="mt-1 font-mono text-sm font-semibold">
            {tr('Conc.', 'هم‌زمانی')} {src.concurrency} · {tr('Prio.', 'اولویت')} {src.priority}
          </div>
        </div>
      </div>

      {/* Cloud Upstream Auth Method Card (OAuth vs API Key — Sub2api Parity) */}
      {src.type === 'internet' && (
        <div className="m3-card flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <h2 className="text-sm font-semibold">
              {tr('Upstream Authentication (Sub2api)', 'روش احراز هویت بالادستی (Sub2api)')}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--m3-text-muted)]">
              {src.authMethod === 'oauth'
                ? tr(
                    `Authenticated via OAuth account (${src.oauthAccountEmail || 'connected'})`,
                    `متصل از طریق حساب OAuth (${src.oauthAccountEmail || 'متصل'})`
                  )
                : tr(
                    'Authenticated via write-only upstream API Key.',
                    'متصل از طریق کلید API بالادستی (مخفی).'
                  )}
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-1">
            <button
              type="button"
              onClick={() => switchCloudAuthMethod('oauth')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                src.authMethod === 'oauth'
                  ? 'bg-[var(--m3-primary)] text-white'
                  : 'text-[var(--m3-text-secondary)] hover:text-[var(--m3-text)]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>OAuth</span>
            </button>
            <button
              type="button"
              onClick={() => switchCloudAuthMethod('api_key')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                (src.authMethod || 'api_key') === 'api_key'
                  ? 'bg-[var(--m3-primary)] text-white'
                  : 'text-[var(--m3-text-secondary)] hover:text-[var(--m3-text)]'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{tr('API Key', 'کلید API')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Local Capacity Calibration */}
      {src.type === 'local' && (
        <LocalCapacityCalibration
          provider={src.provider}
          concurrency={src.concurrency}
          benchmark={
            src.capacityBenchmark ||
            estimateLocalCapacity(src.provider, src.models.length, src.concurrency)
          }
          modelCount={src.models.length}
          onChangeBenchmark={(nextBench) => {
            updateDb((prev) => ({
              ...prev,
              sources: prev.sources.map((s) =>
                s.id === src.id
                  ? {
                      ...s,
                      capacityBenchmark: nextBench,
                      concurrency: nextBench.maxConcurrentStreams,
                    }
                  : s
              ),
            }));
            addAudit('source.calibrate', [
              `Calibrated local capacity for "${loc(src.name)}" (${nextBench.tokensPerSec} tok/s, ${nextBench.maxConcurrentStreams} streams)`,
              `کالیبراسیون ظرفیت محلی برای «${loc(src.name)}» (${formatNum(nextBench.tokensPerSec, lang, latinDigits)} توکن/ثانیه)`,
            ]);
            showToast(tr('Local server capacity updated', 'ظرفیت سرور محلی به‌روزرسانی شد'));
          }}
        />
      )}

      {/* Pricing / Served Models Table */}
      <div className="m3-card p-5">
        <h2 className="mb-3 text-sm font-semibold">
          {src.type === 'local'
            ? tr('Served Local Models (Token Pool)', 'مدل‌های محلی سرور (استخر توکن)')
            : tr(
                'Served Models & Pricing (USD / 1M tokens)',
                'مدل‌های ارائه‌شده و تعرفه (دلار به ازای ۱ میلیون توکن)'
              )}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-[var(--m3-outline-subtle)] text-[11px] text-[var(--m3-text-muted)]">
                <th className="py-2 text-start">{tr('Model ID', 'شناسه مدل')}</th>
                {src.type === 'local' ? (
                  <>
                    <th className="py-2 text-start">{tr('Metering', 'سنجش مصرف')}</th>
                    <th className="py-2 text-end">{tr('Server Pool', 'ظرفیت سرور')}</th>
                  </>
                ) : (
                  <>
                    <th className="py-2 text-end">{tr('Input', 'ورودی')}</th>
                    <th className="py-2 text-end">{tr('Output', 'خروجی')}</th>
                    <th className="py-2 text-end">{tr('Cache Read', 'خواندن کش')}</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
              {servedModelsPager.items.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 font-mono ltr-isolate">{m.id}</td>
                  {src.type === 'local' ? (
                    <>
                      <td className="py-2.5 font-medium text-[var(--m3-success)]">
                        {tr('On-premise · Token quota', 'محلی · سهمیه توکن')}
                      </td>
                      <td className="py-2.5 text-end font-mono tabular-nums text-[var(--m3-text-secondary)]">
                        {src.capacityBenchmark
                          ? `${formatCompact(
                              src.capacityBenchmark.hourlyTokenPool,
                              lang,
                              latinDigits
                            )}${tr('/hr', '/ساعت')}`
                          : '–'}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="py-2.5 text-end font-mono ltr-isolate">
                        {formatUsd(m.input ?? 0, lang, latinDigits)}
                      </td>
                      <td className="py-2.5 text-end font-mono ltr-isolate">
                        {formatUsd(m.output ?? 0, lang, latinDigits)}
                      </td>
                      <td className="py-2.5 text-end font-mono ltr-isolate">
                        {formatUsd(m.cache ?? 0, lang, latinDigits)}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={servedModelsPager.page}
          totalPages={servedModelsPager.totalPages}
          totalItems={servedModelsPager.totalItems}
          startIndex={servedModelsPager.startIndex}
          endIndex={servedModelsPager.endIndex}
          onPageChange={servedModelsPager.setPage}
          className="-mx-5 -mb-5 mt-3 rounded-b-2xl"
        />
      </div>

      {/* Linked Rules */}
      <div className="m3-card p-5">
        <h2 className="mb-3 text-sm font-semibold">
          {tr(
            `Rules Using This Source (${linkedRoles.length})`,
            `قوانین متصل به این منبع (${formatNum(linkedRoles.length, lang, latinDigits)})`
          )}
        </h2>
        {linkedRoles.length === 0 ? (
          <p className="text-xs text-[var(--m3-text-muted)]">
            {tr('No rules currently use this source.', 'هیچ قانونی در حال حاضر از این منبع استفاده نمی‌کند.')}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {linkedRoles.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => navigate('role-detail', r.id)}
                className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3.5 py-2 text-xs font-semibold hover:border-[var(--m3-primary)] hover:text-[var(--m3-primary)]"
              >
                {loc(r.name)}
              </button>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        open={deleteOpen}
        title={tr(`Remove "${loc(src.name)}"?`, `حذف منبع «${loc(src.name)}»؟`)}
        impact={tr(
          `${linkedRoles.length} rule(s) reference this source.`,
          `${formatNum(linkedRoles.length, lang, latinDigits)} قانون به این منبع متصل هستند.`
        )}
        description={tr(
          'This disconnects the upstream endpoint from the gateway.',
          'این عملیات اتصال سرویس بالادستی را از درگاه قطع می‌کند.'
        )}
        confirmLabel={tr('Remove source', 'حذف منبع')}
        onConfirm={() => {
          updateDb((prev) => ({
            ...prev,
            sources: prev.sources.filter((s) => s.id !== src.id),
            roles: prev.roles.map((r) => ({
              ...r,
              sources: r.sources.filter((id) => id !== src.id),
            })),
          }));
          addAudit(
            'source.delete',
            [`Deleted source "${loc(src.name)}"`, `حذف منبع «${loc(src.name)}»`],
            { method: 'DELETE' }
          );
          showToast(tr('Source removed', 'منبع حذف شد'));
          navigate('models');
        }}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
};
