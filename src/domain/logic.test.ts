import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeedDatabase, DAY, MINUTE } from './seed.ts';
import {
  buildAuditCsv,
  buildTimeSeriesBuckets,
  computeFleetResourceSummary,
  computeHardwareUnitUtilization,
  computeLocalCapacityLoad,
  computeTotals,
  createNotificationItem,
  deriveRoleType,
  estimateLocalCapacityFromHardware,
  estimateTokensForUsd,
  evaluateRoleSchedule,
  formatRoleScheduleSummary,
  getAvailableModelsCatalog,
  getHardwareModelCapabilities,
  getKeyModels,
  getMemberCloudSpend,
  getMemberLocalTokens,
  getPeriodBounds,
  getRoleModels,
  getRoleStats,
  getUnreadNotificationCount,
  getUserAuditEvents,
  getVisibleNotifications,
  HARDWARE_PRESETS,
  isNotificationCategoryEnabled,
  isValidHttpUrl,
  matchModelPattern,
  matchUsersForRoleAssignment,
  movePriorityItem,
  reconcileLocalPriorityOrder,
  sanitizeCsvCell,
  validateRoleSchedule,
  validateTimeSlots,
} from './logic.ts';

test('matchModelPattern supports wildcards and case-insensitive exact match', () => {
  assert.equal(matchModelPattern('claude-*', 'claude-sonnet-4'), true);
  assert.equal(matchModelPattern('claude-*', 'claude-opus-4'), true);
  assert.equal(matchModelPattern('claude-*', 'gpt-4o (ASTRA)'), false);
  assert.equal(matchModelPattern('gpt-4o*', 'gpt-4o (ASTRA)'), true);
});

test('getRoleModels resolves explicit picks, wildcards, and all-models mode', () => {
  const db = createSeedDatabase(1_760_000_000_000);
  const cloudPro = db.roles.find((r) => r.id === 'role-cloud')!;
  const models = getRoleModels(db, cloudPro);
  assert.ok(models.includes('gpt-4o (ASTRA)'));
  assert.ok(models.includes('claude-sonnet-4'));
  assert.ok(models.includes('claude-opus-4'));
  assert.ok(models.includes('claude-haiku-3.5'));

  const localCompute = db.roles.find((r) => r.id === 'role-local')!;
  const localModels = getRoleModels(db, localCompute);
  assert.ok(localModels.includes('qwen2.5-32b'));
  assert.ok(localModels.includes('qwen2.5-7b'));
});

test('deriveRoleType distinguishes local, internet, and mixed hybrid roles', () => {
  const db = createSeedDatabase(1_760_000_000_000);
  assert.equal(deriveRoleType(db, ['qwen', 'lab']), 'local');
  assert.equal(deriveRoleType(db, ['openai', 'anthropic']), 'internet');
  assert.equal(deriveRoleType(db, ['openai', 'qwen']), 'mixed');
});

test('getKeyModels enforces intersection of role models and per-key subset', () => {
  const db = createSeedDatabase(1_760_000_000_000);
  const nimaKey = db.keys.find((k) => k.id === 'nima-cloud')!;
  assert.deepEqual(getKeyModels(db, nimaKey).sort(), ['claude-sonnet-4', 'gpt-4.1-mini']);

  // Removing a model from the role immediately revokes it from the key
  const role = db.roles.find((r) => r.id === 'role-cloud')!;
  role.models = role.models.filter((m) => m !== 'gpt-4.1-mini');
  assert.deepEqual(getKeyModels(db, nimaKey), ['claude-sonnet-4']);
});

test('matchUsersForRoleAssignment supports groups, specific users, and user-page parameters', () => {
  const db = createSeedDatabase(1_760_000_000_000);
  // Assign entire group
  const engUsers = matchUsersForRoleAssignment(db.users, { groupIds: ['grp-eng'] });
  assert.ok(engUsers.some((u) => u.id === 'sara'));
  assert.ok(engUsers.some((u) => u.id === 'parham'));

  // Assign by 2FA enabled + online parameter rule
  const secureOnline = matchUsersForRoleAssignment(db.users, {
    rules: [
      { field: 'mfa', value: 'true' },
      { field: 'online', value: 'true' },
    ],
  });
  assert.ok(secureOnline.every((u) => u.mfa && u.online && u.active));
  assert.ok(secureOnline.some((u) => u.id === 'sara'));
  assert.ok(!secureOnline.some((u) => u.id === 'nima')); // nima has mfa: false
});

