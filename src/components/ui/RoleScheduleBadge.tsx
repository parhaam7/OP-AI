import React from 'react';
import { Calendar, CheckCircle2, Clock, PauseCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  evaluateRoleSchedule,
  formatRoleScheduleSummary,
  formatScheduleConditionSummary,
  getEffectiveScheduleConditions,
} from '../../domain/logic.ts';
import { formatIsoDateShort, pickText, WEEKDAY_LABELS } from '../../domain/i18n.ts';
import type { RoleSchedule } from '../../domain/types.ts';

export interface RoleScheduleBadgeProps {
  schedule?: RoleSchedule;
  roleActive?: boolean;
  /** Compact fits table cells; full shows full plain-language schedule readback */
  variant?: 'compact' | 'full';
  nowMs?: number;
}

export const RoleScheduleBadge: React.FC<RoleScheduleBadgeProps> = ({
  schedule,
  roleActive = true,
  variant = 'compact',
  nowMs = Date.now(),
}) => {
  const { lang, latinDigits, tr } = useApp();
  const evalResult = evaluateRoleSchedule(schedule, nowMs);

  const nextWindowStr = evalResult.nextWindow
    ? `${pickText(WEEKDAY_LABELS[evalResult.nextWindow.dayOfWeek].short, lang)} ${evalResult.nextWindow.start}`
    : null;

  let toneClass =
    'border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[var(--m3-text-muted)]';
  let label = tr('Paused', 'متوقف');
  let Icon = PauseCircle;

  if (!roleActive) {
    label = tr('Paused', 'متوقف');
    Icon = PauseCircle;
  } else if (evalResult.state === 'active') {
    toneClass = 'border-[var(--m3-success)]/25 bg-[var(--m3-success-bg)] text-[var(--m3-success)]';
    label = tr('Active now', 'اکنون فعال');
    Icon = CheckCircle2;
  } else if (evalResult.state === 'outside_window') {
    toneClass = 'border-[var(--m3-warning)]/30 bg-[var(--m3-warning-bg)] text-[var(--m3-warning)]';
    label = nextWindowStr
      ? tr(`Outside hours · Next ${nextWindowStr}`, `خارج از ساعت · بعدی ${nextWindowStr}`)
      : tr('Outside schedule', 'خارج از بازه');
    Icon = Clock;
  } else if (evalResult.state === 'scheduled') {
    toneClass =
      'border-[var(--m3-primary)]/25 bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]';
    label = schedule
      ? tr(
          `Starts ${formatIsoDateShort(schedule.startDate, lang, latinDigits)}`,
          `شروع ${formatIsoDateShort(schedule.startDate, lang, latinDigits)}`
        )
      : tr('Scheduled', 'زمان‌بندی‌شده');
    Icon = Calendar;
  } else {
    label = tr('Ended', 'پایان‌یافته');
    Icon = PauseCircle;
  }

  const badge = (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold tabular-nums whitespace-nowrap ${toneClass}`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{label}</span>
    </span>
  );

  const fullSummary = formatRoleScheduleSummary(schedule, lang, latinDigits);
  const conditions = schedule ? getEffectiveScheduleConditions(schedule) : [];

  if (variant === 'compact') {
    const compactDetail = !schedule
      ? tr('Unlimited · 24/7', 'نامحدود · ۲۴/۷')
      : schedule.repeatEnabled && conditions.length > 0
      ? `${schedule.unlimited ? tr('Unlimited', 'نامحدود') + ' · ' : ''}${formatScheduleConditionSummary(
          conditions[0],
          lang
        )}${conditions.length > 1 ? ` (+${conditions.length - 1})` : ''}`
      : schedule.unlimited
      ? tr('Unlimited · 24/7', 'نامحدود · ۲۴/۷')
      : `${formatIsoDateShort(schedule.startDate, lang, latinDigits)} – ${formatIsoDateShort(
          schedule.endDate,
          lang,
          latinDigits
        )}`;

    return (
      <div className="space-y-1" title={fullSummary}>
        {badge}
        <div className="max-w-[230px] truncate text-[11px] text-[var(--m3-text-muted)] tabular-nums">
          {compactDetail}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {badge}
      <div className="text-xs text-[var(--m3-text-secondary)] tabular-nums">{fullSummary}</div>
    </div>
  );
};
