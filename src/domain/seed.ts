import type {
  AccessRole,
  ApiKey,
  AppDatabase,
  AuditEvent,
  ModelPricing,
  ModelSource,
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
      identity: true,
      oidcLinked: true,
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
      identity: true,
      oidcLinked: true,
      rulePriorityOrder: ['role-hybrid', 'role-cloud-2'],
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
      identity: true,
      oidcLinked: true,
      rulePriorityOrder: ['role-cloud', 'role-hybrid', 'role-local', 'role-cloud-2'],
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
      identity: true,
      oidcLinked: true,
      rulePriorityOrder: ['role-cloud', 'role-local'],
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
      identity: true,
      oidcLinked: true,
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
      identity: false,
      oidcLinked: false,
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
      identity: false,
      oidcLinked: false,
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
      identity: false,
      oidcLinked: false,
      created: now - 42 * DAY,
    },
  ];

  const sources: ModelSource[] = [
    {
      id: 'qwen',
      name: ['Atlas Local Cluster', 'کلاستر محلی اطلس'],
      type: 'local',
      protocol: 'openai',
      provider: 'vLLM',
      url: 'http://10.24.0.12:8000/v1',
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
      notes: 'Primary internal vLLM inference cluster',
      proxy: '',
      credential: false,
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
      url: 'http://10.24.0.28:11434/v1',
      active: true,
      healthy: true,
      concurrency: 4,
      priority: 2,
      privacy: 'private',
      models: [makeModel('qwen2.5-7b', 0, 0, 0), makeModel('llama-3.2-3b', 0, 0, 0)],
      created: now - 47 * DAY,
      notes: 'Lightweight internal Ollama node for fast Qwen/Llama',
      proxy: '',
      credential: false,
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
      name: 'OpenAI · Primary Key',
      type: 'internet',
      protocol: 'openai',
      provider: 'OpenAI',
      url: 'https://api.openai.example/v1',
      active: true,
      healthy: true,
      concurrency: 20,
      priority: 1,
      privacy: 'shared',
      authMethod: 'api_key',
      models: [
        makeModel('gpt-4o (ASTRA)', 2.5, 10, 1.25),
        makeModel('gpt-4.1', 2, 8, 0.5),
        makeModel('gpt-4.1-mini', 0.4, 1.6, 0.1),
      ],
      created: now - 39 * DAY,
      notes: 'Enterprise OpenAI organization API key',
      proxy: '',
      credential: true,
    },
    {
      id: 'openai-oauth',
      name: 'OpenAI · Codex OAuth Pool',
      type: 'internet',
      protocol: 'openai',
      provider: 'OpenAI',
      url: 'https://api.openai.example/v1',
      active: true,
      healthy: true,
      concurrency: 16,
      priority: 2,
      privacy: 'shared',
      authMethod: 'oauth',
      oauthAccountEmail: 'codex-pool@onprem.example',
      models: [
        makeModel('gpt-4o (ASTRA)', 2.5, 10, 1.25),
        makeModel('gpt-4.1', 2, 8, 0.5),
      ],
      created: now - 28 * DAY,
      notes: 'Sub2api OAuth upstream account pool (load-balanced)',
      proxy: '',
      credential: true,
    },
    {
      id: 'anthropic',
      name: 'Anthropic · Claude OAuth',
      type: 'internet',
      protocol: 'anthropic',
      provider: 'Anthropic',
      url: 'https://api.anthropic.example',
      active: true,
      healthy: true,
      concurrency: 12,
      priority: 1,
      privacy: 'shared',
      authMethod: 'oauth',
      oauthAccountEmail: 'claude-team@onprem.example',
      models: [
        makeModel('claude-opus-4', 15, 75, 1.5),
        makeModel('claude-sonnet-4', 3, 15, 0.3),
        makeModel('claude-haiku-3.5', 0.8, 4, 0.08),
      ],
      created: now - 31 * DAY,
      notes: 'Full Claude suite connected via Sub2api OAuth',
      proxy: '',
      credential: true,
    },
    {
      id: 'google',
      name: 'Google AI · Primary Key',
      type: 'internet',
      protocol: 'openai',
      provider: 'Google',
      url: 'https://generativelanguage.example/v1',
      active: true,
      healthy: true,
      concurrency: 15,
      priority: 1,
      privacy: 'shared',
      authMethod: 'api_key',
      models: [
        makeModel('gemini-2.5-pro', 1.25, 10, 0.31),
        makeModel('gemini-2.5-flash', 0.3, 2.5, 0.03),
      ],
      created: now - 24 * DAY,
      notes: 'Gemini API key pool',
      proxy: '',
      credential: true,
    },
    {
      id: 'google-oauth',
      name: 'Google AI · Workspace OAuth',
      type: 'internet',
      protocol: 'openai',
      provider: 'Google',
      url: 'https://generativelanguage.example/v1',
      active: true,
      healthy: true,
      concurrency: 15,
      priority: 2,
      privacy: 'shared',
      authMethod: 'oauth',
      oauthAccountEmail: 'gemini-ops@onprem.example',
      models: [
        makeModel('gemini-2.5-pro', 1.25, 10, 0.31),
        makeModel('gemini-2.5-flash', 0.3, 2.5, 0.03),
      ],
      created: now - 18 * DAY,
      notes: 'Secondary Gemini OAuth pool for high throughput',
      proxy: '',
      credential: true,
    },
    {
      id: 'reserve',
      name: ['Reserve Pool', 'ظرفیت پشتیبان'],
      type: 'local',
      protocol: 'anthropic',
      provider: 'Custom',
      url: 'http://10.24.0.99:8000/v1',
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
      priority: 1,
      sources: ['openai', 'openai-oauth', 'anthropic'],
      mode: 'pick',
      models: ['gpt-4o (ASTRA)', 'gpt-4.1', 'gpt-4.1-mini'],
      patterns: ['claude-*'],
      modelBudgets: {
        'gpt-4o (ASTRA)': { dailyUsd: 2.5, monthlyUsd: 25 },
        'claude-sonnet-4': { dailyUsd: 1.5, monthlyUsd: 15 },
        'gpt-4.1': { dailyUsd: 1.0, monthlyUsd: 10 },
      },
      five: null,
      daily: 5,
      weekly: 20,
      monthly: 50,
      localDailyRequests: null,
      localWeeklyRequests: null,
      memberPriorityTiers: {
        sara: 1,
        parham: 1,
        nima: 2,
      },
      schedule: {
        unlimited: true,
        startDate: isoDateOffset(-14),
        endDate: isoDateOffset(45),
        repeatEnabled: false,
        daysOfWeek: [6, 0, 1, 2, 3, 4, 5],
        timeSlots: [{ start: '08:00', end: '20:00' }],
        conditions: [],
      },
      rpm: 20,
      validity: 30,
      active: true,
      notes: 'GPT-4o (ASTRA) + full Claude suite with per-model & total USD guard',
      assignedGroupIds: ['grp-eng', 'grp-data'],
    },
    {
      id: 'role-cloud-2',
      name: ['Cloud Rule 2', 'قانون ابری ۲'],
      type: 'internet',
      priority: 2,
      sources: ['google', 'google-oauth', 'openai'],
      mode: 'pick',
      models: ['gemini-2.5-pro', 'gemini-2.5-flash', 'gpt-4.1-mini'],
      patterns: [],
      modelBudgets: {
        'gemini-2.5-pro': { dailyUsd: 4, monthlyUsd: 40 },
        'gemini-2.5-flash': { dailyUsd: 1.5, monthlyUsd: 15 },
        'gpt-4.1-mini': { dailyUsd: 1.5, monthlyUsd: 15 },
      },
      five: null,
      daily: 7,
      weekly: 28,
      monthly: 70,
      localDailyRequests: null,
      localWeeklyRequests: null,
      memberPriorityTiers: {
        parham: 1,
        sara: 1,
        roya: 2,
      },
      schedule: {
        unlimited: true,
        startDate: isoDateOffset(-7),
        endDate: isoDateOffset(90),
        repeatEnabled: true,
        daysOfWeek: [6, 1, 5],
        timeSlots: [
          { start: '12:30', end: '16:30' },
          { start: '17:40', end: '19:30' },
        ],
        conditions: [
          {
            id: 'cond-sat-mon',
            daysOfWeek: [6, 1], // Saturday & Monday
            allDay: false,
            timeSlots: [
              { start: '12:30', end: '16:30' },
              { start: '17:40', end: '19:30' },
            ],
          },
          {
            id: 'cond-fri-allday',
            daysOfWeek: [5], // Friday all day
            allDay: true,
            timeSlots: [],
          },
          {
            id: 'cond-sat-morning',
            daysOfWeek: [6], // Saturday 08:00-09:00
            allDay: false,
            timeSlots: [{ start: '08:00', end: '09:00' }],
          },
        ],
      },
      rpm: 24,
      validity: 365,
      active: true,
      notes: 'Unlimited timeframe · Multi-condition Sat/Mon windows + Friday all-day + Sat morning slot',
      assignedGroupIds: ['grp-eng'],
    },
    {
      id: 'role-local',
      name: ['Local Compute', 'پردازش محلی'],
      type: 'local',
      priority: 3,
      sources: ['qwen', 'lab'],
      mode: 'all',
      models: [],
      patterns: [],
      modelBudgets: {
        'qwen2.5-32b': { dailyTokens: 600_000 },
        'deepseek-r1-14b': { dailyTokens: 400_000 },
        'qwen2.5-7b': { dailyTokens: 200_000 },
      },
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
      memberPriorityTiers: {
        sara: 1,
        build: 1,
        nima: 2,
        roya: 3,
      },
      schedule: {
        unlimited: false,
        startDate: '2026-11-10',
        endDate: '2026-12-10',
        repeatEnabled: true,
        daysOfWeek: [6, 0, 3],
        timeSlots: [
          { start: '12:00', end: '16:00' },
          { start: '18:00', end: '22:00' },
        ],
        conditions: [
          {
            id: 'cond-local-1',
            daysOfWeek: [6, 0, 3],
            allDay: false,
            timeSlots: [
              { start: '12:00', end: '16:00' },
              { start: '18:00', end: '22:00' },
            ],
          },
        ],
      },
      rpm: 24,
      validity: 90,
      active: true,
      notes: 'Internal Qwen, DeepSeek & Llama models governed by calibrated token quotas & tiered priority',
      assignedGroupIds: ['grp-eng', 'grp-design', 'grp-ci'],
    },
    {
      id: 'role-hybrid',
      name: ['Engineering Hybrid', 'ترکیبی مهندسی'],
      type: 'mixed',
      priority: 4,
      sources: ['openai', 'openai-oauth', 'qwen'],
      mode: 'pick',
      models: ['gpt-4o (ASTRA)', 'qwen2.5-32b', 'deepseek-r1-14b'],
      patterns: [],
      modelBudgets: {
        'gpt-4o (ASTRA)': { dailyUsd: 8, monthlyUsd: 100 },
        'qwen2.5-32b': { dailyTokens: 300_000 },
        'deepseek-r1-14b': { dailyTokens: 200_000 },
      },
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
      memberPriorityTiers: {
        parham: 1,
        sara: 1,
      },
      schedule: {
        unlimited: true,
        startDate: isoDateOffset(-10),
        endDate: isoDateOffset(50),
        repeatEnabled: true,
        daysOfWeek: [6, 0, 1, 2, 3, 4],
        timeSlots: [{ start: '08:00', end: '21:00' }],
        conditions: [
          {
            id: 'cond-hyb-1',
            daysOfWeek: [6, 0, 1, 2, 3, 4],
            allDay: false,
            timeSlots: [{ start: '08:00', end: '21:00' }],
          },
        ],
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
      priority: 5,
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
      memberPriorityTiers: {
        navid: 1,
        leila: 2,
      },
      schedule: {
        unlimited: false,
        startDate: isoDateOffset(-5),
        endDate: isoDateOffset(35),
        repeatEnabled: false,
        daysOfWeek: [6, 0, 1, 2, 3],
        timeSlots: [{ start: '09:00', end: '18:00' }],
        conditions: [],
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
      priority: 6,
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
        unlimited: false,
        startDate: isoDateOffset(5),
        endDate: isoDateOffset(35),
        repeatEnabled: false,
        daysOfWeek: [6, 0, 1, 2, 3],
        timeSlots: [{ start: '09:00', end: '17:00' }],
        conditions: [],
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
    { id: 'mem-11', user: 'sara', roleId: 'role-cloud-2', expires: now + 365 * DAY, rpm: null, created: now - 10 * DAY, via: 'group' },
    { id: 'mem-4', user: 'nima', roleId: 'role-local', expires: now + 62 * DAY, rpm: 18, created: now - 25 * DAY, via: 'direct' },
    { id: 'mem-5', user: 'nima', roleId: 'role-cloud', expires: now + 12 * DAY, rpm: null, created: now - 25 * DAY, via: 'group' },
    { id: 'mem-6', user: 'roya', roleId: 'role-local', expires: now + 55 * DAY, rpm: null, created: now - 25 * DAY, via: 'group' },
    { id: 'mem-12', user: 'roya', roleId: 'role-cloud-2', expires: now + 365 * DAY, rpm: null, created: now - 8 * DAY, via: 'direct' },
    { id: 'mem-7', user: 'navid', roleId: 'role-research', expires: now + 10 * DAY, rpm: null, created: now - 25 * DAY, via: 'group' },
    { id: 'mem-8', user: 'build', roleId: 'role-local', expires: now + 75 * DAY, rpm: null, created: now - 25 * DAY, via: 'group' },
    { id: 'mem-9', user: 'leila', roleId: 'role-research', expires: now - 2 * DAY, rpm: null, created: now - 35 * DAY, via: 'group' },
    { id: 'mem-10', user: 'parham', roleId: 'role-hybrid', expires: now + 58 * DAY, rpm: null, created: now - 20 * DAY, via: 'group' },
    { id: 'mem-13', user: 'parham', roleId: 'role-cloud', expires: now + 60 * DAY, rpm: null, created: now - 18 * DAY, via: 'group' },
    { id: 'mem-14', user: 'parham', roleId: 'role-cloud-2', expires: now + 365 * DAY, rpm: null, created: now - 10 * DAY, via: 'group' },
  ];

  const keySeeds: Array<[string, string, string, string, string[], Record<string, string[]>?]> = [
    ['sara-local', 'sara', 'role-local', 'VS Code · Local', []],
    ['sara-cloud', 'sara', 'role-cloud', 'Workstation · Cloud', []],
    [
      'sara-hybrid',
      'sara',
      'role-hybrid',
      'Cursor · Multi-Rule',
      ['gpt-4o (ASTRA)', 'qwen2.5-32b', 'gemini-2.5-pro'],
      {
        'role-hybrid': ['gpt-4o (ASTRA)', 'qwen2.5-32b'],
        'role-cloud-2': ['gemini-2.5-pro'],
      },
    ],
    ['nima-cloud', 'nima', 'role-cloud', 'Data Studio', ['gpt-4.1-mini', 'claude-sonnet-4']],
    ['nima-local', 'nima', 'role-local', 'Notebook', []],
    ['roya-local', 'roya', 'role-local', 'Prototyping', []],
    ['navid-lab', 'navid', 'role-research', 'Evaluation Runner', []],
    ['build-local', 'build', 'role-local', 'CI Gateway', []],
    ['parham-hybrid', 'parham', 'role-hybrid', 'MacBook Pro', []],
  ];

  const keys: ApiKey[] = keySeeds.map(([id, user, roleId, name, models, ruleModels], i) => ({
    id,
    user,
    roleId,
    ruleModels,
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
    const roleIds = key.ruleModels ? Object.keys(key.ruleModels) : [key.roleId];
    const items: Array<{
      roleId: string;
      source: string;
      sourceType: 'local' | 'internet';
      protocol: 'openai' | 'anthropic';
      id: string;
      input: number | null;
      output: number | null;
      cache: number | null;
    }> = [];
    for (const rId of roleIds) {
      const role = roles.find((r) => r.id === rId);
      if (!role) continue;
      const pickedForRule = key.ruleModels?.[rId];
      for (const s of sources.filter((src) => role.sources.includes(src.id))) {
        for (const m of s.models) {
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
          const keyOk = pickedForRule
            ? pickedForRule.includes(m.id)
            : key.mode === 'all' || key.models.includes(m.id);
          if (roleOk && keyOk) {
            items.push({
              roleId: rId,
              source: s.id,
              sourceType: s.type,
              protocol: s.protocol,
              id: m.id,
              input: m.input,
              output: m.output,
              cache: m.cache,
            });
          }
        }
      }
    }
    return items;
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
        roleId: choice.roleId,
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

  // Dense minute-level live telemetry over the last 60 minutes (populates past-hour leaderboard & 1m/5m/15m/1h charts)
  const liveKeys = keys.filter((k) => ['sara', 'nima', 'roya', 'build', 'parham'].includes(k.user));
  for (let mins = 0; mins < 60; mins++) {
    const burst = mins < 5 ? 4 : mins < 15 ? 3 : 2;
    for (let i = 0; i < burst; i++) {
      const key = liveKeys[(mins + i) % liveKeys.length];
      const pool = resolvePool(key);
      if (!pool.length) continue;
      const choice = pool[(mins + i * 2) % pool.length];
      const boost = key.user === 'sara' ? 1.55 : 1;
      const input = Math.floor((1200 + rng() * 18000) * boost);
      const output = Math.floor((220 + rng() * 2400) * boost);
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
        roleId: choice.roleId,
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

  // Diagnostic telemetry: Nima hits daily $5 cap on Cloud Pro; Sara near cap (~84%)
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
          time: now - (i + 1) * 16 * MINUTE,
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
      auth: 'oidc',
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
      auth: 'oidc',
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
      summary: ['Ran capacity test on Atlas Local Cluster (3 models)', 'تست ظرفیت کلاستر محلی اطلس انجام شد (۳ مدل)'],
      method: 'POST',
      auth: 'keycloak',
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
      summary: ['Configured multi-condition schedule on Cloud Rule 2', 'زمان‌بندی چندشرطی برای قانون ابری ۲ تنظیم شد'],
      method: 'PATCH',
      auth: 'keycloak',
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
      summary: ['Created multi-rule API key Cursor · Multi-Rule', 'کلید چندقانونی Cursor · Multi-Rule ساخته شد'],
      method: 'POST',
      auth: 'keycloak',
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
      auth: 'keycloak',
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
      auth: 'keycloak',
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
      summary: ['Configured Keycloak SSO (realm: enterprise)', 'احراز هویت سازمانی Keycloak (حوزه enterprise) پیکربندی شد'],
      method: 'PATCH',
      auth: 'keycloak',
      result: 'success',
      duration: 15,
      ip: '192.0.2.12',
    },
    ...[
      ['evt-9', 9 * HOUR, 'sara', 'sara@onprem.example', 'sara', 'session.login', ['Signed in via Keycloak SSO', 'ورود موفق از طریق Keycloak SSO'], 'POST', 'keycloak', 'success', 13, '192.0.2.48'],
      ['evt-10', 11 * HOUR, 'parham', 'parham@onprem.example', 'parham', 'session.login', ['Signed in via Keycloak SSO', 'ورود موفق از طریق Keycloak SSO'], 'POST', 'keycloak', 'success', 16, '192.0.2.33'],
      ['evt-11', 14 * HOUR, 'admin', 'admin@onprem.example', 'parham', 'rule.priority', ['Updated member priority tier for Parham Rostami', 'رتبه اولویت پرهام رستمی به‌روزرسانی شد'], 'PATCH', 'keycloak', 'success', 19, '192.0.2.12'],
      ['evt-12', 16 * HOUR, 'nima', 'nima@onprem.example', 'nima', 'key.update', ['Edited allowed models on nima-cloud API key', 'مدل‌های مجاز کلید nima-cloud ویرایش شد'], 'PATCH', 'oidc', 'success', 22, '192.0.2.51'],
      ['evt-13', 19 * HOUR, 'roya', 'roya@onprem.example', 'roya', 'session.login', ['Signed in via Keycloak SSO', 'ورود موفق از طریق Keycloak SSO'], 'POST', 'keycloak', 'success', 14, '192.0.2.62'],
      ['evt-14', 22 * HOUR, 'admin', 'admin@onprem.example', undefined, 'source.update', ['Verified OAuth upstream pool on OpenAI · Codex', 'استخر OAuth در OpenAI · Codex بررسی شد'], 'PATCH', 'keycloak', 'success', 28, '192.0.2.12'],
      ['evt-15', 25 * HOUR, 'admin', 'admin@onprem.example', 'roya', 'user.update', ['Assigned Roya Nouri to Design Systems group', 'رویا نوری به گروه سیستم طراحی اختصاص یافت'], 'PATCH', 'keycloak', 'success', 17, '192.0.2.12'],
      ['evt-16', 28 * HOUR, 'navid', 'navid@onprem.example', 'navid', 'session.login', ['Signed in via Password', 'ورود موفق با رمز عبور'], 'POST', 'password', 'success', 18, '192.0.2.74'],
      ['evt-17', 31 * HOUR, 'admin', 'admin@onprem.example', undefined, 'rule.update', ['Updated daily USD budget on Cloud Pro', 'سقف هزینه روزانه قانون ابری حرفه‌ای به‌روزرسانی شد'], 'PATCH', 'keycloak', 'success', 21, '192.0.2.12'],
      ['evt-18', 35 * HOUR, 'sara', 'sara@onprem.example', 'sara', 'key.toggle', ['Paused legacy API key sara-local temporarily', 'کلید sara-local به صورت موقت متوقف شد'], 'PATCH', 'keycloak', 'success', 12, '192.0.2.48'],
      ['evt-19', 38 * HOUR, 'sara', 'sara@onprem.example', 'sara', 'key.toggle', ['Re-enabled API key sara-local', 'کلید sara-local دوباره فعال شد'], 'PATCH', 'keycloak', 'success', 11, '192.0.2.48'],
      ['evt-20', 42 * HOUR, 'admin', 'admin@onprem.example', undefined, 'source.test', ['Ran capacity test on Lab Inference (2 models)', 'تست ظرفیت استنتاج آزمایشگاه انجام شد (۲ مدل)'], 'POST', 'keycloak', 'success', 35, '192.0.2.12'],
      ['evt-21', 47 * HOUR, 'leila', 'leila@onprem.example', 'leila', 'session.login', ['Sign-in rejected (account inactive)', 'ورود رد شد (حساب غیرفعال)'], 'POST', 'password', 'denied', 9, '192.0.2.88'],
      ['evt-22', 52 * HOUR, 'admin', 'admin@onprem.example', undefined, 'group.create', ['Created user group AI Research', 'گروه کاربری پژوهش هوش مصنوعی ایجاد شد'], 'POST', 'keycloak', 'success', 19, '192.0.2.12'],
      ['evt-23', 58 * HOUR, 'parham', 'parham@onprem.example', 'parham', 'key.add', ['Created API key Engineering Lead · Hybrid', 'کلید API برای تیم مهندسی ساخته شد'], 'POST', 'keycloak', 'success', 17, '192.0.2.33'],
      ['evt-24', 66 * HOUR, 'admin', 'admin@onprem.example', undefined, 'settings.update', ['Enabled SAML 2.0 metadata discovery endpoint', 'نقطه پایانی فراداده SAML 2.0 فعال شد'], 'PATCH', 'saml', 'success', 24, '192.0.2.12'],
    ].map(
      ([id, ago, actor, email, targetUserId, action, summary, method, auth, result, duration, ip]) =>
        ({
          id: id as string,
          time: now - (ago as number),
          actor: actor as string,
          email: email as string,
          targetUserId: targetUserId as string | undefined,
          action: action as string,
          summary: summary as [string, string],
          method: method as AuditEvent['method'],
          auth: auth as AuditEvent['auth'],
          result: result as AuditEvent['result'],
          duration: duration as number,
          ip: ip as string,
        }) satisfies AuditEvent
    ),
  ];

  return {
    version: 5,
    groups,
    users,
    sources,
    roles,
    memberships,
    keys,
    usage,
    audit,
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
      emailOAuth: true,
      emailDomain: 'onprem.example',
      emailClient: 'onprem-sso',
      oidc: true,
      ssoProvider: 'keycloak',
      keycloakRealm: 'enterprise',
      issuer: 'https://auth.onprem.example/realms/enterprise',
      oidcClient: 'onprem-ai-control-plane',
      samlMetadataUrl: 'https://auth.onprem.example/realms/enterprise/protocol/saml/descriptor',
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
    },
  };
}
