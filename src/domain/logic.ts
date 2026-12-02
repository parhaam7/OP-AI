import { DAY, HOUR, MINUTE } from './seed.ts';
import type {
  AccessRole,
  AccessRoleType,
  ApiKey,
  AppDatabase,
  AuditEvent,
  ChartGranularity,
  ChartMetric,
  CloudAuthMethod,
  DistributionDimension,
  Lang,
  LocalCapacityBenchmark,
  LocalLimitTier,
  LocalRoleLimits,
  ModelBudgetLimit,
  ModelSource,
  PeriodPreset,
  RoleAssignmentRule,
  RoleMembership,
  RoleSchedule,
  ScheduleCondition,
  TimeWindowSlot,
  UsageRecord,
  User,
} from './types.ts';
import {
  ACCOUNT_ROLE_LABELS,
  formatDate,
  formatIsoDateShort,
  formatRelativeTime,
  formatUsd,
  pickText,
  t,
  WEEKDAY_LABELS,
  WEEKDAY_ORDER,
} from './i18n.ts';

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

export function getKeyRuleIds(key: ApiKey): string[] {
  if (key.ruleModels && Object.keys(key.ruleModels).length > 0) {
    return Object.keys(key.ruleModels);
  }
  return key.roleId ? [key.roleId] : [];
}

