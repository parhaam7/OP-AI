import { DAY, HOUR, MINUTE } from './seed.ts';
import type {
  AccessRole,
  AccessRoleType,
  ApiKey,
  AppDatabase,
  AuditEvent,
  ChartGranularity,
  ChartMetric,
  DistributionDimension,
  Lang,
  LocalCapacityBenchmark,
  LocalHardwareSpec,
  LocalLimitTier,
  LocalRoleLimits,
  ModelSource,
  NotificationAudience,
  NotificationCategory,
  NotificationItem,
  NotificationPreferences,
  NotificationSeverity,
  PeriodPreset,
  RoleAssignmentRule,
  RoleMembership,
  RoleSchedule,
  RouteState,
  TimeWindowSlot,
  UsageRecord,
  User,
} from './types.ts';
import { formatIsoDateShort, pickText, t, WEEKDAY_LABELS, WEEKDAY_ORDER } from './i18n.ts';

export function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

export function matchModelPattern(pattern: string, modelId: string): boolean {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`, 'i').test(modelId);
}

export function getRoleSources(db: AppDatabase, role: Pick<AccessRole, 'sources'>): ModelSource[] {
  return (role.sources || [])
    .map((id) => db.sources.find((s) => s.id === id))
    .filter((s): s is ModelSource => Boolean(s));
}

export function getOfferedModels(db: AppDatabase, role: Pick<AccessRole, 'sources'>): string[] {
  return unique(getRoleSources(db, role).flatMap((s) => s.models.map((m) => m.id)));
}

export function getRoleModels(
  db: AppDatabase,
  role: Pick<AccessRole, 'sources' | 'mode' | 'models' | 'patterns'>
): string[] {
  const offered = getOfferedModels(db, role);
  if (role.mode === 'all') return offered;
  const patterns = role.patterns || [];
  return offered.filter(
    (id) => role.models.includes(id) || patterns.some((p) => matchModelPattern(p, id))
  );
}

export function deriveRoleType(db: AppDatabase, sourceIds: string[]): AccessRoleType {
  const types = unique(
    sourceIds
      .map((id) => db.sources.find((s) => s.id === id)?.type)
      .filter((t): t is 'local' | 'internet' => Boolean(t))
  );
  if (types.length > 1) return 'mixed';
  return types[0] || 'internet';
}

export function roleHasCloudModels(
  db: AppDatabase,
  role: Pick<AccessRole, 'sources' | 'mode' | 'models' | 'patterns'>
): boolean {
  const allowed = new Set(getRoleModels(db, role));
  return getRoleSources(db, role).some(
    (s) => s.type === 'internet' && s.models.some((m) => allowed.has(m.id))
  );
}

export function roleHasLocalModels(
  db: AppDatabase,
  role: Pick<AccessRole, 'sources' | 'mode' | 'models' | 'patterns'>
): boolean {
  const allowed = new Set(getRoleModels(db, role));
  return getRoleSources(db, role).some(
    (s) => s.type === 'local' && s.models.some((m) => allowed.has(m.id))
  );
}

/**
 * Estimates approximate blended tokens for a USD cap across selected cloud models
 * (assumes ~75% input / ~25% output blend for plain-language operator guidance).
 */
export function estimateTokensForUsd(
  db: AppDatabase,
  role: Pick<AccessRole, 'sources' | 'mode' | 'models' | 'patterns'>,
  usdAmount: number
): number | null {
  if (!usdAmount || usdAmount <= 0) return null;
  const allowed = new Set(getRoleModels(db, role));
  const cloudPrices = getRoleSources(db, role)
    .filter((s) => s.type === 'internet')
    .flatMap((s) => s.models.filter((m) => allowed.has(m.id)))
    .filter((m) => (m.input ?? 0) > 0 || (m.output ?? 0) > 0);
  if (!cloudPrices.length) return null;
  const avgBlendedPer1M =
    cloudPrices.reduce((sum, m) => sum + (m.input ?? 0) * 0.75 + (m.output ?? 0) * 0.25, 0) /
    cloudPrices.length;
  if (avgBlendedPer1M <= 0) return null;
  return Math.round((usdAmount / avgBlendedPer1M) * 1_000_000);
}

export function getMembership(
  db: AppDatabase,
  userId: string,
  roleId: string
): RoleMembership | undefined {
  return db.memberships.find((m) => m.user === userId && m.roleId === roleId);
}

export function isActiveMember(
  db: AppDatabase,
  userId: string,
  roleId: string,
  now = Date.now()
): boolean {
  const user = db.users.find((u) => u.id === userId);
  const role = db.roles.find((r) => r.id === roleId);
  const mem = getMembership(db, userId, roleId);
  return Boolean(user?.active && role?.active && mem && mem.expires > now);
}

export function getActiveRolesForUser(
  db: AppDatabase,
  userId: string,
  now = Date.now()
): AccessRole[] {
  return db.roles.filter((r) => isActiveMember(db, userId, r.id, now));
}

export function getKeyModels(db: AppDatabase, key: ApiKey): string[] {
  const role = db.roles.find((r) => r.id === key.roleId);
  if (!role) return [];
  const allowed = getRoleModels(db, role);
  return key.mode === 'all' ? allowed : allowed.filter((id) => key.models.includes(id));
}

export function getKeyState(
  db: AppDatabase,
  key: ApiKey,
  now = Date.now()
): 'active' | 'expired' | 'revoked' | 'paused' {
  if (!key.active) return 'revoked';
  if (key.expires && key.expires < now) return 'expired';
  if (!isActiveMember(db, key.user, key.roleId, now) || !getKeyModels(db, key).length) {
    return 'paused';
  }
  return 'active';
}

export function getEffectiveRpm(
  user: Pick<User, 'rpm'> | undefined,
  role: Pick<AccessRole, 'rpm'> | undefined,
  member: Pick<RoleMembership, 'rpm'> | undefined
): number {
  const roleLimit = member?.rpm ?? role?.rpm ?? 0;
  const userRpm = user?.rpm ?? 0;
  if (roleLimit) return userRpm ? Math.min(userRpm, roleLimit) : roleLimit;
  return userRpm || 0;
}

export function getMemberCloudSpend(
  db: AppDatabase,
  userId: string,
  roleId: string,
  windowMs = DAY,
  now = Date.now()
): number {
  const since = now - windowMs;
  let sum = 0;
  for (const row of db.usage) {
    if (row.user === userId && row.roleId === roleId && row.time >= since) {
      sum += row.cost;
    }
  }
  return +sum.toFixed(4);
}

export function getMemberLocalRequests(
  db: AppDatabase,
  userId: string,
  roleId: string,
  windowMs = DAY,
  now = Date.now()
): number {
  const since = now - windowMs;
  let count = 0;
  for (const row of db.usage) {
    if (
      row.user === userId &&
      row.roleId === roleId &&
      row.sourceType === 'local' &&
      row.status === 200 &&
      row.time >= since
    ) {
      count++;
    }
  }
  return count;
}

export function getMemberLocalTokens(
  db: AppDatabase,
  userId: string,
  roleId: string,
  windowMs = DAY,
  now = Date.now()
): number {
  const since = now - windowMs;
  let tokens = 0;
  for (const row of db.usage) {
    if (
      row.user === userId &&
      row.roleId === roleId &&
      row.sourceType === 'local' &&
      row.status === 200 &&
      row.time >= since
    ) {
      tokens += row.input + row.output;
    }
  }
  return tokens;
}

/* ============================================================
   LOCAL HARDWARE PROFILES, CAPACITY BENCHMARK & TOKEN TIERS
   ============================================================ */

export interface HardwarePreset {
  id: NonNullable<LocalHardwareSpec['presetId']>;
  label: [string, string];
  subtitle: [string, string];
  spec: LocalHardwareSpec;
}

export const HARDWARE_PRESETS: HardwarePreset[] = [
  {
    id: 'workstation-24',
    label: ['Workstation GPU · 24 GB VRAM', 'ورک‌استیشن GPU · ۲۴ گیگابایت VRAM'],
    subtitle: ['1× RTX 4090 · 16 vCPU · 64 GB RAM', '۱× RTX 4090 · ۱۶ هسته · ۶۴ گیگ رم'],
    spec: {
      presetId: 'workstation-24',
      gpuModel: 'NVIDIA RTX 4090 24GB',
      gpuCount: 1,
      vramGb: 24,
      cpuCores: 16,
      ramGb: 64,
    },
  },
  {
    id: 'dual-48',
    label: ['Dual GPU Server · 48 GB VRAM', 'سرور دوگانه GPU · ۴۸ گیگابایت VRAM'],
    subtitle: ['2× RTX 4090 / A6000 · 32 vCPU · 128 GB RAM', '۲× RTX 4090 / A6000 · ۳۲ هسته · ۱۲۸ گیگ رم'],
    spec: {
      presetId: 'dual-48',
      gpuModel: 'NVIDIA RTX A6000 48GB',
      gpuCount: 2,
      vramGb: 48,
      cpuCores: 32,
      ramGb: 128,
    },
  },
  {
    id: 'enterprise-80',
    label: ['Enterprise GPU · 80 GB VRAM', 'سرور سازمانی GPU · ۸۰ گیگابایت VRAM'],
    subtitle: ['1× NVIDIA H100 / A100 · 32 vCPU · 256 GB RAM', '۱× NVIDIA H100 / A100 · ۳۲ هسته · ۲۵۶ گیگ رم'],
    spec: {
      presetId: 'enterprise-80',
      gpuModel: 'NVIDIA H100 80GB',
      gpuCount: 1,
      vramGb: 80,
      cpuCores: 32,
      ramGb: 256,
    },
  },
  {
    id: 'cluster-320',
    label: ['Multi-GPU Rack · 320 GB VRAM', 'کلاستر چندکارت GPU · ۳۲۰ گیگابایت VRAM'],
    subtitle: ['4× NVIDIA H100 80GB · 64 vCPU · 512 GB RAM', '۴× NVIDIA H100 80GB · ۶۴ هسته · ۵۱۲ گیگ رم'],
    spec: {
      presetId: 'cluster-320',
      gpuModel: 'NVIDIA H100 80GB',
      gpuCount: 4,
      vramGb: 320,
      cpuCores: 64,
      ramGb: 512,
    },
  },
  {
    id: 'cpu-64',
    label: ['CPU-Only Node · 64 GB RAM', 'نود بدون GPU (فقط CPU) · ۶۴ گیگ رم'],
    subtitle: ['No GPU · 32 vCPU · 64 GB RAM', 'بدون GPU · ۳۲ هسته · ۶۴ گیگ رم'],
    spec: {
      presetId: 'cpu-64',
      gpuModel: 'CPU-Only (AVX-512)',
      gpuCount: 0,
      vramGb: 0,
      cpuCores: 32,
      ramGb: 64,
    },
  },
];

export const LOCAL_LIMIT_TIERS: Record<
  Exclude<LocalLimitTier, 'custom'>,
  {
    label: [string, string];
    turnsHint: [string, string];
    limits: LocalRoleLimits;
  }
> = {
  light: {
    label: ['Light', 'سبک'],
    turnsHint: ['≈ 40 quick Q&A turns / day', '≈ ۴۰ پرسش و پاسخ روزانه'],
    limits: {
      tier: 'light',
      tokensPerHour: 15_000,
      tokensPerDay: 150_000,
      maxRequestsPerDay: 80,
      maxConcurrentPerUser: 1,
    },
  },
  standard: {
    label: ['Standard', 'استاندارد'],
    turnsHint: ['≈ 130 coding or writing turns / day', '≈ ۱۳۰ نوبت کدنویسی یا نگارش در روز'],
    limits: {
      tier: 'standard',
      tokensPerHour: 40_000,
      tokensPerDay: 500_000,
      maxRequestsPerDay: 250,
      maxConcurrentPerUser: 2,
    },
  },
  power: {
    label: ['Power', 'پرتوان'],
    turnsHint: ['≈ 320 heavy engineering turns / day', '≈ ۳۲۰ نوبت مهندسی سنگین در روز'],
    limits: {
      tier: 'power',
      tokensPerHour: 90_000,
      tokensPerDay: 1_200_000,
      maxRequestsPerDay: 600,
      maxConcurrentPerUser: 4,
    },
  },
};

export function estimateTypicalTurns(tokensPerDay: number | null | undefined): number {
  if (!tokensPerDay || tokensPerDay <= 0) return 0;
  // Average ~3,750 blended tokens per interactive coding/chat turn
  return Math.max(1, Math.round(tokensPerDay / 3750));
}

/**
 * Deterministic hardware-to-capacity estimator used during the 1-click Local Capacity Test.
 * Computes sustainable throughput (tokens/sec), safe concurrent streams, and hourly/daily server token pools.
 */
export function estimateLocalCapacityFromHardware(
  spec: LocalHardwareSpec,
  modelCount = 1,
  now = Date.now()
): LocalCapacityBenchmark {
  const vram = Math.max(0, Number(spec.vramGb) || 0);
  const gpus = Math.max(0, Number(spec.gpuCount) || 0);
  const cores = Math.max(2, Number(spec.cpuCores) || 8);
  const ram = Math.max(8, Number(spec.ramGb) || 32);
  const multiModelPenalty = modelCount > 2 ? 0.88 : modelCount === 2 ? 0.94 : 1;

  let tokensPerSec: number;
  let maxConcurrentStreams: number;

  if (vram > 0 && gpus > 0) {
    // Realistic on-prem inference scaling: ~2.1 tok/s per GB of VRAM with diminishing returns at cluster scale
    const baseTps = Math.min(260, Math.round(32 + Math.pow(vram, 0.82) * 1.48 * multiModelPenalty));
    tokensPerSec = Math.max(18, baseTps);
    maxConcurrentStreams = Math.max(
      2,
      Math.min(32, Math.round((vram / 8 + gpus * 1.5) * multiModelPenalty))
    );
  } else {
    // CPU-only inference
    tokensPerSec = Math.max(6, Math.min(28, Math.round((cores * 0.45 + ram * 0.08) * multiModelPenalty)));
    maxConcurrentStreams = Math.max(1, Math.min(4, Math.floor(cores / 12) + 1));
  }

  // Sustainable hourly token pool assumes ~72% duty cycle across safe utilization
  const rawHourly = tokensPerSec * 3600 * 0.72;
  const hourlyTokenPool = Math.max(20_000, Math.round(rawHourly / 10_000) * 10_000);
  // Daily pool assumes ~13.3 active operating hours of sustainable load
  const dailyTokenPool = Math.round((hourlyTokenPool * 13.33) / 50_000) * 50_000;

  return {
    tokensPerSec,
    maxConcurrentStreams,
    hourlyTokenPool,
    dailyTokenPool,
    lastTestedAt: now,
  };
}

export interface LocalCapacityLoadAssessment {
  serverHourlyPool: number;
  serverDailyPool: number;
  serverMaxConcurrent: number;
  projectedHourlyPeak: number;
  peakPercent: number;
  status: 'comfortable' | 'busy' | 'oversubscribed';
  localSourceCount: number;
}

export function computeLocalCapacityLoad(
  db: AppDatabase,
  sourceIds: string[],
  tokensPerHourPerUser: number,
  assignedUsersCount: number
): LocalCapacityLoadAssessment {
  const localSources = sourceIds
    .map((id) => db.sources.find((s) => s.id === id))
    .filter((s): s is ModelSource => Boolean(s && s.type === 'local'));

  let serverHourlyPool = 0;
  let serverDailyPool = 0;
  let serverMaxConcurrent = 0;

  for (const src of localSources) {
    const bench =
      src.capacityBenchmark ||
      estimateLocalCapacityFromHardware(
        src.hardwareSpec || HARDWARE_PRESETS[0].spec,
        src.models.length
      );
    serverHourlyPool += bench.hourlyTokenPool;
    serverDailyPool += bench.dailyTokenPool;
    serverMaxConcurrent += bench.maxConcurrentStreams;
  }

  const effectiveUsers = Math.max(1, assignedUsersCount);
  const projectedHourlyPeak = Math.max(0, tokensPerHourPerUser) * effectiveUsers;
  const peakPercent =
    serverHourlyPool > 0 ? Math.round((projectedHourlyPeak / serverHourlyPool) * 100) : 0;
  const status: LocalCapacityLoadAssessment['status'] =
    peakPercent > 100 ? 'oversubscribed' : peakPercent >= 75 ? 'busy' : 'comfortable';

  return {
    serverHourlyPool,
    serverDailyPool,
    serverMaxConcurrent,
    projectedHourlyPeak,
    peakPercent,
    status,
    localSourceCount: localSources.length,
  };
}

/* ============================================================
   LOCAL-MODEL-ONLY MEMBER PRIORITY QUEUE HELPERS
   ============================================================ */

export function reconcileLocalPriorityOrder(
  matchedUserIds: string[],
  previousOrder: string[] = []
): string[] {
  const matchedSet = new Set(matchedUserIds);
  const kept = previousOrder.filter((id) => matchedSet.has(id));
  const keptSet = new Set(kept);
  const added = matchedUserIds.filter((id) => !keptSet.has(id));
  return [...kept, ...added];
}

export function movePriorityItem(
  order: string[],
  userId: string,
  target: 'up' | 'down' | 'top' | number
): string[] {
  const idx = order.indexOf(userId);
  if (idx === -1) return order;
  const next = [...order];
  let toIndex = idx;
  if (target === 'up') toIndex = Math.max(0, idx - 1);
  else if (target === 'down') toIndex = Math.min(next.length - 1, idx + 1);
  else if (target === 'top') toIndex = 0;
  else toIndex = Math.max(0, Math.min(next.length - 1, target));
  if (toIndex === idx) return order;
  const [moved] = next.splice(idx, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/* ============================================================
   ROLE CALENDAR TIMEFRAME & RECURRING WEEKLY SCHEDULE ENGINE
   ============================================================ */

export function parseClockMinutes(hhmm: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function validateTimeSlots(
  slots: TimeWindowSlot[]
): { valid: boolean; reason?: 'empty' | 'invalid_range' | 'overlap' } {
  if (!slots.length) return { valid: false, reason: 'empty' };
  const parsed: Array<{ start: number; end: number }> = [];
  for (const slot of slots) {
    const s = parseClockMinutes(slot.start);
    const e = parseClockMinutes(slot.end);
    if (s === null || e === null || e <= s) {
      return { valid: false, reason: 'invalid_range' };
    }
    parsed.push({ start: s, end: e });
  }
  parsed.sort((a, b) => a.start - b.start);
  for (let i = 1; i < parsed.length; i++) {
    if (parsed[i].start < parsed[i - 1].end) {
      return { valid: false, reason: 'overlap' };
    }
  }
  return { valid: true };
}

export function validateRoleSchedule(
  schedule: RoleSchedule
): {
  valid: boolean;
  reason?: 'invalid_dates' | 'no_days' | 'empty_slots' | 'invalid_slot_range' | 'overlap_slots';
} {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(schedule.startDate) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(schedule.endDate) ||
    schedule.endDate < schedule.startDate
  ) {
    return { valid: false, reason: 'invalid_dates' };
  }
  if (schedule.repeatEnabled) {
    if (!schedule.daysOfWeek || schedule.daysOfWeek.length === 0) {
      return { valid: false, reason: 'no_days' };
    }
    const slotCheck = validateTimeSlots(schedule.timeSlots);
    if (!slotCheck.valid) {
      if (slotCheck.reason === 'empty') return { valid: false, reason: 'empty_slots' };
      if (slotCheck.reason === 'invalid_range') return { valid: false, reason: 'invalid_slot_range' };
      return { valid: false, reason: 'overlap_slots' };
    }
  }
  return { valid: true };
}

export interface RoleScheduleStatus {
  state: 'active' | 'scheduled' | 'outside_window' | 'ended';
  isCurrentlyActive: boolean;
  nextWindow?: {
    dateStr: string;
    dayOfWeek: number;
    start: string;
    end: string;
  };
}

function addDaysToIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days, 12, 0, 0);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function weekdayOfIso(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0).getDay();
}

export function evaluateRoleSchedule(
  schedule: RoleSchedule | undefined,
  nowMs = Date.now()
): RoleScheduleStatus {
  if (!schedule) return { state: 'active', isCurrentlyActive: true };

  const nowDate = new Date(nowMs);
  const todayIso = calendarKey(nowMs);
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();

  const sortedSlots = [...(schedule.timeSlots || [])]
    .map((slot) => ({
      ...slot,
      startMin: parseClockMinutes(slot.start) ?? 0,
      endMin: parseClockMinutes(slot.end) ?? 0,
    }))
    .filter((s) => s.endMin > s.startMin)
    .sort((a, b) => a.startMin - b.startMin);

  if (todayIso > schedule.endDate) {
    return { state: 'ended', isCurrentlyActive: false };
  }

  const findNextWindow = (fromIso: string, minStartMinutes: number) => {
    for (let offset = 0; offset <= 14; offset++) {
      const candidateIso = addDaysToIso(fromIso, offset);
      if (candidateIso > schedule.endDate) return undefined;
      const dow = weekdayOfIso(candidateIso);
      if (schedule.repeatEnabled) {
        if (!schedule.daysOfWeek.includes(dow)) continue;
        const slot = sortedSlots.find((s) => (offset === 0 ? s.startMin > minStartMinutes : true));
        if (slot) {
          return { dateStr: candidateIso, dayOfWeek: dow, start: slot.start, end: slot.end };
        }
      } else {
        return { dateStr: candidateIso, dayOfWeek: dow, start: '00:00', end: '23:59' };
      }
    }
    return undefined;
  };

  if (todayIso < schedule.startDate) {
    return {
      state: 'scheduled',
      isCurrentlyActive: false,
      nextWindow: findNextWindow(schedule.startDate, -1),
    };
  }

  // Within [startDate, endDate]
  if (!schedule.repeatEnabled) {
    return { state: 'active', isCurrentlyActive: true };
  }

  const todayDow = nowDate.getDay();
  if (schedule.daysOfWeek.includes(todayDow)) {
    const inSlot = sortedSlots.some((s) => nowMinutes >= s.startMin && nowMinutes < s.endMin);
    if (inSlot) {
      return { state: 'active', isCurrentlyActive: true };
    }
  }

  return {
    state: 'outside_window',
    isCurrentlyActive: false,
    nextWindow: findNextWindow(todayIso, nowMinutes),
  };
}

export function formatRoleScheduleSummary(
  schedule: RoleSchedule | undefined,
  lang: Lang,
  latinDigits: boolean
): string {
  if (!schedule) return t(lang, 'Always active', 'همیشه فعال');
  const range = `${formatIsoDateShort(schedule.startDate, lang, latinDigits)} – ${formatIsoDateShort(
    schedule.endDate,
    lang,
    latinDigits
  )}`;
  if (!schedule.repeatEnabled) {
    return t(lang, `${range} · Always active (24/7)`, `${range} · فعال در تمام ساعات`);
  }
  const orderedDays = WEEKDAY_ORDER.filter((d) => schedule.daysOfWeek.includes(d)).map((d) =>
    pickText(WEEKDAY_LABELS[d].short, lang)
  );
  const daysStr = orderedDays.join(lang === 'fa' ? '، ' : ', ');
  const slotsStr = schedule.timeSlots.map((s) => `${s.start}–${s.end}`).join(lang === 'fa' ? ' و ' : ' & ');
  return t(
    lang,
    `${range} · Every ${daysStr} · ${slotsStr}`,
    `${range} · روزهای ${daysStr} · ساعت ${slotsStr}`
  );
}

export function getRoleStats(db: AppDatabase, role: AccessRole, now = Date.now()) {
  const members = db.memberships.filter((m) => m.roleId === role.id);
  const activeMembers = members.filter((m) => m.expires > now);
  const memberUsers = members
    .map((m) => db.users.find((u) => u.id === m.user))
    .filter((u): u is User => Boolean(u));
  const onlineUsersCount = memberUsers.filter((u) => u.active && u.online).length;
  const groupIds = unique([
    ...(role.assignedGroupIds || []),
    ...memberUsers.map((u) => u.groupId).filter(Boolean),
  ]);
  const todayRows = db.usage.filter((r) => r.roleId === role.id && r.time >= now - DAY);
  const todayCost = todayRows.reduce((s, r) => s + r.cost, 0);
  const todayRequests = todayRows.length;

  const warnings: Array<{ tone: 'red' | 'orange'; en: string; fa: string }> = [];
  const brokenSources = getRoleSources(db, role).filter((s) => !s.active || !s.healthy);
  if (brokenSources.length) {
    warnings.push({
      tone: 'red',
      en: `${brokenSources.length} source issue`,
      fa: `${brokenSources.length} خطای منبع`,
    });
  }
  if (role.daily && activeMembers.length) {
    const atCap = activeMembers.filter(
      (m) => getMemberCloudSpend(db, m.user, role.id, DAY, now) >= role.daily!
    ).length;
    const nearCap = activeMembers.filter((m) => {
      const spent = getMemberCloudSpend(db, m.user, role.id, DAY, now);
      return spent >= role.daily! * 0.8 && spent < role.daily!;
    }).length;
    if (atCap) {
      warnings.push({
        tone: 'red',
        en: `${atCap} at daily cap`,
        fa: `${atCap} نفر در سقف روزانه`,
      });
    } else if (nearCap) {
      warnings.push({
        tone: 'orange',
        en: `${nearCap} near cap`,
        fa: `${nearCap} نفر نزدیک به سقف`,
      });
    }
  }
  if (role.localDailyRequests && activeMembers.length) {
    const atLocalCap = activeMembers.filter(
      (m) => getMemberLocalRequests(db, m.user, role.id, DAY, now) >= role.localDailyRequests!
    ).length;
    if (atLocalCap) {
      warnings.push({
        tone: 'red',
        en: `${atLocalCap} at request cap`,
        fa: `${atLocalCap} نفر در سقف درخواست`,
      });
    }
  }

  return {
    assignedUsersCount: members.length,
    activeMembersCount: activeMembers.length,
    assignedGroupsCount: groupIds.length,
    groupIds,
    onlineUsersCount,
    todayCost: +todayCost.toFixed(4),
    todayRequests,
    warnings,
  };
}

/**
 * Matches users using any combination of explicit group IDs, explicit user IDs,
 * and dynamic parameter rules derived from the Users page (role, 2FA, online, attributes).
 */
export function matchUsersForRoleAssignment(
  users: User[],
  options: {
    groupIds?: string[];
    userIds?: string[];
    rules?: RoleAssignmentRule[];
    includeAdmins?: boolean;
  }
): User[] {
  const matched = new Map<string, User>();
  const eligible = users.filter((u) => u.active && (options.includeAdmins || u.role !== 'admin'));

  for (const u of eligible) {
    if (options.userIds?.includes(u.id)) matched.set(u.id, u);
    if (options.groupIds?.includes(u.groupId)) matched.set(u.id, u);
    if (options.rules && options.rules.length > 0) {
      const ruleHit = options.rules.every((rule) => {
        if (!rule.value) return true;
        if (rule.field === 'groupId') return u.groupId === rule.value;
        if (rule.field === 'role') return u.role === rule.value;
        if (rule.field === 'mfa') return String(u.mfa) === rule.value;
        if (rule.field === 'online') return String(u.online) === rule.value;
        if (rule.field === 'attribute' && rule.attributeId) {
          return (u.attributes?.[rule.attributeId] || '')
            .toLowerCase()
            .includes(rule.value.toLowerCase());
        }
        return false;
      });
      if (ruleHit) matched.set(u.id, u);
    }
  }
  return [...matched.values()];
}

export interface UsageTotals {
  count: number;
  ok: number;
  errors: number;
  input: number;
  output: number;
  cache: number;
  tokens: number;
  cost: number;
  localRequests: number;
  cloudRequests: number;
  latency: number;
}

export function computeTotals(rows: UsageRecord[]): UsageTotals {
  let input = 0;
  let output = 0;
  let cache = 0;
  let cost = 0;
  let latency = 0;
  let ok = 0;
  let localRequests = 0;
  let cloudRequests = 0;
  for (const r of rows) {
    input += r.input;
    output += r.output;
    cache += r.cache;
    cost += r.cost;
    latency += r.latency;
    if (r.status === 200) ok++;
    if (r.sourceType === 'local') localRequests++;
    else cloudRequests++;
  }
  return {
    count: rows.length,
    ok,
    errors: rows.length - ok,
    input,
    output,
    cache,
    tokens: input + output,
    cost: +cost.toFixed(4),
    localRequests,
    cloudRequests,
    latency: rows.length ? Math.round(latency / rows.length) : 0,
  };
}

export function calendarKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function dateAt(isoDate: string, endOfDay = false): number {
  return new Date(`${isoDate}T${endOfDay ? '23:59:59.999' : '00:00:00'}`).getTime();
}

export function getPeriodBounds(
  preset: PeriodPreset,
  customRange?: { since: string; until: string },
  now = Date.now()
): [number, number] {
  const stamp = new Date(now);
  const startOfToday = dateAt(calendarKey(now));
  const startOfMonth = new Date(stamp.getFullYear(), stamp.getMonth(), 1).getTime();

  switch (preset) {
    case '1m':
      return [now - MINUTE, now];
    case '5m':
      return [now - 5 * MINUTE, now];
    case '15m':
      return [now - 15 * MINUTE, now];
    case '1h':
      return [now - HOUR, now];
    case 'today':
      return [startOfToday, now];
    case 'yesterday':
      return [dateAt(calendarKey(startOfToday - 1)), startOfToday - 1];
    case '24h':
      return [now - DAY, now];
    case '7d':
      return [dateAt(calendarKey(now - 6 * DAY)), now];
    case '14d':
      return [dateAt(calendarKey(now - 13 * DAY)), now];
    case '30d':
      return [dateAt(calendarKey(now - 29 * DAY)), now];
    case 'month':
      return [startOfMonth, now];
    case 'prevMonth':
      return [new Date(stamp.getFullYear(), stamp.getMonth() - 1, 1).getTime(), startOfMonth - 1];
    case 'custom':
      if (customRange?.since && customRange?.until) {
        return [dateAt(customRange.since), dateAt(customRange.until, true)];
      }
      return [dateAt(calendarKey(now - 6 * DAY)), now];
  }
}

export function defaultGranularityForPeriod(preset: PeriodPreset): ChartGranularity {
  if (preset === '1m' || preset === '5m' || preset === '15m' || preset === '1h') return 'minute';
  if (preset === 'today' || preset === 'yesterday' || preset === '24h') return 'hour';
  return 'day';
}

export interface ChartBucket {
  time: number;
  input: number;
  output: number;
  tokens: number;
  requests: number;
  cost: number;
  latencyAvg: number;
}

export function buildTimeSeriesBuckets(
  rows: UsageRecord[],
  start: number,
  end: number,
  granularity: ChartGranularity
): ChartBucket[] {
  const baseUnit = granularity === 'minute' ? MINUTE : granularity === 'hour' ? HOUR : DAY;
  const span = Math.max(baseUnit, end - start);
  const maxPoints = granularity === 'minute' ? 60 : 96;
  const stride = baseUnit * Math.max(1, Math.ceil(span / baseUnit / maxPoints));
  const origin =
    granularity === 'day'
      ? dateAt(calendarKey(start))
      : Math.floor(start / baseUnit) * baseUnit;
  const count = Math.max(1, Math.min(maxPoints + 2, Math.floor((end - origin) / stride) + 1));

  const buckets = Array.from({ length: count }, (_, i) => ({
    time: origin + i * stride,
    input: 0,
    output: 0,
    tokens: 0,
    requests: 0,
    cost: 0,
    latencySum: 0,
  }));

  for (const row of rows) {
    if (row.time < origin || row.time > end) continue;
    const idx = Math.floor((row.time - origin) / stride);
    const bucket = buckets[idx];
    if (bucket) {
      bucket.input += row.input;
      bucket.output += row.output;
      bucket.tokens += row.input + row.output;
      bucket.requests += 1;
      bucket.cost += row.cost;
      bucket.latencySum += row.latency;
    }
  }

  return buckets.map((b) => ({
    time: b.time,
    input: b.input,
    output: b.output,
    tokens: b.tokens,
    requests: b.requests,
    cost: +b.cost.toFixed(4),
    latencyAvg: b.requests ? Math.round(b.latencySum / b.requests) : 0,
  }));
}

export function computeDistribution(
  db: AppDatabase,
  rows: UsageRecord[],
  dimension: DistributionDimension,
  metric: ChartMetric,
  lang: Lang
): Array<{ id: string; label: string; value: number; share: number }> {
  const weights = new Map<string, number>();
  for (const row of rows) {
    if (row.status !== 200 && metric !== 'requests') continue;
    let key = '';
    if (dimension === 'groupId') {
      key = db.users.find((u) => u.id === row.user)?.groupId || 'ungrouped';
    } else {
      key = row[dimension];
    }
    const delta =
      metric === 'tokens'
        ? row.input + row.output
        : metric === 'cost'
        ? row.cost
        : metric === 'latency'
        ? row.latency
        : 1;
    weights.set(key, (weights.get(key) || 0) + delta);
  }

  const labelFor = (id: string): string => {
    if (id === '__others') return lang === 'fa' ? 'سایر' : 'Other';
    if (dimension === 'roleId') {
      return pickText(db.roles.find((r) => r.id === id)?.name, lang) || id;
    }
    if (dimension === 'source') {
      return pickText(db.sources.find((s) => s.id === id)?.name, lang) || id;
    }
    if (dimension === 'groupId') {
      return pickText(db.groups.find((g) => g.id === id)?.name, lang) || id;
    }
    return id;
  };

  const ranked = [...weights.entries()].sort((a, b) => b[1] - a[1]);
  const top = ranked.slice(0, 5);
  if (ranked.length > 5) {
    top.push(['__others', ranked.slice(5).reduce((s, [, v]) => s + v, 0)]);
  }
  const sum = top.reduce((s, [, v]) => s + v, 0) || 1;
  return top.map(([id, value]) => ({
    id,
    label: labelFor(id),
    value,
    share: value / sum,
  }));
}

export function rankUsers(rows: UsageRecord[], sortBy: keyof UsageTotals = 'tokens') {
  const map = new Map<string, UsageRecord[]>();
  for (const row of rows) {
    const list = map.get(row.user) || [];
    list.push(row);
    map.set(row.user, list);
  }
  return [...map.entries()]
    .map(([userId, history]) => ({ userId, aggregate: computeTotals(history) }))
    .sort((a, b) => (b.aggregate[sortBy] as number) - (a.aggregate[sortBy] as number));
}

export function getUserAuditEvents(db: AppDatabase, user: User): AuditEvent[] {
  const emailLower = user.email.toLowerCase();
  const enName = Array.isArray(user.name) ? user.name[0].toLowerCase() : user.name.toLowerCase();
  const faName = Array.isArray(user.name) ? user.name[1] : '';
  return db.audit.filter((evt) => {
    if (evt.actor === user.id || evt.targetUserId === user.id) return true;
    if (evt.email?.toLowerCase() === emailLower) return true;
    const sEn = Array.isArray(evt.summary) ? evt.summary[0].toLowerCase() : evt.summary.toLowerCase();
    const sFa = Array.isArray(evt.summary) ? evt.summary[1] : '';
    return sEn.includes(emailLower) || sEn.includes(enName) || (faName && sFa.includes(faName));
  });
}

export function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (typeof value === 'number') return String(value);
  const str = String(value ?? '');
  const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(str) ? `'${str}` : str;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function buildAuditCsv(events: AuditEvent[], lang: Lang): string {
  const header = ['Event ID', 'UTC Time', 'Actor Email', 'Action', 'Summary', 'Method', 'Auth', 'Result', 'Duration ms', 'IP'];
  const rows = events.map((e) => [
    e.id,
    new Date(e.time).toISOString(),
    e.email,
    e.action,
    pickText(e.summary, lang),
    e.method,
    e.auth,
    e.result,
    e.duration,
    e.ip,
  ]);
  return '\ufeff' + [header, ...rows].map((row) => row.map(sanitizeCsvCell).join(',')).join('\r\n');
}

