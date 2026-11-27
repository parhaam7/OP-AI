import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Cpu,
  Plus,
  RefreshCw,
  Search,
  Server,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { PROVIDER_CATALOG } from '../domain/seed.ts';
import {
  estimateLocalCapacityFromHardware,
  HARDWARE_PRESETS,
  isValidHttpUrl,
} from '../domain/logic.ts';
import { formatCompact, formatNum, formatUsd } from '../domain/i18n.ts';
import type {
  LocalCapacityBenchmark,
  LocalHardwareSpec,
  ModelPricing,
  ModelSource,
  ProtocolType,
  SourceType,
} from '../domain/types.ts';
import {
  ConfirmModal,
  Drawer,
  ModelChips,
  PageHeader,
  SegmentedControl,
  Switch,
} from '../components/ui/Primitives.tsx';
import { LocalCapacityCalibration } from '../components/ui/LocalCapacityCalibration.tsx';

export const ModelsPage: React.FC = () => {
  const { db, updateDb, navigate, addAudit, pushNotification, showToast, lang, latinDigits, tr, loc } = useApp();

  const [viewMode, setViewMode] = useState<'simple' | 'table'>('simple');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | SourceType>('all');
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Add / Edit Source Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [srcType, setSrcType] = useState<SourceType>('local');
  const [provider, setProvider] = useState('vLLM');
  const [protocol, setProtocol] = useState<ProtocolType>('openai');
  const [srcName, setSrcName] = useState('');
  const [srcUrl, setSrcUrl] = useState('http://10.0.10.20:8000/v1');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [modelsDraft, setModelsDraft] = useState<ModelPricing[]>([
    { id: 'qwen2.5-32b', input: 0, output: 0, cache: 0, cacheWrite: null },
  ]);
  const [manualModelId, setManualModelId] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [concurrency, setConcurrency] = useState('24');
  const [priority, setPriority] = useState('10');
  const [proxy, setProxy] = useState('');
  const [notes, setNotes] = useState('');
  const [testing, setTesting] = useState(false);
  const [hardwareSpec, setHardwareSpec] = useState<LocalHardwareSpec>(() => ({
    ...HARDWARE_PRESETS[0].spec,
  }));
  const [capacityBenchmark, setCapacityBenchmark] = useState<LocalCapacityBenchmark | undefined>(
    () => estimateLocalCapacityFromHardware(HARDWARE_PRESETS[0].spec, 1)
  );

  const [deleteTarget, setDeleteTarget] = useState<ModelSource | null>(null);

  const filteredSources = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.sources.filter((s) => {
      if (typeFilter !== 'all' && s.type !== typeFilter) return false;
      if (!q) return true;
      const n = Array.isArray(s.name) ? s.name.join(' ').toLowerCase() : s.name.toLowerCase();
      return (
        n.includes(q) ||
        s.provider.toLowerCase().includes(q) ||
        s.url.toLowerCase().includes(q) ||
        s.models.some((m) => m.id.toLowerCase().includes(q))
      );
    });
  }, [db.sources, search, typeFilter]);

  const openAddDrawer = (initialType: SourceType = 'local') => {
    setEditingId(null);
    setSrcType(initialType);
    if (initialType === 'local') {
      setProvider('vLLM');
      setProtocol('openai');
      setSrcName('');
      setSrcUrl('http://10.0.10.20:8000/v1');
      setModelsDraft([{ id: 'qwen2.5-32b', input: 0, output: 0, cache: 0, cacheWrite: null }]);
      const defaultSpec = { ...HARDWARE_PRESETS[0].spec };
      setHardwareSpec(defaultSpec);
      setCapacityBenchmark(estimateLocalCapacityFromHardware(defaultSpec, 1));
    } else {
      const cat = PROVIDER_CATALOG.OpenAI;
      setProvider('OpenAI');
      setProtocol(cat.protocol);
      setSrcName('');
      setSrcUrl(cat.url);
      setModelsDraft(
        cat.models.map(([id, input, output, cache]) => ({ id, input, output, cache, cacheWrite: null }))
      );
    }
    setApiKeyInput('');
    setConcurrency('24');
    setPriority('10');
    setProxy('');
    setNotes('');
    setShowAdvanced(false);
    setDrawerOpen(true);
  };

  const openEditDrawer = (src: ModelSource) => {
    setEditingId(src.id);
    setSrcType(src.type);
    setProvider(src.provider);
    setProtocol(src.protocol);
    setSrcName(loc(src.name));
    setSrcUrl(src.url);
    setApiKeyInput('');
    setModelsDraft(src.models.map((m) => ({ ...m })));
    setConcurrency(String(src.concurrency));
    setPriority(String(src.priority));
    setProxy(src.proxy);
    setNotes(src.notes);
    if (src.type === 'local') {
      const spec = src.hardwareSpec ? { ...src.hardwareSpec } : { ...HARDWARE_PRESETS[0].spec };
      setHardwareSpec(spec);
      setCapacityBenchmark(
        src.capacityBenchmark
          ? { ...src.capacityBenchmark }
          : estimateLocalCapacityFromHardware(spec, src.models.length)
      );
    }
    setShowAdvanced(false);
    setDrawerOpen(true);
  };

  const handleTestConnection = (src?: ModelSource) => {
    setTesting(true);
    setTimeout(() => {
      setTesting(false);
      if (src) {
        updateDb((prev) => ({
          ...prev,
          sources: prev.sources.map((s) => (s.id === src.id ? { ...s, healthy: true } : s)),
        }));
        pushNotification({
          category: 'health',
          severity: 'success',
          audience: 'admin',
          title: [
            `${Array.isArray(src.name) ? src.name[0] : src.name} passed health check`,
            `آزمون سلامت «${Array.isArray(src.name) ? src.name[1] : src.name}» موفق بود`,
          ],
          body: [
            `Endpoint responded healthy with ${src.models.length} discovered model(s).`,
            `سرویس با ${src.models.length} مدل شناسایی‌شده سالم پاسخ داد.`,
          ],
          actionRoute: { page: 'model-detail', id: src.id },
          actionLabel: ['View source', 'مشاهده منبع'],
        });
        showToast(
          tr(
            `${loc(src.name)} responded healthy (${src.models.length} models discovered)`,
            `${loc(src.name)} سالم پاسخ داد (${formatNum(src.models.length, lang, latinDigits)} مدل کشف شد)`
          )
        );
      } else {
        const cat = PROVIDER_CATALOG[provider];
        if (cat && srcType === 'internet') {
          setModelsDraft(
            cat.models.map(([id, input, output, cache]) => ({
              id,
              input,
              output,
              cache,
              cacheWrite: null,
            }))
          );
        }
        showToast(tr('Connection verified & models discovered', 'اتصال تأیید و مدل‌ها شناسایی شدند'));
      }
    }, 350);
  };

  const handleSaveSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!srcName.trim() || !isValidHttpUrl(srcUrl.trim())) {
      showToast(tr('Enter a valid name and HTTP(S) URL.', 'نام معتبر و نشانی HTTP/HTTPS صحیح وارد کنید.'), {
        problem: true,
      });
      return;
    }
    const id = editingId || `src-${Date.now()}`;
    const existing = editingId ? db.sources.find((s) => s.id === editingId) : undefined;
    const payload: ModelSource = {
      id,
      name: existing
        ? Array.isArray(existing.name)
          ? lang === 'fa'
            ? [existing.name[0], srcName.trim()]
            : [srcName.trim(), existing.name[1]]
          : srcName.trim()
        : [srcName.trim(), srcName.trim()],
      type: srcType,
      protocol,
      provider,
      url: srcUrl.trim(),
      active: existing ? existing.active : true,
      healthy: true,
      concurrency:
        srcType === 'local' && capacityBenchmark
          ? capacityBenchmark.maxConcurrentStreams
          : Math.max(1, Number(concurrency) || 20),
      priority: Math.max(1, Number(priority) || 10),
      privacy: srcType === 'local' ? 'private' : 'shared',
      models: modelsDraft,
      created: existing?.created || Date.now(),
      notes: notes.trim(),
      proxy: proxy.trim(),
      credential: existing ? existing.credential || Boolean(apiKeyInput) : Boolean(apiKeyInput),
      hardwareSpec: srcType === 'local' ? hardwareSpec : undefined,
      capacityBenchmark:
        srcType === 'local'
          ? capacityBenchmark || estimateLocalCapacityFromHardware(hardwareSpec, modelsDraft.length)
          : undefined,
    };

    updateDb((prev) => ({
      ...prev,
      sources: existing
        ? prev.sources.map((s) => (s.id === id ? payload : s))
        : [...prev.sources, payload],
    }));
    addAudit(existing ? 'source.update' : 'source.create', [
      `${existing ? 'Updated' : 'Connected'} model source "${srcName.trim()}"`,
      `${existing ? 'ویرایش' : 'اتصال'} منبع مدل «${srcName.trim()}»`,
    ]);
    showToast(existing ? tr('Model source updated', 'منبع مدل ذخیره شد') : tr('Model source connected', 'منبع مدل متصل شد'));
    setDrawerOpen(false);
  };

  const toggleSourceActive = (src: ModelSource, next: boolean) => {
    updateDb((prev) => ({
      ...prev,
      sources: prev.sources.map((s) => (s.id === src.id ? { ...s, active: next } : s)),
    }));
    addAudit(next ? 'source.enable' : 'source.pause', [
      `${next ? 'Enabled' : 'Paused'} model source "${loc(src.name)}"`,
      `${next ? 'فعال‌سازی' : 'توقف'} منبع مدل «${loc(src.name)}»`,
    ]);
    showToast(next ? tr('Source enabled', 'منبع فعال شد') : tr('Source paused', 'منبع متوقف شد'));
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    updateDb((prev) => ({
      ...prev,
      sources: prev.sources.filter((s) => s.id !== deleteTarget.id),
      roles: prev.roles.map((r) => ({
        ...r,
        sources: r.sources.filter((id) => id !== deleteTarget.id),
      })),
    }));
    addAudit('source.delete', [`Removed model source "${loc(deleteTarget.name)}"`, `حذف منبع مدل «${loc(deleteTarget.name)}»`], {
      method: 'DELETE',
    });
    showToast(tr('Model source removed', 'منبع مدل حذف شد'));
    setDeleteTarget(null);
  };

  const localSources = filteredSources.filter((s) => s.type === 'local');
  const cloudSources = filteredSources.filter((s) => s.type === 'internet');

  return (
    <div className="space-y-5">
      <PageHeader
        title={tr('Models', 'مدل‌ها و منابع')}
        subtitle={tr(
          'Connect local on-premise GPU servers or cloud AI providers in one clean flow.',
          'سرورهای محلی GPU یا ارائه‌دهندگان ابری را در یک جریان ساده متصل و مدیریت کنید.'
        )}
        actions={
          <>
            <SegmentedControl
              size="sm"
              value={viewMode}
              onChange={setViewMode}
              options={[
                { id: 'simple', label: tr('Simple Cards', 'نمای ساده') },
                { id: 'table', label: tr('Full Table', 'جدول کامل') },
              ]}
            />
            <button
              type="button"
              onClick={() => openAddDrawer('local')}
              className="m3-btn-filled inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold"
            >
              <Plus className="h-4 w-4" />
              <span>{tr('Connect Source', 'اتصال منبع جدید')}</span>
            </button>
          </>
        }
      />

      {/* Search & Controls */}
      <div className="m3-card flex flex-wrap items-center justify-between gap-2.5 p-4">
        <div className="flex flex-wrap flex-1 items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--m3-text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr('Search server, provider, or model ID…', 'جستجوی سرور، ارائه‌دهنده یا شناسه مدل…')}
              className="w-full rounded-full border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] py-2 ps-10 pe-4 text-xs outline-none focus:border-[var(--m3-primary)]"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | SourceType)}
            className="rounded-full border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3.5 py-2 text-xs outline-none focus:border-[var(--m3-primary)]"
          >
            <option value="all">{tr('Local & Cloud', 'محلی و ابری')}</option>
            <option value="local">{tr('Local GPU Servers', 'سرورهای محلی')}</option>
            <option value="internet">{tr('Cloud Providers', 'سرویس‌های ابری')}</option>
          </select>
        </div>
        <div className="flex items-center gap-2.5 text-xs text-[var(--m3-text-secondary)]">
          <span>{tr('Auto-refresh', 'بروزرسانی خودکار')}</span>
          <Switch size="sm" checked={autoRefresh} onChange={setAutoRefresh} />
        </div>
      </div>

      {/* SIMPLE CARD VIEW (Default iOS-simple grouped layout) */}
      {viewMode === 'simple' && (
        <div className="space-y-6">
          {[
            {
              title: tr('Local On-Premise GPU Servers', 'سرورهای محلی GPU (درون‌سازمانی)'),
              icon: Cpu,
              items: localSources,
              addType: 'local' as SourceType,
            },
            {
              title: tr('Cloud AI Providers', 'ارائه‌دهندگان ابری هوش مصنوعی'),
              icon: Cloud,
              items: cloudSources,
              addType: 'internet' as SourceType,
            },
          ].map((group) => {
            const Icon = group.icon;
            return (
              <section key={group.title} className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--m3-text-secondary)]">
                    <Icon className="h-4 w-4 text-[var(--m3-primary)]" />
                    <span>{group.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAddDrawer(group.addType)}
                    className="text-xs font-medium text-[var(--m3-primary)] hover:underline"
                  >
                    + {tr('Add', 'افزودن')}
                  </button>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {group.items.map((src) => {
                    const linkedRoles = db.roles.filter((r) => r.sources.includes(src.id)).length;
                    return (
                      <div
                        key={src.id}
                        onClick={() => navigate('model-detail', src.id)}
                        className="m3-card-interactive cursor-pointer p-5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`h-2.5 w-2.5 rounded-full ${
                                  src.active && src.healthy
                                    ? 'bg-[var(--m3-success)]'
                                    : !src.healthy
                                    ? 'bg-[var(--m3-error)]'
                                    : 'bg-[var(--m3-text-muted)]/40'
                                }`}
                              />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate('model-detail', src.id);
                                }}
                                className="truncate text-start text-sm font-semibold text-[var(--m3-text)] hover:text-[var(--m3-primary)]"
                              >
                                {loc(src.name)}
                              </button>
                            </div>
                            <p className="mt-1 truncate font-mono text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                              {src.provider} · {src.url}
                            </p>
                          </div>
                          <div onClick={(e) => e.stopPropagation()}>
                            <Switch
                              size="sm"
                              checked={src.active}
                              onChange={(next) => toggleSourceActive(src, next)}
                            />
                          </div>
                        </div>

                        <div className="mt-4">
                          <ModelChips models={src.models.map((m) => m.id)} max={4} />
                        </div>

                        {src.type === 'local' && src.capacityBenchmark && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--m3-surface-low)] px-3 py-2 text-[11px] tabular-nums">
                            <span className="font-medium text-[var(--m3-text-secondary)]">
                              {src.hardwareSpec?.gpuCount
                                ? `${src.hardwareSpec.gpuCount}× ${src.hardwareSpec.gpuModel} (${src.hardwareSpec.vramGb} GB VRAM)`
                                : `${src.hardwareSpec?.cpuCores || 16} vCPU · ${src.hardwareSpec?.ramGb || 64} GB RAM`}
                            </span>
                            <span className="font-mono font-semibold text-[var(--m3-success)]">
                              {formatCompact(src.capacityBenchmark.hourlyTokenPool, lang, latinDigits)}
                              {tr('/hr', '/ساعت')} · {formatNum(src.capacityBenchmark.tokensPerSec, lang, latinDigits)} tok/s
                            </span>
                          </div>
                        )}

                        <div
                          className="mt-4 flex items-center justify-between border-t border-[var(--m3-outline-subtle)] pt-3 text-xs"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-[var(--m3-text-muted)]">
                            {src.healthy ? (
                              <span className="inline-flex items-center gap-1 text-[var(--m3-success)]">
                                <Wifi className="h-3.5 w-3.5" />
                                {tr('Healthy', 'سالم')}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[var(--m3-error)]">
                                <WifiOff className="h-3.5 w-3.5" />
                                {tr('Unreachable', 'قطع')}
                              </span>
                            )}{' '}
                            · {formatNum(linkedRoles, lang, latinDigits)} {tr('rules', 'قانون')}
                          </span>
                          <div className="flex items-center gap-2">
                            {src.type === 'local' && (
                              <button
                                type="button"
                                onClick={() => navigate('model-detail', src.id)}
                                className="rounded-full border border-[var(--m3-success)]/35 bg-[var(--m3-success-bg)] px-3 py-1 text-[11px] font-semibold text-[var(--m3-success)] transition-colors hover:border-[var(--m3-success)]"
                              >
                                {tr('Calibrate', 'کالیبراسیون')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleTestConnection(src)}
                              className="m3-btn-tonal px-3 py-1 text-[11px]"
                            >
                              {tr('Test', 'آزمون')}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditDrawer(src)}
                              className="m3-btn-outlined px-3 py-1 text-[11px]"
                            >
                              {tr('Edit', 'ویرایش')}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* FULL TABLE VIEW (100% sub2api Accounts parity + bulk pause) */}
      {viewMode === 'table' && (
        <div className="space-y-3">
          {selectedIds.length > 0 && (
            <div className="flex items-center justify-between rounded-xl bg-[var(--m3-primary-container)] px-4 py-2 text-xs text-[var(--m3-on-primary-container)]">
              <span className="font-semibold">
                {formatNum(selectedIds.length, lang, latinDigits)} {tr('selected', 'انتخاب شده')}
              </span>
              <button
                type="button"
                onClick={() => {
                  updateDb((prev) => ({
                    ...prev,
                    sources: prev.sources.map((s) =>
                      selectedIds.includes(s.id) ? { ...s, active: false } : s
                    ),
                  }));
                  showToast(tr('Selected sources paused', 'منابع انتخاب‌شده متوقف شدند'));
                  setSelectedIds([]);
                }}
                className="rounded-lg bg-[var(--m3-surface)] px-3 py-1 font-medium text-[var(--m3-warning)]"
              >
                {tr('Pause Selected', 'توقف گروهی')}
              </button>
            </div>
          )}

          <div className="m3-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[11px] text-[var(--m3-text-secondary)]">
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        checked={
                          filteredSources.length > 0 &&
                          filteredSources.every((s) => selectedIds.includes(s.id))
                        }
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? filteredSources.map((s) => s.id) : [])
                        }
                        className="accent-[var(--m3-primary)]"
                      />
                    </th>
                    <th className="px-3 py-3 text-start">{tr('Source', 'منبع')}</th>
                    <th className="px-3 py-3 text-start">{tr('Type / Protocol', 'نوع / پروتکل')}</th>
                    <th className="px-3 py-3 text-start">{tr('Models', 'مدل‌ها')}</th>
                    <th className="px-3 py-3 text-end">{tr('Concurrency', 'هم‌زمانی')}</th>
                    <th className="px-3 py-3 text-end">{tr('Priority', 'اولویت')}</th>
                    <th className="px-3 py-3 text-start">{tr('Health', 'سلامت')}</th>
                    <th className="px-4 py-3 text-end">{tr('Actions', 'اقدام')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                  {filteredSources.map((src) => (
                    <tr
                      key={src.id}
                      onClick={() => navigate('model-detail', src.id)}
                      className="cursor-pointer hover:bg-[var(--m3-surface-low)]"
                    >
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(src.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, src.id] : prev.filter((x) => x !== src.id)
                            )
                          }
                          className="accent-[var(--m3-primary)]"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold">{loc(src.name)}</div>
                        <div className="font-mono text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                          {src.url}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {src.type === 'local' ? tr('Local', 'محلی') : tr('Cloud', 'ابری')} ·{' '}
                        <span className="font-mono">{src.protocol}</span>
                      </td>
                      <td className="px-3 py-3">
                        <div>{formatNum(src.models.length, lang, latinDigits)}</div>
                        {src.type === 'local' && src.capacityBenchmark && (
                          <div className="font-mono text-[10.5px] text-[var(--m3-success)]">
                            {formatCompact(src.capacityBenchmark.hourlyTokenPool, lang, latinDigits)}
                            {tr('/hr', '/ساعت')}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-end font-mono">{src.concurrency}</td>
                      <td className="px-3 py-3 text-end font-mono">{src.priority}</td>
                      <td className="px-3 py-3">
                        <span className={src.healthy ? 'text-[var(--m3-success)]' : 'text-[var(--m3-error)]'}>
                          {src.healthy ? tr('Healthy', 'سالم') : tr('Unreachable', 'قطع')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-end" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-2">
                          <Switch
                            size="sm"
                            checked={src.active}
                            onChange={(next) => toggleSourceActive(src, next)}
                          />
                          <button
                            type="button"
                            onClick={() => openEditDrawer(src)}
                            className="rounded-lg border border-[var(--m3-outline-subtle)] px-2 py-1 text-[11px]"
                          >
                            {tr('Edit', 'ویرایش')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(src)}
                            className="rounded-lg p-1 text-[var(--m3-text-muted)] hover:text-[var(--m3-error)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Streamlined Connect / Edit Model Source Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? tr('Edit Model Source', 'ویرایش منبع مدل') : tr('Connect Model Source', 'اتصال منبع مدل جدید')}
        subtitle={tr(
          'Upstream API keys are write-only and never displayed again after saving.',
          'کلید API سرویس بالادستی پس از ذخیره هرگز دوباره نمایش داده نمی‌شود.'
        )}
      >
        <form onSubmit={handleSaveSource} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['local', tr('Local GPU Server', 'سرور محلی GPU'), Server],
                ['internet', tr('Cloud AI Provider', 'سرویس ابری AI'), Cloud],
              ] as const
            ).map(([val, label, Icon]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setSrcType(val);
                  if (val === 'internet') {
                    const cat = PROVIDER_CATALOG.OpenAI;
                    setProvider('OpenAI');
                    setProtocol(cat.protocol);
                    setSrcUrl(cat.url);
                  } else {
                    setProvider('vLLM');
                    setProtocol('openai');
                    setSrcUrl('http://10.0.10.20:8000/v1');
                  }
                }}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold ${
                  srcType === val
                    ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                    : 'border-[var(--m3-outline-subtle)] text-[var(--m3-text-secondary)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">{tr('Display Name', 'نام نمایشی')}</label>
              <input
                type="text"
                required
                value={srcName}
                onChange={(e) => setSrcName(e.target.value)}
                placeholder={srcType === 'local' ? 'Atlas GPU Cluster' : 'OpenAI Production'}
                className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{tr('Provider / Runtime', 'ارائه‌دهنده')}</label>
              {srcType === 'internet' ? (
                <select
                  value={provider}
                  onChange={(e) => {
                    const p = e.target.value;
                    setProvider(p);
                    const cat = PROVIDER_CATALOG[p];
                    if (cat) {
                      setProtocol(cat.protocol);
                      setSrcUrl(cat.url);
                      setModelsDraft(
                        cat.models.map(([id, input, output, cache]) => ({
                          id,
                          input,
                          output,
                          cache,
                          cacheWrite: null,
                        }))
                      );
                    }
                  }}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
                >
                  <option value="OpenAI">OpenAI</option>
                  <option value="Anthropic">Anthropic</option>
                  <option value="Google">Google AI</option>
                  <option value="Custom">Custom OpenAI-compatible</option>
                </select>
              ) : (
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
                >
                  <option value="vLLM">vLLM</option>
                  <option value="Ollama">Ollama</option>
                  <option value="TGI">Text Generation Inference</option>
                  <option value="llama.cpp">llama.cpp</option>
                </select>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">{tr('Endpoint Base URL', 'نشانی سرویس')}</label>
            <input
              type="url"
              dir="ltr"
              required
              value={srcUrl}
              onChange={(e) => setSrcUrl(e.target.value)}
              className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">
              {tr('Upstream API Key (write-only)', 'کلید API بالادستی (مخفی پس از ذخیره)')}
            </label>
            <input
              type="password"
              dir="ltr"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={editingId ? tr('Leave blank to keep stored credential', 'خالی = حفظ کلید فعلی') : 'sk-...'}
              className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
            />
          </div>

          {/* Hardware Profile & Capacity Calibration (Local GPU Servers Only) */}
          {srcType === 'local' && (
            <LocalCapacityCalibration
              spec={hardwareSpec}
              benchmark={capacityBenchmark}
              modelCount={modelsDraft.length}
              onChangeSpec={setHardwareSpec}
              onChangeBenchmark={(bench) => {
                setCapacityBenchmark(bench);
                setConcurrency(String(bench.maxConcurrentStreams));
              }}
            />
          )}

          {/* Test & Discover Models */}
          <div className="flex items-center justify-between rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-3">
            <div className="text-xs">
              <div className="font-semibold">
                {srcType === 'local'
                  ? tr('Served Local Models (No USD Billing)', 'مدل‌های محلی (بدون تعرفه دلاری)')
                  : tr('Models & Pricing (USD / 1M tokens)', 'مدل‌ها و تعرفه (دلار به ازای ۱ میلیون توکن)')}
              </div>
              <div className="text-[11px] text-[var(--m3-text-muted)]">
                {formatNum(modelsDraft.length, lang, latinDigits)} {tr('models configured', 'مدل تنظیم‌شده')}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleTestConnection()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--m3-surface)] border border-[var(--m3-outline)] px-3 py-1.5 text-xs font-medium hover:border-[var(--m3-primary)]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
              <span>{tr('Test & Discover', 'آزمون و کشف')}</span>
            </button>
          </div>

          <div className="space-y-2">
            {modelsDraft.map((m, idx) => (
              <div
                key={idx}
                className={`grid items-center gap-2 rounded-xl border border-[var(--m3-outline-subtle)] p-2 text-xs ${
                  srcType === 'local'
                    ? 'grid-cols-[1fr_auto_auto]'
                    : 'grid-cols-[1.5fr_1fr_1fr_auto]'
                }`}
              >
                <span className="truncate font-mono text-[11px] ltr-isolate">{m.id}</span>
                {srcType === 'local' ? (
                  <span className="rounded-md bg-[var(--m3-success-bg)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--m3-success)]">
                    {tr('Local · Token Pool', 'محلی · سهمیه توکن')}
                  </span>
                ) : (
                  <>
                    <input
                      type="number"
                      step="0.05"
                      dir="ltr"
                      value={m.input ?? 0}
                      onChange={(e) =>
                        setModelsDraft((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, input: Number(e.target.value) } : x))
                        )
                      }
                      aria-label="Input USD"
                      className="rounded-lg border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2 py-1 font-mono text-[11px]"
                    />
                    <input
                      type="number"
                      step="0.05"
                      dir="ltr"
                      value={m.output ?? 0}
                      onChange={(e) =>
                        setModelsDraft((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, output: Number(e.target.value) } : x))
                        )
                      }
                      aria-label="Output USD"
                      className="rounded-lg border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2 py-1 font-mono text-[11px]"
                    />
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setModelsDraft((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-1 text-[var(--m3-text-muted)] hover:text-[var(--m3-error)]"
                >
                  ×
                </button>
              </div>
            ))}
            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={manualModelId}
                onChange={(e) => setManualModelId(e.target.value)}
                placeholder={tr('Add manual model ID (e.g. gpt-4o-mini)', 'افزودن شناسه مدل دستی')}
                className="flex-1 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-1.5 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const id = manualModelId.trim();
                  if (!id) return;
                  setModelsDraft((prev) => [
                    ...prev,
                    { id, input: srcType === 'local' ? 0 : 1, output: srcType === 'local' ? 0 : 4, cache: 0, cacheWrite: null },
                  ]);
                  setManualModelId('');
                }}
                className="rounded-xl border border-[var(--m3-outline)] px-3 py-1.5 text-xs font-medium"
              >
                {tr('Add', 'افزودن')}
              </button>
            </div>
          </div>

          {/* Collapsed Advanced Scheduling (sub2api internals) */}
          <div className="border-t border-[var(--m3-outline-subtle)] pt-3">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between text-xs font-semibold text-[var(--m3-text-secondary)]"
            >
              <span>{tr('Advanced Scheduling & Proxy (optional)', 'زمان‌بندی پیشرفته و پراکسی (اختیاری)')}</span>
              {showAdvanced ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showAdvanced && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Concurrency', 'هم‌زمانی')}
                  </label>
                  <input
                    type="number"
                    dir="ltr"
                    value={concurrency}
                    onChange={(e) => setConcurrency(e.target.value)}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Priority', 'اولویت')}
                  </label>
                  <input
                    type="number"
                    dir="ltr"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-1.5 font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Outbound Proxy URL', 'نشانی پراکسی خروجی')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={proxy}
                    onChange={(e) => setProxy(e.target.value)}
                    placeholder="http://proxy.internal:8080"
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-1.5 font-mono text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="rounded-xl px-4 py-2 text-xs font-medium text-[var(--m3-text-secondary)]"
            >
              {tr('Cancel', 'انصراف')}
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--m3-primary)] px-5 py-2 text-xs font-semibold text-white"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{tr('Save Source', 'ذخیره منبع')}</span>
            </button>
          </div>
        </form>
      </Drawer>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={tr(`Remove "${loc(deleteTarget?.name)}"?`, `حذف منبع «${loc(deleteTarget?.name)}»؟`)}
        impact={tr(
          'Any rules depending exclusively on this source will lose model availability.',
          'قوانینی که تنها به این منبع وابسته‌اند دسترسی مدل خود را از دست خواهند داد.'
        )}
        description={tr('You can reconnect this endpoint anytime.', 'هر زمان می‌توانید این منبع را دوباره متصل کنید.')}
        confirmLabel={tr('Remove source', 'حذف منبع')}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
