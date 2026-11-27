import type { Lang, LocalizedText, PeriodPreset } from './types.ts';

export function pickText(value: LocalizedText | undefined | null, lang: Lang): string {
  if (value == null) return '';
  if (Array.isArray(value)) return lang === 'fa' ? value[1] : value[0];
  return value;
}

export function t(lang: Lang, en: string, fa: string): string {
  return lang === 'fa' ? fa : en;
}

export function getLocale(lang: Lang, latinDigits: boolean): string {
  if (lang === 'fa') return latinDigits ? 'fa-IR-u-nu-latn' : 'fa-IR';
  return 'en-US';
}

export function getAltLocale(lang: Lang): string {
  return lang === 'fa' ? 'en-US' : 'fa-IR';
}

export function formatNum(
  value: number,
  lang: Lang,
  latinDigits: boolean,
  options: Intl.NumberFormatOptions = {}
): string {
  return new Intl.NumberFormat(getLocale(lang, latinDigits), options).format(value);
}

export function formatUsd(
  value: number,
  lang: Lang,
  latinDigits: boolean,
  digits = 2
): string {
  return formatNum(value, lang, latinDigits, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatCompact(value: number, lang: Lang, latinDigits: boolean): string {
  return formatNum(value, lang, latinDigits, {
    notation: 'compact',
    maximumFractionDigits: 1,
  });
}

export function formatDate(
  value: number | null | undefined,
  lang: Lang,
  latinDigits: boolean,
  timezone: string,
  options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
): string {
  if (!value) return '–';
  return new Intl.DateTimeFormat(getLocale(lang, latinDigits), {
    timeZone: timezone || 'UTC',
    ...options,
  }).format(new Date(value));
}

export function formatAltDate(
  value: number | null | undefined,
  lang: Lang,
  timezone: string,
  withTime = false
): string {
  if (!value) return '';
  const opts: Intl.DateTimeFormatOptions = withTime
    ? { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { year: 'numeric', month: 'short', day: 'numeric' };
  const formatted = new Intl.DateTimeFormat(getAltLocale(lang), {
    timeZone: timezone || 'UTC',
    ...opts,
  }).format(new Date(value));
  return `${formatted} · ${timezone || 'UTC'}`;
}

export function formatRelativeTime(
  value: number | null | undefined,
  lang: Lang,
  latinDigits: boolean,
  now = Date.now()
): string {
  if (!value) return t(lang, 'Never', 'هرگز');
  const diffSec = Math.max(0, Math.floor((now - value) / 1000));
  if (diffSec < 5) return t(lang, 'Just now', 'هم‌اکنون');
  if (diffSec < 60) {
    return t(lang, `${diffSec}s ago`, `${formatNum(diffSec, lang, latinDigits)} ثانیه پیش`);
  }
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return t(lang, `${mins}m ago`, `${formatNum(mins, lang, latinDigits)} دقیقه پیش`);
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t(lang, `${hrs}h ago`, `${formatNum(hrs, lang, latinDigits)} ساعت پیش`);
  const days = Math.floor(hrs / 24);
  return t(lang, `${days}d ago`, `${formatNum(days, lang, latinDigits)} روز پیش`);
}

export function formatExactTimestamp(
  value: number | null | undefined,
  lang: Lang,
  latinDigits: boolean,
  timezone: string
): string {
  if (!value) return t(lang, 'No recorded activity', 'فعالیتی ثبت نشده');
  return new Intl.DateTimeFormat(getLocale(lang, latinDigits), {
    timeZone: timezone || 'UTC',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(value));
}

export function formatIsoDateShort(
  isoDate: string,
  lang: Lang,
  latinDigits: boolean
): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '–';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  return new Intl.DateTimeFormat(getLocale(lang, latinDigits), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(dt);
}

/** 0=Sun..6=Sat short and full labels */
export const WEEKDAY_LABELS: Record<number, { short: [string, string]; full: [string, string] }> = {
  6: { short: ['Sat', 'شنبه'], full: ['Saturday', 'شنبه'] },
  0: { short: ['Sun', 'یک‌ش'], full: ['Sunday', 'یک‌شنبه'] },
  1: { short: ['Mon', 'دوش'], full: ['Monday', 'دوشنبه'] },
  2: { short: ['Tue', 'سه‌ش'], full: ['Tuesday', 'سه‌شنبه'] },
  3: { short: ['Wed', 'چهارش'], full: ['Wednesday', 'چهارشنبه'] },
  4: { short: ['Thu', 'پنج‌ش'], full: ['Thursday', 'پنج‌شنبه'] },
  5: { short: ['Fri', 'جمعه'], full: ['Friday', 'جمعه'] },
};

/** Ordered Saturday-first so both Persian workweeks and the user's Sat/Sun/Wed example feel natural */
export const WEEKDAY_ORDER: number[] = [6, 0, 1, 2, 3, 4, 5];

export function formatResetCountdown(
  windowType: 'hourly' | 'five' | 'daily' | 'weekly' | 'monthly',
  lang: Lang,
  latinDigits: boolean,
  nowMs = Date.now()
): string {
  const now = new Date(nowMs);
  if (windowType === 'hourly') {
    const minsLeft = Math.max(1, 60 - now.getMinutes());
    return t(
      lang,
      `Resets in ${minsLeft}m`,
      `بازنشانی: ${formatNum(minsLeft, lang, latinDigits)} دقیقه دیگر`
    );
  }
  if (windowType === 'five') {
    return t(lang, 'Resets in ~3h', `بازنشانی: ~${formatNum(3, lang, latinDigits)} ساعت دیگر`);
  }
  if (windowType === 'weekly') {
    const daysLeft = Math.max(1, 7 - now.getDay());
    return t(
      lang,
      `Resets in ${daysLeft}d`,
      `بازنشانی: ${formatNum(daysLeft, lang, latinDigits)} روز دیگر`
    );
  }
  if (windowType === 'monthly') {
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysLeft = Math.max(1, endOfMonth - now.getDate());
    return t(
      lang,
      `Resets in ${daysLeft}d`,
      `بازنشانی: ${formatNum(daysLeft, lang, latinDigits)} روز دیگر`
    );
  }
  const hrsLeft = Math.max(1, 24 - now.getHours());
  return t(
    lang,
    `Resets in ${hrsLeft}h`,
    `بازنشانی: ${formatNum(hrsLeft, lang, latinDigits)} ساعت دیگر`
  );
}

export const PERIOD_OPTIONS: Array<[PeriodPreset, [string, string]]> = [
  ['1m', ['Last 1 min', '۱ دقیقه اخیر']],
  ['5m', ['Last 5 min', '۵ دقیقه اخیر']],
  ['15m', ['Last 15 min', '۱۵ دقیقه اخیر']],
  ['1h', ['Last 1 hour', '۱ ساعت اخیر']],
  ['today', ['Today', 'امروز']],
  ['yesterday', ['Yesterday', 'دیروز']],
  ['24h', ['Last 24 hours', '۲۴ ساعت گذشته']],
  ['7d', ['Last 7 days', '۷ روز اخیر']],
  ['14d', ['Last 14 days', '۱۴ روز اخیر']],
  ['30d', ['Last 30 days', '۳۰ روز اخیر']],
  ['month', ['This month', 'ماه جاری']],
  ['prevMonth', ['Last month', 'ماه قبل']],
  ['custom', ['Custom range', 'بازهٔ دلخواه']],
];

export const ACCOUNT_ROLE_LABELS: Record<'admin' | 'manager' | 'user', [string, string]> = {
  admin: ['Admin', 'مدیر سیستم'],
  manager: ['Manager', 'مدیر تیم'],
  user: ['Member', 'کاربر عادی'],
};
