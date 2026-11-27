import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatNum, formatRelativeTime } from '../domain/i18n.ts';
import { getVisibleNotifications } from '../domain/logic.ts';
import type { NotificationCategory, NotificationItem } from '../domain/types.ts';
import { EmptyState, PageHeader, SegmentedControl, Switch } from '../components/ui/Primitives.tsx';
import { getNotificationMeta } from '../components/ui/NotificationCenter.tsx';

export const NotificationsPage: React.FC = () => {
  const {
    db,
    currentUser,
    unreadNotificationCount,
    notificationPrefs,
    pushNotification,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
    clearReadNotifications,
    updateNotificationPrefs,
    navigate,
    showToast,
    lang,
    latinDigits,
    tr,
    loc,
  } = useApp();

  const [category, setCategory] = useState<'all' | NotificationCategory>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [search, setSearch] = useState('');
  const now = Date.now();

  const visible = useMemo(
    () =>
      getVisibleNotifications(db.notifications, currentUser, {
        category,
        unreadOnly,
        query: search,
        lang,
      }),
    [db.notifications, currentUser, category, unreadOnly, search, lang]
  );

  const readCount = useMemo(
    () =>
      getVisibleNotifications(db.notifications, currentUser).filter((n) => n.read).length,
    [db.notifications, currentUser]
  );

  const handleOpenAction = (item: NotificationItem) => {
    markNotificationRead(item.id, true);
    if (item.actionRoute) {
      navigate(item.actionRoute.page, item.actionRoute.id, item.actionRoute.tab);
    }
  };

  const handleSendTestAlert = () => {
    pushNotification({
      category: 'health',
      severity: 'info',
      audience: 'all',
      title: [
        'Test alert: Local GPU cluster & gateway healthy',
        'اعلان آزمایشی: کلاستر GPU محلی و درگاه سالم هستند',
      ],
      body: [
        'Real-time notifications are active. Quota warnings, schedule openings, and source probes will appear here.',
        'اعلان‌های لحظه‌ای فعال هستند. هشدارهای سهمیه، شروع بازه‌های زمانی و سلامت منابع اینجا ثبت می‌شوند.',
      ],
      actionLabel: ['Open Dashboard', 'مشاهده داشبورد'],
      actionRoute: { page: 'dashboard' },
      forceToast: true,
    });
  };

  const prefRows: Array<{
    key: keyof typeof notificationPrefs;
    label: string;
    desc: string;
  }> = [
    {
      key: 'quota',
      label: tr('Quota & Spend Caps', 'هشدارهای سهمیه و بودجه'),
      desc: tr('Daily cloud caps & local GPU peak load alerts', 'سقف روزانه ابری و بار ظرفیت محلی'),
    },
    {
      key: 'health',
      label: tr('GPU & Model Source Health', 'سلامت سرورهای GPU و مدل‌ها'),
      desc: tr('Unreachable nodes and capacity test results', 'نودهای غیرفعال و نتایج تست ظرفیت'),
    },
    {
      key: 'schedule',
      label: tr('Rule Schedules & Windows', 'زمان‌بندی و بازه‌های قوانین'),
      desc: tr('Recurring rule hours and access timeframe updates', 'شروع بازه‌های تکرارشونده و تغییرات قانون'),
    },
    {
      key: 'security',
      label: tr('Priority Queue & API Keys', 'صف اولویت و کلیدهای API'),
      desc: tr('Local priority changes and personal key lifecycle', 'تغییر اولویت محلی و ساخت یا لغو کلیدها'),
    },
    {
      key: 'system',
      label: tr('Workspace & Releases', 'سیستم و انتشار نسخه‌ها'),
      desc: tr('Gateway settings and version release notes', 'تنظیمات درگاه و یادداشت‌های نسخه'),
    },
    {
      key: 'liveToasts',
      label: tr('Live Snackbar Popups', 'نمایش اعلان شناور زنده'),
      desc: tr('Show brief M3 snackbars when new alerts arrive', 'نمایش پیام کوتاه M3 هنگام ثبت اعلان جدید'),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={tr('Notifications', 'مرکز اعلان‌ها')}
        subtitle={tr(
          `${formatNum(unreadNotificationCount, lang, latinDigits)} unread · Real-time alerts for local GPU capacity, cloud quotas, rule schedules, and security events.`,
          `${formatNum(unreadNotificationCount, lang, latinDigits)} خوانده‌نشده · هشدارهای لحظه‌ای ظرفیت GPU محلی، سقف مصرف ابری، زمان‌بندی قوانین و رویدادهای امنیتی.`
        )}
        actions={
          <>
            <button
              type="button"
              onClick={handleSendTestAlert}
              className="m3-btn-tonal text-xs"
            >
              <BellRing className="h-3.5 w-3.5" />
              <span>{tr('Send test alert', 'ارسال اعلان آزمایشی')}</span>
            </button>
            {unreadNotificationCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  markAllNotificationsRead();
                  showToast(tr('All notifications marked as read', 'همه اعلان‌ها خوانده شدند'));
                }}
                className="m3-btn-filled text-xs"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>{tr('Mark all read', 'خواندن همه')}</span>
              </button>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Notifications Feed */}
        <section className="space-y-4 lg:col-span-2">
          {/* M3 Filter Toolbar */}
          <div className="m3-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--m3-text-muted)]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tr('Search notifications…', 'جستجو در اعلان‌ها…')}
                  className="w-full rounded-full border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] py-2 ps-10 pe-4 text-xs outline-none focus:border-[var(--m3-primary)]"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={unreadOnly}
                  onClick={() => setUnreadOnly((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    unreadOnly
                      ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                      : 'border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] text-[var(--m3-text-secondary)] hover:bg-[var(--m3-surface-low)]'
                  }`}
                >
                  {unreadOnly && <Check className="h-3.5 w-3.5" />}
                  <span>{tr('Unread only', 'فقط خوانده‌نشده')}</span>
                </button>
                {readCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearReadNotifications();
                      showToast(tr('Cleared read notifications', 'اعلان‌های خوانده‌شده پاک شدند'));
                    }}
                    className="rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--m3-text-secondary)] hover:bg-[var(--m3-surface-container)] hover:text-[var(--m3-text)]"
                  >
                    {tr('Clear read', 'پاک‌کردن خوانده‌شده‌ها')}
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto pb-0.5">
              <SegmentedControl
                size="sm"
                value={category}
                onChange={setCategory}
                ariaLabel={tr('Notification category', 'دسته‌بندی اعلان‌ها')}
                options={[
                  { id: 'all', label: tr('All', 'همه') },
                  { id: 'health', label: tr('Health', 'سلامت') },
                  { id: 'quota', label: tr('Quotas', 'سهمیه') },
                  { id: 'schedule', label: tr('Schedule', 'زمان‌بندی') },
                  { id: 'security', label: tr('Security', 'امنیت') },
                  { id: 'system', label: tr('System', 'سیستم') },
                ]}
              />
            </div>
          </div>

          {/* Notification Cards List */}
          <div className="m3-card overflow-hidden">
            {visible.length === 0 ? (
              <EmptyState
                title={tr('No matching notifications', 'اعلانی با این فیلتر پیدا نشد')}
                description={tr(
                  'Try switching filters or send a test alert to preview live notification delivery.',
                  'فیلتر را تغییر دهید یا یک اعلان آزمایشی ارسال کنید.'
                )}
                action={
                  <button
                    type="button"
                    onClick={() => {
                      setCategory('all');
                      setUnreadOnly(false);
                      setSearch('');
                    }}
                    className="m3-btn-tonal text-xs"
                  >
                    {tr('Reset filters', 'بازنشانی فیلترها')}
                  </button>
                }
              />
            ) : (
              <div className="divide-y divide-[var(--m3-outline-subtle)]">
                {visible.map((item) => {
                  const { categoryLabel, Icon, toneClasses } = getNotificationMeta(item, tr);
                  return (
                    <article
                      key={item.id}
                      className={`flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-start sm:justify-between ${
                        item.read ? 'bg-transparent' : 'bg-[var(--m3-primary-container)]/18'
                      }`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div
                          className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${toneClasses}`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3
                              className={`text-sm ${
                                item.read
                                  ? 'font-medium text-[var(--m3-text-secondary)]'
                                  : 'font-semibold text-[var(--m3-text)]'
                              }`}
                            >
                              {loc(item.title)}
                            </h3>
                            {!item.read && (
                              <span
                                className="h-2 w-2 shrink-0 rounded-full bg-[var(--m3-primary)]"
                                aria-label={tr('Unread', 'خوانده‌نشده')}
                              />
                            )}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--m3-text-secondary)]">
                            {loc(item.body)}
                          </p>
                          <div className="mt-2 flex items-center gap-2 text-[11px] text-[var(--m3-text-muted)]">
                            <span>{categoryLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeTime(item.createdAt, lang, latinDigits, now)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
                        {item.actionRoute && item.actionLabel && (
                          <button
                            type="button"
                            onClick={() => handleOpenAction(item)}
                            className="m3-btn-tonal px-3 py-1.5 text-xs"
                          >
                            <span>{loc(item.actionLabel)}</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => markNotificationRead(item.id, !item.read)}
                          aria-label={
                            item.read
                              ? tr('Mark unread', 'علامت خوانده‌نشده')
                              : tr('Mark read', 'علامت خوانده‌شده')
                          }
                          title={
                            item.read
                              ? tr('Mark unread', 'خوانده‌نشده')
                              : tr('Mark read', 'خوانده‌شده')
                          }
                          className="m3-icon-btn h-8 w-8"
                        >
                          {item.read ? <Bell className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => dismissNotification(item.id)}
                          aria-label={tr('Delete notification', 'حذف اعلان')}
                          title={tr('Dismiss', 'حذف')}
                          className="m3-icon-btn h-8 w-8 hover:text-[var(--m3-error)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Notification Preferences Card */}
        <aside className="space-y-4">
          <div className="m3-card p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--m3-tertiary-container)] text-[var(--m3-on-tertiary-container)]">
                <SlidersHorizontal className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--m3-text)]">
                  {tr('Alert Preferences', 'تنظیمات اعلان‌ها')}
                </h2>
                <p className="text-[11px] text-[var(--m3-text-muted)]">
                  {tr('Choose which live events notify you', 'انتخاب کنید کدام رویدادها اعلان ایجاد کنند')}
                </p>
              </div>
            </div>

            <div className="divide-y divide-[var(--m3-outline-subtle)]">
              {prefRows.map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--m3-text)]">{row.label}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--m3-text-muted)]">{row.desc}</div>
                  </div>
                  <Switch
                    size="sm"
                    checked={notificationPrefs[row.key]}
                    ariaLabel={row.label}
                    onChange={(next) => {
                      updateNotificationPrefs({ [row.key]: next });
                      showToast(
                        next
                          ? tr(`${row.label} enabled`, `${row.label} فعال شد`)
                          : tr(`${row.label} muted`, `${row.label} بی‌صدا شد`)
                      );
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