test('Journey 4 diagnostic telemetry shows Nima at daily cap on Cloud Pro', () => {
  const now = 1_760_000_000_000;
  const db = createSeedDatabase(now);
  const spent = getMemberCloudSpend(db, 'nima', 'role-cloud', DAY, now);
  const role = db.roles.find((r) => r.id === 'role-cloud')!;
  assert.ok(spent >= role.daily!, `Expected Nima spend (${spent}) >= daily cap (${role.daily})`);

  const stats = getRoleStats(db, role, now);
  assert.ok(stats.onlineUsersCount >= 2);
  assert.ok(stats.assignedGroupsCount >= 2);
  assert.ok(stats.warnings.some((w) => w.tone === 'red'));
});

test('minute-level period bounds and bucketing populate 1m/5m/15m live usage charts', () => {
  const now = 1_760_000_000_000;
  const db = createSeedDatabase(now);
  const [start, end] = getPeriodBounds('5m', undefined, now);
  assert.equal(end - start, 5 * MINUTE);
  const filtered = db.usage.filter((r) => r.time >= start && r.time <= end);
  assert.ok(filtered.length > 0, 'Expected live usage records in the last 5 minutes');
  const buckets = buildTimeSeriesBuckets(filtered, start, end, 'minute');
  assert.ok(buckets.length >= 5);
  assert.ok(computeTotals(filtered).count === filtered.length);
});

test('estimateTokensForUsd returns sensible token estimate for cloud role', () => {
  const db = createSeedDatabase(1_760_000_000_000);
  const role = db.roles.find((r) => r.id === 'role-cloud')!;
  const tokens = estimateTokensForUsd(db, role, 5);
  assert.ok(tokens !== null && tokens > 100_000);
});

test('per-user audit export filters events accurately and neutralizes CSV formula injection', () => {
  const db = createSeedDatabase(1_760_000_000_000);
  const sara = db.users.find((u) => u.id === 'sara')!;
  const events = getUserAuditEvents(db, sara);
  assert.ok(events.length >= 2);
  const csv = buildAuditCsv(events, 'en');
  assert.ok(csv.includes('sara@onprem.example'));
  assert.equal(sanitizeCsvCell('=CMD()'), `"'=CMD()"`);
  assert.equal(isValidHttpUrl('https://api.openai.example/v1'), true);
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
});

test('local hardware calibration scales throughput and pool sensibly across GPU and CPU nodes', () => {
  const cpu = estimateLocalCapacityFromHardware(HARDWARE_PRESETS.find((p) => p.id === 'cpu-64')!.spec, 1);
  const rtx = estimateLocalCapacityFromHardware(HARDWARE_PRESETS.find((p) => p.id === 'workstation-24')!.spec, 1);
  const rack = estimateLocalCapacityFromHardware(HARDWARE_PRESETS.find((p) => p.id === 'cluster-320')!.spec, 3);
  assert.ok(cpu.tokensPerSec < rtx.tokensPerSec);
  assert.ok(rtx.tokensPerSec < rack.tokensPerSec);
  assert.ok(rtx.hourlyTokenPool > cpu.hourlyTokenPool);
  assert.ok(rack.maxConcurrentStreams > rtx.maxConcurrentStreams);
});

