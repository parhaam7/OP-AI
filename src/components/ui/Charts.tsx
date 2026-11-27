import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import { formatCompact, formatDate, formatNum, formatUsd } from '../../domain/i18n.ts';
import type { ChartBucket } from '../../domain/logic.ts';
import type { ChartGranularity, ChartMetric } from '../../domain/types.ts';

const COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
];

export const TimeSeriesChart: React.FC<{
  buckets: ChartBucket[];
  metric: ChartMetric;
  chartType: 'area' | 'bar';
  granularity: ChartGranularity;
  height?: number;
}> = ({ buckets, metric, chartType, granularity, height = 240 }) => {
  const { db, lang, latinDigits, tr } = useApp();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const formatVal = (v: number) => {
    if (metric === 'cost') return formatUsd(v, lang, latinDigits);
    if (metric === 'latency') return `${formatNum(Math.round(v), lang, latinDigits)} ms`;
    return formatCompact(v, lang, latinDigits);
  };

  const formatBucketTime = (ts: number) => {
    if (granularity === 'minute') {
      return formatDate(ts, lang, latinDigits, db.settings.timezone, {
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    if (granularity === 'hour') {
      return formatDate(ts, lang, latinDigits, db.settings.timezone, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
      });
    }
    return formatDate(ts, lang, latinDigits, db.settings.timezone, {
      month: 'short',
      day: 'numeric',
    });
  };

  const primarySeries = useMemo(
    () =>
      buckets.map((b) =>
        metric === 'tokens'
          ? b.input
          : metric === 'cost'
          ? b.cost
          : metric === 'latency'
          ? b.latencyAvg
          : b.requests
      ),
    [buckets, metric]
  );

  const secondarySeries = useMemo(
    () => (metric === 'tokens' ? buckets.map((b) => b.output) : null),
    [buckets, metric]
  );

  const maxVal = useMemo(() => {
    const peak = Math.max(
      0,
      ...primarySeries.map((v, i) =>
        chartType === 'bar' && secondarySeries ? v + secondarySeries[i] : v
      ),
      ...(secondarySeries && chartType === 'area' ? secondarySeries : [])
    );
    if (peak <= 0) return metric === 'cost' ? 1 : 4;
    const pow = 10 ** Math.floor(Math.log10(peak / 4 || 1));
    const step = Math.max(metric === 'cost' ? 0.01 : 1, Math.ceil(peak / 4 / pow) * pow);
    return step * 4;
  }, [primarySeries, secondarySeries, chartType, metric]);

  const width = 760;
  const padL = 56;
  const padR = 16;
  const padT = 16;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const getX = (i: number) =>
    buckets.length <= 1 ? padL + plotW / 2 : padL + (plotW * i) / (buckets.length - 1);
  const getY = (v: number) => padT + plotH * (1 - Math.min(1, v / maxVal));

  const buildPath = (series: number[]) => {
    if (!series.length) return '';
    return series
      .map((v, i) => {
        const x = getX(i);
        const y = getY(v);
        if (i === 0) return `M ${x} ${y}`;
        const prevX = getX(i - 1);
        const prevY = getY(series[i - 1]);
        const mid = (prevX + x) / 2;
        return `C ${mid} ${prevY}, ${mid} ${y}, ${x} ${y}`;
      })
      .join(' ');
  };

  const tickIndices = useMemo(() => {
    if (buckets.length <= 1) return [0];
    const count = Math.min(6, buckets.length);
    return [...new Set(Array.from({ length: count }, (_, i) => Math.round((i * (buckets.length - 1)) / (count - 1))))];
  }, [buckets.length]);

  const barWidth = Math.max(4, Math.min(26, (plotW / Math.max(1, buckets.length)) * 0.64));

  const hovered = hoverIdx !== null ? buckets[hoverIdx] : null;

  return (
    <div className="relative w-full select-none" dir="ltr">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={tr('Activity chart', 'نمودار فعالیت')}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Horizontal grid lines & Y axis labels */}
        {[0, 1, 2, 3, 4].map((step) => {
          const val = (maxVal / 4) * step;
          const y = getY(val);
          return (
            <g key={step}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="var(--m3-outline-subtle)"
                strokeDasharray={step > 0 ? '3 4' : undefined}
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-[var(--m3-text-muted)] text-[10px] font-mono tabular-nums"
              >
                {formatVal(val)}
              </text>
            </g>
          );
        })}

        {/* Area / Line Chart */}
        {chartType === 'area' && buckets.length > 0 && (
          <>
            <defs>
              <linearGradient id="m3AreaPrimary" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.22" />
                <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0.01" />
              </linearGradient>
              <linearGradient id="m3AreaSecondary" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-2)" stopOpacity="0.16" />
                <stop offset="100%" stopColor="var(--chart-2)" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            {buckets.length > 1 && (
              <path
                d={`${buildPath(primarySeries)} L ${getX(buckets.length - 1)} ${getY(0)} L ${getX(0)} ${getY(0)} Z`}
                fill="url(#m3AreaPrimary)"
              />
            )}
            <path
              d={buildPath(primarySeries)}
              fill="none"
              stroke="var(--chart-1)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            {secondarySeries && (
              <>
                {buckets.length > 1 && (
                  <path
                    d={`${buildPath(secondarySeries)} L ${getX(buckets.length - 1)} ${getY(0)} L ${getX(0)} ${getY(0)} Z`}
                    fill="url(#m3AreaSecondary)"
                  />
                )}
                <path
                  d={buildPath(secondarySeries)}
                  fill="none"
                  stroke="var(--chart-2)"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </>
            )}
          </>
        )}

        {/* Stacked / Single Bar Chart */}
        {chartType === 'bar' &&
          buckets.map((_, i) => {
            const cx = getX(i);
            const pVal = primarySeries[i];
            const sVal = secondarySeries ? secondarySeries[i] : 0;
            const totalH = plotH * Math.min(1, (pVal + sVal) / maxVal);
            const pH = plotH * Math.min(1, pVal / maxVal);
            const sH = Math.max(0, totalH - pH);
            const isHot = hoverIdx === i;
            return (
              <g key={i} opacity={hoverIdx === null || isHot ? 1 : 0.45}>
                {pH > 0 && (
                  <rect
                    x={cx - barWidth / 2}
                    y={padT + plotH - pH}
                    width={barWidth}
                    height={Math.max(2, pH)}
                    rx={Math.min(3, barWidth / 2)}
                    fill="var(--chart-1)"
                  />
                )}
                {sH > 0 && (
                  <rect
                    x={cx - barWidth / 2}
                    y={padT + plotH - pH - sH}
                    width={barWidth}
                    height={Math.max(2, sH)}
                    rx={Math.min(3, barWidth / 2)}
                    fill="var(--chart-2)"
                  />
                )}
              </g>
            );
          })}

        {/* Hover crosshair & active dots */}
        {hoverIdx !== null && buckets[hoverIdx] && (
          <g>
            <line
              x1={getX(hoverIdx)}
              x2={getX(hoverIdx)}
              y1={padT}
              y2={padT + plotH}
              stroke="var(--m3-outline)"
              strokeDasharray="3 3"
            />
            <circle
              cx={getX(hoverIdx)}
              cy={getY(primarySeries[hoverIdx])}
              r="4.5"
              fill="var(--chart-1)"
              stroke="var(--m3-surface)"
              strokeWidth="2"
            />
            {secondarySeries && chartType === 'area' && (
              <circle
                cx={getX(hoverIdx)}
                cy={getY(secondarySeries[hoverIdx])}
                r="4"
                fill="var(--chart-2)"
                stroke="var(--m3-surface)"
                strokeWidth="2"
              />
            )}
          </g>
        )}

        {/* X axis ticks */}
        {tickIndices.map((idx) => (
          <text
            key={idx}
            x={getX(idx)}
            y={height - 8}
            textAnchor="middle"
            className="fill-[var(--m3-text-muted)] text-[10px] font-mono tabular-nums"
          >
            {formatBucketTime(buckets[idx].time)}
          </text>
        ))}

        {/* Invisible pointer hit zones */}
        {buckets.map((_, i) => {
          const stepW = buckets.length <= 1 ? plotW : plotW / (buckets.length - 1);
          const x = Math.max(padL, getX(i) - stepW / 2);
          return (
            <rect
              key={`hit-${i}`}
              x={x}
              y={padT}
              width={stepW}
              height={plotH}
              fill="transparent"
              className="cursor-crosshair"
              onMouseEnter={() => setHoverIdx(i)}
            />
          );
        })}
      </svg>

      {/* Floating Tooltip */}
      {hovered && hoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-2 z-20 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 text-xs shadow-md"
          style={{
            left: hoverIdx > buckets.length * 0.65 ? '16px' : undefined,
            right: hoverIdx <= buckets.length * 0.65 ? '16px' : undefined,
          }}
          dir={lang === 'fa' ? 'rtl' : 'ltr'}
        >
          <div className="font-semibold text-[var(--m3-text)]">
            {formatBucketTime(hovered.time)}
          </div>
          <div className="mt-1 space-y-0.5 font-mono text-[11px] tabular-nums text-[var(--m3-text-secondary)]">
            {metric === 'tokens' ? (
              <>
                <div>
                  {tr('Input', 'ورودی')}: <strong>{formatNum(hovered.input, lang, latinDigits)}</strong>
                </div>
                <div>
                  {tr('Output', 'خروجی')}: <strong>{formatNum(hovered.output, lang, latinDigits)}</strong>
                </div>
              </>
            ) : (
              <div>
                {metric === 'cost'
                  ? formatUsd(hovered.cost, lang, latinDigits)
                  : metric === 'latency'
                  ? `${formatNum(hovered.latencyAvg, lang, latinDigits)} ms`
                  : `${formatNum(hovered.requests, lang, latinDigits)} ${tr('requests', 'درخواست')}`}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Clean Legend */}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--m3-text-secondary)]">
        {metric === 'tokens' ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[var(--chart-1)]" />
              {tr('Input tokens', 'توکن ورودی')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[var(--chart-2)]" />
              {tr('Output tokens', 'توکن خروجی')}
            </span>
          </>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[var(--chart-1)]" />
            {metric === 'cost'
              ? tr('USD Spend', 'هزینه دلاری')
              : metric === 'latency'
              ? tr('Avg Latency (ms)', 'میانگین زمان پاسخ')
              : tr('Requests', 'تعداد درخواست')}
          </span>
        )}
      </div>
    </div>
  );
};

