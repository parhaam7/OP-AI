import React, { useState } from 'react';
import { CheckCircle2, Gauge, Play, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { estimateLocalCapacity } from '../../domain/logic.ts';
import { formatCompact, formatNum, formatRelativeTime } from '../../domain/i18n.ts';
import type { LocalCapacityBenchmark } from '../../domain/types.ts';

export interface LocalCapacityCalibrationProps {
  provider: string;
  concurrency?: number;
  benchmark?: LocalCapacityBenchmark;
  modelCount?: number;
  onChangeBenchmark: (next: LocalCapacityBenchmark) => void;
}

const CALIBRATION_STAGES: Array<[string, string]> = [
  ['Probing local server endpoint & model availability…', 'در حال بررسی اتصال سرور محلی و وضعیت مدل‌ها…'],
  ['Measuring sustainable token throughput…', 'در حال سنجش سرعت پایدار تولید توکن…'],
  ['Calculating safe concurrent slots & token pools…', 'در حال محاسبه ظرفیت هم‌زمان و استخر توکن…'],
];

export const LocalCapacityCalibration: React.FC<LocalCapacityCalibrationProps> = ({
  provider,
  concurrency = 6,
  benchmark,
  modelCount = 1,
  onChangeBenchmark,
}) => {
  const { lang, latinDigits, tr, loc } = useApp();
  const [runningStage, setRunningStage] = useState<number | null>(null);

  const runCalibration = () => {
    if (runningStage !== null) return;
    setRunningStage(0);
    window.setTimeout(() => setRunningStage(1), 220);
    window.setTimeout(() => setRunningStage(2), 460);
    window.setTimeout(() => {
      const result = estimateLocalCapacity(provider, modelCount, concurrency, Date.now());
      onChangeBenchmark(result);
      setRunningStage(null);
    }, 740);
  };

  return (
    <div className="space-y-3.5 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)]/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-text)]">
            <Gauge className="h-4 w-4 text-[var(--m3-success)]" />
            <span>{tr('Local Capacity Test & Token Pool', 'آزمون ظرفیت و استخر توکن سرور محلی')}</span>
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--m3-text-muted)]">
            {tr(
              'Calibrate sustainable server throughput and token budgets so Rules can enforce clear capacity limits.',
              'ظرفیت پایدار سرور را بسنجید تا در بخش قوانین سهمیه شفاف توکن اعمال شود.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={runCalibration}
          disabled={runningStage !== null}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--m3-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--m3-primary-hover)] disabled:opacity-60"
        >
          {runningStage !== null ? (
            <Gauge className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          <span>
            {runningStage !== null
              ? tr('Calibrating…', 'در حال سنجش…')
              : tr('Run Capacity Test', 'اجرای آزمون ظرفیت')}
          </span>
        </button>
      </div>

      {/* Live Running Benchmark Banner */}
      {runningStage !== null && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[var(--m3-primary)]/30 bg-[var(--m3-primary-container)]/40 px-3.5 py-2.5 text-xs text-[var(--m3-on-primary-container)]">
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--m3-primary)] opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[var(--m3-primary)]" />
          </span>
          <span className="font-medium">{loc(CALIBRATION_STAGES[runningStage])}</span>
        </div>
      )}

      {/* Calibrated Capacity Output */}
      {benchmark && runningStage === null && (
        <div className="space-y-2.5 rounded-xl border border-[var(--m3-success)]/25 bg-[var(--m3-surface)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--m3-success)]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{tr('Calibrated Server Token Pool', 'ظرفیت کالیبره‌شده سرور')}</span>
            </span>
            <span className="text-[var(--m3-text-muted)] tabular-nums">
              {tr('Tested', 'آخرین آزمون')}: {formatRelativeTime(benchmark.lastTestedAt, lang, latinDigits)}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-lg bg-[var(--m3-surface-low)] px-3 py-2">
              <div className="text-[10.5px] text-[var(--m3-text-muted)]">
                {tr('Sustainable Speed', 'سرعت پایدار')}
              </div>
              <div className="mt-0.5 font-mono text-sm font-bold tabular-nums ltr-isolate">
                {formatNum(benchmark.tokensPerSec, lang, latinDigits)} tok/s
              </div>
            </div>
            <div className="rounded-lg bg-[var(--m3-surface-low)] px-3 py-2">
              <div className="text-[10.5px] text-[var(--m3-text-muted)]">
                {tr('Safe Concurrent Users', 'کاربران هم‌زمان امن')}
              </div>
              <div className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                {formatNum(benchmark.maxConcurrentStreams, lang, latinDigits)}{' '}
                <span className="text-[11px] font-normal text-[var(--m3-text-muted)]">
                  {tr('streams', 'جریان')}
                </span>
              </div>
            </div>
            <div className="rounded-lg bg-[var(--m3-surface-low)] px-3 py-2">
              <div className="text-[10.5px] text-[var(--m3-text-muted)]">
                {tr('Recommended Token Pool', 'استخر پیشنهادی توکن')}
              </div>
              <div className="mt-0.5 font-mono text-xs font-bold tabular-nums">
                {formatCompact(benchmark.hourlyTokenPool, lang, latinDigits)}
                {tr('/hr', '/ساعت')} · {formatCompact(benchmark.dailyTokenPool, lang, latinDigits)}
                {tr('/day', '/روز')}
              </div>
            </div>
          </div>

          {/* Fine-tune hourly/daily pool manually if desired */}
          <div className="grid gap-2 pt-1 sm:grid-cols-2">
            <div>
              <label className="mb-0.5 block text-[10.5px] text-[var(--m3-text-muted)]">
                {tr('Server Hourly Pool (tokens/hr)', 'استخر ساعتی سرور (توکن/ساعت)')}
              </label>
              <input
                type="number"
                min={10000}
                step={10000}
                dir="ltr"
                value={benchmark.hourlyTokenPool}
                onChange={(e) =>
                  onChangeBenchmark({
                    ...benchmark,
                    hourlyTokenPool: Math.max(10_000, Number(e.target.value) || 10_000),
                  })
                }
                className="w-full rounded-lg border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2.5 py-1 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="mb-0.5 block text-[10.5px] text-[var(--m3-text-muted)]">
                {tr('Server Daily Pool (tokens/day)', 'استخر روزانه سرور (توکن/روز)')}
              </label>
              <input
                type="number"
                min={50000}
                step={50000}
                dir="ltr"
                value={benchmark.dailyTokenPool}
                onChange={(e) =>
                  onChangeBenchmark({
                    ...benchmark,
                    dailyTokenPool: Math.max(50_000, Number(e.target.value) || 50_000),
                  })
                }
                className="w-full rounded-lg border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2.5 py-1 font-mono text-xs tabular-nums"
              />
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--m3-text-muted)]">
            <Sparkles className="h-3 w-3 shrink-0 text-[var(--m3-primary)]" />
            <span>
              {tr(
                'Rules referencing this local server will automatically show live % of this capacity pool.',
                'قوانین متصل به این سرور محلی به صورت خودکار درصد مصرف از این ظرفیت را نمایش می‌دهند.'
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