test('computeLocalCapacityLoad flags comfortable, busy, and oversubscribed peak server load', () => {
  const now = 1_760_000_000_000;
  const db = createSeedDatabase(now);
  // Lab Inference has 180,000 tokens/hr pool
  const ok = computeLocalCapacityLoad(db, ['lab'], 30_000, 3); // 90k / 180k = 50%
  assert.equal(ok.status, 'comfortable');
  assert.equal(ok.peakPercent, 50);

  const busy = computeLocalCapacityLoad(db, ['lab'], 40_000, 4); // 160k / 180k = 89%
  assert.equal(busy.status, 'busy');

  const over = computeLocalCapacityLoad(db, ['lab'], 60_000, 4); // 240k / 180k = 133%
  assert.equal(over.status, 'oversubscribed');
  assert.equal(over.peakPercent, 133);

  const localTokens = getMemberLocalTokens(db, 'sara', 'role-local', DAY, now);
  assert.ok(localTokens > 0);
});

test('local-only priority queue reconciles group/user changes and supports move up/down/top/index', () => {
  const reconciled = reconcileLocalPriorityOrder(['nima', 'sara', 'roya', 'build'], ['roya', 'sara', 'leila']);
  assert.deepEqual(reconciled, ['roya', 'sara', 'nima', 'build']);

  const movedUp = movePriorityItem(reconciled, 'nima', 'up');
  assert.deepEqual(movedUp, ['roya', 'nima', 'sara', 'build']);

  const movedTop = movePriorityItem(movedUp, 'build', 'top');
  assert.deepEqual(movedTop, ['build', 'roya', 'nima', 'sara']);

  const movedDown = movePriorityItem(movedTop, 'build', 'down');
  assert.deepEqual(movedDown, ['roya', 'build', 'nima', 'sara']);

  const dragged = movePriorityItem(movedDown, 'sara', 0);
  assert.deepEqual(dragged, ['sara', 'roya', 'build', 'nima']);
});

test('role schedule validation detects inverted dates, empty days, inverted times, and overlaps', () => {
  assert.equal(
    validateTimeSlots([
      { start: '12:00', end: '16:00' },
      { start: '18:00', end: '22:00' },
    ]).valid,
    true
  );
  assert.equal(
    validateTimeSlots([
      { start: '12:00', end: '17:00' },
      { start: '16:30', end: '20:00' },
    ]).reason,
    'overlap'
  );
  assert.equal(validateTimeSlots([{ start: '18:00', end: '14:00' }]).reason, 'invalid_range');

  assert.equal(
    validateRoleSchedule({
      startDate: '2026-12-10',
      endDate: '2026-11-10',
      repeatEnabled: false,
      daysOfWeek: [],
      timeSlots: [],
    }).reason,
    'invalid_dates'
  );
  assert.equal(
    validateRoleSchedule({
      startDate: '2026-11-10',
      endDate: '2026-12-10',
      repeatEnabled: true,
      daysOfWeek: [],
      timeSlots: [{ start: '12:00', end: '16:00' }],
    }).reason,
    'no_days'
  );
});