export const DistributionChart: React.FC<{
  items: Array<{ id: string; label: string; value: number; share: number }>;
  metric: ChartMetric;
  mode?: 'donut' | 'bars';
}> = ({ items, metric, mode = 'donut' }) => {
  const { lang, latinDigits, tr } = useApp();
  const [hotIdx, setHotIdx] = useState<number | null>(null);

  const fmtVal = (v: number) => {
    if (metric === 'cost') return formatUsd(v, lang, latinDigits);
    if (metric === 'latency') return `${formatNum(Math.round(v), lang, latinDigits)} ms`;
    return formatCompact(v, lang, latinDigits);
  };

  const total = items.reduce((s, item) => s + item.value, 0);

  if (!items.length || total <= 0) {
    return (
      <div className="py-10 text-center text-xs text-[var(--m3-text-muted)]">
        {tr('No usage activity in this timeframe.', 'در این بازه مصرفی ثبت نشده است.')}
      </div>
    );
  }

  if (mode === 'bars') {
    const maxV = Math.max(1, ...items.map((i) => i.value));
    return (
      <div className="space-y-3">
        {items.map((item, idx) => (
          <div key={item.id} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-medium text-[var(--m3-text)]">{item.label}</span>
              <span className="font-mono tabular-nums text-[var(--m3-text-secondary)]">
                {fmtVal(item.value)} · {formatNum(item.share, lang, latinDigits, { style: 'percent', maximumFractionDigits: 1 })}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--m3-surface-high)]">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.max(3, (item.value / maxV) * 100)}%`,
                  backgroundColor: COLORS[idx % COLORS.length],
                }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const r = 56;
  const C = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative h-36 w-36">
        <svg viewBox="0 0 144 144" className="h-full w-full -rotate-90">
          <circle
            cx="72"
            cy="72"
            r={r}
            fill="none"
            stroke="var(--m3-surface-high)"
            strokeWidth="15"
          />
          {items.map((item, idx) => {
            const len = Math.max(3, item.share * C - (items.length > 1 ? 3 : 0));
            const currentOffset = offset;
            offset += item.share * C;
            const dimmed = hotIdx !== null && hotIdx !== idx;
            return (
              <circle
                key={item.id}
                cx="72"
                cy="72"
                r={r}
                fill="none"
                stroke={COLORS[idx % COLORS.length]}
                strokeWidth={hotIdx === idx ? '18' : '15'}
                strokeDasharray={`${len.toFixed(2)} ${C.toFixed(2)}`}
                strokeDashoffset={(-currentOffset).toFixed(2)}
                opacity={dimmed ? 0.3 : 1}
                className="cursor-pointer transition-all duration-150"
                onMouseEnter={() => setHotIdx(idx)}
                onMouseLeave={() => setHotIdx(null)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-base font-bold tabular-nums text-[var(--m3-text)]">
            {fmtVal(hotIdx !== null ? items[hotIdx].value : total)}
          </span>
          <span className="max-w-[84px] truncate text-[11px] text-[var(--m3-text-muted)]">
            {hotIdx !== null
              ? items[hotIdx].label
              : metric === 'cost'
              ? 'USD'
              : metric === 'requests'
              ? tr('Requests', 'درخواست')
              : tr('Tokens', 'توکن')}
          </span>
        </div>
      </div>

      <div className="w-full space-y-1.5">
        {items.map((item, idx) => (
          <div
            key={item.id}
            onMouseEnter={() => setHotIdx(idx)}
            onMouseLeave={() => setHotIdx(null)}
            className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition-colors ${
              hotIdx === idx ? 'bg-[var(--m3-surface-low)]' : ''
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-xs"
                style={{ backgroundColor: COLORS[idx % COLORS.length] }}
              />
              <span className="truncate text-[var(--m3-text)]">{item.label}</span>
            </div>
            <span className="shrink-0 font-mono font-medium tabular-nums text-[var(--m3-text-secondary)]">
              {formatNum(item.share, lang, latinDigits, {
                style: 'percent',
                maximumFractionDigits: 1,
              })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
