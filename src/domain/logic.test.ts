import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeedDatabase, DAY, MINUTE } from './seed.ts';
import {
  buildAuditCsv,
  buildInitialRuleModelSelection,
  buildTimeSeriesBuckets,
  buildUsersClipboardTsv,
  computeLocalCapacityLoad,
  computeRuleBudgetSummary,
  computeTotals,
  deriveRoleType,
  estimateLocalCapacity,
  estimateTokensForUsd,
  evaluateRoleSchedule,
  formatRoleScheduleSummary,
  getDashboardInsights,
  getKeyModels,
  getKeyRuleIds,
  getMemberCloudSpend,
  getMemberLocalTokens,
  getPeriodBounds,
  getRoleModels,
  getRoleStats,
  getUniqueAvailableModelsCatalog,
  getUserAuditEvents,
  getUserModelAccessRows,
  getUserTotalAllocatedBudget,
  groupMembersByPriorityTier,
  isValidHttpUrl,
  matchModelPattern,
  matchUsersForRoleAssignment,
  movePriorityItem,
  moveRolePriority,
  paginateItems,
  reconcileLocalPriorityOrder,
  reconcileMemberPriorityTiers,
  sanitizeCsvCell,
  setMemberPriorityTier,
  sortRolesByPriority,
  sortUserRolesByPriority,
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

test('getKeyModels supports both single-rule intersection and multi-rule API keys (v1.3)', () => {
  const db = createSeedDatabase(1_760_000_000_000);
  const nimaKey = db.keys.find((k) => k.id === 'nima-cloud')!;
  assert.deepEqual(getKeyModels(db, nimaKey).sort(), ['claude-sonnet-4', 'gpt-4.1-mini']);

  // Multi-rule key (Sara's Cursor · Multi-Rule spans role-hybrid and role-cloud-2)
  const multiKey = db.keys.find((k) => k.id === 'sara-hybrid')!;
  assert.deepEqual(getKeyRuleIds(multiKey).sort(), ['role-cloud-2', 'role-hybrid']);
  const multiModels = getKeyModels(db, multiKey);
  assert.ok(multiModels.includes('gpt-4o (ASTRA)'));
  assert.ok(multiModels.includes('qwen2.5-32b'));
  assert.ok(multiModels.includes('gemini-2.5-pro'));

  // Removing a model from a rule revokes it from the key immediately
  const role = db.roles.find((r) => r.id === 'role-cloud')!;
  role.models = role.models.filter((m) => m !== 'gpt-4.1-mini');
  assert.deepEqual(getKeyModels(db, nimaKey), ['claude-sonnet-4']);
});

test('matchUsersForRoleAssignment supports groups, specific users, User Role, and online state', () => {
  const db = createSeedDatabase(1_760_000_000_000);
  const engUsers = matchUsersForRoleAssignment(db.users, { groupIds: ['grp-eng'] });
  assert.ok(engUsers.some((u) => u.id === 'sara'));
  assert.ok(engUsers.some((u) => u.id === 'parham'));

  const onlineManagers = matchUsersForRoleAssignment(db.users, {
    rules: [
      { field: 'role', value: 'manager' },
      { field: 'online', value: 'true' },
    ],
  });
  assert.ok(onlineManagers.every((u) => u.role === 'manager' && u.online && u.active));
  assert.ok(onlineManagers.some((u) => u.id === 'parham'));
  assert.ok(!onlineManagers.some((u) => u.id === 'sara'));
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

test('local capacity estimation scales throughput and pool cleanly across engines and concurrency', () => {
  const ollama = estimateLocalCapacity('Ollama', 2, 4);
  const vllm = estimateLocalCapacity('vLLM', 2, 12);
  assert.ok(ollama.tokensPerSec > 0);
  assert.ok(vllm.tokensPerSec > ollama.tokensPerSec);
  assert.ok(vllm.hourlyTokenPool > ollama.hourlyTokenPool);
  assert.equal(vllm.maxConcurrentStreams, 12);
});

test('computeLocalCapacityLoad flags comfortable, busy, and oversubscribed peak server load', () => {
  const now = 1_760_000_000_000;
  const db = createSeedDatabase(now);
  const ok = computeLocalCapacityLoad(db, ['lab'], 30_000, 3);
  assert.equal(ok.status, 'comfortable');
  assert.equal(ok.peakPercent, 50);

  const busy = computeLocalCapacityLoad(db, ['lab'], 40_000, 4);
  assert.equal(busy.status, 'busy');

  const over = computeLocalCapacityLoad(db, ['lab'], 60_000, 4);
  assert.equal(over.status, 'oversubscribed');
  assert.equal(over.peakPercent, 133);

  const localTokens = getMemberLocalTokens(db, 'sara', 'role-local', DAY, now);
  assert.ok(localTokens > 0);
});

test('tiered member priority supports ties (equal priority rank 1) and clean rank updates (v1.3)', () => {
  const init = reconcileMemberPriorityTiers(['parham', 'ali', 'hassan'], {
    parham: 1,
    ali: 1,
    hassan: 2,
  });
  assert.equal(init.parham, 1);
  assert.equal(init.ali, 1);
  assert.equal(init.hassan, 2);

  const groups = groupMembersByPriorityTier(init, ['parham', 'ali', 'hassan']);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0], { rank: 1, userIds: ['parham', 'ali'] });
  assert.deepEqual(groups[1], { rank: 2, userIds: ['hassan'] });

  // Promote Hassan to Rank 1 as well -> all 3 share Tier 1
  const promoted = setMemberPriorityTier(init, 'hassan', 1);
  assert.equal(promoted.hassan, 1);
  assert.equal(promoted.parham, 1);

  // Legacy flat order helper still works
  const reconciled = reconcileLocalPriorityOrder(['nima', 'sara', 'roya'], ['roya', 'sara']);
  assert.deepEqual(movePriorityItem(reconciled, 'nima', 'top'), ['nima', 'roya', 'sara']);
});

test('rule-to-rule priority ordering works for admins and per-user My Rules (v1.3)', () => {
  const db = createSeedDatabase(1_760_000_000_000);
  const sorted = sortRolesByPriority(db.roles);
  assert.equal(sorted[0].id, 'role-cloud');
  assert.equal(sorted[1].id, 'role-cloud-2');

  const moved = moveRolePriority(db.roles, 'role-cloud-2', 'up');
  const after = sortRolesByPriority(moved);
  assert.equal(after[0].id, 'role-cloud-2');
  assert.equal(after[1].id, 'role-cloud');

  const userSorted = sortUserRolesByPriority(db.roles, ['role-local', 'role-cloud-2']);
  assert.equal(userSorted[0].id, 'role-local');
  assert.equal(userSorted[1].id, 'role-cloud-2');
});

test('unlimited multi-condition schedule (Cloud Rule 2 example: Sat+Mon windows, Fri all-day, Sat 08:00-09:00) evaluates accurately (v1.3)', () => {
  const schedule = {
    unlimited: true,
    startDate: '2026-01-01',
    endDate: '2026-01-01',
    repeatEnabled: true,
    daysOfWeek: [],
    timeSlots: [],
    conditions: [
      {
        id: 'c1',
        daysOfWeek: [6, 1], // Sat & Mon
        allDay: false,
        timeSlots: [
          { start: '12:30', end: '16:30' },
          { start: '17:40', end: '19:30' },
        ],
      },
      {
        id: 'c2',
        daysOfWeek: [5], // Friday all day
        allDay: true,
        timeSlots: [],
      },
      {
        id: 'c3',
        daysOfWeek: [6], // Sat 08:00-09:00
        allDay: false,
        timeSlots: [{ start: '08:00', end: '09:00' }],
      },
    ],
  };

  assert.equal(validateRoleSchedule(schedule).valid, true);

  // Saturday Nov 14, 2026 at 08:30 -> Active via Condition 3
  assert.equal(evaluateRoleSchedule(schedule, new Date(2026, 10, 14, 8, 30).getTime()).isCurrentlyActive, true);
  // Saturday Nov 14, 2026 at 10:00 -> Outside window, next is 12:30
  const satGap = evaluateRoleSchedule(schedule, new Date(2026, 10, 14, 10, 0).getTime());
  assert.equal(satGap.isCurrentlyActive, false);
  assert.equal(satGap.nextWindow?.start, '12:30');
  // Saturday Nov 14, 2026 at 18:15 -> Active via Condition 1 slot 2
  assert.equal(evaluateRoleSchedule(schedule, new Date(2026, 10, 14, 18, 15).getTime()).isCurrentlyActive, true);
  // Monday Nov 16, 2026 at 08:30 -> Inactive (08:00-09:00 is Saturday only!)
  assert.equal(evaluateRoleSchedule(schedule, new Date(2026, 10, 16, 8, 30).getTime()).isCurrentlyActive, false);
  // Monday Nov 16, 2026 at 13:00 -> Active via Condition 1
  assert.equal(evaluateRoleSchedule(schedule, new Date(2026, 10, 16, 13, 0).getTime()).isCurrentlyActive, true);
  // Friday Nov 20, 2026 at 03:15 -> Active all day via Condition 2
  assert.equal(evaluateRoleSchedule(schedule, new Date(2026, 10, 20, 3, 15).getTime()).isCurrentlyActive, true);
  // Even far in year 2035 -> never ends because unlimited: true
  assert.equal(evaluateRoleSchedule(schedule, new Date(2035, 5, 1, 14, 0).getTime()).state !== 'ended', true);

  const summary = formatRoleScheduleSummary(schedule, 'en', true);
  assert.ok(summary.includes('Unlimited'));
  assert.ok(summary.includes('Fri (All day)'));
  assert.ok(summary.includes('08:00–09:00'));

  assert.equal(
    validateTimeSlots([
      { start: '12:00', end: '17:00' },
      { start: '16:30', end: '20:00' },
    ]).reason,
    'overlap'
  );
});

test('getUniqueAvailableModelsCatalog deduplicates models across multiple cloud accounts (v1.3)', () => {
  const db = createSeedDatabase(1_760_000_000_000);
  const catalog = getUniqueAvailableModelsCatalog(db);

  // Seed has 2 Google AI accounts serving gemini-2.5-pro & 2 OpenAI accounts serving gpt-4o (ASTRA)
  const geminiProMatches = catalog.cloud.filter((m) => m.modelId === 'gemini-2.5-pro');
  assert.equal(geminiProMatches.length, 1);
  assert.equal(geminiProMatches[0].accountCount, 2);
  assert.ok(geminiProMatches[0].authMethods.includes('oauth'));
  assert.ok(geminiProMatches[0].authMethods.includes('api_key'));

  const gpt4oMatches = catalog.cloud.filter((m) => m.modelId === 'gpt-4o (ASTRA)');
  assert.equal(gpt4oMatches.length, 1);
  assert.equal(gpt4oMatches[0].accountCount, 2);

  // Local models: Atlas (3) + Lab (2) = 5 unique; Reserve (1) offline
  assert.equal(catalog.counts.localAvailable, 5);
  assert.equal(catalog.counts.unavailable, 1);
});

test('per-model budget rollup, user My Models rows, and Admin Dashboard insights compute cleanly (v1.3)', () => {
  const now = 1_760_000_000_000;
  const db = createSeedDatabase(now);

  const budget = computeRuleBudgetSummary(
    {
      'gemini-2.5-pro': { dailyUsd: 4, monthlyUsd: 40 },
      'gemini-2.5-flash': { dailyUsd: 1.5, monthlyUsd: 15 },
    },
    ['gemini-2.5-pro', 'gemini-2.5-flash']
  );
  assert.equal(budget.totalDailyUsd, 5.5);
  assert.equal(budget.totalMonthlyUsd, 55);
  assert.equal(budget.configuredModelsCount, 2);

  const saraModels = getUserModelAccessRows(db, 'sara', now);
  assert.ok(saraModels.length >= 6);
  assert.ok(saraModels.some((r) => r.roleId === 'role-cloud' && r.roleBudgetUnit === 'usd'));
  assert.ok(saraModels.some((r) => r.roleId === 'role-local' && r.roleBudgetUnit === 'tokens'));

  const saraTotalBudget = getUserTotalAllocatedBudget(db, 'sara', now);
  assert.ok(saraTotalBudget.totalDailyUsd >= 20);
  assert.ok(saraTotalBudget.totalDailyLocalTokens > 0);

  const insights = getDashboardInsights(db, now);
  assert.ok(insights.onlineUsers.length >= 5);
  assert.ok(insights.topConsumerLastHour !== null);
  assert.ok(insights.topConsumerLastHour!.tokens > 0);
  assert.ok(insights.tokensLastHour > 0);
  assert.ok(insights.costToday > 0);
  assert.ok(insights.topModels24h.length > 0);
});

test('buildInitialRuleModelSelection normalizes both multi-rule and legacy single-rule API keys', () => {
  const now = 1_760_000_000_000;
  const db = createSeedDatabase(now);

  // Multi-rule key
  const multiKey = db.keys.find((k) => k.id === 'sara-hybrid')!;
  const multiSelection = buildInitialRuleModelSelection(db, multiKey);
  assert.deepEqual(Object.keys(multiSelection).sort(), ['role-cloud-2', 'role-hybrid']);
  assert.ok(multiSelection['role-cloud-2'].includes('gemini-2.5-pro'));

  // Legacy single-rule key (mode: 'all')
  const localKey = db.keys.find((k) => k.id === 'sara-local')!;
  const localSelection = buildInitialRuleModelSelection(db, localKey);
  assert.deepEqual(Object.keys(localSelection), ['role-local']);
  assert.ok(localSelection['role-local'].includes('qwen2.5-32b'));

  // Legacy single-rule key (mode: 'pick')
  const nimaKey = db.keys.find((k) => k.id === 'nima-cloud')!;
  const nimaSelection = buildInitialRuleModelSelection(db, nimaKey);
  assert.deepEqual(nimaSelection['role-cloud'].sort(), ['claude-sonnet-4', 'gpt-4.1-mini']);
});

test('buildUsersClipboardTsv exports separate Status and Last Activity columns without model counts', () => {
  const now = 1_760_000_000_000;
  const db = createSeedDatabase(now);
  const sara = db.users.find((u) => u.id === 'sara')!;

  const tsv = buildUsersClipboardTsv(db, [sara], {
    lang: 'en',
    latinDigits: true,
    extraCols: ['handle'],
    now,
  });
  const lines = tsv.split('\n');
  assert.equal(lines.length, 2);

  const headers = lines[0].split('\t');
  assert.deepEqual(headers, [
    'Name',
    'Email',
    'Status',
    'Last Activity',
    'Group',
    'User Role',
    'AI Rules',
    'Username',
    'Access',
  ]);

  const row = lines[1].split('\t');
  assert.equal(row[0], 'Sara Ahmadi');
  assert.equal(row[1], 'sara@onprem.example');
  assert.equal(row[2], 'Online');
  assert.ok(row[3].length > 0);
  assert.equal(row[5], 'Member');
  assert.ok(!row[6].includes('models'), 'AI Rules clipboard cell should not contain model counts');
  assert.equal(row[7], '@sara');
  assert.equal(row[8], 'Active');
});

test('paginateItems activates strictly above 20 entries and clamps page bounds safely', () => {
  const twenty = Array.from({ length: 20 }, (_, i) => i + 1);
  const res20 = paginateItems(twenty, 1);
  assert.equal(res20.hasPagination, false);
  assert.equal(res20.totalPages, 1);
  assert.equal(res20.items.length, 20);
  assert.equal(res20.startIndex, 1);
  assert.equal(res20.endIndex, 20);

  const fortyThree = Array.from({ length: 43 }, (_, i) => i + 1);
  const page1 = paginateItems(fortyThree, 1);
  assert.equal(page1.hasPagination, true);
  assert.equal(page1.totalPages, 3);
  assert.equal(page1.items[0], 1);
  assert.equal(page1.items[19], 20);
  assert.equal(page1.startIndex, 1);
  assert.equal(page1.endIndex, 20);

  const page3 = paginateItems(fortyThree, 99);
  assert.equal(page3.page, 3);
  assert.deepEqual(page3.items, [41, 42, 43]);
  assert.equal(page3.startIndex, 41);
  assert.equal(page3.endIndex, 43);

  const empty = paginateItems([], 2);
  assert.equal(empty.hasPagination, false);
  assert.equal(empty.page, 1);
  assert.equal(empty.startIndex, 0);
  assert.equal(empty.endIndex, 0);
});

