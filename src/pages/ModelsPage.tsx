import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cloud,
  Cpu,
  Gauge,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { PROVIDER_CATALOG } from '../domain/seed.ts';
import { estimateLocalCapacity, isValidHttpUrl } from '../domain/logic.ts';
import { formatCompact, formatNum } from '../domain/i18n.ts';
import type {
  CloudAuthMethod,
  LocalCapacityBenchmark,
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
import { TablePagination, usePagination } from '../components/ui/Pagination.tsx';

const POPULAR_LOCAL_MODELS = [
  'qwen2.5-32b',
  'qwen2.5-coder-32b',
  'llama-3.3-70b-instruct',
  'deepseek-r1-14b',
  'mistral-small-24b',
  'bge-m3-embed',
];

export const ModelsPage: React.FC = () => {
  const { db, updateDb, navigate, addAudit, showToast, lang, latinDigits, tr, loc } = useApp();

  const [viewMode, setViewMode] = useState<'simple' | 'table'>('simple');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | SourceType>('all');
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Add / Edit Source Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [srcType, setSrcType] = useState<SourceType>('local');
  /** 3-step sequence for Local models: 1 = Server Specs -> 2 = Local Models -> 3 = Capacity Test */
  const [localStep, setLocalStep] = useState<1 | 2 | 3>(1);

  const [provider, setProvider] = useState('vLLM');
  const [protocol, setProtocol] = useState<ProtocolType>('openai');
  const [srcName, setSrcName] = useState('');
  const [srcUrl, setSrcUrl] = useState('http://10.0.10.20:8000/v1');

  // Cloud Auth Method (Sub2api parity: OAuth vs API Key — Req #16)
  const [cloudAuthMethod, setCloudAuthMethod] = useState<CloudAuthMethod>('api_key');
  const [oauthEmail, setOauthEmail] = useState('');
  const [oauthConnected, setOauthConnected] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');

  const [modelsDraft, setModelsDraft] = useState<ModelPricing[]>([
    { id: 'qwen2.5-32b', input: 0, output: 0, cache: 0, cacheWrite: null },
  ]);
  const [manualModelId, setManualModelId] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [concurrency, setConcurrency] = useState('8');
  const [priority, setPriority] = useState('10');
  const [proxy, setProxy] = useState('');
  const [notes, setNotes] = useState('');
  const [testing, setTesting] = useState(false);
  const [runningCapTest, setRunningCapTest] = useState(false);
  const [capTestStage, setCapTestStage] = useState<0 | 1 | 2 | 3>(0);
  const [capTested, setCapTested] = useState(false);

  const [capacityBenchmark, setCapacityBenchmark] = useState<LocalCapacityBenchmark | undefined>(
    undefined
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

  const filteredSourcesPager = usePagination(filteredSources);

  const openAddDrawer = (initialType: SourceType = 'local') => {
    setEditingId(null);
    setSrcType(initialType);
    setLocalStep(1);
    setCapTested(false);
    if (initialType === 'local') {
      setProvider('vLLM');
      setProtocol('openai');
      setSrcName('');
      setSrcUrl('http://10.0.10.20:8000/v1');
      setModelsDraft([{ id: 'qwen2.5-32b', input: 0, output: 0, cache: 0, cacheWrite: null }]);
      setCapacityBenchmark(undefined);
      setConcurrency('8');
    } else {
      const cat = PROVIDER_CATALOG.OpenAI;
      setProvider('OpenAI');
      setProtocol(cat.protocol);
      setSrcName('');
      setSrcUrl(cat.url);
      setCloudAuthMethod('api_key');
      setOauthEmail('');
      setOauthConnected(false);
      setModelsDraft(
        cat.models.map(([id, input, output, cache]) => ({
          id,
          input,
          output,
          cache,
          cacheWrite: null,
        }))
      );
      setConcurrency('24');
    }
    setApiKeyInput('');
    setPriority('10');
    setProxy('');
    setNotes('');
    setShowAdvanced(false);
    setDrawerOpen(true);
  };

  const openEditDrawer = (src: ModelSource) => {
    setEditingId(src.id);
    setSrcType(src.type);
    setLocalStep(1);
    setProvider(src.provider);
    setProtocol(src.protocol);
    setSrcName(loc(src.name));
    setSrcUrl(src.url);
    setApiKeyInput('');
    setCloudAuthMethod(src.authMethod || 'api_key');
    setOauthEmail(src.oauthAccountEmail || '');
    setOauthConnected(src.authMethod === 'oauth');
    setModelsDraft(src.models.map((m) => ({ ...m })));
    setConcurrency(String(src.concurrency));
    setPriority(String(src.priority));
    setProxy(src.proxy);
    setNotes(src.notes);
    if (src.type === 'local') {
      setCapacityBenchmark(
        src.capacityBenchmark
          ? { ...src.capacityBenchmark }
          : estimateLocalCapacity(src.provider, src.models.length, src.concurrency)
      );
      setCapTested(Boolean(src.capacityBenchmark));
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
    }, 320);
  };

  const handleRunCapacityTest = () => {
    if (runningCapTest) return;
    setRunningCapTest(true);
    setCapTested(false);
    setCapacityBenchmark(undefined);
    setCapTestStage(1);
    setTimeout(() => setCapTestStage(2), 320);
    setTimeout(() => setCapTestStage(3), 680);
    setTimeout(() => {
      const bench = estimateLocalCapacity(
        provider,
        Math.max(1, modelsDraft.length),
        Math.max(1, Number(concurrency) || 8),
        Date.now()
      );
      setCapacityBenchmark(bench);
      setConcurrency(String(bench.maxConcurrentStreams));
      setRunningCapTest(false);
      setCapTestStage(0);
      setCapTested(true);
      showToast(
        tr(
          `Capacity test passed: ${bench.tokensPerSec} tok/s · ${bench.maxConcurrentStreams} concurrent streams`,
          `تست ظرفیت موفق بود: ${formatNum(bench.tokensPerSec, lang, latinDigits)} توکن/ثانیه`
        )
      );
    }, 1050);
  };

  const handleLocalNext = () => {
    if (localStep === 1) {
      if (!srcName.trim() || !isValidHttpUrl(srcUrl.trim())) {
        showToast(
          tr('Enter a display name and valid IP / HTTP(S) URL first.', 'ابتدا نام نمایشی و نشانی IP / HTTP معتبر وارد کنید.'),
          { problem: true }
        );
        return;
      }
      setLocalStep(2);
      return;
    }
    if (localStep === 2) {
      if (modelsDraft.length === 0) {
        showToast(tr('Select or add at least one local model.', 'حداقل یک مدل محلی انتخاب یا اضافه کنید.'), {
          problem: true,
        });
        return;
      }
      setLocalStep(3);
    }
  };

  const handleSaveSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (srcType === 'local' && localStep < 3) {
      handleLocalNext();
      return;
    }
    if (!srcName.trim() || !isValidHttpUrl(srcUrl.trim())) {
      showToast(tr('Enter a valid name and HTTP(S) URL.', 'نام معتبر و نشانی HTTP/HTTPS صحیح وارد کنید.'), {
        problem: true,
      });
      return;
    }
    if (srcType === 'local' && (!capTested || !capacityBenchmark)) {
      showToast(
        tr(
          'Please run the Capacity Test in Step 3 before saving this local model.',
          'لطفاً پیش از ذخیره مدل محلی، تست ظرفیت را در گام ۳ اجرا کنید.'
        ),
        { problem: true }
      );
      return;
    }
    if (srcType === 'internet' && cloudAuthMethod === 'oauth' && !oauthEmail.trim()) {
      showToast(
        tr('Enter or authorize an OAuth account email for this cloud provider.', 'ایمیل حساب OAuth را وارد یا متصل کنید.'),
        { problem: true }
      );
      return;
    }

    const id = editingId || `src-${Date.now()}`;
    const existing = editingId ? db.sources.find((s) => s.id === editingId) : undefined;
    const finalBenchmark = srcType === 'local' ? capacityBenchmark : undefined;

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
        srcType === 'local' && finalBenchmark
          ? finalBenchmark.maxConcurrentStreams
          : Math.max(1, Number(concurrency) || 20),
      priority: Math.max(1, Number(priority) || 10),
      privacy: srcType === 'local' ? 'private' : 'shared',
      models: modelsDraft,
      created: existing?.created || Date.now(),
      notes: notes.trim(),
      proxy: proxy.trim(),
      credential:
        srcType === 'internet'
          ? cloudAuthMethod === 'oauth'
            ? true
            : existing
            ? existing.credential || Boolean(apiKeyInput)
            : Boolean(apiKeyInput)
          : existing
          ? existing.credential || Boolean(apiKeyInput)
          : Boolean(apiKeyInput),
      authMethod: srcType === 'internet' ? cloudAuthMethod : undefined,
      oauthAccountEmail:
        srcType === 'internet' && cloudAuthMethod === 'oauth' ? oauthEmail.trim() : undefined,
      capacityBenchmark: finalBenchmark,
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
    showToast(
      existing ? tr('Model source updated', 'منبع مدل ذخیره شد') : tr('Model source connected', 'منبع مدل متصل شد')
    );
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
    addAudit(
      'source.delete',
      [`Removed model source "${loc(deleteTarget.name)}"`, `حذف منبع مدل «${loc(deleteTarget.name)}»`],
      { method: 'DELETE' }
    );
    showToast(tr('Model source removed', 'منبع مدل حذف شد'));
    setDeleteTarget(null);
  };

  const toggleLocalModelPreset = (modelId: string) => {
    setCapTested(false);
    setCapacityBenchmark(undefined);
    setModelsDraft((prev) => {
      if (prev.some((m) => m.id === modelId)) {
        return prev.filter((m) => m.id !== modelId);
      }
      return [...prev, { id: modelId, input: 0, output: 0, cache: 0, cacheWrite: null }];
    });
  };

  const localSources = filteredSources.filter((s) => s.type === 'local');
  const cloudSources = filteredSources.filter((s) => s.type === 'internet');

  return (
    <div className="space-y-5">
      <PageHeader
        title={tr('Models', 'مدل‌ها و منابع')}
        subtitle={tr(
          'Connect local model endpoints or cloud AI providers via OAuth or API Key.',
          'مدل‌های محلی یا ارائه‌دهندگان ابری را از طریق OAuth یا کلید API متصل و مدیریت کنید.'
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
              <span>{tr('Add Model', 'افزودن مدل')}</span>
            </button>
          </>
        }
      />

      {/* Search & Controls */}
      <div className="m3-card flex flex-wrap items-center justify-between gap-2.5 p-4">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] max-w-md flex-1">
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
            <option value="local">{tr('Local Models', 'مدل‌های محلی')}</option>
            <option value="internet">{tr('Cloud Providers', 'سرویس‌های ابری')}</option>
          </select>
        </div>
        <div className="flex items-center gap-2.5 text-xs text-[var(--m3-text-secondary)]">
          <span>{tr('Auto-refresh', 'بروزرسانی خودکار')}</span>
          <Switch size="sm" checked={autoRefresh} onChange={setAutoRefresh} />
        </div>
      </div>

      {/* SIMPLE CARD VIEW */}
      {viewMode === 'simple' && (
        <div className="space-y-6">
          {[
            {
              title: tr('Local Model Endpoints', 'سرورهای مدل محلی'),
              icon: Cpu,
              items: localSources,
              addType: 'local' as SourceType,
            },
            {
              title: tr('Cloud AI Providers (OAuth / API Key)', 'ارائه‌دهندگان ابری (OAuth / API Key)'),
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
                    const authLabel =
                      src.type === 'internet'
                        ? src.authMethod === 'oauth'
                          ? tr('OAuth Account', 'حساب OAuth')
                          : tr('API Key', 'کلید API')
                        : null;
                    return (
                      <div
                        key={src.id}
                        onClick={() => navigate('model-detail', src.id)}
                        className="m3-card-interactive cursor-pointer p-5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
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
                              {authLabel && (
                                <span
                                  className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold ${
                                    src.authMethod === 'oauth'
                                      ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                                      : 'bg-[var(--m3-surface-low)] text-[var(--m3-text-secondary)]'
                                  }`}
                                >
                                  {authLabel}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 truncate font-mono text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                              {src.provider} · {src.url}
                              {src.authMethod === 'oauth' && src.oauthAccountEmail
                                ? ` · ${src.oauthAccountEmail}`
                                : ''}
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
                              {src.provider} ·{' '}
                              {formatNum(src.capacityBenchmark.maxConcurrentStreams, lang, latinDigits)}{' '}
                              {tr('concurrent streams', 'جریان هم‌زمان')}
                            </span>
                            <span className="font-mono font-semibold text-[var(--m3-success)]">
                              {formatCompact(src.capacityBenchmark.hourlyTokenPool, lang, latinDigits)}
                              {tr('/hr', '/ساعت')} ·{' '}
                              {formatNum(src.capacityBenchmark.tokensPerSec, lang, latinDigits)} tok/s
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

      {/* FULL TABLE VIEW */}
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
                    <th className="px-3 py-3 text-start">{tr('Type / Auth', 'نوع / احراز هویت')}</th>
                    <th className="px-3 py-3 text-start">{tr('Models', 'مدل‌ها')}</th>
                    <th className="px-3 py-3 text-end">{tr('Concurrency', 'هم‌زمانی')}</th>
                    <th className="px-3 py-3 text-start">{tr('Health', 'سلامت')}</th>
                    <th className="px-4 py-3 text-end">{tr('Actions', 'اقدام')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--m3-outline-subtle)]">
                  {filteredSourcesPager.items.map((src) => (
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
                      <td className="whitespace-nowrap px-3 py-3">
                        {src.type === 'local'
                          ? tr('Local · Token Pool', 'محلی · سهمیه توکن')
                          : `${tr('Cloud', 'ابری')} · ${
                              src.authMethod === 'oauth' ? 'OAuth' : 'API Key'
                            }`}
                      </td>
                      <td className="px-3 py-3">
                        {formatNum(src.models.length, lang, latinDigits)}
                      </td>
                      <td className="px-3 py-3 text-end font-mono">{src.concurrency}</td>
                      <td className="px-3 py-3">
                        <span
                          className={
                            src.healthy ? 'text-[var(--m3-success)]' : 'text-[var(--m3-error)]'
                          }
                        >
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
            <TablePagination
              page={filteredSourcesPager.page}
              totalPages={filteredSourcesPager.totalPages}
              totalItems={filteredSourcesPager.totalItems}
              startIndex={filteredSourcesPager.startIndex}
              endIndex={filteredSourcesPager.endIndex}
              onPageChange={filteredSourcesPager.setPage}
            />
          </div>
        </div>
      )}

      {/* ADD / EDIT MODEL DRAWER */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={
          editingId
            ? tr('Edit Model Source', 'ویرایش منبع مدل')
            : tr('Add Model Source', 'افزودن منبع مدل جدید')
        }
        subtitle={
          srcType === 'local'
            ? tr(
                'Step 1: Enter server specs · Step 2: Select local models · Step 3: Run Capacity Test',
                'گام ۱: مشخصات سرور · گام ۲: انتخاب مدل‌های محلی · گام ۳: تست ظرفیت'
              )
            : tr(
                'Choose OAuth or API Key authentication (Sub2api upstream parity).',
                'روش احراز هویت ابری را بین OAuth یا کلید API انتخاب کنید.'
              )
        }
      >
        <form onSubmit={handleSaveSource} className="space-y-4">
          {/* Source Type Switcher */}
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['local', tr('Local Model Server', 'سرور مدل محلی'), Server],
                ['internet', tr('Cloud AI Provider', 'سرویس ابری AI'), Cloud],
              ] as const
            ).map(([val, label, Icon]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setSrcType(val);
                  setLocalStep(1);
                  setCapTested(false);
                  if (val === 'internet') {
                    const cat = PROVIDER_CATALOG.OpenAI;
                    setProvider('OpenAI');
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
                  } else {
                    setProvider('vLLM');
                    setProtocol('openai');
                    setSrcUrl('http://10.0.10.20:8000/v1');
                    setModelsDraft([
                      { id: 'qwen2.5-32b', input: 0, output: 0, cache: 0, cacheWrite: null },
                    ]);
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

          {/* ==========================================================
              LOCAL MODEL 3-STEP WORKFLOW
              Step 1: Server Specs -> Step 2: Select Local Model -> Step 3: Capacity Test
              ========================================================== */}
          {srcType === 'local' ? (
            <div className="space-y-4">
              {/* 3-Step Indicator */}
              <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-1.5">
                {(
                  [
                    { num: 1 as const, label: tr('1. Server Specs', '۱. مشخصات سرور') },
                    { num: 2 as const, label: tr('2. Local Models', '۲. انتخاب مدل') },
                    { num: 3 as const, label: tr('3. Capacity Test', '۳. تست ظرفیت') },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => {
                      if (s.num <= localStep || (s.num === 2 && srcName.trim() && isValidHttpUrl(srcUrl.trim()))) {
                        setLocalStep(s.num);
                      }
                    }}
                    className={`flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-[11px] font-semibold transition-colors ${
                      localStep === s.num
                        ? 'bg-[var(--m3-primary)] text-white'
                        : localStep > s.num
                        ? 'text-[var(--m3-success)]'
                        : 'text-[var(--m3-text-muted)]'
                    }`}
                  >
                    {localStep > s.num && <Check className="h-3 w-3 shrink-0" />}
                    <span className="truncate">{s.label}</span>
                  </button>
                ))}
              </div>

              {/* LOCAL STEP 1: SERVER SPECIFICATIONS */}
              {localStep === 1 && (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium">
                        {tr('Server Display Name', 'نام نمایشی سرور')}
                      </label>
                      <input
                        type="text"
                        required
                        value={srcName}
                        onChange={(e) => setSrcName(e.target.value)}
                        placeholder="Atlas Local Cluster"
                        className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">
                        {tr('Local Runtime', 'موتور اجرا')}
                      </label>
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
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      {tr('Server IP / Endpoint URL', 'نشانی IP یا آدرس سرور')}
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      required
                      value={srcUrl}
                      onChange={(e) => setSrcUrl(e.target.value)}
                      placeholder="http://10.0.10.20:8000/v1"
                      className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium">
                        {tr('Target Concurrency', 'ظرفیت هم‌زمانی هدف')}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={64}
                        dir="ltr"
                        value={concurrency}
                        onChange={(e) => {
                          setConcurrency(e.target.value);
                          setCapTested(false);
                          setCapacityBenchmark(undefined);
                        }}
                        className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">
                        {tr('Optional Local Auth Token', 'توکن احراز هویت محلی (اختیاری)')}
                      </label>
                      <input
                        type="password"
                        dir="ltr"
                        value={apiKeyInput}
                        onChange={(e) => setApiKeyInput(e.target.value)}
                        placeholder={tr('Leave blank if LAN requires none', 'در صورت عدم نیاز خالی بگذارید')}
                        className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* LOCAL STEP 2: SELECT LOCAL MODEL(S) */}
              {localStep === 2 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-3 text-xs">
                    <div>
                      <div className="font-semibold text-[var(--m3-text)]">
                        {tr('Select Local Model(s) to Serve', 'مدل‌های محلی را انتخاب کنید')}
                      </div>
                      <div className="font-mono text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                        {provider} · {srcUrl}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTestConnection()}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--m3-primary)]"
                    >
                      <RefreshCw className={`h-3 w-3 ${testing ? 'animate-spin' : ''}`} />
                      <span>{tr('Auto-Discover', 'کشف خودکار')}</span>
                    </button>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {POPULAR_LOCAL_MODELS.map((mId) => {
                      const checked = modelsDraft.some((m) => m.id === mId);
                      return (
                        <label
                          key={mId}
                          className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs transition-colors ${
                            checked
                              ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)]/35'
                              : 'border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)]/60 hover:bg-[var(--m3-surface-low)]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleLocalModelPreset(mId)}
                              className="accent-[var(--m3-primary)]"
                            />
                            <span className="truncate font-mono text-[11.5px] ltr-isolate">
                              {mId}
                            </span>
                          </span>
                          <span className="text-[10.5px] text-[var(--m3-success)]">
                            {tr('Local', 'محلی')}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-medium text-[var(--m3-text-secondary)]">
                      {tr('Selected Local Models', 'مدل‌های انتخاب‌شده')} (
                      {formatNum(modelsDraft.length, lang, latinDigits)})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {modelsDraft.map((m, idx) => (
                        <span
                          key={`${m.id}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-2.5 py-1 font-mono text-xs ltr-isolate"
                        >
                          {m.id}
                          <button
                            type="button"
                            onClick={() =>
                              setModelsDraft((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-[var(--m3-text-muted)] hover:text-[var(--m3-error)]"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={manualModelId}
                        onChange={(e) => setManualModelId(e.target.value)}
                        placeholder={tr('Add custom local model ID…', 'افزودن شناسه مدل محلی دستی…')}
                        className="flex-1 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-1.5 font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const id = manualModelId.trim();
                          if (!id || modelsDraft.some((m) => m.id === id)) return;
                          setModelsDraft((prev) => [
                            ...prev,
                            { id, input: 0, output: 0, cache: 0, cacheWrite: null },
                          ]);
                          setManualModelId('');
                        }}
                        className="rounded-xl border border-[var(--m3-outline)] px-3 py-1.5 text-xs font-medium"
                      >
                        {tr('Add', 'افزودن')}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* LOCAL STEP 3: RUN CAPACITY TEST (REQUIRED FINAL STEP) */}
              {localStep === 3 && (
                <div data-testid="local-step-3-capacity-test" className="space-y-4">
                  <div className="space-y-3 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <Gauge className="mt-0.5 h-5 w-5 shrink-0 text-[var(--m3-primary)]" />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-[var(--m3-text)]">
                              {tr('Final Step: Local Capacity Test', 'گام نهایی: تست ظرفیت مدل محلی')}
                            </span>
                            {capTested && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--m3-success-bg)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--m3-success)]">
                                <CheckCircle2 className="h-3 w-3" />
                                {tr('Passed', 'تأیید شد')}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[var(--m3-text-secondary)]">
                            {tr(
                              `Benchmarking ${srcName || 'server'} (${srcUrl} · ${provider}) for ${modelsDraft.map((m) => m.id).join(', ')}.`,
                              `سنجش ظرفیت سرور ${srcName || ''} (${provider}) برای ${formatNum(
                                modelsDraft.length,
                                lang,
                                latinDigits
                              )} مدل انتخاب‌شده.`
                            )}
                          </p>
                        </div>
                      </div>
                    </div>

                    <button
                      key="run-capacity-test-btn"
                      type="button"
                      onClick={handleRunCapacityTest}
                      disabled={runningCapTest}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--m3-primary)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--m3-primary-hover)] disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${runningCapTest ? 'animate-spin' : ''}`} />
                      <span>
                        {runningCapTest
                          ? tr('Running Capacity Test…', 'در حال اجرای تست ظرفیت…')
                          : capTested
                          ? tr('Re-run Capacity Test', 'اجرای مجدد تست ظرفیت')
                          : tr('Run Capacity Test', 'اجرای تست ظرفیت')}
                      </span>
                    </button>

                    {runningCapTest && (
                      <div className="space-y-2 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-3 text-xs">
                        <div className="flex items-center justify-between text-[11px] font-medium text-[var(--m3-primary)]">
                          <span>
                            {capTestStage === 1
                              ? tr('Probing local server endpoint & model availability…', 'بررسی اتصال سرور محلی و وضعیت مدل‌ها…')
                              : capTestStage === 2
                              ? tr('Running parallel token generation benchmark…', 'اجرای بنچمارک هم‌زمان تولید توکن…')
                              : tr('Calibrating hourly & daily token pools…', 'محاسبه ظرفیت ساعتی و روزانه توکن…')}
                          </span>
                          <span className="font-mono tabular-nums">
                            {capTestStage === 1 ? '33%' : capTestStage === 2 ? '68%' : '92%'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--m3-surface-high)]">
                          <div
                            className="h-full rounded-full bg-[var(--m3-primary)] transition-all duration-300"
                            style={{
                              width: capTestStage === 1 ? '33%' : capTestStage === 2 ? '68%' : '92%',
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {!runningCapTest && !capTested && (
                      <p className="text-center text-[11px] text-[var(--m3-text-muted)]">
                        {tr(
                          'Run the Capacity Test above to verify server throughput and enable saving.',
                          'برای سنجش توان سرور و فعال شدن دکمه ذخیره، ابتدا تست ظرفیت را اجرا کنید.'
                        )}
                      </p>
                    )}

                    {capacityBenchmark && capTested && (
                      <div
                        data-testid="capacity-test-results"
                        className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-4"
                      >
                        <div className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-3">
                          <div className="text-[10.5px] text-[var(--m3-text-muted)]">
                            {tr('Throughput', 'سرعت خروجی')}
                          </div>
                          <div className="mt-1 font-mono text-sm font-bold text-[var(--m3-success)] tabular-nums">
                            {formatNum(capacityBenchmark.tokensPerSec, lang, latinDigits)} tok/s
                          </div>
                        </div>
                        <div className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-3">
                          <div className="text-[10.5px] text-[var(--m3-text-muted)]">
                            {tr('Concurrent', 'هم‌زمانی')}
                          </div>
                          <div className="mt-1 font-mono text-sm font-bold tabular-nums">
                            {formatNum(capacityBenchmark.maxConcurrentStreams, lang, latinDigits)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-3">
                          <div className="text-[10.5px] text-[var(--m3-text-muted)]">
                            {tr('Hourly Pool', 'ظرفیت ساعتی')}
                          </div>
                          <div className="mt-1 font-mono text-sm font-bold tabular-nums">
                            {formatCompact(capacityBenchmark.hourlyTokenPool, lang, latinDigits)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-3">
                          <div className="text-[10.5px] text-[var(--m3-text-muted)]">
                            {tr('Daily Pool', 'ظرفیت روزانه')}
                          </div>
                          <div className="mt-1 font-mono text-sm font-bold tabular-nums">
                            {formatCompact(capacityBenchmark.dailyTokenPool, lang, latinDigits)}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Local 3-Step Footer Controls */}
              <div className="flex items-center justify-between border-t border-[var(--m3-outline-subtle)] pt-3">
                <button
                  key="local-back-btn"
                  type="button"
                  onClick={() =>
                    localStep > 1
                      ? setLocalStep((localStep - 1) as 1 | 2)
                      : setDrawerOpen(false)
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--m3-outline)] px-3.5 py-2 text-xs font-medium text-[var(--m3-text-secondary)]"
                >
                  <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                  <span>{localStep === 1 ? tr('Cancel', 'انصراف') : tr('Back', 'قبلی')}</span>
                </button>

                {localStep < 3 ? (
                  <button
                    key="local-next-btn"
                    type="button"
                    onClick={handleLocalNext}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--m3-primary)] px-4 py-2 text-xs font-semibold text-white"
                  >
                    <span>
                      {localStep === 1
                        ? tr('Next: Select Models', 'بعدی: انتخاب مدل‌ها')
                        : tr('Next: Capacity Test', 'بعدی: تست ظرفیت')}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
                  </button>
                ) : (
                  <button
                    key="local-save-btn"
                    type="submit"
                    disabled={!capTested || runningCapTest}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--m3-primary)] px-5 py-2 text-xs font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{tr('Save Local Model', 'ذخیره مدل محلی')}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* ==========================================================
               CLOUD AI PROVIDER FORM (OAuth vs API Key — Sub2api Parity, Req #16)
               ========================================================== */
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    {tr('Display Name', 'نام نمایشی')}
                  </label>
                  <input
                    type="text"
                    required
                    value={srcName}
                    onChange={(e) => setSrcName(e.target.value)}
                    placeholder="OpenAI Production"
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    {tr('Cloud Provider', 'ارائه‌دهنده ابری')}
                  </label>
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
                    <option value="Google">Google AI (Gemini)</option>
                    <option value="Custom">Custom OpenAI-compatible</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  {tr('Endpoint Base URL', 'نشانی سرویس')}
                </label>
                <input
                  type="url"
                  dir="ltr"
                  required
                  value={srcUrl}
                  onChange={(e) => setSrcUrl(e.target.value)}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                />
              </div>

              {/* SUB2API AUTHENTICATION METHOD SELECTOR: OAuth vs API Key (Req #16) */}
              <div className="space-y-3 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-3.5">
                <div className="text-xs font-semibold text-[var(--m3-text)]">
                  {tr('Authentication Method (Sub2api)', 'روش احراز هویت (Sub2api)')}
                </div>
                <div
                  role="radiogroup"
                  aria-label={tr('Cloud authentication method', 'روش احراز هویت ابری')}
                  className="grid grid-cols-2 gap-2"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={cloudAuthMethod === 'oauth'}
                    onClick={() => setCloudAuthMethod('oauth')}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                      cloudAuthMethod === 'oauth'
                        ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                        : 'border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] text-[var(--m3-text-secondary)]'
                    }`}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>{tr('OAuth Account', 'حساب OAuth')}</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={cloudAuthMethod === 'api_key'}
                    onClick={() => setCloudAuthMethod('api_key')}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                      cloudAuthMethod === 'api_key'
                        ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                        : 'border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] text-[var(--m3-text-secondary)]'
                    }`}
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>{tr('API Key', 'کلید API')}</span>
                  </button>
                </div>

                {cloudAuthMethod === 'oauth' ? (
                  <div className="space-y-2.5 pt-1">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[var(--m3-text-secondary)]">
                        {tr('OAuth Account Email', 'ایمیل حساب OAuth')}
                      </label>
                      <input
                        type="email"
                        dir="ltr"
                        value={oauthEmail}
                        onChange={(e) => setOauthEmail(e.target.value)}
                        placeholder={`ai-pool-${provider.toLowerCase()}@company.org`}
                        className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 font-mono text-xs"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[var(--m3-text-muted)]">
                        {oauthConnected
                          ? tr('OAuth session token authorized & ready', 'توکن OAuth تأیید و متصل شد')
                          : tr('Authorize upstream subscription via Sub2api OAuth flow', 'اتصال اشتراک از طریق جریان OAuth')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (!oauthEmail.trim()) {
                            setOauthEmail(`pool-${provider.toLowerCase()}@atlas.local`);
                          }
                          setOauthConnected(true);
                          showToast(tr('OAuth account authorized', 'حساب OAuth متصل شد'));
                        }}
                        className="rounded-lg border border-[var(--m3-primary)] bg-[var(--m3-surface)] px-3 py-1.5 text-[11px] font-semibold text-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/40"
                      >
                        {oauthConnected
                          ? tr('Re-authorize OAuth', 'تمدید OAuth')
                          : tr('Connect OAuth', 'اتصال OAuth')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-1">
                    <label className="mb-1 block text-xs font-medium text-[var(--m3-text-secondary)]">
                      {tr('Upstream API Key (write-only)', 'کلید API بالادستی (مخفی پس از ذخیره)')}
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      placeholder={
                        editingId
                          ? tr('Leave blank to keep stored key', 'خالی = حفظ کلید فعلی')
                          : 'sk-...'
                      }
                      className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 font-mono text-xs"
                    />
                  </div>
                )}
              </div>

              {/* Models & Pricing */}
              <div className="flex items-center justify-between rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-3">
                <div className="text-xs">
                  <div className="font-semibold">
                    {tr('Models & Pricing (USD / 1M tokens)', 'مدل‌ها و تعرفه (دلار / ۱M توکن)')}
                  </div>
                  <div className="text-[11px] text-[var(--m3-text-muted)]">
                    {formatNum(modelsDraft.length, lang, latinDigits)} {tr('models configured', 'مدل تنظیم‌شده')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleTestConnection()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-1.5 text-xs font-medium hover:border-[var(--m3-primary)]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
                  <span>{tr('Test & Discover', 'آزمون و کشف')}</span>
                </button>
              </div>

              <div className="space-y-2">
                {modelsDraft.map((m, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-[1.5fr_1fr_1fr_auto] items-center gap-2 rounded-xl border border-[var(--m3-outline-subtle)] p-2 text-xs"
                  >
                    <span className="truncate font-mono text-[11px] ltr-isolate">{m.id}</span>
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
                        { id, input: 1, output: 4, cache: 0, cacheWrite: null },
                      ]);
                      setManualModelId('');
                    }}
                    className="rounded-xl border border-[var(--m3-outline)] px-3 py-1.5 text-xs font-medium"
                  >
                    {tr('Add', 'افزودن')}
                  </button>
                </div>
              </div>

              {/* Collapsed Advanced Scheduling */}
              <div className="border-t border-[var(--m3-outline-subtle)] pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="flex w-full items-center justify-between text-xs font-semibold text-[var(--m3-text-secondary)]"
                >
                  <span>
                    {tr('Advanced Scheduling & Proxy (optional)', 'زمان‌بندی پیشرفته و پراکسی (اختیاری)')}
                  </span>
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

              <div className="flex justify-end gap-2 border-t border-[var(--m3-outline-subtle)] pt-3">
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
                  <span>{tr('Save Cloud Provider', 'ذخیره منبع ابری')}</span>
                </button>
              </div>
            </div>
          )}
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
