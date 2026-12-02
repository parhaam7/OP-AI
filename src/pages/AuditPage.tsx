import React, { useMemo, useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { buildAuditCsv } from '../domain/logic.ts';
import { formatDate, formatNum } from '../domain/i18n.ts';
import type { AuditEvent } from '../domain/types.ts';
import {
  ConfirmModal,
  Drawer,
  EmptyState,
  PageHeader,
} from '../components/ui/Primitives.tsx';
import { TablePagination, usePagination } from '../components/ui/Pagination.tsx';

export const AuditPage: React.FC = () => {
  const { db, updateDb, isAdmin, downloadFile, showToast, lang, latinDigits, tr, loc } = useApp();

  const [query, setQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | AuditEvent['method']>('all');
  const [authFilter, setAuthFilter] = useState<'all' | AuditEvent['auth']>('all');
  const [resultFilter, setResultFilter] = useState<'all' | AuditEvent['result']>('all');
  const [inspectEvent, setInspectEvent] = useState<AuditEvent | null>(null);
  const [clearOpen, setClearOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.audit.filter((e) => {
      if (methodFilter !== 'all' && e.method !== methodFilter) return false;
      if (authFilter !== 'all' && e.auth !== authFilter) return false;
      if (resultFilter !== 'all' && e.result !== resultFilter) return false;
      if (!q) return true;
      const sum = Array.isArray(e.summary) ? e.summary.join(' ').toLowerCase() : e.summary.toLowerCase();
      return (
        e.email.toLowerCase().includes(q) ||
        e.action.toLowerCase().includes(q) ||
        e.ip.toLowerCase().includes(q) ||
        sum.includes(q)
      );
    });
  }, [db.audit, query, methodFilter, authFilter, resultFilter]);

  const auditPager = usePagination(filtered);

  const handleExport = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`audit-log-${stamp}.csv`, buildAuditCsv(filtered, lang), 'text/csv;charset=utf-8');
    showToast(tr(`Exported ${filtered.length} audit events`, `${formatNum(filtered.length, lang, latinDigits)} رویداد ذخیره شد`));
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={tr('Activity Log', 'گزارش رویدادها و ممیزی')}
        subtitle={tr(
          'Complete audit trail of sign-ins, rule changes, access revocations, and configuration edits.',
          'تاریخچهٔ کامل ورودها، تغییر قوانین، لغو دسترسی‌ها و ویرایش تنظیمات.'
        )}
        actions={
          <>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3.5 py-2 text-xs font-medium hover:border-[var(--m3-primary)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{tr('Export CSV', 'خروجی CSV')}</span>
            </button>
            {isAdmin && filtered.length > 0 && (
              <button
                type="button"
                onClick={() => setClearOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--m3-error)]/40 px-3 py-2 text-xs font-medium text-[var(--m3-error)] hover:bg-[var(--m3-error-bg)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{tr('Clear Matching', 'پاکسازی موارد')}</span>
              </button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--m3-text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr('Search email, action, summary, or IP…', 'جستجوی ایمیل، عملیات، خلاصه یا آی‌پی…')}
            className="w-full rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] py-2 ps-9 pe-3 text-xs outline-none focus:border-[var(--m3-primary)]"
          />
        </div>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value as 'all' | AuditEvent['method'])}
          className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
        >
          <option value="all">{tr('All Methods', 'همه متدها')}</option>
          <option value="POST">POST</option>
          <option value="PATCH">PATCH</option>
          <option value="DELETE">DELETE</option>
        </select>
        <select
          value={authFilter}
          onChange={(e) => setAuthFilter(e.target.value as 'all' | AuditEvent['auth'])}
          className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
        >
          <option value="all">{tr('All Auth', 'همه روش‌های ورود')}</option>
          <option value="keycloak">Keycloak SSO</option>
          <option value="oidc">OpenID Connect (OIDC)</option>
          <option value="saml">SAML 2.0</option>
          <option value="emailOAuth">Email OAuth</option>
          <option value="password">Password</option>
        </select>
        <select
          value={resultFilter}
          onChange={(e) => setResultFilter(e.target.value as 'all' | AuditEvent['result'])}
          className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
        >
          <option value="all">{tr('All Results', 'همه نتایج')}</option>
          <option value="success">Success</option>
          <option value="denied">Denied</option>
          <option value="error">Error</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)]">
        {filtered.length === 0 ? (
          <EmptyState title={tr('No matching audit events', 'رویدادی با این فیلترها پیدا نشد')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[11px] text-[var(--m3-text-secondary)]">
                  <th className="px-4 py-3 text-start">{tr('Time', 'زمان')}</th>
                  <th className="px-3 py-3 text-start">{tr('Actor', 'انجام‌دهنده')}</th>
                  <th className="px-3 py-3 text-start">{tr('Action', 'عملیات')}</th>
                  <th className="px-3 py-3 text-start">{tr('Summary', 'شرح')}</th>
                  <th className="px-3 py-3 text-start">{tr('IP / Method', 'آی‌پی / متد')}</th>
                  <th className="px-4 py-3 text-end">{tr('Result', 'نتیجه')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                {auditPager.items.map((evt) => (
                  <tr
                    key={evt.id}
                    onClick={() => setInspectEvent(evt)}
                    className="cursor-pointer hover:bg-[var(--m3-surface-low)]"
                  >
                    <td className="px-4 py-2.5 whitespace-nowrap text-[var(--m3-text-secondary)]">
                      {formatDate(evt.time, lang, latinDigits, db.settings.timezone, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] ltr-isolate">{evt.email}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px] ltr-isolate">{evt.action}</td>
                    <td className="px-3 py-2.5">{loc(evt.summary)}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                      {evt.ip} · {evt.method}
                    </td>
                    <td className="px-4 py-2.5 text-end font-medium">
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
            <TablePagination
              page={auditPager.page}
              totalPages={auditPager.totalPages}
              totalItems={auditPager.totalItems}
              startIndex={auditPager.startIndex}
              endIndex={auditPager.endIndex}
              onPageChange={auditPager.setPage}
            />
          </div>
        )}
      </div>

      <Drawer
        open={Boolean(inspectEvent)}
        onClose={() => setInspectEvent(null)}
        title={tr('Audit Event Detail', 'جزئیات رویداد ممیزی')}
        subtitle={inspectEvent?.id}
      >
        {inspectEvent && (
          <div className="space-y-3 text-xs">
            {[
              [tr('Action', 'عملیات'), inspectEvent.action],
              [tr('Summary', 'خلاصه'), loc(inspectEvent.summary)],
              [tr('Actor Email', 'ایمیل'), inspectEvent.email],
              [tr('HTTP Method', 'متد'), inspectEvent.method],
              [tr('Auth Method', 'احراز هویت'), inspectEvent.auth],
              [tr('Result', 'نتیجه'), inspectEvent.result],
              [tr('Duration', 'مدت'), `${inspectEvent.duration} ms`],
              [tr('IP Address', 'نشانی IP'), inspectEvent.ip],
            ].map(([k, v]) => (
              <div
                key={k}
                className="flex items-center justify-between border-b border-[var(--m3-outline-subtle)] py-2"
              >
                <span className="text-[var(--m3-text-muted)]">{k}</span>
                <span className="font-mono font-medium ltr-isolate">{v}</span>
              </div>
            ))}
          </div>
        )}
      </Drawer>

      <ConfirmModal
        open={clearOpen}
        title={tr('Clear matching audit events?', 'پاکسازی رویدادهای ممیزی منطبق؟')}
        impact={tr(
          `${filtered.length} audit event(s) will be permanently removed.`,
          `${formatNum(filtered.length, lang, latinDigits)} رویداد ممیزی حذف خواهد شد.`
        )}
        description={tr('Consider exporting CSV first for compliance.', 'پیشنهاد می‌شود پیش از پاکسازی خروجی CSV بگیرید.')}
        confirmLabel={tr('Clear events', 'پاکسازی')}
        onConfirm={() => {
          const ids = new Set(filtered.map((e) => e.id));
          updateDb((prev) => ({ ...prev, audit: prev.audit.filter((e) => !ids.has(e.id)) }));
          showToast(tr('Audit events cleared', 'رویدادهای ممیزی پاک شد'));
          setClearOpen(false);
        }}
        onCancel={() => setClearOpen(false)}
      />
    </div>
  );
};