test('evaluateRoleSchedule accurately evaluates Nov 10 - Dec 10, 2026 Sat/Sun/Wed 12:00-16:00 & 18:00-22:00', () => {
  const schedule = {
    startDate: '2026-11-10',
    endDate: '2026-12-10',
    repeatEnabled: true,
    daysOfWeek: [6, 0, 3], // Sat, Sun, Wed
    timeSlots: [
      { start: '12:00', end: '16:00' },
      { start: '18:00', end: '22:00' },
    ],
  };

  // Before start date (Nov 9, 2026) -> scheduled, next window is Wed Nov 11 at 12:00
  const before = evaluateRoleSchedule(schedule, new Date(2026, 10, 9, 14, 0).getTime());
  assert.equal(before.state, 'scheduled');
  assert.equal(before.isCurrentlyActive, false);
  assert.equal(before.nextWindow?.dateStr, '2026-11-11');
  assert.equal(before.nextWindow?.start, '12:00');

  // Wednesday Nov 11, 2026 at 13:30 -> Active (inside 12:00-16:00)
  const wedAfternoon = evaluateRoleSchedule(schedule, new Date(2026, 10, 11, 13, 30).getTime());
  assert.equal(wedAfternoon.state, 'active');
  assert.equal(wedAfternoon.isCurrentlyActive, true);

  // Wednesday Nov 11, 2026 at 16:45 -> Outside window, next window is same day 18:00
  const wedBreak = evaluateRoleSchedule(schedule, new Date(2026, 10, 11, 16, 45).getTime());
  assert.equal(wedBreak.state, 'outside_window');
  assert.equal(wedBreak.nextWindow?.dateStr, '2026-11-11');
  assert.equal(wedBreak.nextWindow?.start, '18:00');

  // Saturday Nov 14, 2026 at 19:15 -> Active (inside 18:00-22:00)
  const satEvening = evaluateRoleSchedule(schedule, new Date(2026, 10, 14, 19, 15).getTime());
  assert.equal(satEvening.state, 'active');
  assert.equal(satEvening.isCurrentlyActive, true);

  // Monday Nov 16, 2026 at 14:00 -> Outside window (Mon not selected), next window is Wed Nov 18 12:00
  const monday = evaluateRoleSchedule(schedule, new Date(2026, 10, 16, 14, 0).getTime());
  assert.equal(monday.state, 'outside_window');
  assert.equal(monday.nextWindow?.dateStr, '2026-11-18');
  assert.equal(monday.nextWindow?.dayOfWeek, 3);

  // After end date (Dec 11, 2026) -> Ended
  const ended = evaluateRoleSchedule(schedule, new Date(2026, 11, 11, 13, 0).getTime());
  assert.equal(ended.state, 'ended');
  assert.equal(ended.isCurrentlyActive, false);

  // Plain-language readback
  const summaryEn = formatRoleScheduleSummary(schedule, 'en', true);
  assert.ok(summaryEn.includes('Sat, Sun, Wed'));
  assert.ok(summaryEn.includes('12:00–16:00'));
  assert.ok(summaryEn.includes('18:00–22:00'));
});

test('notifications scope cleanly by role audience, track unread counts, and respect preferences', () => {
  const db = createSeedDatabase(1_760_000_000_000);
  const admin = db.users.find((u) => u.id === 'admin')!;
  const sara = db.users.find((u) => u.id === 'sara')!;
  const nima = db.users.find((u) => u.id === 'nima')!;

  const adminList = getVisibleNotifications(db.notifications, admin);
  const saraList = getVisibleNotifications(db.notifications, sara);
  const nimaList = getVisibleNotifications(db.notifications, nima);

  // Admin sees admin-scoped health/quota alerts; regular users do not
  assert.ok(adminList.some((n) => n.id === 'notif-1'));
  assert.equal(saraList.some((n) => n.id === 'notif-1'), false);
  // Sara sees her targeted Local Compute priority alert; Nima does not
  assert.ok(saraList.some((n) => n.id === 'notif-5'));
  assert.equal(nimaList.some((n) => n.id === 'notif-5'), false);

  // Unread counts & category filters
  assert.equal(getUnreadNotificationCount(db.notifications, admin), 4);
  assert.equal(getUnreadNotificationCount(db.notifications, sara), 2);
  const healthOnly = getVisibleNotifications(db.notifications, admin, { category: 'health' });
  assert.equal(healthOnly.length, 1);

  // Creating a new notification & preference gating
  const created = createNotificationItem({
    category: 'health',
    severity: 'success',
    title: ['GPU Test Complete', 'تست GPU کامل شد'],
    body: ['480K tok/hr verified', 'ظرفیت ۴۸۰ هزار تایید شد'],
    now: 1_760_000_050_000,
  });
  assert.equal(created.read, false);
  assert.equal(isNotificationCategoryEnabled('health', { health: false }), false);
  assert.equal(isNotificationCategoryEnabled('quota', { health: false }), true);
});