export function getKeyModels(db: AppDatabase, key: ApiKey): string[] {
  if (key.ruleModels && Object.keys(key.ruleModels).length > 0) {
    const allowed: string[] = [];
    for (const [rId, selectedIds] of Object.entries(key.ruleModels)) {
      const role = db.roles.find((r) => r.id === rId);
      if (!role) continue;
      const roleModels = getRoleModels(db, role);
      for (const mId of selectedIds) {
        if (roleModels.includes(mId)) allowed.push(mId);
      }
    }
    return unique(allowed);
  }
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
  const ruleIds = getKeyRuleIds(key);
  const anyActiveRule = ruleIds.some((rId) => isActiveMember(db, key.user, rId, now));
  if (!anyActiveRule || !getKeyModels(db, key).length) {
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
   LOCAL CAPACITY BENCHMARK & TOKEN TIERS
   ============================================================ */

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
 * Deterministic server capacity estimator used during the Local Capacity Test.
 * Computes sustainable throughput (tokens/sec), safe concurrent streams, and hourly/daily server token pools
 * from runtime engine, target concurrency, and active model count.
 */
export function estimateLocalCapacity(
  provider = 'vLLM',
  modelCount = 1,
  concurrency = 6,
  now = Date.now()
): LocalCapacityBenchmark {
  const normalized = provider.toLowerCase();
  const baseEngineTps = normalized.includes('vllm') || normalized.includes('sglang')
    ? 140
    : normalized.includes('tgi')
    ? 110
    : normalized.includes('ollama')
    ? 72
    : 64;
  const safeConc = Math.max(1, Math.min(32, Math.round(Number(concurrency) || 6)));
  const multiModelFactor = modelCount > 2 ? 0.9 : modelCount === 2 ? 0.95 : 1;
  const concurrencyBoost = 0.72 + Math.min(safeConc, 16) * 0.055;

  const tokensPerSec = Math.max(24, Math.min(280, Math.round(baseEngineTps * concurrencyBoost * multiModelFactor)));
  const maxConcurrentStreams = safeConc;

  // Sustainable hourly token pool assumes ~72% duty cycle across safe utilization
  const rawHourly = tokensPerSec * 3600 * 0.72;
  const hourlyTokenPool = Math.max(40_000, Math.round(rawHourly / 10_000) * 10_000);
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
      estimateLocalCapacity(src.provider, src.models.length, src.concurrency);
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
   TIERED MEMBER PRIORITY (SUPPORTS TIES — CLOUD & LOCAL) (v1.3)
   ============================================================ */

export function normalizeTierRanks(tiers: Record<string, number>): Record<string, number> {
  const entries = Object.entries(tiers).filter(([, rank]) => Number.isFinite(rank) && rank >= 1);
  if (entries.length === 0) return {};
  const uniqueRanks = [...new Set(entries.map(([, r]) => Math.floor(r)))].sort((a, b) => a - b);
  const rankMap = new Map<number, number>();
  uniqueRanks.forEach((raw, idx) => rankMap.set(raw, idx + 1));
  const out: Record<string, number> = {};
  for (const [uid, raw] of entries) {
    out[uid] = rankMap.get(Math.floor(raw)) ?? 1;
  }
  return out;
}

export function reconcileMemberPriorityTiers(
  matchedUserIds: string[],
  previousTiers?: Record<string, number>,
  legacyOrder?: string[]
): Record<string, number> {
  const result: Record<string, number> = {};
  let maxRank = 0;

  if (previousTiers && Object.keys(previousTiers).length > 0) {
    for (const uid of matchedUserIds) {
      if (previousTiers[uid] && previousTiers[uid] >= 1) {
        result[uid] = Math.floor(previousTiers[uid]);
        if (result[uid] > maxRank) maxRank = result[uid];
      }
    }
  } else if (legacyOrder && legacyOrder.length > 0) {
    let rank = 1;
    for (const uid of legacyOrder) {
      if (matchedUserIds.includes(uid)) {
        result[uid] = rank++;
        maxRank = result[uid];
      }
    }
  }

  const nextRank = maxRank > 0 ? maxRank + 1 : 1;
  for (const uid of matchedUserIds) {
    if (!result[uid]) {
      result[uid] = nextRank;
    }
  }
  return normalizeTierRanks(result);
}

export function setMemberPriorityTier(
  tiers: Record<string, number>,
  userId: string,
  newRank: number
): Record<string, number> {
  const clamped = Math.max(1, Math.floor(newRank));
  return normalizeTierRanks({ ...tiers, [userId]: clamped });
}

export interface PriorityTierGroup {
  rank: number;
  userIds: string[];
}

export function groupMembersByPriorityTier(
  tiers: Record<string, number>,
  matchedUserIds: string[]
): PriorityTierGroup[] {
  const reconciled = reconcileMemberPriorityTiers(matchedUserIds, tiers);
  const map = new Map<number, string[]>();
  for (const uid of matchedUserIds) {
    const r = reconciled[uid] || 1;
    const list = map.get(r) || [];
    list.push(uid);
    map.set(r, list);
  }
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([rank, userIds]) => ({ rank, userIds }));
}

export function getUserRankInRole(role: AccessRole, userId: string): number | null {
  if (role.memberPriorityTiers && role.memberPriorityTiers[userId]) {
    return role.memberPriorityTiers[userId];
  }
  if (role.localPriorityOrder) {
    const idx = role.localPriorityOrder.indexOf(userId);
    if (idx >= 0) return idx + 1;
  }
  return null;
}

/* ============================================================
   RULE-TO-RULE PRIORITY ORDERING (ADMIN & USER) (v1.3)
   ============================================================ */

export function sortRolesByPriority(roles: AccessRole[]): AccessRole[] {
  return [...roles].sort((a, b) => {
    const pa = a.priority ?? Number.MAX_SAFE_INTEGER;
    const pb = b.priority ?? Number.MAX_SAFE_INTEGER;
    if (pa !== pb) return pa - pb;
    return a.id.localeCompare(b.id);
  });
}

export function moveRolePriority(
  roles: AccessRole[],
  roleId: string,
  direction: 'up' | 'down'
): AccessRole[] {
  const sorted = sortRolesByPriority(roles);
  const idx = sorted.findIndex((r) => r.id === roleId);
  if (idx === -1) return roles;
  const targetIdx = direction === 'up' ? Math.max(0, idx - 1) : Math.min(sorted.length - 1, idx + 1);
  if (targetIdx === idx) return roles;
  const next = [...sorted];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);
  const prioMap = new Map<string, number>();
  next.forEach((r, i) => prioMap.set(r.id, i + 1));
  return roles.map((r) => ({ ...r, priority: prioMap.get(r.id) ?? r.priority ?? 1 }));
}

export function sortUserRolesByPriority(
  roles: AccessRole[],
  userPriorityOrder?: string[]
): AccessRole[] {
  const adminSorted = sortRolesByPriority(roles);
  if (!userPriorityOrder || userPriorityOrder.length === 0) return adminSorted;
  const rankMap = new Map<string, number>();
  userPriorityOrder.forEach((id, i) => rankMap.set(id, i));
  return [...adminSorted].sort((a, b) => {
    const ra = rankMap.has(a.id) ? rankMap.get(a.id)! : Number.MAX_SAFE_INTEGER;
    const rb = rankMap.has(b.id) ? rankMap.get(b.id)! : Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return (a.priority ?? 999) - (b.priority ?? 999);
  });
}

/* ============================================================
   ROLE CALENDAR TIMEFRAME (UNLIMITED OR BOUNDED) &
   MULTI-CONDITION PER-DAY SCHEDULE ENGINE (v1.3)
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

/**
 * Extracts normalized multi-condition clauses from a RoleSchedule,
 * falling back cleanly to legacy flat daysOfWeek + timeSlots when conditions is empty/unset.
 */
export function getEffectiveScheduleConditions(schedule: RoleSchedule): ScheduleCondition[] {
  if (Array.isArray(schedule.conditions) && schedule.conditions.length > 0) {
    return schedule.conditions;
  }
  if (schedule.repeatEnabled) {
    return [
      {
        id: 'legacy-cond',
        daysOfWeek: schedule.daysOfWeek || [],
        allDay: false,
        timeSlots: schedule.timeSlots || [],
      },
    ];
  }
  return [];
}

export function validateRoleSchedule(
  schedule: RoleSchedule
): {
  valid: boolean;
  reason?: 'invalid_dates' | 'no_days' | 'empty_slots' | 'invalid_slot_range' | 'overlap_slots';
} {
  if (!schedule.unlimited) {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(schedule.startDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(schedule.endDate) ||
      schedule.endDate < schedule.startDate
    ) {
      return { valid: false, reason: 'invalid_dates' };
    }
  }

  if (schedule.repeatEnabled) {
    const conditions = getEffectiveScheduleConditions(schedule);
    if (conditions.length === 0) {
      return { valid: false, reason: 'no_days' };
    }
    for (const cond of conditions) {
      if (!cond.daysOfWeek || cond.daysOfWeek.length === 0) {
        return { valid: false, reason: 'no_days' };
      }
      if (!cond.allDay) {
        const slotCheck = validateTimeSlots(cond.timeSlots || []);
        if (!slotCheck.valid) {
          if (slotCheck.reason === 'empty') return { valid: false, reason: 'empty_slots' };
          if (slotCheck.reason === 'invalid_range') return { valid: false, reason: 'invalid_slot_range' };
          return { valid: false, reason: 'overlap_slots' };
        }
      }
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

function getWindowsForWeekday(
  conditions: ScheduleCondition[],
  dow: number
): Array<{ start: string; end: string; startMin: number; endMin: number }> {
  const matching = conditions.filter((c) => c.daysOfWeek.includes(dow));
  if (matching.length === 0) return [];
  if (matching.some((c) => c.allDay)) {
    return [{ start: '00:00', end: '24:00', startMin: 0, endMin: 1440 }];
  }
  const windows: Array<{ start: string; end: string; startMin: number; endMin: number }> = [];
  for (const cond of matching) {
    for (const slot of cond.timeSlots || []) {
      const startMin = parseClockMinutes(slot.start);
      const endMin = parseClockMinutes(slot.end);
      if (startMin !== null && endMin !== null && endMin > startMin) {
        windows.push({ start: slot.start, end: slot.end, startMin, endMin });
      }
    }
  }
  return windows.sort((a, b) => a.startMin - b.startMin);
}

export function evaluateRoleSchedule(
  schedule: RoleSchedule | undefined,
  nowMs = Date.now()
): RoleScheduleStatus {
  if (!schedule) return { state: 'active', isCurrentlyActive: true };

  const nowDate = new Date(nowMs);
  const todayIso = calendarKey(nowMs);
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  const isUnlimited = Boolean(schedule.unlimited);
  const conditions = getEffectiveScheduleConditions(schedule);

  if (!isUnlimited && schedule.endDate && todayIso > schedule.endDate) {
    return { state: 'ended', isCurrentlyActive: false };
  }

  const findNextWindow = (fromIso: string, minStartMinutes: number) => {
    for (let offset = 0; offset <= 14; offset++) {
      const candidateIso = addDaysToIso(fromIso, offset);
      if (!isUnlimited && schedule.endDate && candidateIso > schedule.endDate) return undefined;
      const dow = weekdayOfIso(candidateIso);
      if (schedule.repeatEnabled) {
        const dayWindows = getWindowsForWeekday(conditions, dow);
        const slot = dayWindows.find((s) => (offset === 0 ? s.startMin > minStartMinutes : true));
        if (slot) {
          return {
            dateStr: candidateIso,
            dayOfWeek: dow,
            start: slot.start,
            end: slot.end === '24:00' ? '23:59' : slot.end,
          };
        }
      } else {
        return { dateStr: candidateIso, dayOfWeek: dow, start: '00:00', end: '23:59' };
      }
    }
    return undefined;
  };

  if (!isUnlimited && schedule.startDate && todayIso < schedule.startDate) {
    return {
      state: 'scheduled',
      isCurrentlyActive: false,
      nextWindow: findNextWindow(schedule.startDate, -1),
    };
  }

  if (!schedule.repeatEnabled || conditions.length === 0) {
    return { state: 'active', isCurrentlyActive: true };
  }

  const todayDow = nowDate.getDay();
  const todayWindows = getWindowsForWeekday(conditions, todayDow);
  if (todayWindows.some((w) => nowMinutes >= w.startMin && nowMinutes < w.endMin)) {
    return { state: 'active', isCurrentlyActive: true };
  }

  return {
    state: 'outside_window',
    isCurrentlyActive: false,
    nextWindow: findNextWindow(todayIso, nowMinutes),
  };
}

export function formatScheduleConditionSummary(
  cond: ScheduleCondition,
  lang: Lang
): string {
  const orderedDays = WEEKDAY_ORDER.filter((d) => cond.daysOfWeek.includes(d)).map((d) =>
    pickText(WEEKDAY_LABELS[d].short, lang)
  );
  const daysStr = orderedDays.join(lang === 'fa' ? '، ' : ', ');
  if (cond.allDay) {
    return t(lang, `${daysStr} (All day)`, `${daysStr} (تمام روز)`);
  }
  const slotsStr = (cond.timeSlots || [])
    .map((s) => `${s.start}–${s.end}`)
    .join(lang === 'fa' ? ' و ' : ' & ');
  return `${daysStr} ${slotsStr}`;
}

export function formatRoleScheduleSummary(
  schedule: RoleSchedule | undefined,
  lang: Lang,
  latinDigits: boolean
): string {
  if (!schedule) return t(lang, 'Unlimited · Always active (24/7)', 'نامحدود · همیشه فعال');
  const range = schedule.unlimited
    ? t(lang, 'Unlimited', 'نامحدود')
    : `${formatIsoDateShort(schedule.startDate, lang, latinDigits)} – ${formatIsoDateShort(
        schedule.endDate,
        lang,
        latinDigits
      )}`;
  if (!schedule.repeatEnabled) {
    return t(lang, `${range} · Always active (24/7)`, `${range} · فعال در تمام ساعات`);
  }
  const conditions = getEffectiveScheduleConditions(schedule);
  if (conditions.length === 0) {
    return t(lang, `${range} · Always active (24/7)`, `${range} · فعال در تمام ساعات`);
  }
  const clauses = conditions.map((c) => formatScheduleConditionSummary(c, lang));
  return `${range} · ${clauses.join(' · ')}`;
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
 * and dynamic parameter rules derived from the Users page (User Role, online, group, attributes).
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
   V1.3 DEDUPLICATED MODELS CATALOG, BUDGETS, USER VIEWS &
   ADMIN DASHBOARD INSIGHTS
   ============================================================ */

export interface UniqueModelCatalogEntry {
  modelId: string;
  sourceType: 'local' | 'internet';
  provider: string;
  sourceIds: string[];
  accountCount: number;
  authMethods: CloudAuthMethod[];
  available: boolean;
  unavailableReason?: 'unreachable' | 'paused';
  inputPrice?: number | null;
  outputPrice?: number | null;
}

export interface UniqueModelsCatalog {
  local: UniqueModelCatalogEntry[];
  cloud: UniqueModelCatalogEntry[];
  unavailable: UniqueModelCatalogEntry[];
  counts: {
    totalAvailable: number;
    localAvailable: number;
    cloudAvailable: number;
    unavailable: number;
  };
}

/**
 * Deduplicates models across multiple upstream accounts (e.g. multiple Gemini or OpenAI accounts)
 * so each unique model appears only once when creating/editing a rule (v1.3 Req #12).
 */
export function getUniqueAvailableModelsCatalog(db: AppDatabase): UniqueModelsCatalog {
  const activeMap = new Map<string, UniqueModelCatalogEntry>();
  const offlineMap = new Map<string, UniqueModelCatalogEntry>();

  for (const src of db.sources) {
    const isAvailable = Boolean(src.active && src.healthy);
    const unavailableReason: 'unreachable' | 'paused' | undefined = !src.healthy
      ? 'unreachable'
      : !src.active
      ? 'paused'
      : undefined;

    for (const m of src.models) {
      const mapKey = `${src.type}:${m.id}`;
      if (isAvailable) {
        const existing = activeMap.get(mapKey);
        if (existing) {
          if (!existing.sourceIds.includes(src.id)) {
            existing.sourceIds.push(src.id);
            existing.accountCount = existing.sourceIds.length;
          }
          if (src.authMethod && !existing.authMethods.includes(src.authMethod)) {
            existing.authMethods.push(src.authMethod);
          }
        } else {
          activeMap.set(mapKey, {
            modelId: m.id,
            sourceType: src.type,
            provider: src.provider,
            sourceIds: [src.id],
            accountCount: 1,
            authMethods: src.authMethod ? [src.authMethod] : [],
            available: true,
            inputPrice: m.input,
            outputPrice: m.output,
          });
        }
      } else {
        // Only surface in unavailable if no active source serves the same model
        if (!offlineMap.has(mapKey)) {
          offlineMap.set(mapKey, {
            modelId: m.id,
            sourceType: src.type,
            provider: src.provider,
            sourceIds: [src.id],
            accountCount: 1,
            authMethods: src.authMethod ? [src.authMethod] : [],
            available: false,
            unavailableReason,
            inputPrice: m.input,
            outputPrice: m.output,
          });
        }
      }
    }
  }

  for (const key of activeMap.keys()) {
    offlineMap.delete(key);
  }

  const local = [...activeMap.values()].filter((e) => e.sourceType === 'local');
  const cloud = [...activeMap.values()].filter((e) => e.sourceType === 'internet');
  const unavailable = [...offlineMap.values()];

  return {
    local,
    cloud,
    unavailable,
    counts: {
      totalAvailable: local.length + cloud.length,
      localAvailable: local.length,
      cloudAvailable: cloud.length,
      unavailable: unavailable.length,
    },
  };
}

export function computeRuleBudgetSummary(
  modelBudgets: Record<string, ModelBudgetLimit> | undefined,
  selectedModels: string[]
): {
  totalDailyUsd: number;
  totalMonthlyUsd: number;
  totalDailyTokens: number;
  configuredModelsCount: number;
} {
  let totalDailyUsd = 0;
  let totalMonthlyUsd = 0;
  let totalDailyTokens = 0;
  let configuredModelsCount = 0;
  if (!modelBudgets) {
    return { totalDailyUsd: 0, totalMonthlyUsd: 0, totalDailyTokens: 0, configuredModelsCount: 0 };
  }
  for (const mId of selectedModels) {
    const b = modelBudgets[mId];
    if (!b) continue;
    const hasAny =
      (b.dailyUsd && b.dailyUsd > 0) ||
      (b.monthlyUsd && b.monthlyUsd > 0) ||
      (b.dailyTokens && b.dailyTokens > 0);
    if (hasAny) configuredModelsCount++;
    totalDailyUsd += b.dailyUsd && b.dailyUsd > 0 ? b.dailyUsd : 0;
    totalMonthlyUsd += b.monthlyUsd && b.monthlyUsd > 0 ? b.monthlyUsd : 0;
    totalDailyTokens += b.dailyTokens && b.dailyTokens > 0 ? b.dailyTokens : 0;
  }
  return {
    totalDailyUsd: +totalDailyUsd.toFixed(2),
    totalMonthlyUsd: +totalMonthlyUsd.toFixed(2),
    totalDailyTokens,
    configuredModelsCount,
  };
}

export interface UserModelAccessRow {
  rowKey: string;
  modelId: string;
  modelType: 'local' | 'internet';
  roleId: string;
  roleName: [string, string] | string;
  roleBudgetUnit: 'usd' | 'tokens';
  roleBudgetUsed: number;
  roleBudgetCap: number | null;
  roleBudgetPct: number;
  modelTokensToday: number;
  modelCostToday: number;
  modelRequestsToday: number;
  modelTokens30d: number;
  modelCost30d: number;
  modelDailyCapUsd: number | null;
  modelDailyCapTokens: number | null;
  status: 'ok' | 'near_cap' | 'at_cap' | 'idle';
}

export function getUserModelAccessRows(
  db: AppDatabase,
  userId: string,
  now = Date.now()
): UserModelAccessRow[] {
  const user = db.users.find((u) => u.id === userId);
  const activeRoles = sortUserRolesByPriority(
    getActiveRolesForUser(db, userId, now),
    user?.rulePriorityOrder
  );

  const rows: UserModelAccessRow[] = [];
  for (const role of activeRoles) {
    const models = getRoleModels(db, role);
    const hasCloud = roleHasCloudModels(db, role);
    const roleSpentUsd = getMemberCloudSpend(db, userId, role.id, DAY, now);
    const roleTokensToday = getMemberLocalTokens(db, userId, role.id, DAY, now);

    const roleBudgetUnit: 'usd' | 'tokens' = hasCloud ? 'usd' : 'tokens';
    const roleBudgetUsed = hasCloud ? roleSpentUsd : roleTokensToday;
    const roleBudgetCap = hasCloud
      ? role.daily
      : role.localLimits?.tokensPerDay ?? null;
    const roleBudgetPct =
      roleBudgetCap && roleBudgetCap > 0
        ? Math.min(100, Math.round((roleBudgetUsed / roleBudgetCap) * 100))
        : 0;

    for (const modelId of models) {
      const modelSource = getRoleSources(db, role).find((s) =>
        s.models.some((m) => m.id === modelId)
      );
      const modelType: 'local' | 'internet' = modelSource?.type === 'local' ? 'local' : 'internet';
      const useLocalQuota =
        modelType === 'local' && Boolean(role.localLimits?.tokensPerDay && role.localLimits.tokensPerDay > 0);
      const rowBudgetUnit: 'usd' | 'tokens' = useLocalQuota ? 'tokens' : roleBudgetUnit;
      const rowBudgetUsed = useLocalQuota ? roleTokensToday : roleBudgetUsed;
      const rowBudgetCap = useLocalQuota
        ? role.localLimits?.tokensPerDay ?? null
        : roleBudgetCap;
      const rowBudgetPct =
        rowBudgetCap && rowBudgetCap > 0
          ? Math.min(100, Math.round((rowBudgetUsed / rowBudgetCap) * 100))
          : 0;
      const todayRecs = db.usage.filter(
        (r) =>
          r.user === userId &&
          r.roleId === role.id &&
          r.model === modelId &&
          r.time >= now - DAY
      );
      const monthRecs = db.usage.filter(
        (r) =>
          r.user === userId &&
          r.roleId === role.id &&
          r.model === modelId &&
          r.time >= now - 30 * DAY
      );
      const todayTotals = computeTotals(todayRecs);
      const monthTotals = computeTotals(monthRecs);
      const mb = role.modelBudgets?.[modelId];
      const modelDailyCapUsd = mb?.dailyUsd ?? null;
      const modelDailyCapTokens = mb?.dailyTokens ?? null;

      let status: UserModelAccessRow['status'] = todayTotals.count > 0 ? 'ok' : 'idle';
      if (
        (rowBudgetCap && rowBudgetUsed >= rowBudgetCap) ||
        (modelDailyCapUsd && todayTotals.cost >= modelDailyCapUsd) ||
        (modelDailyCapTokens && todayTotals.tokens >= modelDailyCapTokens)
      ) {
        status = 'at_cap';
      } else if (
        (rowBudgetCap && rowBudgetUsed >= rowBudgetCap * 0.8) ||
        (modelDailyCapUsd && todayTotals.cost >= modelDailyCapUsd * 0.8)
      ) {
        status = 'near_cap';
      }

      rows.push({
        rowKey: `${role.id}::${modelId}`,
        modelId,
        modelType,
        roleId: role.id,
        roleName: role.name,
        roleBudgetUnit: rowBudgetUnit,
        roleBudgetUsed: rowBudgetUsed,
        roleBudgetCap: rowBudgetCap,
        roleBudgetPct: rowBudgetPct,
        modelTokensToday: todayTotals.tokens,
        modelCostToday: todayTotals.cost,
        modelRequestsToday: todayTotals.count,
        modelTokens30d: monthTotals.tokens,
        modelCost30d: monthTotals.cost,
        modelDailyCapUsd,
        modelDailyCapTokens,
        status,
      });
    }
  }
  return rows;
}

export function getUserTotalAllocatedBudget(
  db: AppDatabase,
  userId: string,
  now = Date.now()
): {
  totalDailyUsd: number;
  usedDailyUsd: number;
  totalMonthlyUsd: number;
  totalDailyLocalTokens: number;
  usedDailyLocalTokens: number;
  activeRulesCount: number;
} {
  const activeRoles = getActiveRolesForUser(db, userId, now);
  let totalDailyUsd = 0;
  let usedDailyUsd = 0;
  let totalMonthlyUsd = 0;
  let totalDailyLocalTokens = 0;
  let usedDailyLocalTokens = 0;

  for (const r of activeRoles) {
    if (r.daily) totalDailyUsd += r.daily;
    if (r.monthly) totalMonthlyUsd += r.monthly;
    if (r.localLimits?.tokensPerDay) totalDailyLocalTokens += r.localLimits.tokensPerDay;
    usedDailyUsd += getMemberCloudSpend(db, userId, r.id, DAY, now);
    usedDailyLocalTokens += getMemberLocalTokens(db, userId, r.id, DAY, now);
  }

  return {
    totalDailyUsd: +totalDailyUsd.toFixed(2),
    usedDailyUsd: +usedDailyUsd.toFixed(2),
    totalMonthlyUsd: +totalMonthlyUsd.toFixed(2),
    totalDailyLocalTokens,
    usedDailyLocalTokens,
    activeRulesCount: activeRoles.length,
  };
}

export interface PastHourConsumerStat {
  user: User;
  tokens: number;
  cost: number;
  requests: number;
  topModel: string;
}

export interface DashboardInsights {
  onlineUsers: User[];
  totalActiveUsers: number;
  tokensLastHour: number;
  costLastHour: number;
  requestsLastHour: number;
  tokensToday: number;
  costToday: number;
  tokens7d: number;
  cost7d: number;
  topConsumerLastHour: PastHourConsumerStat | null;
  topConsumersLastHour: PastHourConsumerStat[];
  topModels24h: Array<{
    model: string;
    sourceType: 'local' | 'internet';
    tokens: number;
    cost: number;
    requests: number;
  }>;
  activeRulesCount: number;
  totalRulesCount: number;
  availableModelsCount: number;
}

export function getDashboardInsights(
  db: AppDatabase,
  now = Date.now()
): DashboardInsights {
  const activeUsers = db.users.filter((u) => u.active);
  const onlineUsers = activeUsers
    .filter((u) => u.online)
    .sort((a, b) => b.lastActivity - a.lastActivity);

  const hourRows = db.usage.filter((r) => r.time >= now - HOUR);
  const dayRows = db.usage.filter((r) => r.time >= now - DAY);
  const weekRows = db.usage.filter((r) => r.time >= now - 7 * DAY);

  const hourTotals = computeTotals(hourRows);
  const dayTotals = computeTotals(dayRows);
  const weekTotals = computeTotals(weekRows);

  // Per-user consumption in the past hour
  const userBuckets = new Map<string, UsageRecord[]>();
  for (const r of hourRows) {
    const list = userBuckets.get(r.user) || [];
    list.push(r);
    userBuckets.set(r.user, list);
  }

  const topConsumersLastHour: PastHourConsumerStat[] = [...userBuckets.entries()]
    .map(([uid, rows]) => {
      const user = db.users.find((u) => u.id === uid);
      if (!user) return null;
      const tot = computeTotals(rows);
      const modelCounts = new Map<string, number>();
      for (const row of rows) {
        modelCounts.set(row.model, (modelCounts.get(row.model) || 0) + row.input + row.output);
      }
      const topModel =
        [...modelCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || rows[0]?.model || '–';
      return {
        user,
        tokens: tot.tokens,
        cost: tot.cost,
        requests: tot.count,
        topModel,
      };
    })
    .filter((x): x is PastHourConsumerStat => Boolean(x))
    .sort((a, b) => b.tokens - a.tokens);

  // Top models in the last 24 hours
  const modelMap = new Map<
    string,
    { sourceType: 'local' | 'internet'; tokens: number; cost: number; requests: number }
  >();
  for (const r of dayRows) {
    const cur = modelMap.get(r.model) || {
      sourceType: r.sourceType,
      tokens: 0,
      cost: 0,
      requests: 0,
    };
    cur.tokens += r.input + r.output;
    cur.cost = +(cur.cost + r.cost).toFixed(4);
    cur.requests += 1;
    modelMap.set(r.model, cur);
  }
  const topModels24h = [...modelMap.entries()]
    .map(([model, v]) => ({ model, ...v }))
    .sort((a, b) => b.tokens - a.tokens)
    .slice(0, 6);

  const uniqueCatalog = getUniqueAvailableModelsCatalog(db);

  return {
    onlineUsers,
    totalActiveUsers: activeUsers.length,
    tokensLastHour: hourTotals.tokens,
    costLastHour: hourTotals.cost,
    requestsLastHour: hourTotals.count,
    tokensToday: dayTotals.tokens,
    costToday: dayTotals.cost,
    tokens7d: weekTotals.tokens,
    cost7d: weekTotals.cost,
    topConsumerLastHour: topConsumersLastHour[0] || null,
    topConsumersLastHour: topConsumersLastHour.slice(0, 5),
    topModels24h,
    activeRulesCount: db.roles.filter((r) => r.active).length,
    totalRulesCount: db.roles.length,
    availableModelsCount: uniqueCatalog.counts.totalAvailable,
  };
}

/* ============================================================
   LIVE AVAILABLE MODELS CATALOG
   ============================================================ */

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
 * Builds a live catalog of all models across Local Servers and Cloud Providers,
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

/**
 * Normalizes an API key's rule->models selection map for the Edit Key drawer,
 * supporting both modern multi-rule keys (`ruleModels`) and legacy single-rule keys (`roleId`).
 */
export function buildInitialRuleModelSelection(
  db: AppDatabase,
  key: ApiKey,
  allowedRoleIds?: string[]
): Record<string, string[]> {
  const allowedSet = allowedRoleIds ? new Set(allowedRoleIds) : null;
  const result: Record<string, string[]> = {};

  if (key.ruleModels && Object.keys(key.ruleModels).length > 0) {
    for (const [rId, selectedIds] of Object.entries(key.ruleModels)) {
      if (allowedSet && !allowedSet.has(rId)) continue;
      const role = db.roles.find((r) => r.id === rId);
      if (!role) continue;
      const offered = getRoleModels(db, role);
      const valid = unique(selectedIds.filter((m) => offered.includes(m)));
      if (valid.length > 0) result[rId] = valid;
    }
    return result;
  }

  if (key.roleId && (!allowedSet || allowedSet.has(key.roleId))) {
    const role = db.roles.find((r) => r.id === key.roleId);
    if (role) {
      const offered = getRoleModels(db, role);
      const picked =
        key.mode === 'all' ? offered : unique(offered.filter((m) => key.models.includes(m)));
      if (picked.length > 0) result[key.roleId] = picked;
    }
  }
  return result;
}

export type UsersClipboardExtraCol =
  | 'handle'
  | 'concurrency'
  | 'rpm'
  | 'balance'
  | 'requests'
  | 'created'
  | 'lastLogin'
  | 'notes';

/**
 * Formats one or more Users table rows into clean tab-separated values (TSV)
 * suitable for copying to clipboard and pasting into spreadsheets or chat.
 * Includes separate Status and Last Activity columns and omits model names/counts.
 */
export function buildUsersClipboardTsv(
  db: AppDatabase,
  users: User[],
  opts: {
    lang: Lang;
    latinDigits?: boolean;
    extraCols?: UsersClipboardExtraCol[];
    now?: number;
    includeHeader?: boolean;
  }
): string {
  const {
    lang,
    latinDigits = true,
    extraCols = [],
    now = Date.now(),
    includeHeader = true,
  } = opts;
  const tr = (en: string, fa: string) => t(lang, en, fa);
  const loc = (v: Parameters<typeof pickText>[0]) => pickText(v, lang);
  const sanitizeTab = (val: string) => val.replace(/[\t\r\n]+/g, ' ').trim();

  const requestCounts = new Map<string, number>();
  if (extraCols.includes('requests')) {
    for (const r of db.usage) {
      requestCounts.set(r.user, (requestCounts.get(r.user) || 0) + 1);
    }
  }

  const headers: string[] = [
    tr('Name', 'نام'),
    tr('Email', 'ایمیل'),
    tr('Status', 'وضعیت'),
    tr('Last Activity', 'آخرین فعالیت'),
    tr('Group', 'گروه'),
    tr('User Role', 'نقش کاربری'),
    tr('AI Rules', 'قوانین AI'),
  ];

  if (extraCols.includes('handle')) headers.push(tr('Username', 'نام کاربری'));
  if (extraCols.includes('concurrency')) headers.push(tr('Concurrency', 'هم‌زمانی'));
  if (extraCols.includes('rpm')) headers.push('RPM');
  if (extraCols.includes('balance')) headers.push(tr('Balance', 'اعتبار'));
  if (extraCols.includes('requests')) headers.push(tr('Requests', 'درخواست'));
  if (extraCols.includes('created')) headers.push(tr('Joined', 'عضویت'));
  if (extraCols.includes('lastLogin')) headers.push(tr('Last Sign-In', 'آخرین ورود'));
  if (extraCols.includes('notes')) headers.push(tr('Notes', 'یادداشت'));
  headers.push(tr('Access', 'دسترسی'));

  const lines: string[] = [];
  if (includeHeader) {
    lines.push(headers.map(sanitizeTab).join('\t'));
  }

  for (const user of users) {
    const group = db.groups.find((g) => g.id === user.groupId);
    const activeRoles = getActiveRolesForUser(db, user.id, now);
    const rulesText =
      user.role === 'admin'
        ? tr('Workspace Admin', 'مدیر کل')
        : activeRoles.length > 0
        ? activeRoles.map((r) => loc(r.name)).join(' · ')
        : tr('None assigned', 'بدون قانون');

    const row: string[] = [
      loc(user.name),
      user.email,
      user.active && user.online ? tr('Online', 'آنلاین') : tr('Offline', 'آفلاین'),
      formatRelativeTime(user.lastActivity, lang, latinDigits, now),
      loc(group?.name) || '–',
      loc(ACCOUNT_ROLE_LABELS[user.role]),
      rulesText,
    ];

    if (extraCols.includes('handle')) row.push(`@${user.handle}`);
    if (extraCols.includes('concurrency'))
      row.push(String(user.concurrency || tr('Default', 'پیش‌فرض')));
    if (extraCols.includes('rpm')) row.push(String(user.rpm || tr('Default', 'پیش‌فرض')));
    if (extraCols.includes('balance')) row.push(formatUsd(user.balance, lang, latinDigits));
    if (extraCols.includes('requests')) row.push(String(requestCounts.get(user.id) || 0));
    if (extraCols.includes('created'))
      row.push(formatDate(user.created, lang, latinDigits, db.settings.timezone));
    if (extraCols.includes('lastLogin'))
      row.push(formatRelativeTime(user.lastLogin, lang, latinDigits, now));
    if (extraCols.includes('notes')) row.push(user.notes || '–');
    row.push(user.active ? tr('Active', 'فعال') : tr('Revoked', 'مسدود'));

    lines.push(row.map(sanitizeTab).join('\t'));
  }

  return lines.join('\n');
}

/* ============================================================
   UNIVERSAL TABLE PAGINATION (> 20 ENTRIES)
   ============================================================ */

export const DEFAULT_TABLE_PAGE_SIZE = 20;

export interface PaginationResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  hasPagination: boolean;
}

/**
 * Paginates any table array with safe page clamping.
 * `hasPagination` is true strictly when `items.length > pageSize` (default 20).
 */
export function paginateItems<T>(
  items: T[],
  requestedPage: number,
  pageSize = DEFAULT_TABLE_PAGE_SIZE
): PaginationResult<T> {
  const safePageSize = Math.max(1, Math.floor(pageSize) || DEFAULT_TABLE_PAGE_SIZE);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const page = Math.min(totalPages, Math.max(1, Math.floor(requestedPage) || 1));
  const startOffset = (page - 1) * safePageSize;
  const slice = items.slice(startOffset, startOffset + safePageSize);
  const startIndex = totalItems === 0 ? 0 : startOffset + 1;
  const endIndex = startOffset + slice.length;

  return {
    items: slice,
    page,
    pageSize: safePageSize,
    totalItems,
    totalPages,
    startIndex,
    endIndex,
    hasPagination: totalItems > safePageSize,
  };
}


