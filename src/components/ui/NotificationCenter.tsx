import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BellOff,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  Cpu,
  Gauge,
  Info,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { formatNum, formatRelativeTime } from '../../domain/i18n.ts';
import { getVisibleNotifications } from '../../domain/logic.ts';
import type { NotificationCategory, NotificationItem } from '../../domain/types.ts';
import { SegmentedControl } from './Primitives.tsx';

export const getNotificationMeta = (
  item: NotificationItem,
  tr: (en: string, fa: string) => string
) => {
  const categoryLabels: Record<NotificationCategory, string> = {
    quota: tr('Quota', 'سهمیه'),
    health: tr('Health', 'سلامت'),
    schedule: tr('Schedule', 'زمان‌بندی'),
    security: tr('Security', 'امنیت'),
    system: tr('System', 'سیستم'),
  };

  const Icon =
    item.category === 'health'
      ? Cpu
      : item.category === 'quota'
      ? Gauge
      : item.category === 'schedule'
      ? CalendarClock
      : item.category === 'security'
      ? ShieldAlert
      : item.severity === 'success'
      ? CheckCircle2
      : item.severity === 'critical' || item.severity === 'warning'
      ? AlertTriangle
      : Info;

  const toneClasses =
    item.severity === 'critical'
      ? 'bg-[var(--m3-error-bg)] text-[var(--m3-error)]'
      : item.severity === 'warning'
      ? 'bg-[var(--m3-warning-bg)] text-[var(--m3-warning)]'
      : item.severity === 'success'
      ? 'bg-[var(--m3-success-bg)] text-[var(--m3-success)]'
      : 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]';

  return {
    categoryLabel: categoryLabels[item.category],
    Icon,
    toneClasses,
  };
};

export const NotificationCenter: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const {
    db,
    currentUser,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
    navigate,
    lang,
    latinDigits,
    tr,
    loc,
  } = useApp();

  const [filter, setFilter] = useState<'all' | 'unread' | 'alerts'>('all');
  const now = Date.now();

  const items = useMemo(() => {
    const base = getVisibleNotifications(db.notifications, currentUser, {
      unreadOnly: filter === 'unread',
    });
    if (filter === 'alerts') {
      return base.filter((n) => n.severity === 'critical' || n.severity === 'warning');
    }
    return base;
  }, [db.notifications, currentUser, filter]);

  if (!open) return null;

  const handleOpenAction = (item: NotificationItem) => {
    markNotificationRead(item.id, true);
    onClose();
    if (item.actionRoute) {
      navigate(item.actionRoute.page, item.actionRoute.id, item.actionRoute.tab);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={tr('Notifications', 'اعلان‌ها')}
    >
      <div
        className="fixed inset-0 bg-black/35 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 flex h-full w-full max-w-[440px] flex-col overflow-hidden rounded-s-[28px] bg-[var(--m3-surface)] m3-surface-elevation-3">
        {/* M3 Side Sheet Header */}
        <div className="border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)]/75 px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-xl font-semibold text-[var(--m3-text)]">
                {tr('Notifications', 'اعلان‌ها')}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--m3-text-secondary)]">
                {unreadNotificationCount > 0
                  ? tr(
                      `${formatNum(unreadNotificationCount, lang, latinDigits)} unread updates`,
                      `${formatNum(unreadNotificationCount, lang, latinDigits)} اعلان خوانده‌نشده`
                    )
                  : tr('All caught up', 'همه اعلان‌ها بررسی شده‌اند')}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {unreadNotificationCount > 0 && (
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/55 whitespace-nowrap"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>{tr('Mark all read', 'خواندن همه')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label={tr('Close notifications', 'بستن اعلان‌ها')}
                className="m3-icon-btn h-9 w-9"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          <div className="mt-3.5">
            <SegmentedControl
              size="sm"
              value={filter}
              onChange={setFilter}
              ariaLabel={tr('Filter notifications', 'فیلتر اعلان‌ها')}
              options={[
                { id: 'all', label: tr('All', 'همه') },
                {
                  id: 'unread',
                  label:
                    unreadNotificationCount > 0
                      ? `${tr('Unread', 'خوانده‌نشده')} (${formatNum(unreadNotificationCount, lang, latinDigits)})`
                      : tr('Unread', 'خوانده‌نشده'),
                },
                { id: 'alerts', label: tr('Alerts', 'هشدارها') },
              ]}
            />
          </div>
        </div>

        {/* Notification Stream */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--m3-surface-container)] text-[var(--m3-text-muted)]">
                <BellOff className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-[var(--m3-text)]">
                {filter === 'unread'
                  ? tr('No unread notifications', 'اعلان خوانده‌نشده‌ای وجود ندارد')
                  : tr('No notifications here', 'اعلانی برای نمایش وجود ندارد')}
              </p>
              <p className="mt-1 text-xs text-[var(--m3-text-muted)]">
                {tr(
                  'Live alerts for quotas, GPU nodes, schedules, and keys appear here.',
                  'هشدارهای سهمیه، نودهای GPU، زمان‌بندی‌ها و کلیدها اینجا نمایش داده می‌شوند.'
                )}
              </p>
            </div>
          ) : (
            items.map((item) => {
              const { categoryLabel, Icon, toneClasses } = getNotificationMeta(item, tr);
              return (
                <article
                  key={item.id}
                  className={`rounded-2xl border p-3.5 transition-colors ${
                    item.read
                      ? 'border-transparent bg-[var(--m3-surface-low)]/70'
                      : 'border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] m3-surface-elevation-1'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${toneClasses}`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3
                          className={`text-xs leading-snug ${
                            item.read
                              ? 'font-medium text-[var(--m3-text-secondary)]'
                              : 'font-semibold text-[var(--m3-text)]'
                          }`}
                        >
                          {loc(item.title)}
                        </h3>
                        {!item.read && (
                          <span
                            className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--m3-primary)]"
                            title={tr('Unread', 'خوانده‌نشده')}
                          />
                        )}
                      </div>
                      <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--m3-text-secondary)]">
                        {loc(item.body)}
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[11px] text-[var(--m3-text-muted)]">
                          <span>{categoryLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeTime(item.createdAt, lang, latinDigits, now)}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          {item.actionRoute && item.actionLabel && (
                            <button
                              type="button"
                              onClick={() => handleOpenAction(item)}
                              className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-secondary-container)] px-2.5 py-1 text-[11px] font-semibold text-[var(--m3-on-secondary-container)] hover:brightness-95"
                            >
                              <span>{loc(item.actionLabel)}</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                          )}
                          {!item.read && (
                            <button
                              type="button"
                              onClick={() => markNotificationRead(item.id, true)}
                              aria-label={tr('Mark as read', 'علامت به‌عنوان خوانده‌شده')}
                              className="m3-icon-btn h-7 w-7"
                              title={tr('Mark as read', 'خوانده شد')}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => dismissNotification(item.id)}
                            aria-label={tr('Dismiss notification', 'حذف اعلان')}
                            className="m3-icon-btn h-7 w-7 hover:text-[var(--m3-error)]"
                            title={tr('Dismiss', 'حذف')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* M3 Side Sheet Footer */}
        <div className="border-t border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-5 py-3.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate('notifications');
            }}
            className="m3-btn-tonal w-full text-xs"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{tr('View all notifications & preferences', 'مشاهده همه اعلان‌ها و تنظیمات')}</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