export function buildUsageCsv(db: AppDatabase, rows: UsageRecord[], isAdmin: boolean, lang: Lang): string {
  const header = [
    'Request ID',
    'UTC Time',
    ...(isAdmin ? ['User', 'Group', 'Source'] : []),
    'API Key',
    'Model',
    'Rule',
    'Endpoint',
    'Input Tokens',
    'Output Tokens',
    'Cache Tokens',
    'USD Cost',
    'Latency ms',
    'HTTP Status',
  ];
  const data = rows.map((r) => {
    const user = db.users.find((u) => u.id === r.user);
    const group = db.groups.find((g) => g.id === user?.groupId);
    const src = db.sources.find((s) => s.id === r.source);
    const key = db.keys.find((k) => k.id === r.key);
    const role = db.roles.find((rl) => rl.id === r.roleId);
    return [
      r.id,
      new Date(r.time).toISOString(),
      ...(isAdmin
        ? [user?.email || '', pickText(group?.name, lang), pickText(src?.name, lang)]
        : []),
      key?.name || '',
      r.model,
      pickText(role?.name, lang),
      r.endpoint,
      r.input,
      r.output,
      r.cache,
      r.cost,
      r.latency,
      r.status,
    ];
  });
  return '\ufeff' + [header, ...data].map((row) => row.map(sanitizeCsvCell).join(',')).join('\r\n');
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      !url.hash &&
      !url.search
    );
  } catch {
    return false;
  }
}

