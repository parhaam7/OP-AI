import type {
  AccessRole,
  ApiKey,
  AppDatabase,
  AuditEvent,
  ModelPricing,
  ModelSource,
  NotificationItem,
  RoleMembership,
  UsageRecord,
  User,
  UserGroup,
} from './types.ts';

export const DEMO_PASSWORD = 'Demo2026!';
export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

export const PROVIDER_CATALOG: Record<
  string,
  { protocol: 'openai' | 'anthropic'; url: string; models: Array<[string, number, number, number]> }
> = {
  OpenAI: {
    protocol: 'openai',
    url: 'https://api.openai.example/v1',
    models: [
      ['gpt-4o (ASTRA)', 2.5, 10, 1.25],
      ['gpt-4.1', 2, 8, 0.5],
      ['gpt-4.1-mini', 0.4, 1.6, 0.1],
    ],
  },
  Anthropic: {
    protocol: 'anthropic',
    url: 'https://api.anthropic.example',
    models: [
      ['claude-opus-4', 15, 75, 1.5],
      ['claude-sonnet-4', 3, 15, 0.3],
      ['claude-haiku-3.5', 0.8, 4, 0.08],
    ],
  },
  Google: {
    protocol: 'openai',
    url: 'https://generativelanguage.example/v1',
    models: [
      ['gemini-2.5-pro', 1.25, 10, 0.31],
      ['gemini-2.5-flash', 0.3, 2.5, 0.03],
    ],
  },
};

const makeModel = (id: string, input: number, output: number, cache: number): ModelPricing => ({
  id,
  input,
  output,
  cache,
  cacheWrite: null,
});

