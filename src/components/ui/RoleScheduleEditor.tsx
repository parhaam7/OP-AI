import React from 'react';
import { AlertTriangle, Calendar, Clock, Plus, Repeat, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  formatRoleScheduleSummary,
  validateRoleSchedule,
} from '../../domain/logic.ts';
import { pickText, WEEKDAY_LABELS, WEEKDAY_ORDER } from '../../domain/i18n.ts';
import type { RoleSchedule, TimeWindowSlot } from '../../domain/types.ts';
import { Switch } from './Primitives.tsx';

export interface RoleScheduleEditorProps {
  value: RoleSchedule;
  onChange: (next: RoleSchedule) => void;
}

export const RoleScheduleEditor: React.FC<RoleScheduleEditorProps> = ({ value, onChange }) => {
  const { lang, latinDigits, tr } = useApp();

  const validation = validateRoleSchedule(value);
  const summaryText = formatRoleScheduleSummary(value, lang, latinDigits);

  const toggleDay = (dow: number) => {
    const exists = value.daysOfWeek.includes(dow);
    const nextDays = exists
      ? value.daysOfWeek.filter((d) => d !== dow)
      : [...value.daysOfWeek, dow];
    onChange({ ...value, daysOfWeek: nextDays });
  };

  const updateSlot = (idx: number, patch: Partial<TimeWindowSlot>) => {
    const nextSlots = value.timeSlots.map((slot, i) => (i === idx ? { ...slot, ...patch } : slot));
    onChange({ ...value, timeSlots: nextSlots });
  };

  const addSlot = () => {
    const last = value.timeSlots[value.timeSlots.length - 1];
    const nextSlot: TimeWindowSlot = last
      ? last.end < '18:00'
        ? { start: '18:00', end: '22:00' }
        : { start: '09:00', end: '12:00' }
      : { start: '12:00', end: '16:00' };
    onChange({ ...value, timeSlots: [...value.timeSlots, nextSlot] });
  };

  const removeSlot = (idx: number) => {
    if (value.timeSlots.length <= 1) return;
    onChange({ ...value, timeSlots: value.timeSlots.filter((_, i) => i !== idx) });
  };

  const errorMessage = !validation.valid
    ? validation.reason === 'invalid_dates'
      ? tr('End date must be on or after the start date.', 'تاریخ پایان باید برابر یا بعد از تاریخ شروع باشد.')
      : validation.reason === 'no_days'
      ? tr('Select at least one day of the week to repeat.', 'حداقل یک روز هفته را برای تکرار انتخاب کنید.')
      : validation.reason === 'overlap_slots'
      ? tr('Time windows cannot overlap. Adjust the hours so each window is distinct.', 'بازه‌های ساعتی نباید هم‌پوشانی داشته باشند. ساعت‌ها را اصلاح کنید.')
      : tr('Each time window must end after it starts.', 'ساعت پایان هر بازه باید بعد از ساعت شروع آن باشد.')
    : null;

  return (
    <div className="space-y-4 rounded-xl border border-[var(--m3-outline-subtle)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-text)]">
          <Calendar className="h-4 w-4 text-[var(--m3-primary)]" />
          <span>{tr('Active Timeframe & Recurring Schedule', 'بازه زمانی و برنامه تکرار قانون')}</span>
        </div>
        <span className="text-[11px] text-[var(--m3-text-muted)]">
          {tr('Replaces flat day duration', 'جایگزین مدت‌زمان ساده روزانه')}
        </span>
      </div>

      {/* Explicit Start & End Dates */}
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
            onChange={(e) => onChange({ ...value, endDate: e.target.value })}
            className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--m3-primary)]"
          />
        </div>
      </div>

      {/* Repeat Weekly Schedule Toggle */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3.5 py-2.5">
        <div className="flex items-start gap-2.5">
          <Repeat className="mt-0.5 h-4 w-4 shrink-0 text-[var(--m3-primary)]" />
          <div>
            <div className="text-xs font-semibold text-[var(--m3-text)]">
              {tr('Repeat on specific days & hours', 'تکرار در روزها و ساعات مشخص')}
            </div>
            <div className="text-[11px] text-[var(--m3-text-muted)]">
              {value.repeatEnabled
                ? tr(
                    'Access is active only on the selected weekdays and daily time windows.',
                    'دسترسی فقط در روزهای هفته و بازه‌های ساعتی انتخاب‌شده فعال است.'
                  )
                : tr(
                    'Always active (24/7) between the start and end dates.',
                    'در کل بازه بین تاریخ شروع و پایان به‌صورت ۲۴ ساعته فعال است.'
                  )}
            </div>
          </div>
        </div>
        <Switch
          checked={value.repeatEnabled}
          ariaLabel={tr('Enable recurring weekly schedule', 'فعال‌سازی برنامه تکرار هفتگی')}
          onChange={(next) =>
            onChange({
              ...value,
              repeatEnabled: next,
              daysOfWeek:
                next && value.daysOfWeek.length === 0 ? [6, 0, 3] : value.daysOfWeek,
              timeSlots:
                next && value.timeSlots.length === 0
                  ? [
                      { start: '12:00', end: '16:00' },
                      { start: '18:00', end: '22:00' },
                    ]
                  : value.timeSlots,
            })
          }
        />
      </div>

      {/* Weekly Day Toggles + Multi-Slot Time Windows */}
      {value.repeatEnabled && (
        <div className="space-y-4 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--m3-text-secondary)]">
                {tr('Active Days of Week', 'روزهای فعال در هفته')}
              </span>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => onChange({ ...value, daysOfWeek: [6, 0, 1, 2, 3] })}
                  className="font-medium text-[var(--m3-primary)] hover:underline"
                >
                  {tr('Sat–Wed', 'شنبه تا چهارشنبه')}
                </button>
                <span className="text-[var(--m3-text-muted)]">·</span>
                <button
                  type="button"
                  onClick={() => onChange({ ...value, daysOfWeek: [6, 0, 1, 2, 3, 4, 5] })}
                  className="font-medium text-[var(--m3-primary)] hover:underline"
                >
                  {tr('Every day', 'همه روزها')}
                </button>
              </div>
            </div>
            <div
              role="group"
              aria-label={tr('Repeat days of week', 'روزهای تکرار هفته')}
              className="grid grid-cols-7 gap-1.5"
            >
              {WEEKDAY_ORDER.map((dow) => {
                const selected = value.daysOfWeek.includes(dow);
                const shortLabel = pickText(WEEKDAY_LABELS[dow].short, lang);
                const fullLabel = pickText(WEEKDAY_LABELS[dow].full, lang);
                return (
                  <button
                    key={dow}
                    type="button"
                    aria-pressed={selected}
                    aria-label={fullLabel}
                    title={fullLabel}
                    onClick={() => toggleDay(dow)}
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

          {/* Multi-Slot Daily Time Windows */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--m3-text-secondary)]">
                <Clock className="h-3.5 w-3.5 text-[var(--m3-text-muted)]" />
                <span>{tr('Daily Active Hours', 'ساعات فعال در هر روز')}</span>
              </span>
              <button
                type="button"
                onClick={addSlot}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-2.5 py-1 text-[11px] font-semibold text-[var(--m3-text)] hover:border-[var(--m3-primary)] hover:text-[var(--m3-primary)]"
              >
                <Plus className="h-3 w-3" />
                <span>{tr('Add Time Window', 'افزودن بازه ساعتی')}</span>
              </button>
            </div>

            <div className="space-y-2">
              {value.timeSlots.map((slot, idx) => (
                <div
                  key={idx}
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2"
                >
                  <span className="text-[11px] font-medium text-[var(--m3-text-muted)]">
                    {tr(`Window #${idx + 1}`, `بازه #${idx + 1}`)}
                  </span>
                  <div className="flex flex-1 items-center gap-2">
                    <input
                      type="time"
                      dir="ltr"
                      aria-label={tr(`Window ${idx + 1} start time`, `ساعت شروع بازه ${idx + 1}`)}
                      value={slot.start}
                      onChange={(e) => updateSlot(idx, { start: e.target.value })}
                      className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-2.5 py-1 font-mono text-xs tabular-nums outline-none focus:border-[var(--m3-primary)]"
                    />
                    <span className="text-xs text-[var(--m3-text-muted)]">{tr('to', 'تا')}</span>
                    <input
                      type="time"
                      dir="ltr"
                      aria-label={tr(`Window ${idx + 1} end time`, `ساعت پایان بازه ${idx + 1}`)}
                      value={slot.end}
                      onChange={(e) => updateSlot(idx, { end: e.target.value })}
                      className="rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-2.5 py-1 font-mono text-xs tabular-nums outline-none focus:border-[var(--m3-primary)]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={value.timeSlots.length <= 1}
                    onClick={() => removeSlot(idx)}
                    aria-label={tr(`Remove time window ${idx + 1}`, `حذف بازه ساعتی ${idx + 1}`)}
                    className="rounded-lg p-1.5 text-[var(--m3-text-muted)] hover:bg-[var(--m3-error-bg)] hover:text-[var(--m3-error)] disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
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