export function isValidDatabaseBackup(data: unknown): data is AppDatabase {
  if (!data || typeof data !== 'object') return false;
  const d = data as Partial<AppDatabase>;
  return (
    Array.isArray(d.groups) &&
    Array.isArray(d.users) &&
    Array.isArray(d.sources) &&
    Array.isArray(d.roles) &&
    Array.isArray(d.memberships) &&
    Array.isArray(d.keys) &&
    Array.isArray(d.usage) &&
    Array.isArray(d.audit) &&
    typeof d.settings === 'object' &&
    d.settings !== null
  );
}

/* ============================================================
   NOTIFICATIONS DOMAIN LOGIC (v1.2)
   ============================================================ */
export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  quota: true,
  health: true,
  schedule: true,
  security: true,
  system: true,
  liveToasts: true,
};

export function getEffectiveNotificationPrefs(
  prefs?: Partial<NotificationPreferences>
): NotificationPreferences {
  return { ...DEFAULT_NOTIFICATION_PREFS, ...(prefs || {}) };
}

export function isNotificationCategoryEnabled(
  category: NotificationCategory,
  prefs?: Partial<NotificationPreferences>
): boolean {
  const effective = getEffectiveNotificationPrefs(prefs);
  return Boolean(effective[category]);
}

export function getVisibleNotifications(
  notifications: NotificationItem[] | undefined,
  user: User | null,
  options?: {
    category?: NotificationCategory | 'all';
    unreadOnly?: boolean;
    query?: string;
    lang?: Lang;
  }
): NotificationItem[] {
  if (!user || !Array.isArray(notifications)) return [];
  const isManagerOrAdmin = user.role === 'admin' || user.role === 'manager';
  const q = (options?.query || '').trim().toLowerCase();

  return notifications
    .filter((item) => {
      if (item.audience === 'admin' && !isManagerOrAdmin) return false;
      if (item.audience === 'user' && item.targetUserId && item.targetUserId !== user.id) {
        return false;
      }
      if (
        !isManagerOrAdmin &&
        item.audience === 'all' &&
        item.targetUserId &&
        item.targetUserId !== user.id
      ) {
        return false;
      }
      if (options?.category && options.category !== 'all' && item.category !== options.category) {
        return false;
      }
      if (options?.unreadOnly && item.read) return false;
      if (q) {
        const titleStr = Array.isArray(item.title) ? item.title.join(' ') : item.title;
        const bodyStr = Array.isArray(item.body) ? item.body.join(' ') : item.body;
        if (!`${titleStr} ${bodyStr}`.toLowerCase().includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function getUnreadNotificationCount(
  notifications: NotificationItem[] | undefined,
  user: User | null
): number {
  return getVisibleNotifications(notifications, user, { unreadOnly: true }).length;
}

export function createNotificationItem(input: {
  category: NotificationCategory;
  severity: NotificationSeverity;
  audience?: NotificationAudience;
  targetUserId?: string;
  title: [string, string] | string;
  body: [string, string] | string;
  actionLabel?: [string, string] | string;
  actionRoute?: RouteState;
  now?: number;
}): NotificationItem {
  const ts = input.now ?? Date.now();
  return {
    id: `notif-${ts}-${Math.random().toString(36).slice(2, 6)}`,
    category: input.category,
    severity: input.severity,
    audience: input.audience ?? 'admin',
    targetUserId: input.targetUserId,
    title: input.title,
    body: input.body,
    createdAt: ts,
    read: false,
    actionLabel: input.actionLabel,
    actionRoute: input.actionRoute,
  };
}

/* ============================================================
   HARDWARE FLEET UTILIZATION, POTENTIAL MODEL CAPABILITIES
   & LIVE AVAILABLE MODELS CATALOG
   ============================================================ */

export interface HardwareModelCapability {
  id:
    | 'embeddings'
    | 'fast-chat'
    | 'coding-reasoning'
    | 'vision-multimodal'
    | 'frontier-70b';
  label: [string, string];
  sizeRange: [string, string];
  examples: string;
  fit: 'optimal' | 'supported';
}

export interface HardwareCapabilityProfile {
  maxModelClass: [string, string];
  summary: [string, string];
  capabilities: HardwareModelCapability[];
}

/**
 * Determines what types and parameter sizes of AI models a hardware unit
 * CAN run (potential capabilities) based on its VRAM, GPU count, RAM, and CPU.
 */
export function getHardwareModelCapabilities(
  spec?: LocalHardwareSpec
): HardwareCapabilityProfile {
  const vram = Math.max(0, Number(spec?.vramGb) || 0);
  const gpus = Math.max(0, Number(spec?.gpuCount) || 0);

  if (gpus === 0 || vram === 0) {
    return {
      maxModelClass: ['Up to 8B (CPU Quantized)', 'تا ۸B (فشرده روی CPU)'],
      summary: [
        'Best for embeddings, document search, and lightweight quantized assistants.',
        'مناسب برای امبدینگ، جست‌وجوی اسناد و دستیارهای سبک فشرده.',
      ],
      capabilities: [
        {
          id: 'embeddings',
          label: ['Embeddings & Reranking', 'امبدینگ و جست‌وجو'],
          sizeRange: ['< 2B', 'زیر ۲B'],
          examples: 'BGE-M3 · Nomic Embed · E5-Large',
          fit: 'optimal',
        },
        {
          id: 'fast-chat',
          label: ['Lightweight Chat (4-bit)', 'گفت‌وگوی سبک (۴-بیت)'],
          sizeRange: ['3B–8B Q4', '۳B تا ۸B'],
          examples: 'Llama 3.2 3B · Qwen 2.5 7B · Phi-4 Mini',
          fit: 'supported',
        },
      ],
    };
  }

  if (vram >= 160) {
    return {
      maxModelClass: ['Up to 70B+ Frontier & Multi-Model', 'تا ۷۰B+ پیشرفته و چندمدلی'],
      summary: [
        'Enterprise cluster capacity for frontier reasoning, long context, vision, and simultaneous coding models.',
        'ظرفیت کلاستر سازمانی برای مدل‌های استدلالی پیشرفته، متن طولانی، بینایی و اجرای هم‌زمان چند مدل.',
      ],
      capabilities: [
        {
          id: 'frontier-70b',
          label: ['Frontier Reasoning & Agents', 'استدلال پیشرفته و ایجنت'],
          sizeRange: ['70B–120B+', '۷۰B تا ۱۲۰B+'],
          examples: 'Llama 3.3 70B · DeepSeek R1 70B · Qwen 2.5 72B',
          fit: 'optimal',
        },
        {
          id: 'coding-reasoning',
          label: ['Coding & Deep Analysis', 'کدنویسی و تحلیل عمیق'],
          sizeRange: ['14B–34B', '۱۴B تا ۳۴B'],
          examples: 'Qwen 2.5 Coder 32B · DeepSeek R1 14B · Mistral Small 24B',
          fit: 'optimal',
        },
        {
          id: 'vision-multimodal',
          label: ['Vision & Document OCR', 'بینایی و تحلیل سند'],
          sizeRange: ['11B–72B VLM', '۱۱B تا ۷۲B'],
          examples: 'Qwen2.5-VL 72B · Llama 3.2 Vision',
          fit: 'optimal',
        },
        {
          id: 'fast-chat',
          label: ['High-Throughput Chat & Embeddings', 'چت پرتراکم و امبدینگ'],
          sizeRange: ['≤ 8B', 'تا ۸B'],
          examples: 'Qwen 2.5 7B · Llama 3.2 3B · BGE-M3',
          fit: 'optimal',
        },
      ],
    };
  }

  if (vram >= 72) {
    return {
      maxModelClass: ['Up to 70B (4-bit) & 32B Full', 'تا ۷۰B فشرده و ۳۲B کامل'],
      summary: [
        'Strong single-node server for 32B coding models at full speed and 70B models in 4-bit quantization.',
        'سرور قدرتمند برای اجرای سریع مدل‌های کدنویسی ۳۲B و مدل‌های ۷۰B با فشرده‌سازی ۴-بیت.',
      ],
      capabilities: [
        {
          id: 'coding-reasoning',
          label: ['Coding & Reasoning', 'کدنویسی و استدلال'],
          sizeRange: ['14B–34B', '۱۴B تا ۳۴B'],
          examples: 'Qwen 2.5 Coder 32B · Mistral Small 24B · DeepSeek R1 32B',
          fit: 'optimal',
        },
        {
          id: 'vision-multimodal',
          label: ['Vision & Multimodal', 'بینایی و چندوجهی'],
          sizeRange: ['11B–32B VLM', '۱۱B تا ۳۲B'],
          examples: 'Qwen2.5-VL 32B · Pixtral 12B',
          fit: 'optimal',
        },
        {
          id: 'frontier-70b',
          label: ['Large Frontier (Quantized)', 'مدل‌های بزرگ (فشرده)'],
          sizeRange: ['70B Q4', '۷۰B فشرده'],
          examples: 'Llama 3.3 70B Q4 · Qwen 2.5 72B Q4',
          fit: 'supported',
        },
        {
          id: 'fast-chat',
          label: ['Fast Chat & Embeddings', 'چت سریع و امبدینگ'],
          sizeRange: ['≤ 14B', 'تا ۱۴B'],
          examples: 'Qwen 2.5 7B · BGE-M3',
          fit: 'optimal',
        },
      ],
    };
  }

  if (vram >= 44) {
    return {
      maxModelClass: ['Up to 32B Coding & Reasoning', 'تا ۳۲B کدنویسی و استدلال'],
      summary: [
        'Ideal for dedicated 24B–32B coding, multilingual chat, and vision assistants.',
        'مناسب برای مدل‌های اختصاصی ۲۴B تا ۳۲B کدنویسی، گفت‌وگوی چندزبانه و دستیارهای تصویری.',
      ],
      capabilities: [
        {
          id: 'coding-reasoning',
          label: ['Coding & Reasoning', 'کدنویسی و استدلال'],
          sizeRange: ['14B–32B', '۱۴B تا ۳۲B'],
          examples: 'Mistral Small 24B · Qwen 2.5 32B Q4 · DeepSeek R1 14B',
          fit: 'optimal',
        },
        {
          id: 'vision-multimodal',
          label: ['Vision & Document AI', 'بینایی و اسناد'],
          sizeRange: ['7B–12B VLM', '۷B تا ۱۲B'],
          examples: 'Qwen2.5-VL 7B · Pixtral 12B',
          fit: 'optimal',
        },
        {
          id: 'fast-chat',
          label: ['Fast Chat & Embeddings', 'چت سریع و امبدینگ'],
          sizeRange: ['≤ 8B', 'تا ۸B'],
          examples: 'Qwen 2.5 7B · Llama 3.2 3B · BGE-M3',
          fit: 'optimal',
        },
      ],
    };
  }

  if (vram >= 16) {
    return {
      maxModelClass: ['Up to 14B Fast & 32B (4-bit)', 'تا ۱۴B سریع و ۳۲B فشرده'],
      summary: [
        'Low-latency workstation GPU for 3B–14B daily assistants, code autocomplete, and compact vision.',
        'کارت گرافیک ورک‌استیشن کم‌تأخیر برای دستیارهای ۳B تا ۱۴B، تکمیل کد و مدل‌های بینایی سبک.',
      ],
      capabilities: [
        {
          id: 'fast-chat',
          label: ['Fast Chat & Autocomplete', 'چت سریع و تکمیل کد'],
          sizeRange: ['3B–8B', '۳B تا ۸B'],
          examples: 'Qwen 2.5 7B · Llama 3.2 3B · Gemma 3 4B',
          fit: 'optimal',
        },
        {
          id: 'coding-reasoning',
          label: ['Mid-Size Coding & Reasoning', 'کدنویسی و استدلال میانی'],
          sizeRange: ['14B (or 32B Q4)', '۱۴B یا ۳۲B فشرده'],
          examples: 'DeepSeek R1 14B · Qwen 2.5 Coder 14B',
          fit: 'optimal',
        },
        {
          id: 'vision-multimodal',
          label: ['Compact Vision & Embeddings', 'بینایی سبک و امبدینگ'],
          sizeRange: ['≤ 11B VLM', 'تا ۱۱B'],
          examples: 'Qwen2.5-VL 7B · BGE-M3',
          fit: 'supported',
        },
      ],
    };
  }

  return {
    maxModelClass: ['Up to 8B Compact Models', 'تا ۸B مدل‌های سبک'],
    summary: [
      'Suited for fast 3B–8B chat models, summaries, and semantic embeddings.',
      'مناسب برای مدل‌های سریع ۳B تا ۸B، خلاصه‌سازی و امبدینگ معنایی.',
    ],
    capabilities: [
      {
        id: 'fast-chat',
        label: ['Compact Chat & Summaries', 'چت سبک و خلاصه‌سازی'],
        sizeRange: ['3B–8B Q4', '۳B تا ۸B'],
        examples: 'Llama 3.2 3B · Qwen 2.5 7B Q4',
        fit: 'optimal',
      },
      {
        id: 'embeddings',
        label: ['Embeddings & Reranking', 'امبدینگ و جست‌وجو'],
        sizeRange: ['< 2B', 'زیر ۲B'],
        examples: 'BGE-M3 · Nomic Embed',
        fit: 'optimal',
      },
    ],
  };
}

function estimateModelFootprintGb(modelId: string): number {
  const lower = modelId.toLowerCase();
  const match = lower.match(/(\d+(?:\.\d+)?)\s*b/);
  if (match) {
    const billions = Number(match[1]);
    if (billions >= 65) return 44;
    if (billions >= 28) return 21;
    if (billions >= 20) return 15;
    if (billions >= 12) return 10;
    if (billions >= 6) return 6;
    return 3.5;
  }
  return 8;
}

export interface HardwareUnitUtilization {
  source: ModelSource;
  spec: LocalHardwareSpec;
  benchmark: LocalCapacityBenchmark;
  capabilities: HardwareCapabilityProfile;
  status: 'online' | 'busy' | 'high' | 'standby' | 'offline';
  isOperational: boolean;
  gpuUtilizationPct: number;
  vramUsedGb: number;
  vramTotalGb: number;
  vramPct: number;
  ramUsedGb: number;
  ramTotalGb: number;
  ramPct: number;
  activeStreams: number;
  maxStreams: number;
  tokensLastHour: number;
  requestsLast24h: number;
  hourlyPoolPct: number;
  runningModels: string[];
}

export function computeHardwareUnitUtilization(
  db: AppDatabase,
  source: ModelSource,
  now = Date.now()
): HardwareUnitUtilization {
  const spec = source.hardwareSpec || HARDWARE_PRESETS[0].spec;
  const benchmark =
    source.capacityBenchmark ||
    estimateLocalCapacityFromHardware(spec, source.models.length, now);
  const capabilities = getHardwareModelCapabilities(spec);
  const runningModels = source.models.map((m) => m.id);

  const hourRows = db.usage.filter(
    (r) => r.source === source.id && r.time >= now - HOUR && r.status === 200
  );
  const dayRows = db.usage.filter((r) => r.source === source.id && r.time >= now - DAY);
  const recentRows = db.usage.filter(
    (r) => r.source === source.id && r.time >= now - 15 * MINUTE
  );

  const tokensLastHour = hourRows.reduce((sum, r) => sum + r.input + r.output, 0);
  const requestsLast24h = dayRows.length;

  if (!source.healthy || !source.active) {
    return {
      source,
      spec,
      benchmark,
      capabilities,
      status: !source.healthy ? 'offline' : 'standby',
      isOperational: false,
      gpuUtilizationPct: 0,
      vramUsedGb: 0,
      vramTotalGb: spec.vramGb,
      vramPct: 0,
      ramUsedGb: Math.round(spec.ramGb * 0.08),
      ramTotalGb: spec.ramGb,
      ramPct: 8,
      activeStreams: 0,
      maxStreams: benchmark.maxConcurrentStreams,
      tokensLastHour: 0,
      requestsLast24h,
      hourlyPoolPct: 0,
      runningModels,
    };
  }

  const tokensLast24h = dayRows.reduce((sum, r) => sum + r.input + r.output, 0);
  const hourlyPoolPct =
    benchmark.hourlyTokenPool > 0
      ? Math.min(100, Math.round((tokensLastHour / benchmark.hourlyTokenPool) * 100))
      : 0;
  const dailyPoolPct =
    benchmark.dailyTokenPool > 0
      ? Math.min(100, Math.round((tokensLast24h / benchmark.dailyTokenPool) * 100))
      : 0;

  // Loaded model weights + active KV cache estimate
  const rawModelFootprint = runningModels.reduce(
    (sum, id) => sum + estimateModelFootprintGb(id),
    0
  );
  const kvCacheBoost = Math.max(
    2,
    Math.round(((dailyPoolPct * 0.6 + hourlyPoolPct * 0.4) / 100) * Math.max(4, spec.vramGb * 0.14))
  );
  const vramUsedGb =
    spec.vramGb > 0
      ? Math.min(Math.round(spec.vramGb * 0.94), Math.round(rawModelFootprint + kvCacheBoost))
      : 0;
  const vramPct = spec.vramGb > 0 ? Math.min(96, Math.round((vramUsedGb / spec.vramGb) * 100)) : 0;

  // Live compute utilization blends steady daily duty cycle, recent 15m concurrency, and hourly burst
  const recentLoadPct = Math.min(
    100,
    Math.round((recentRows.length / Math.max(2, benchmark.maxConcurrentStreams * 1.4)) * 100)
  );
  const gpuUtilizationPct = Math.max(
    12,
    Math.min(
      95,
      Math.round(14 + dailyPoolPct * 0.42 + recentLoadPct * 0.32 + Math.min(hourlyPoolPct, 100) * 0.16)
    )
  );

  const ramBase = Math.round(
    spec.ramGb * 0.16 + runningModels.length * 4 + (gpuUtilizationPct / 100) * spec.ramGb * 0.18
  );
  const ramUsedGb = Math.min(Math.round(spec.ramGb * 0.9), Math.max(4, ramBase));
  const ramPct = spec.ramGb > 0 ? Math.min(92, Math.round((ramUsedGb / spec.ramGb) * 100)) : 0;

  const activeStreams = Math.min(
    benchmark.maxConcurrentStreams,
    Math.max(
      recentRows.length > 0 ? 1 : 0,
      Math.round((gpuUtilizationPct / 100) * benchmark.maxConcurrentStreams * 0.65)
    )
  );

  const peakLoad = Math.max(gpuUtilizationPct, vramPct);
  const status: HardwareUnitUtilization['status'] =
    peakLoad >= 82 ? 'high' : peakLoad >= 55 ? 'busy' : 'online';

  return {
    source,
    spec,
    benchmark,
    capabilities,
    status,
    isOperational: true,
    gpuUtilizationPct,
    vramUsedGb,
    vramTotalGb: spec.vramGb,
    vramPct,
    ramUsedGb,
    ramTotalGb: spec.ramGb,
    ramPct,
    activeStreams,
    maxStreams: benchmark.maxConcurrentStreams,
    tokensLastHour,
    requestsLast24h,
    hourlyPoolPct,
    runningModels,
  };
}

export interface FleetResourceSummary {
  units: HardwareUnitUtilization[];
  totalUnits: number;
  onlineUnits: number;
  offlineUnits: number;
  totalGpus: number;
  onlineGpus: number;
  totalVramGb: number;
  onlineVramGb: number;
  usedVramGb: number;
  vramUtilizationPct: number;
  avgComputePct: number;
  totalHourlyTokenPool: number;
  cloudProvidersTotal: number;
  cloudProvidersOnline: number;
  availableModelsCount: number;
  availableLocalModelsCount: number;
  availableCloudModelsCount: number;
  unavailableModelsCount: number;
}

export function computeFleetResourceSummary(
  db: AppDatabase,
  now = Date.now()
): FleetResourceSummary {
  const localSources = db.sources.filter((s) => s.type === 'local');
  const cloudSources = db.sources.filter((s) => s.type === 'internet');
  const units = localSources.map((s) => computeHardwareUnitUtilization(db, s, now));

  const onlineList = units.filter((u) => u.isOperational);
  const totalGpus = units.reduce((sum, u) => sum + u.spec.gpuCount, 0);
  const onlineGpus = onlineList.reduce((sum, u) => sum + u.spec.gpuCount, 0);
  const totalVramGb = units.reduce((sum, u) => sum + u.vramTotalGb, 0);
  const onlineVramGb = onlineList.reduce((sum, u) => sum + u.vramTotalGb, 0);
  const usedVramGb = onlineList.reduce((sum, u) => sum + u.vramUsedGb, 0);
  const vramUtilizationPct =
    onlineVramGb > 0 ? Math.round((usedVramGb / onlineVramGb) * 100) : 0;
  const avgComputePct =
    onlineList.length > 0
      ? Math.round(
          onlineList.reduce((sum, u) => sum + u.gpuUtilizationPct, 0) / onlineList.length
        )
      : 0;
  const totalHourlyTokenPool = onlineList.reduce(
    (sum, u) => sum + u.benchmark.hourlyTokenPool,
    0
  );

  const catalog = getAvailableModelsCatalog(db);

  return {
    units,
    totalUnits: units.length,
    onlineUnits: onlineList.length,
    offlineUnits: units.length - onlineList.length,
    totalGpus,
    onlineGpus,
    totalVramGb,
    onlineVramGb,
    usedVramGb,
    vramUtilizationPct,
    avgComputePct,
    totalHourlyTokenPool,
    cloudProvidersTotal: cloudSources.length,
    cloudProvidersOnline: cloudSources.filter((s) => s.active && s.healthy).length,
    availableModelsCount: catalog.counts.totalAvailable,
    availableLocalModelsCount: catalog.counts.localAvailable,
    availableCloudModelsCount: catalog.counts.cloudAvailable,
    unavailableModelsCount: catalog.counts.unavailable,
  };
}

export interface AvailableModelEntry {
  modelId: string;
  sourceId: string;
  sourceName: [string, string] | string;
  sourceType: 'local' | 'internet';
  provider: string;
  available: boolean;
  unavailableReason?: 'unreachable' | 'paused';
  inputPrice?: number | null;
  outputPrice?: number | null;
  gpuSummary?: string;
  vramGb?: number;
  hourlyTokenPool?: number;
}

export interface AvailableModelsCatalog {
  availableLocal: AvailableModelEntry[];
  availableCloud: AvailableModelEntry[];
  unavailable: AvailableModelEntry[];
  counts: {
    totalAvailable: number;
    localAvailable: number;
    cloudAvailable: number;
    unavailable: number;
  };
}

/**
 * Builds a live catalog of all models across Local Hardware units and Cloud Providers,
 * separating currently available models from unreachable or paused sources.
 */
export function getAvailableModelsCatalog(db: AppDatabase): AvailableModelsCatalog {
  const availableLocal: AvailableModelEntry[] = [];
  const availableCloud: AvailableModelEntry[] = [];
  const unavailable: AvailableModelEntry[] = [];

  for (const src of db.sources) {
    const isAvailable = Boolean(src.active && src.healthy);
    const unavailableReason: 'unreachable' | 'paused' | undefined = !src.healthy
      ? 'unreachable'
      : !src.active
      ? 'paused'
      : undefined;
    const gpuSummary =
      src.type === 'local' && src.hardwareSpec
        ? src.hardwareSpec.gpuCount > 0
          ? `${src.hardwareSpec.gpuCount}× ${src.hardwareSpec.gpuModel}`
          : src.hardwareSpec.gpuModel
        : undefined;

    for (const m of src.models) {
      const entry: AvailableModelEntry = {
        modelId: m.id,
        sourceId: src.id,
        sourceName: src.name,
        sourceType: src.type,
        provider: src.provider,
        available: isAvailable,
        unavailableReason,
        inputPrice: m.input,
        outputPrice: m.output,
        gpuSummary,
        vramGb: src.hardwareSpec?.vramGb,
        hourlyTokenPool: src.capacityBenchmark?.hourlyTokenPool,
      };

      if (!isAvailable) {
        unavailable.push(entry);
      } else if (src.type === 'local') {
        availableLocal.push(entry);
      } else {
        availableCloud.push(entry);
      }
    }
  }

  return {
    availableLocal,
    availableCloud,
    unavailable,
    counts: {
      totalAvailable: availableLocal.length + availableCloud.length,
      localAvailable: availableLocal.length,
      cloudAvailable: availableCloud.length,
      unavailable: unavailable.length,
    },
  };
}