export function createSeedDatabase(now = Date.now()): AppDatabase {
  let state = 84129;
  const rng = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };

  const groups: UserGroup[] = [
    {
      id: 'grp-ops',
      name: ['Platform Operations', 'عملیات پلتفرم'],
      description: ['Infrastructure & gateway administrators', 'مدیران زیرساخت و درگاه'],
      created: now - 120 * DAY,
    },
    {
      id: 'grp-eng',
      name: ['Product Engineering', 'مهندسی محصول'],
      description: ['Core backend and frontend developers', 'توسعه‌دهندگان بک‌اند و فرانت‌اند'],
      created: now - 110 * DAY,
    },
    {
      id: 'grp-data',
      name: ['Data Platform', 'پلتفرم داده'],
      description: ['Analytics, ETL, and ML engineers', 'مهندسان داده و یادگیری ماشین'],
      created: now - 105 * DAY,
    },
    {
      id: 'grp-design',
      name: ['Design Systems', 'سیستم طراحی'],
      description: ['Product designers and UX engineers', 'طراحان محصول و تجربه کاربری'],
      created: now - 95 * DAY,
    },
    {
      id: 'grp-research',
      name: ['AI Research', 'پژوهش هوش مصنوعی'],
      description: ['Model evaluation and prompt research', 'ارزیابی مدل و پژوهش'],
      created: now - 90 * DAY,
    },
    {
      id: 'grp-ci',
      name: ['CI / CD Automation', 'اتوماسیون CI/CD'],
      description: ['Automated build and testing bots', 'حساب‌های خودکار ساخت و آزمون'],
      created: now - 85 * DAY,
    },
  ];

  const users: User[] = [
    {
      id: 'admin',
      email: 'admin@onprem.example',
      handle: 'ava.karimi',
      name: ['Ava Karimi', 'آوا کریمی'],
      role: 'admin',
      groupId: 'grp-ops',
      active: true,
      online: true,
      lastActivity: now - 18_000,
      lastLogin: now - 35 * MINUTE,
      password: DEMO_PASSWORD,
      concurrency: 0,
      rpm: 0,
      balance: 0,
      ledger: [],
      attributes: { office: 'HQ · Floor 4' },
      notes: 'Primary gateway administrator',
      mfa: true,
      passkey: true,
      identity: true,
      created: now - 96 * DAY,
    },
    {
      id: 'parham',
      email: 'parham@onprem.example',
      handle: 'parham.r',
      name: ['Parham Rostami', 'پرهام رستمی'],
      role: 'manager',
      groupId: 'grp-eng',
      active: true,
      online: true,
      lastActivity: now - 2 * MINUTE,
      lastLogin: now - 2 * HOUR,
      password: DEMO_PASSWORD,
      concurrency: 6,
      rpm: 0,
      balance: 25,
      ledger: [{ time: now - 14 * DAY, amount: 25, note: 'Initial pilot credit' }],
      attributes: { office: 'HQ · Floor 3' },
      notes: 'Engineering lead',
      mfa: true,
      passkey: false,
      identity: true,
      created: now - 90 * DAY,
    },
    {
      id: 'sara',
      email: 'sara@onprem.example',
      handle: 'sara',
      name: ['Sara Ahmadi', 'سارا احمدی'],
      role: 'user',
      groupId: 'grp-eng',
      active: true,
      online: true,
      lastActivity: now - 24_000,
      lastLogin: now - 52 * MINUTE,
      password: DEMO_PASSWORD,
      concurrency: 4,
      rpm: 0,
      balance: 0,
      ledger: [],
      attributes: { office: 'HQ · Floor 3' },
      notes: 'Senior backend developer',
      mfa: true,
      passkey: false,
      identity: false,
      created: now - 87 * DAY,
    },
    {
      id: 'nima',
      email: 'nima@onprem.example',
      handle: 'nima',
      name: ['Nima Rezaei', 'نیما رضایی'],
      role: 'user',
      groupId: 'grp-data',
      active: true,
      online: true,
      lastActivity: now - 90_000,
      lastLogin: now - 3 * HOUR,
      password: DEMO_PASSWORD,
      concurrency: 4,
      rpm: 0,
      balance: 0,
      ledger: [],
      attributes: { office: 'HQ · Floor 2' },
      notes: 'Hit Cloud Pro daily limit today',
      mfa: false,
      passkey: false,
      identity: false,
      created: now - 78 * DAY,
    },
    {
      id: 'roya',
      email: 'roya@onprem.example',
      handle: 'roya',
      name: ['Roya Nouri', 'رویا نوری'],
      role: 'user',
      groupId: 'grp-design',
      active: true,
      online: true,
      lastActivity: now - 4 * MINUTE,
      lastLogin: now - 5 * HOUR,
      password: DEMO_PASSWORD,
      concurrency: 4,
      rpm: 0,
      balance: 0,
      ledger: [],
      attributes: { office: 'Remote' },
      notes: '',
      mfa: true,
      passkey: false,
      identity: false,
      created: now - 69 * DAY,
    },
    {
      id: 'navid',
      email: 'navid@onprem.example',
      handle: 'navid',
      name: ['Navid Rahimi', 'نوید رحیمی'],
      role: 'user',
      groupId: 'grp-research',
      active: true,
      online: false,
      lastActivity: now - 6 * HOUR,
      lastLogin: now - 1 * DAY,
      password: DEMO_PASSWORD,
      concurrency: 4,
      rpm: 0,
      balance: 0,
      ledger: [],
      attributes: { office: 'Lab B' },
      notes: '',
      mfa: false,
      passkey: false,
      identity: false,
      created: now - 60 * DAY,
    },
    {
      id: 'build',
      email: 'build.service@onprem.example',
      handle: 'build.service',
      name: ['Build Service', 'سرویس ساخت'],
      role: 'user',
      groupId: 'grp-ci',
      active: true,
      online: true,
      lastActivity: now - 35_000,
      lastLogin: now - 2 * DAY,
      password: DEMO_PASSWORD,
      concurrency: 8,
      rpm: 0,
      balance: 0,
      ledger: [],
      attributes: { office: 'Cluster' },
      notes: 'CI pipeline service account',
      mfa: false,
      passkey: false,
      identity: false,
      created: now - 51 * DAY,
    },
    {
      id: 'leila',
      email: 'leila@onprem.example',
      handle: 'leila',
      name: ['Leila Moradi', 'لیلا مرادی'],
      role: 'user',
      groupId: 'grp-research',
      active: false,
      online: false,
      lastActivity: now - 5 * DAY,
      lastLogin: now - 6 * DAY,
      password: DEMO_PASSWORD,
      concurrency: 4,
      rpm: 0,
      balance: 0,
      ledger: [],
      attributes: { office: 'Lab B' },
      notes: 'Temporarily paused — offboarding pending',
      mfa: false,
      passkey: false,
      identity: false,
      created: now - 42 * DAY,
    },
  ];

  const sources: ModelSource[] = [
    {
      id: 'qwen',
      name: ['Atlas GPU Cluster', 'کلاستر GPU اطلس'],
      type: 'local',
      protocol: 'openai',
      provider: 'vLLM',
      url: 'http://atlas.onprem.example:8000/v1',
      active: true,
      healthy: true,
      concurrency: 12,
      priority: 1,
      privacy: 'private',
      models: [
        makeModel('qwen2.5-32b', 0, 0, 0),
        makeModel('deepseek-r1-14b', 0, 0, 0),
        makeModel('llama-3.3-70b', 0, 0, 0),
      ],
      created: now - 55 * DAY,
      notes: '4x H100 internal inference rack',
      proxy: '',
      credential: false,
      hardwareSpec: {
        presetId: 'cluster-320',
        gpuModel: 'NVIDIA H100 80GB',
        gpuCount: 4,
        vramGb: 320,
        cpuCores: 64,
        ramGb: 512,
      },
      capacityBenchmark: {
        tokensPerSec: 185,
        maxConcurrentStreams: 12,
        hourlyTokenPool: 480_000,
        dailyTokenPool: 6_400_000,
        lastTestedAt: now - 2 * HOUR,
      },
    },
    {
      id: 'lab',
      name: ['Lab Inference', 'استنتاج آزمایشگاه'],
      type: 'local',
      protocol: 'openai',
      provider: 'Ollama',
      url: 'http://lab.onprem.example:11434/v1',
      active: true,
      healthy: true,
      concurrency: 4,
      priority: 2,
      privacy: 'private',
      models: [makeModel('qwen2.5-7b', 0, 0, 0), makeModel('llama-3.2-3b', 0, 0, 0)],
      created: now - 47 * DAY,
      notes: 'Workstation GPU node for fast lightweight Qwen/Llama',
      proxy: '',
      credential: false,
      hardwareSpec: {
        presetId: 'workstation-24',
        gpuModel: 'NVIDIA RTX 4090 24GB',
        gpuCount: 1,
        vramGb: 24,
        cpuCores: 16,
        ramGb: 64,
      },
      capacityBenchmark: {
        tokensPerSec: 68,
        maxConcurrentStreams: 4,
        hourlyTokenPool: 180_000,
        dailyTokenPool: 2_400_000,
        lastTestedAt: now - 5 * HOUR,
      },
    },
    {
      id: 'openai',
      name: 'OpenAI',
      type: 'internet',
      protocol: 'openai',
      provider: 'OpenAI',
      url: 'https://api.openai.example/v1',
      active: true,
      healthy: true,
      concurrency: 20,
      priority: 1,
      privacy: 'shared',
      models: [
        makeModel('gpt-4o (ASTRA)', 2.5, 10, 1.25),
        makeModel('gpt-4.1', 2, 8, 0.5),
        makeModel('gpt-4.1-mini', 0.4, 1.6, 0.1),
      ],
      created: now - 39 * DAY,
      notes: 'Enterprise OpenAI organization key',
      proxy: '',
      credential: true,
    },
    {
      id: 'anthropic',
      name: 'Anthropic',
      type: 'internet',
      protocol: 'anthropic',
      provider: 'Anthropic',
      url: 'https://api.anthropic.example',
      active: true,
      healthy: true,
      concurrency: 12,
      priority: 1,
      privacy: 'shared',
      models: [
        makeModel('claude-opus-4', 15, 75, 1.5),
        makeModel('claude-sonnet-4', 3, 15, 0.3),
        makeModel('claude-haiku-3.5', 0.8, 4, 0.08),
      ],
      created: now - 31 * DAY,
      notes: 'Full Claude model suite',
      proxy: '',
      credential: true,
    },
    {
      id: 'google',
      name: 'Google AI',
      type: 'internet',
      protocol: 'openai',
      provider: 'Google',
      url: 'https://generativelanguage.example/v1',
      active: true,
      healthy: true,
      concurrency: 15,
      priority: 2,
      privacy: 'shared',
      models: [makeModel('gemini-2.5-flash', 0.3, 2.5, 0.03)],
      created: now - 24 * DAY,
      notes: 'Fast multimodal cloud fallback',
      proxy: '',
      credential: true,
    },
    {
      id: 'reserve',
      name: ['Reserve Pool', 'ظرفیت پشتیبان'],
      type: 'local',
      protocol: 'anthropic',
      provider: 'Custom',
      url: 'http://reserve.unreachable.onprem.example',
      active: false,
      healthy: false,
      concurrency: 4,
      priority: 3,
      privacy: 'private',
      models: [{ id: 'mistral-small-24b', input: 0, output: 0, cache: null, cacheWrite: null }],
      created: now - 23 * DAY,
      notes: 'Standby node — maintenance mode',
      proxy: '',
      credential: false,
      hardwareSpec: {
        presetId: 'dual-48',
        gpuModel: 'NVIDIA RTX A6000 48GB',
        gpuCount: 1,
        vramGb: 48,
        cpuCores: 24,
        ramGb: 128,
      },
      capacityBenchmark: {
        tokensPerSec: 84,
        maxConcurrentStreams: 6,
        hourlyTokenPool: 240_000,
        dailyTokenPool: 3_200_000,
        lastTestedAt: now - 3 * DAY,
      },
    },
  ];

  const isoDateOffset = (daysDelta: number) => {
    const d = new Date(now + daysDelta * DAY);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const roles: AccessRole[] = [
    {
      id: 'role-cloud',
      name: ['Cloud Pro', 'دسترسی ابری حرفه‌ای'],
      type: 'internet',
      sources: ['openai', 'anthropic'],
      mode: 'pick',
      models: ['gpt-4o (ASTRA)', 'gpt-4.1', 'gpt-4.1-mini'],
      patterns: ['claude-*'],
      five: null,
      daily: 5,
      weekly: 20,
      monthly: 50,
      localDailyRequests: null,
      localWeeklyRequests: null,
      schedule: {
        startDate: isoDateOffset(-14),
        endDate: isoDateOffset(45),
        repeatEnabled: false,
        daysOfWeek: [6, 0, 1, 2, 3, 4, 5],
        timeSlots: [{ start: '08:00', end: '20:00' }],
      },
      rpm: 20,
      validity: 30,
      active: true,
      notes: 'GPT-4o (ASTRA) + full Claude suite with per-member USD spend guard',
      assignedGroupIds: ['grp-eng', 'grp-data'],
    },
    {
      id: 'role-local',
      name: ['Local Compute', 'پردازش محلی GPU'],
      type: 'local',
      sources: ['qwen', 'lab'],
      mode: 'all',
      models: [],
      patterns: [],
      five: null,
      daily: null,
      weekly: null,
      monthly: null,
      localDailyRequests: 600,
      localWeeklyRequests: 3500,
      localLimits: {
        tier: 'power',
        tokensPerHour: 90_000,
        tokensPerDay: 1_200_000,
        maxRequestsPerDay: 600,
        maxConcurrentPerUser: 4,
      },
      localPriorityOrder: ['sara', 'build', 'nima', 'roya'],
      schedule: {
        startDate: '2026-11-10',
        endDate: '2026-12-10',
        repeatEnabled: true,
        daysOfWeek: [6, 0, 3], // Saturday, Sunday, Wednesday
        timeSlots: [
          { start: '12:00', end: '16:00' },
          { start: '18:00', end: '22:00' },
        ],
      },
      rpm: 24,
      validity: 90,
      active: true,
      notes: 'Internal Qwen, DeepSeek & Llama models governed by calibrated token quotas & priority queue',
      assignedGroupIds: ['grp-eng', 'grp-design', 'grp-ci'],
    },
    {
      id: 'role-hybrid',
      name: ['Engineering Hybrid', 'ترکیبی مهندسی'],
      type: 'mixed',
      sources: ['openai', 'qwen'],
      mode: 'pick',
      models: ['gpt-4o (ASTRA)', 'qwen2.5-32b', 'deepseek-r1-14b'],
      patterns: [],
      five: null,
      daily: 8,
      weekly: 35,
      monthly: 100,
      localDailyRequests: 250,
      localWeeklyRequests: 1500,
      localLimits: {
        tier: 'standard',
        tokensPerHour: 40_000,
        tokensPerDay: 500_000,
        maxRequestsPerDay: 250,
        maxConcurrentPerUser: 2,
      },
      localPriorityOrder: ['parham', 'sara'],
      schedule: {
        startDate: isoDateOffset(-10),
        endDate: isoDateOffset(50),
        repeatEnabled: true,
        daysOfWeek: [6, 0, 1, 2, 3, 4],
        timeSlots: [{ start: '08:00', end: '21:00' }],
      },
      rpm: 30,
      validity: 60,
      active: true,
      notes: 'Unified access to GPT-4o (ASTRA) for cloud & Qwen/DeepSeek on-prem',
      assignedGroupIds: ['grp-eng'],
    },
    {
      id: 'role-research',
      name: ['Research Lab', 'آزمایشگاه پژوهش'],
      type: 'local',
      sources: ['lab', 'qwen'],
      mode: 'pick',
      models: ['qwen2.5-7b', 'deepseek-r1-14b'],
      patterns: [],
      five: null,
      daily: null,
      weekly: null,
      monthly: null,
      localDailyRequests: 150,
      localWeeklyRequests: 800,
      localLimits: {
        tier: 'light',
        tokensPerHour: 15_000,
        tokensPerDay: 150_000,
        maxRequestsPerDay: 80,
        maxConcurrentPerUser: 1,
      },
      localPriorityOrder: ['navid', 'leila'],
      schedule: {
        startDate: isoDateOffset(-5),
        endDate: isoDateOffset(35),
        repeatEnabled: false,
        daysOfWeek: [6, 0, 1, 2, 3],
        timeSlots: [{ start: '09:00', end: '18:00' }],
      },
      rpm: 12,
      validity: 60,
      active: true,
      notes: 'Controlled research access on local GPUs',
      assignedGroupIds: ['grp-research'],
    },
    {
      id: 'role-pilot',
      name: ['Cloud Pilot', 'آزمایش ابری'],
      type: 'internet',
      sources: ['openai', 'google'],
      mode: 'pick',
      models: ['gpt-4.1-mini', 'gemini-2.5-flash'],
      patterns: [],
      five: null,
      daily: 2,
      weekly: 8,
      monthly: 18,
      localDailyRequests: null,
      localWeeklyRequests: null,
      schedule: {
        startDate: isoDateOffset(5),
        endDate: isoDateOffset(35),
        repeatEnabled: false,
        daysOfWeek: [6, 0, 1, 2, 3],
        timeSlots: [{ start: '09:00', end: '17:00' }],
      },
      rpm: 10,
      validity: 30,
      active: false,
      notes: 'Paused low-budget evaluation rule',
      assignedGroupIds: [],
    },
  ];

  const memberships: RoleMembership[] = [
    { id: 'mem-1', user: 'sara', roleId: 'role-local', expires: now + 50 * DAY, rpm: null, created: now - 25 * DAY, via: 'group' },
    { id: 'mem-2', user: 'sara', roleId: 'role-cloud', expires: now + 17 * DAY, rpm: null, created: now - 25 * DAY, via: 'group' },
    { id: 'mem-3', user: 'sara', roleId: 'role-hybrid', expires: now + 45 * DAY, rpm: null, created: now - 20 * DAY, via: 'group' },
    { id: 'mem-4', user: 'nima', roleId: 'role-local', expires: now + 62 * DAY, rpm: 18, created: now - 25 * DAY, via: 'direct' },
    { id: 'mem-5', user: 'nima', roleId: 'role-cloud', expires: now + 12 * DAY, rpm: null, created: now - 25 * DAY, via: 'group' },
    { id: 'mem-6', user: 'roya', roleId: 'role-local', expires: now + 55 * DAY, rpm: null, created: now - 25 * DAY, via: 'group' },
    { id: 'mem-7', user: 'navid', roleId: 'role-research', expires: now + 10 * DAY, rpm: null, created: now - 25 * DAY, via: 'group' },
    { id: 'mem-8', user: 'build', roleId: 'role-local', expires: now + 75 * DAY, rpm: null, created: now - 25 * DAY, via: 'group' },
    { id: 'mem-9', user: 'leila', roleId: 'role-research', expires: now - 2 * DAY, rpm: null, created: now - 35 * DAY, via: 'group' },
    { id: 'mem-10', user: 'parham', roleId: 'role-hybrid', expires: now + 58 * DAY, rpm: null, created: now - 20 * DAY, via: 'group' },
  ];

  const keySeeds: Array<[string, string, string, string, string[]]> = [
    ['sara-local', 'sara', 'role-local', 'VS Code · Local', []],
    ['sara-cloud', 'sara', 'role-cloud', 'Workstation · Cloud', []],
    ['sara-hybrid', 'sara', 'role-hybrid', 'Cursor · Hybrid', ['gpt-4o (ASTRA)', 'qwen2.5-32b']],
    ['nima-cloud', 'nima', 'role-cloud', 'Data Studio', ['gpt-4.1-mini', 'claude-sonnet-4']],
    ['nima-local', 'nima', 'role-local', 'Notebook', []],
    ['roya-local', 'roya', 'role-local', 'Prototyping', []],
    ['navid-lab', 'navid', 'role-research', 'Evaluation Runner', []],
    ['build-local', 'build', 'role-local', 'CI Gateway', []],
    ['parham-hybrid', 'parham', 'role-hybrid', 'MacBook Pro', []],
  ];

  const keys: ApiKey[] = keySeeds.map(([id, user, roleId, name, models], i) => ({
    id,
    user,
    roleId,
    name,
    mode: models.length ? 'pick' : 'all',
    models,
    total: i === 1 ? 18 : null,
    five: null,
    daily: i === 1 ? 3 : null,
    weekly: null,
    active: true,
    secret:
      'sk-onprem-' +
      Array.from({ length: 28 }, () => Math.floor(rng() * 16).toString(16)).join(''),
    created: now - (27 - i) * DAY,
    expires: i === 1 ? now + 20 * DAY : null,
  }));

  const usage: UsageRecord[] = [];
  const resolvePool = (key: ApiKey) => {
    const role = roles.find((r) => r.id === key.roleId)!;
    return sources
      .filter((s) => role.sources.includes(s.id))
      .flatMap((s) =>
        s.models
          .filter((m) => {
            const roleOk =
              role.mode === 'all' ||
              role.models.includes(m.id) ||
              role.patterns.some((p) => {
                const re = new RegExp(
                  '^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$',
                  'i'
                );
                return re.test(m.id);
              });
            const keyOk = key.mode === 'all' || key.models.includes(m.id);
            return roleOk && keyOk;
          })
          .map((m) => ({ source: s.id, sourceType: s.type, protocol: s.protocol, ...m }))
      );
  };

  // Historical hourly records over 35 days
  for (let hours = 1; hours < 24 * 35; hours++) {
    const count = Math.floor(
      1 + rng() * 2 + (1 + Math.sin(hours * 0.19)) * 1.4 + (1 + Math.sin(hours * 0.07)) * 1.2
    );
    for (let i = 0; i < count; i++) {
      const key = keys[Math.floor(rng() * keys.length)];
      const pool = resolvePool(key);
      if (!pool.length) continue;
      const choice = pool[Math.floor(rng() * pool.length)];
      const input = Math.floor(800 + rng() * 34000);
      const output = Math.floor(150 + rng() * 4400);
      const cache = Math.floor(input * rng() * 0.35);
      const cost =
        choice.sourceType === 'local'
          ? 0
          : +(
              Math.round(
                ((input - cache) * (choice.input || 0) +
                  output * (choice.output || 0) +
                  cache * (choice.cache || 0)) /
                  100
              ) / 10000
            ).toFixed(4);
      const chance = rng();
      const status: 200 | 429 | 503 = chance < 0.018 ? 429 : chance < 0.026 ? 503 : 200;
      usage.push({
        id: `req-${usage.length + 3100}`,
        time: now - hours * HOUR - Math.floor(rng() * 3_500_000),
        user: key.user,
        key: key.id,
        roleId: key.roleId,
        source: choice.source,
        model: choice.id,
        sourceType: choice.sourceType,
        input: status === 200 ? input : 0,
        output: status === 200 ? output : 0,
        cache: status === 200 ? cache : 0,
        cost: status === 200 ? cost : 0,
        latency: Math.floor(340 + rng() * 1950),
        status,
        type: rng() < 0.74 ? 'stream' : 'sync',
        kind: rng() < 0.08 ? 'compaction' : 'inference',
        endpoint: choice.protocol === 'anthropic' ? '/v1/messages' : '/v1/chat/completions',
        ip: `192.0.2.${44 + Math.floor(rng() * 20)}`,
      });
    }
  }

  // Dense minute-level live telemetry over the last 60 minutes (supports 1m / 5m / 15m / 1h charts!)
  const liveKeys = keys.filter((k) => ['sara', 'nima', 'roya', 'build', 'parham'].includes(k.user));
  for (let mins = 0; mins < 60; mins++) {
    const burst = mins < 5 ? 4 : mins < 15 ? 3 : 2;
    for (let i = 0; i < burst; i++) {
      const key = liveKeys[(mins + i) % liveKeys.length];
      const pool = resolvePool(key);
      if (!pool.length) continue;
      const choice = pool[(mins + i * 2) % pool.length];
      const input = Math.floor(1200 + rng() * 18000);
      const output = Math.floor(220 + rng() * 2400);
      const cache = Math.floor(input * 0.22);
      const cost =
        choice.sourceType === 'local'
          ? 0
          : +(
              Math.round(
                ((input - cache) * (choice.input || 0) +
                  output * (choice.output || 0) +
                  cache * (choice.cache || 0)) /
                  100
              ) / 10000
            ).toFixed(4);
      usage.push({
        id: `req-live-${mins}-${i}`,
        time: now - mins * MINUTE - Math.floor(rng() * 48_000),
        user: key.user,
        key: key.id,
        roleId: key.roleId,
        source: choice.source,
        model: choice.id,
        sourceType: choice.sourceType,
        input,
        output,
        cache,
        cost,
        latency: Math.floor(290 + rng() * 1100),
        status: 200,
        type: 'stream',
        kind: 'inference',
        endpoint: choice.protocol === 'anthropic' ? '/v1/messages' : '/v1/chat/completions',
        ip: `192.0.2.${50 + (i % 8)}`,
      });
    }
  }

  // Realistic Journey-4 diagnostic telemetry: Nima hits daily $5 cap on Cloud Pro; Sara near cap (~84%)
  const sumRecent = (uId: string, rId: string) =>
    usage.reduce(
      (s, r) => s + (r.user === uId && r.roleId === rId && r.time > now - DAY ? r.cost : 0),
      0
    );

  const addCapBurst = (
    uId: string,
    kId: string,
    targetUsd: number,
    modelId: string,
    srcId: string,
    add429: boolean
  ) => {
    const gap = Math.max(0, targetUsd - sumRecent(uId, 'role-cloud'));
    if (gap > 0.05) {
      const chunks = 3;
      for (let i = 0; i < chunks; i++) {
        usage.push({
          id: `req-diag-${uId}-${i}`,
          time: now - (i + 1) * 42 * MINUTE,
          user: uId,
          key: kId,
          roleId: 'role-cloud',
          source: srcId,
          model: modelId,
          sourceType: 'internet',
          input: 64000,
          output: 17500,
          cache: 11000,
          cost: +(gap / chunks).toFixed(4),
          latency: 1120 + i * 160,
          status: 200,
          type: 'stream',
          kind: 'inference',
          endpoint: srcId === 'anthropic' ? '/v1/messages' : '/v1/chat/completions',
          ip: '192.0.2.51',
        });
      }
    }
    if (add429) {
      usage.push({
        id: `req-diag-${uId}-cap`,
        time: now - 7 * MINUTE,
        user: uId,
        key: kId,
        roleId: 'role-cloud',
        source: srcId,
        model: modelId,
        sourceType: 'internet',
        input: 0,
        output: 0,
        cache: 0,
        cost: 0,
        latency: 38,
        status: 429,
        type: 'stream',
        kind: 'inference',
        endpoint: '/v1/messages',
        ip: '192.0.2.51',
      });
    }
  };
  addCapBurst('sara', 'sara-cloud', 4.24, 'gpt-4o (ASTRA)', 'openai', false);
  addCapBurst('nima', 'nima-cloud', 5.08, 'claude-sonnet-4', 'anthropic', true);

  const audit: AuditEvent[] = [
    {
      id: 'evt-1',
      time: now - 14 * MINUTE,
      actor: 'admin',
      email: 'admin@onprem.example',
      targetUserId: 'sara',
      action: 'rule.assign',
      summary: ['Assigned Cloud Pro to Sara Ahmadi', 'قانون دسترسی ابری حرفه‌ای به سارا احمدی اختصاص یافت'],
      method: 'POST',
      auth: 'password',
      result: 'success',
      duration: 14,
      ip: '192.0.2.12',
    },
    {
      id: 'evt-2',
      time: now - 39 * MINUTE,
      actor: 'admin',
      email: 'admin@onprem.example',
      targetUserId: 'nima',
      action: 'membership.override',
      summary: ['Set 18 RPM override for Nima Rezaei on Local Compute', 'استثنای ۱۸ درخواست/دقیقه برای نیما رضایی ثبت شد'],
      method: 'PATCH',
      auth: 'password',
      result: 'success',
      duration: 19,
      ip: '192.0.2.12',
    },
    {
      id: 'evt-3',
      time: now - 58 * MINUTE,
      actor: 'admin',
      email: 'admin@onprem.example',
      action: 'source.test',
      summary: ['Tested Atlas GPU Cluster connection (3 models)', 'اتصال کلاستر GPU اطلس بررسی شد (۳ مدل)'],
      method: 'POST',
      auth: 'password',
      result: 'success',
      duration: 32,
      ip: '192.0.2.12',
    },
    {
      id: 'evt-4',
      time: now - 95 * MINUTE,
      actor: 'admin',
      email: 'admin@onprem.example',
      action: 'rule.update',
      summary: ['Updated Cloud Pro daily spend cap ($3 → $5)', 'سقف روزانهٔ قانون ابری حرفه‌ای تغییر کرد (۳ ← ۵ دلار)'],
      method: 'PATCH',
      auth: 'password',
      result: 'success',
      duration: 21,
      ip: '192.0.2.12',
    },
    {
      id: 'evt-5',
      time: now - 140 * MINUTE,
      actor: 'sara',
      email: 'sara@onprem.example',
      targetUserId: 'sara',
      action: 'key.add',
      summary: ['Created personal API key Cursor · Hybrid', 'کلید شخصی Cursor · Hybrid ساخته شد'],
      method: 'POST',
      auth: 'password',
      result: 'success',
      duration: 16,
      ip: '192.0.2.48',
    },
    {
      id: 'evt-6',
      time: now - 210 * MINUTE,
      actor: 'admin',
      email: 'admin@onprem.example',
      targetUserId: 'leila',
      action: 'user.access.revoke',
      summary: ['Revoked access for Leila Moradi (offboarding)', 'دسترسی لیلا مرادی غیرفعال شد'],
      method: 'PATCH',
      auth: 'password',
      result: 'success',
      duration: 18,
      ip: '192.0.2.12',
    },
    {
      id: 'evt-7',
      time: now - 310 * MINUTE,
      actor: 'admin',
      email: 'admin@onprem.example',
      targetUserId: 'build',
      action: 'user.add',
      summary: ['Created build.service@onprem.example', 'حساب build.service@onprem.example ایجاد شد'],
      method: 'POST',
      auth: 'password',
      result: 'success',
      duration: 26,
      ip: '192.0.2.12',
    },
    {
      id: 'evt-8',
      time: now - 420 * MINUTE,
      actor: 'admin',
      email: 'admin@onprem.example',
      action: 'settings.update',
      summary: ['Updated API gateway configuration', 'تنظیمات درگاه API به‌روزرسانی شد'],
      method: 'PATCH',
      auth: 'password',
      result: 'success',
      duration: 15,
      ip: '192.0.2.12',
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'notif-1',
      category: 'health',
      severity: 'critical',
      audience: 'admin',
      title: ['Reserve Pool GPU node is unreachable', 'نود GPU ظرفیت پشتیبان در دسترس نیست'],
      body: [
        'Health probe failed on reserve.unreachable.onprem.example. Standby node switched to maintenance mode.',
        'بررسی سلامت روی reserve.unreachable.onprem.example ناموفق بود. نود پشتیبان به حالت نگهداری رفت.',
      ],
      createdAt: now - 14 * MINUTE,
      read: false,
      actionLabel: ['Inspect source', 'بررسی منبع'],
      actionRoute: { page: 'model-detail', id: 'reserve' },
    },
    {
      id: 'notif-2',
      category: 'quota',
      severity: 'warning',
      audience: 'admin',
      title: ['Nima Rezaei reached daily Cloud Pro cap', 'نیما رضایی به سقف روزانه دسترسی ابری رسید'],
      body: [
        'Cloud spend hit $5.08 of the $5.00 daily limit on Cloud Pro. Requests to Claude & GPT-4o are paused until reset.',
        'مصرف ابری به ۵٫۰۸ دلار از سقف ۵ دلار روزانه در قانون دسترسی ابری حرفه‌ای رسید.',
      ],
      createdAt: now - 38 * MINUTE,
      read: false,
      actionLabel: ['View user', 'مشاهده کاربر'],
      actionRoute: { page: 'user-detail', id: 'nima' },
    },
    {
      id: 'notif-3',
      category: 'schedule',
      severity: 'info',
      audience: 'all',
      title: ['Local Compute schedule window opens Sat 12:00', 'بازه زمانی پردازش محلی GPU شنبه ۱۲:۰۰ فعال می‌شود'],
      body: [
        'Recurring access active Nov 10 – Dec 10, 2026 on Sat, Sun & Wed (12:00–16:00 and 18:00–22:00).',
        'دسترسی تکرارشونده از ۱۹ آبان تا ۱۹ آذر در روزهای شنبه، یکشنبه و چهارشنبه (۱۲–۱۶ و ۱۸–۲۲) فعال است.',
      ],
      createdAt: now - 2 * HOUR,
      read: false,
      actionLabel: ['Open rule', 'مشاهده قانون'],
      actionRoute: { page: 'role-detail', id: 'role-local' },
    },
    {
      id: 'notif-4',
      category: 'quota',
      severity: 'success',
      audience: 'admin',
      title: ['Atlas GPU Cluster capacity calibrated', 'ظرفیت کلاستر GPU اطلس کالیبره شد'],
      body: [
        '4× NVIDIA H100 80GB benchmark confirmed 480K tok/hr pool (185 tok/s). Local Compute peak load is healthy at 55%.',
        'سنجش ۴ کارت H100 ظرفیت ۴۸۰ هزار توکن در ساعت را تأیید کرد. اوج بار پردازش محلی ۵۵٪ و ایمن است.',
      ],
      createdAt: now - 4 * HOUR,
      read: false,
      actionLabel: ['View hardware', 'مشاهده سخت‌افزار'],
      actionRoute: { page: 'model-detail', id: 'qwen' },
    },
    {
      id: 'notif-5',
      category: 'security',
      severity: 'info',
      audience: 'user',
      targetUserId: 'sara',
      title: ['You are ranked #1 in Local Compute priority queue', 'شما رتبه #۱ در صف اولویت پردازش محلی دارید'],
      body: [
        'Your local GPU requests on Qwen & DeepSeek receive highest precedence during concurrent team load.',
        'درخواست‌های شما روی مدل‌های محلی Qwen و DeepSeek در زمان بار هم‌زمان بالاترین اولویت را دارند.',
      ],
      createdAt: now - 5 * HOUR,
      read: false,
      actionLabel: ['My Home', 'خانه من'],
      actionRoute: { page: 'dashboard' },
    },
    {
      id: 'notif-6',
      category: 'security',
      severity: 'info',
      audience: 'all',
      targetUserId: 'sara',
      title: ['Personal API key "Claude Code — Laptop" active', 'کلید API شخصی «Claude Code — Laptop» فعال است'],
      body: [
        'Bound to Cloud Pro with $5/day spend guard. Rotate anytime from My Keys.',
        'متصل به دسترسی ابری حرفه‌ای با سقف ۵ دلار در روز. هر زمان از بخش کلیدهای من قابل تعویض است.',
      ],
      createdAt: now - 16 * HOUR,
      read: true,
      actionLabel: ['Review keys', 'بررسی کلیدها'],
      actionRoute: { page: 'keys' },
    },
    {
      id: 'notif-7',
      category: 'system',
      severity: 'success',
      audience: 'all',
      title: ['On Premise AI v1.2 — Material Design 3 live', 'نسخه ۱.۲ با سیستم طراحی Material Design 3 منتشر شد'],
      body: [
        'Upgraded tonal surfaces, expressive M3 controls, real-time notifications, and local GPU governance.',
        'سطوح تونال ارتقایافته، کنترل‌های جدید M3، سامانه اعلان‌های زنده و مدیریت ظرفیت GPU محلی آماده است.',
      ],
      createdAt: now - 24 * HOUR,
      read: true,
    },
  ];

  return {
    version: 4,
    groups,
    users,
    sources,
    roles,
    memberships,
    keys,
    usage,
    audit,
    notifications,
    attributes: [{ id: 'office', label: 'Office / Location' }],
    settings: {
      siteName: 'On Premise AI',
      support: 'support@onprem.example',
      timezone: 'Asia/Tehran',
      announcement: '',
      agreement: '',
      enforceAgreement: false,
      errors: true,
      compression: true,
      fiveHourCapFlag: true,
      registration: false,
      password: true,
      emailOAuth: false,
      emailDomain: 'onprem.example',
      emailClient: 'onprem-demo',
      oidc: false,
      issuer: 'https://identity.onprem.example',
      oidcClient: 'onprem-demo',
      mfa: true,
      passkeys: true,
      session: 24,
      defaultConcurrency: 1,
      defaultRpm: 0,
      gateway: 'https://gateway.onprem.example',
      timeout: 120,
      retries: 2,
      payment: false,
      currency: 'USD',
      smtp: false,
      smtpHost: 'smtp.onprem.example',
      smtpPort: 587,
      sender: 'gateway@onprem.example',
      enableLocalModelsSlot: false,
      enableIsolatedAgentsSlot: false,
      notificationPrefs: {
        quota: true,
        health: true,
        schedule: true,
        security: true,
        system: true,
        liveToasts: true,
      },
    },
  };
}
