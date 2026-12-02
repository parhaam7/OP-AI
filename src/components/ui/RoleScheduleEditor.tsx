import React from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  Infinity as InfinityIcon,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  formatRoleScheduleSummary,
  getEffectiveScheduleConditions,
  unique,
  validateRoleSchedule,
} from '../../domain/logic.ts';
import { formatNum, pickText, WEEKDAY_LABELS, WEEKDAY_ORDER } from '../../domain/i18n.ts';
import type { RoleSchedule, ScheduleCondition, TimeWindowSlot } from '../../domain/types.ts';
import { Switch } from './Primitives.tsx';

export interface RoleScheduleEditorProps {
  value: RoleSchedule;
  onChange: (next: RoleSchedule) => void;
}

function syncScheduleConditions(
  base: RoleSchedule,
  conditions: ScheduleCondition[]
): RoleSchedule {
  const daysOfWeek = unique(conditions.flatMap((c) => c.daysOfWeek));
  const timeSlots = conditions.flatMap((c) =>
    c.allDay ? [{ start: '00:00', end: '23:59' }] : c.timeSlots
  );
  return {
    ...base,
    conditions,
    daysOfWeek,
    timeSlots: timeSlots.length ? timeSlots : base.timeSlots,
  };
}

export const RoleScheduleEditor: React.FC<RoleScheduleEditorProps> = ({ value, onChange }) => {
  const { lang, latinDigits, tr } = useApp();

  const conditions = getEffectiveScheduleConditions(value);
  const validation = validateRoleSchedule(value);
  const summaryText = formatRoleScheduleSummary(value, lang, latinDigits);
  const isUnlimited = Boolean(value.unlimited);

  const updateConditions = (nextConditions: ScheduleCondition[]) => {
    onChange(syncScheduleConditions(value, nextConditions));
  };

  const toggleConditionDay = (condId: string, dow: number) => {
    updateConditions(
      conditions.map((c) => {
        if (c.id !== condId) return c;
        const exists = c.daysOfWeek.includes(dow);
        return {
          ...c,
          daysOfWeek: exists ? c.daysOfWeek.filter((d) => d !== dow) : [...c.daysOfWeek, dow],
        };
      })
    );
  };

  const setConditionDays = (condId: string, days: number[]) => {
    updateConditions(conditions.map((c) => (c.id === condId ? { ...c, daysOfWeek: days } : c)));
  };

  const toggleConditionAllDay = (condId: string, allDay: boolean) => {
    updateConditions(
      conditions.map((c) => {
        if (c.id !== condId) return c;
        return {
          ...c,
          allDay,
          timeSlots:
            !allDay && (!c.timeSlots || c.timeSlots.length === 0)
              ? [{ start: '09:00', end: '17:00' }]
              : c.timeSlots,
        };
      })
    );
  };

  const updateSlot = (condId: string, idx: number, patch: Partial<TimeWindowSlot>) => {
    updateConditions(
      conditions.map((c) => {
        if (c.id !== condId) return c;
        return {
          ...c,
          timeSlots: c.timeSlots.map((slot, i) => (i === idx ? { ...slot, ...patch } : slot)),
        };
      })
    );
  };

  const addSlot = (condId: string) => {
    updateConditions(
      conditions.map((c) => {
        if (c.id !== condId) return c;
        const last = c.timeSlots[c.timeSlots.length - 1];
        const nextSlot: TimeWindowSlot = last
          ? last.end < '17:30'
            ? { start: '17:40', end: '19:30' }
            : { start: '08:00', end: '09:00' }
          : { start: '12:30', end: '16:30' };
        return { ...c, timeSlots: [...c.timeSlots, nextSlot] };
      })
    );
  };

  const removeSlot = (condId: string, idx: number) => {
    updateConditions(
      conditions.map((c) => {
        if (c.id !== condId || c.timeSlots.length <= 1) return c;
        return { ...c, timeSlots: c.timeSlots.filter((_, i) => i !== idx) };
      })
    );
  };

  const addCondition = () => {
    const usedDays = new Set(conditions.flatMap((c) => c.daysOfWeek));
    const suggestedDay = WEEKDAY_ORDER.find((d) => !usedDays.has(d)) ?? 6;
    const nextCond: ScheduleCondition = {
      id: `cond-${Date.now()}-${conditions.length + 1}`,
      daysOfWeek: [suggestedDay],
      allDay: false,
      timeSlots: [{ start: '08:00', end: '09:00' }],
    };
    updateConditions([...conditions, nextCond]);
  };

  const removeCondition = (condId: string) => {
    if (conditions.length <= 1) return;
    updateConditions(conditions.filter((c) => c.id !== condId));
  };

  const errorMessage = !validation.valid
    ? validation.reason === 'invalid_dates'
      ? tr(
          'End date must be on or after the start date.',
          'تاریخ پایان باید برابر یا بعد از تاریخ شروع باشد.'
        )
      : validation.reason === 'no_days'
      ? tr(
          'Each schedule condition needs at least one day of the week.',
          'هر شرط زمان‌بندی باید حداقل یک روز هفته انتخاب‌شده داشته باشد.'
        )
      : validation.reason === 'overlap_slots'
      ? tr(
          'Time windows inside a condition cannot overlap. Adjust the hours so each window is distinct.',
          'بازه‌های ساعتی در هر شرط نباید هم‌پوشانی داشته باشند. ساعت‌ها را اصلاح کنید.'
        )
      : tr(
          'Each time window must end after it starts.',
          'ساعت پایان هر بازه باید بعد از ساعت شروع آن باشد.'
        )
    : null;

  return (
    <div className="space-y-4 rounded-xl border border-[var(--m3-outline-subtle)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-text)]">
          <Calendar className="h-4 w-4 text-[var(--m3-primary)]" />
          <span>{tr('Active Timeframe & Schedule Conditions', 'بازه زمانی و شروط زمان‌بندی قانون')}</span>
        </div>
        <span className="text-[11px] text-[var(--m3-text-muted)]">
          {tr('Supports unlimited duration & per-day hours', 'پشتیبانی از مدت نامحدود و ساعات متفاوت هر روز')}
        </span>
      </div>

      {/* Unlimited Timeframe Toggle */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3.5 py-2.5">
        <div className="flex items-start gap-2.5">
          <InfinityIcon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--m3-primary)]" />
          <div>
            <div className="text-xs font-semibold text-[var(--m3-text)]">
              {tr('Unlimited timeframe (no expiration date)', 'زمان نامحدود (بدون تاریخ انقضا)')}
            </div>
            <div className="text-[11px] text-[var(--m3-text-muted)]">
              {isUnlimited
                ? tr(
                    'Rule remains active indefinitely while obeying any day/hour conditions below.',
                    'قانون بدون محدودیت تاریخ انقضا فعال می‌ماند و شروط روز و ساعت زیر را اعمال می‌کند.'
                  )
                : tr(
                    'Rule is active only between the start and end calendar dates.',
                    'قانون فقط در بازه بین تاریخ شروع و پایان فعال است.'
                  )}
            </div>
          </div>
        </div>
        <Switch
          checked={isUnlimited}
          ariaLabel={tr('Toggle unlimited timeframe', 'فعال‌سازی زمان نامحدود')}
          onChange={(next) => onChange({ ...value, unlimited: next })}
        />
      </div>

      {/* Start & End Dates (only when bounded) */}
      {!isUnlimited && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="role-schedule-start"
              className="mb-1 block text-xs text-[var(--m3-text-secondary)]"
            >
              {tr('Start Date', 'تاریخ شروع')}
            </label>
            <input
              id="role-schedule-start"
              type="date"
              dir="ltr"
              value={value.startDate}
              onChange={(e) => onChange({ ...value, startDate: e.target.value })}
              className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--m3-primary)]"
            />
          </div>
          <div>
            <label
              htmlFor="role-schedule-end"
              className="mb-1 block text-xs text-[var(--m3-text-secondary)]"
            >
              {tr('End Date', 'تاریخ پایان')}
            </label>
            <input
              id="role-schedule-end"
              type="date"
              dir="ltr"
              value={value.endDate}
              min={value.startDate}
              onChange={(e) => onChange({ ...value, endDate: e.target.value })}
              className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--m3-primary)]"
            />
          </div>
        </div>
      )}

      {/* Repeat Weekly Schedule Toggle */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3.5 py-2.5">
        <div className="flex items-start gap-2.5">
          <Repeat className="mt-0.5 h-4 w-4 shrink-0 text-[var(--m3-primary)]" />
          <div>
            <div className="text-xs font-semibold text-[var(--m3-text)]">
              {tr('Specific days & hours (multi-condition)', 'روزها و ساعات مشخص (چندشرطی)')}
            </div>
            <div className="text-[11px] text-[var(--m3-text-muted)]">
              {value.repeatEnabled
                ? tr(
                    'Add one or more schedule conditions — access is allowed whenever ANY condition matches.',
                    'یک یا چند شرط زمانی اضافه کنید — در صورت برقراری هر یک از شروط، دسترسی مجاز است.'
                  )
                : tr(
                    'Always active (24/7) across all days of the week.',
                    'در تمامی روزهای هفته به‌صورت ۲۴ ساعته فعال است.'
                  )}
            </div>
          </div>
        </div>
        <Switch
          checked={value.repeatEnabled}
          ariaLabel={tr('Enable specific days and hours schedule', 'فعال‌سازی زمان‌بندی روزها و ساعات')}
          onChange={(next) => {
            if (next && conditions.length === 0) {
              const initial: ScheduleCondition[] = [
                {
                  id: `cond-${Date.now()}-1`,
                  daysOfWeek: [6, 1],
                  allDay: false,
                  timeSlots: [
                    { start: '12:30', end: '16:30' },
                    { start: '17:40', end: '19:30' },
                  ],
                },
              ];
              onChange(syncScheduleConditions({ ...value, repeatEnabled: true }, initial));
            } else {
              onChange({ ...value, repeatEnabled: next });
            }
          }}
        />
      </div>

      {/* Multi-Condition Day & Hour Builder */}
      {value.repeatEnabled && (
        <div className="space-y-3">
          {conditions.map((cond, condIdx) => (
            <div
              key={cond.id}
              data-testid={`schedule-condition-${condIdx}`}
              className="space-y-3.5 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--m3-outline-subtle)] pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-[var(--m3-primary-container)] px-1.5 font-mono text-[11px] font-bold text-[var(--m3-on-primary-container)] tabular-nums">
                    {formatNum(condIdx + 1, lang, latinDigits)}
                  </span>
                  <span className="text-xs font-semibold text-[var(--m3-text)]">
                    {tr(
                      `Condition #${condIdx + 1}`,
                      `شرط زمانی #${formatNum(condIdx + 1, lang, latinDigits)}`
                    )}
                  </span>
                  {condIdx > 0 && (
                    <span className="text-[10.5px] font-medium text-[var(--m3-text-muted)]">
                      ({tr('OR additional window', 'یا شرط اضافی')})
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-medium text-[var(--m3-text-secondary)]">
                    <span>{tr('All day (24h)', 'تمام روز (۲۴ ساعته)')}</span>
                    <Switch
                      size="sm"
                      checked={cond.allDay}
                      ariaLabel={tr(`Condition ${condIdx + 1} all day`, `تمام روز برای شرط ${condIdx + 1}`)}
                      onChange={(next) => toggleConditionAllDay(cond.id, next)}
                    />
                  </label>
                  {conditions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeCondition(cond.id)}
                      aria-label={tr(`Remove condition ${condIdx + 1}`, `حذف شرط ${condIdx + 1}`)}
                      className="rounded-lg p-1.5 text-[var(--m3-text-muted)] hover:bg-[var(--m3-error-bg)] hover:text-[var(--m3-error)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Weekday Selector */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--m3-text-secondary)]">
                    {tr('Days of Week', 'روزهای هفته')}
                  </span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setConditionDays(cond.id, [6, 0, 1, 2, 3])}
                      className="font-medium text-[var(--m3-primary)] hover:underline"
                    >
                      {tr('Sat–Wed', 'شنبه تا چهارشنبه')}
                    </button>
                    <span className="text-[var(--m3-text-muted)]">·</span>
                    <button
                      type="button"
                      onClick={() => setConditionDays(cond.id, [5])}
                      className="font-medium text-[var(--m3-primary)] hover:underline"
                    >
                      {tr('Friday', 'جمعه')}
                    </button>
                    <span className="text-[var(--m3-text-muted)]">·</span>
                    <button
                      type="button"
                      onClick={() => setConditionDays(cond.id, [6, 0, 1, 2, 3, 4, 5])}
                      className="font-medium text-[var(--m3-primary)] hover:underline"
                    >
                      {tr('Every day', 'همه روزها')}
                    </button>
                  </div>
                </div>
                <div
                  role="group"
                  aria-label={tr(`Condition ${condIdx + 1} weekdays`, `روزهای شرط ${condIdx + 1}`)}
                  className="grid grid-cols-7 gap-1.5"
                >
                  {WEEKDAY_ORDER.map((dow) => {
                    const selected = cond.daysOfWeek.includes(dow);
                    const shortLabel = pickText(WEEKDAY_LABELS[dow].short, lang);
                    const fullLabel = pickText(WEEKDAY_LABELS[dow].full, lang);
                    return (
                      <button
                        key={dow}
                        type="button"
                        aria-pressed={selected}
                        aria-label={`${fullLabel} (${tr(`Condition ${condIdx + 1}`, `شرط ${condIdx + 1}`)})`}
                        title={fullLabel}
                        onClick={() => toggleConditionDay(cond.id, dow)}
                        className={`rounded-xl border py-2 text-center text-xs font-semibold transition-colors ${
                          selected
                            ? 'border-[var(--m3-primary)] bg-[var(--m3-primary)] text-white'
                            : 'border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[var(--m3-text-secondary)] hover:border-[var(--m3-primary)]/60 hover:text-[var(--m3-text)]'
                        }`}
                      >
                        {shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Windows OR All-Day Indicator */}
              {cond.allDay ? (
                <div className="flex items-center gap-2 rounded-xl bg-[var(--m3-success-bg)] px-3 py-2 text-xs font-medium text-[var(--m3-success)]">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {tr(
                      'Permitted all day (00:00 – 24:00) on the selected days.',
                      'دسترسی در تمام طول روز (۰۰:۰۰ تا ۲۴:۰۰) در روزهای انتخاب‌شده مجاز است.'
                    )}
                  </span>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--m3-text-secondary)]">
                      <Clock className="h-3.5 w-3.5 text-[var(--m3-text-muted)]" />
                      <span>{tr('Allowed Time Windows', 'بازه‌های ساعتی مجاز')}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => addSlot(cond.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1 text-[11px] font-semibold text-[var(--m3-text)] hover:border-[var(--m3-primary)] hover:text-[var(--m3-primary)]"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{tr('Add Time Window', 'افزودن بازه ساعتی')}</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {cond.timeSlots.map((slot, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2"
                      >
                        <span className="text-[11px] font-medium text-[var(--m3-text-muted)]">
                          {tr(`Window #${idx + 1}`, `بازه #${formatNum(idx + 1, lang, latinDigits)}`)}
                        </span>
                        <div className="flex flex-1 items-center gap-2">
                          <input
                            type="time"
                            dir="ltr"
                            aria-label={tr(
                              `Condition ${condIdx + 1} window ${idx + 1} start`,
                              `شروع بازه ${idx + 1} شرط ${condIdx + 1}`
                            )}
                            value={slot.start}
                            onChange={(e) => updateSlot(cond.id, idx, { start: e.target.value })}
                            className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-2.5 py-1 font-mono text-xs tabular-nums outline-none focus:border-[var(--m3-primary)]"
                          />
                          <span className="text-xs text-[var(--m3-text-muted)]">{tr('to', 'تا')}</span>
                          <input
                            type="time"
                            dir="ltr"
                            aria-label={tr(
                              `Condition ${condIdx + 1} window ${idx + 1} end`,
                              `پایان بازه ${idx + 1} شرط ${condIdx + 1}`
                            )}
                            value={slot.end}
                            onChange={(e) => updateSlot(cond.id, idx, { end: e.target.value })}
                            className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-2.5 py-1 font-mono text-xs tabular-nums outline-none focus:border-[var(--m3-primary)]"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={cond.timeSlots.length <= 1}
                          onClick={() => removeSlot(cond.id, idx)}
                          aria-label={tr(
                            `Remove condition ${condIdx + 1} window ${idx + 1}`,
                            `حذف بازه ${idx + 1} شرط ${condIdx + 1}`
                          )}
                          className="rounded-lg p-1.5 text-[var(--m3-text-muted)] hover:bg-[var(--m3-error-bg)] hover:text-[var(--m3-error)] disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* Add Another Condition CTA */}
          <button
            type="button"
            onClick={addCondition}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3.5 py-2.5 text-xs font-semibold text-[var(--m3-primary)] transition-colors hover:border-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/35"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>
              {tr(
                'Add Another Schedule Condition (e.g. Friday all day, or Sat 08:00–09:00)',
                'افزودن شرط زمانی دیگر (مثلاً تمام روز جمعه یا شنبه ۰۸:۰۰ تا ۰۹:۰۰)'
              )}
            </span>
          </button>
        </div>
      )}

      {/* Validation Error or Plain-Language Readback */}
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[var(--m3-error)]/30 bg-[var(--m3-error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--m3-error)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3.5 py-2.5 text-xs text-[var(--m3-text-secondary)]">
          <span className="font-semibold text-[var(--m3-text)]">
            {tr('Schedule readback:', 'خلاصه زمان‌بندی:')}
          </span>{' '}
          <span className="tabular-nums">{summaryText}</span>
        </div>
      )}
    </div>
  );
};