test('getHardwareModelCapabilities classifies potential model classes accurately across hardware tiers', () => {
  const cpuCap = getHardwareModelCapabilities(HARDWARE_PRESETS.find((p) => p.id === 'cpu-64')!.spec);
  assert.ok(cpuCap.maxModelClass[0].includes('8B'));
  assert.equal(cpuCap.capabilities.some((c) => c.id === 'frontier-70b'), false);

  const labCap = getHardwareModelCapabilities(HARDWARE_PRESETS.find((p) => p.id === 'workstation-24')!.spec);
  assert.ok(labCap.maxModelClass[0].includes('14B'));
  assert.ok(labCap.capabilities.some((c) => c.id === 'coding-reasoning'));

  const a6000Cap = getHardwareModelCapabilities({
    gpuModel: 'NVIDIA RTX A6000 48GB',
    gpuCount: 1,
    vramGb: 48,
    cpuCores: 24,
    ramGb: 128,
  });
  assert.ok(a6000Cap.maxModelClass[0].includes('32B'));

  const rackCap = getHardwareModelCapabilities(HARDWARE_PRESETS.find((p) => p.id === 'cluster-320')!.spec);
  assert.ok(rackCap.maxModelClass[0].includes('70B+'));
  assert.ok(rackCap.capabilities.some((c) => c.id === 'frontier-70b'));
  assert.ok(rackCap.capabilities.some((c) => c.id === 'vision-multimodal'));
});

test('computeFleetResourceSummary aggregates multiple hardware units, live utilization, and offline standby units', () => {
  const now = 1_760_000_000_000;
  const db = createSeedDatabase(now);
  const fleet = computeFleetResourceSummary(db, now);

  // Seed has 3 local hardware units: Atlas (4x H100 online), Lab (1x 4090 online), Reserve (1x A6000 offline)
  assert.equal(fleet.totalUnits, 3);
  assert.equal(fleet.onlineUnits, 2);
  assert.equal(fleet.offlineUnits, 1);
  assert.equal(fleet.totalGpus, 6);
  assert.equal(fleet.onlineGpus, 5);
  assert.equal(fleet.totalVramGb, 392);
  assert.equal(fleet.onlineVramGb, 344);
  assert.ok(fleet.avgComputePct >= 14 && fleet.avgComputePct <= 96);
  assert.ok(fleet.usedVramGb > 0 && fleet.usedVramGb <= fleet.onlineVramGb);

  const reserve = fleet.units.find((u) => u.source.id === 'reserve')!;
  assert.equal(reserve.isOperational, false);
  assert.equal(reserve.status, 'offline');
  assert.equal(reserve.gpuUtilizationPct, 0);
  // Offline hardware still clearly reports what models it CAN run once brought online
  assert.ok(reserve.capabilities.maxModelClass[0].includes('32B'));

  const atlas = computeHardwareUnitUtilization(db, db.sources.find((s) => s.id === 'qwen')!, now);
  assert.equal(atlas.isOperational, true);
  assert.ok(atlas.vramUsedGb > 0);
  assert.ok(atlas.capabilities.capabilities.length >= 4);
});

test('getAvailableModelsCatalog separates currently available local/cloud models from unreachable sources', () => {
  const db = createSeedDatabase(1_760_000_000_000);
  const catalog = getAvailableModelsCatalog(db);

  // Available local models come from Atlas (3) + Lab (2) = 5; Reserve (1) is offline/unreachable
  assert.equal(catalog.counts.localAvailable, 5);
  assert.ok(catalog.availableLocal.every((m) => m.available && m.sourceType === 'local'));
  assert.ok(catalog.availableLocal.some((m) => m.modelId === 'qwen2.5-32b' && m.gpuSummary?.includes('H100')));

  // Available cloud models come from OpenAI + Anthropic + Google AI
  assert.ok(catalog.counts.cloudAvailable >= 7);
  assert.ok(catalog.availableCloud.every((m) => m.available && m.sourceType === 'internet'));

  // Reserve Pool's mistral-small-24b is flagged as unavailable/unreachable
  assert.equal(catalog.counts.unavailable, 1);
  assert.equal(catalog.unavailable[0].modelId, 'mistral-small-24b');
  assert.equal(catalog.unavailable[0].unavailableReason, 'unreachable');
  assert.equal(
    catalog.counts.totalAvailable,
    catalog.counts.localAvailable + catalog.counts.cloudAvailable
  );
});


