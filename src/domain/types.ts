export type Lang = 'en' | 'fa';
export type Theme = 'light' | 'dark';
export type LocalizedText = string | [string, string];

export type AccountRole = 'admin' | 'manager' | 'user';
export type SourceType = 'local' | 'internet';
export type ProtocolType = 'openai' | 'anthropic';
export type PrivacyType = 'private' | 'shared';
export type AccessRoleType = 'local' | 'internet' | 'mixed';
export type CloudAuthMethod = 'api_key' | 'oauth';
export type SsoProviderId = 'keycloak' | 'oidc' | 'saml' | 'okta' | 'entra' | 'authentik';

export type PeriodPreset =
  | '1m'
  | '5m'
  | '15m'
  | '1h'
  | 'today'
  | 'yesterday'
  | '24h'
  | '7d'
  | '14d'
  | '30d'
  | 'month'
  | 'prevMonth'
  | 'custom';

export type ChartGranularity = 'minute' | 'hour' | 'day';
export type ChartType = 'area' | 'bar' | 'donut';
export type ChartMetric = 'tokens' | 'requests' | 'cost' | 'latency';
export type DistributionDimension = 'model' | 'roleId' | 'groupId' | 'source' | 'endpoint';

export interface UserGroup {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  created: number;
}

export interface BalanceLedgerEntry {
  time: number;
  amount: number;
  note: string;
}

export interface UserAttributeDef {
  id: string;
  label: string;
}

export interface User {
  id: string;
  email: string;
  handle: string;
  name: LocalizedText;
  role: AccountRole;
  groupId: string;
  active: boolean;
  online: boolean;
  lastActivity: number;
  lastLogin: number | null;
  mustChangePassword?: boolean;
  password: string;
  concurrency: number;
  rpm: number;
  balance: number;
  ledger: BalanceLedgerEntry[];
  quotas?: {
    openai?: number | null;
    anthropic?: number | null;
  };
  attributes: Record<string, string>;
  notes: string;
  identity: boolean;
  oidcLinked?: boolean;
  /** User's personal rule priority order in My Rules (v1.3) */
  rulePriorityOrder?: string[];
  avatar?: string;
  activeModelId?: string;
  created: number;
}

export interface ModelPricing {
  id: string;
  input: number | null;
  output: number | null;
  cache: number | null;
  cacheWrite: number | null;
}

export interface LocalCapacityBenchmark {
  tokensPerSec: number;
  maxConcurrentStreams: number;
  hourlyTokenPool: number;
  dailyTokenPool: number;
  lastTestedAt: number;
}

export interface ModelSource {
  id: string;
  name: LocalizedText;
  type: SourceType;
  protocol: ProtocolType;
  provider: string;
  url: string;
  custom?: boolean;
  active: boolean;
  healthy: boolean;
  concurrency: number;
  priority: number;
  privacy: PrivacyType;
  models: ModelPricing[];
  created: number;
  notes: string;
  proxy: string;
  credential: boolean;
  /** Sub2api upstream cloud auth method: OAuth account or API Key (v1.3) */
  authMethod?: CloudAuthMethod;
  oauthAccountEmail?: string;
  chat?: boolean;
  /** Calibrated local token capacity */
  capacityBenchmark?: LocalCapacityBenchmark;
}

export interface RoleAssignmentRule {
  field: 'groupId' | 'role' | 'online' | 'attribute';
  attributeId?: string;
  value: string;
}

export type LocalLimitTier = 'light' | 'standard' | 'power' | 'custom';

export interface LocalRoleLimits {
  tier: LocalLimitTier;
  tokensPerHour: number | null;
  tokensPerDay: number | null;
  maxRequestsPerDay?: number | null;
  maxConcurrentPerUser?: number | null;
}

export interface TimeWindowSlot {
  start: string;
  end: string;
}

/** Per-day / multi-condition schedule clause (v1.3) */
export interface ScheduleCondition {
  id: string;
  /** 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat */
  daysOfWeek: number[];
  /** When true, access is permitted all day (00:00-24:00) on the selected days */
  allDay: boolean;
  /** Active time windows when allDay is false */
  timeSlots: TimeWindowSlot[];
}

export interface RoleSchedule {
  /** When true, rule never expires by calendar date (v1.3) */
  unlimited?: boolean;
  startDate: string;
  endDate: string;
  repeatEnabled: boolean;
  /** Legacy flat day list (kept for backwards compatibility) */
  daysOfWeek: number[];
  /** Legacy flat time slots (kept for backwards compatibility) */
  timeSlots: TimeWindowSlot[];
  /** Flexible per-day multi-condition rules (v1.3) — union across conditions */
  conditions?: ScheduleCondition[];
}

/** Per-model budget allocation inside a rule (v1.3) */
export interface ModelBudgetLimit {
  dailyUsd?: number | null;
  monthlyUsd?: number | null;
  dailyTokens?: number | null;
}

export interface AccessRole {
  id: string;
  name: LocalizedText;
  type: AccessRoleType;
  sources: string[];
  mode: 'all' | 'pick';
  models: string[];
  patterns: string[];
  /** Admin rule priority order (1 = highest) (v1.3) */
  priority?: number;
  /** Per-model budget allocations keyed by unique model ID (v1.3) */
  modelBudgets?: Record<string, ModelBudgetLimit>;
  /** Cloud limits (USD per member) */
  five: number | null;
  daily: number | null;
  weekly: number | null;
  monthly: number | null;
  /** Legacy / optional local request counts */
  localDailyRequests: number | null;
  localWeeklyRequests: number | null;
  /** Calibrated local compute allowance (tokens/hr & tokens/day) */
  localLimits?: LocalRoleLimits;
  /** Legacy flat priority order */
  localPriorityOrder?: string[];
  /** Tiered member priority ranks supporting ties (e.g. Rank 1 = [parham, sara], Rank 2 = [nima]) — applies to Cloud, Local & Hybrid rules (v1.3) */
  memberPriorityTiers?: Record<string, number>;
  /** Calendar date range (or unlimited) + multi-condition day/hour schedule */
  schedule?: RoleSchedule;
  /** Rate limit (requests per minute per member across all keys) */
  rpm: number;
  validity: number;
  active: boolean;
  notes: string;
  assignedGroupIds: string[];
  assignmentRules?: RoleAssignmentRule[];
}

export interface RoleMembership {
  id: string;
  user: string;
  roleId: string;
  expires: number;
  rpm: number | null;
  created: number;
  via: 'direct' | 'group' | 'rule';
}

export interface ApiKey {
  id: string;
  user: string;
  /** Primary bound rule ID (backwards compatible) */
  roleId: string;
  /** Multi-rule model bindings: maps ruleId -> selected model IDs (v1.3) */
  ruleModels?: Record<string, string[]>;
  name: string;
  mode: 'all' | 'pick';
  models: string[];
  total: number | null;
  five: number | null;
  daily: number | null;
  weekly: number | null;
  active: boolean;
  secret: string;
  created: number;
  expires: number | null;
}

export interface UsageRecord {
  id: string;
  time: number;
  user: string;
  key: string;
  roleId: string;
  source: string;
  model: string;
  sourceType: SourceType;
  input: number;
  output: number;
  cache: number;
  cost: number;
  latency: number;
  status: 200 | 429 | 503;
  type: 'stream' | 'sync';
  kind: 'inference' | 'compaction';
  endpoint: string;
  ip: string;
}

export interface AuditEvent {
  id: string;
  time: number;
  actor: string | null;
  email: string;
  targetUserId?: string;
  action: string;
  summary: LocalizedText;
  method: 'POST' | 'PATCH' | 'DELETE';
  auth: 'password' | 'emailOAuth' | 'oidc' | 'keycloak' | 'saml';
  result: 'success' | 'denied' | 'error';
  duration: number;
  ip: string;
}

export interface WorkspaceSettings {
  siteName: string;
  support: string;
  timezone: string;
  announcement: string;
  agreement: string;
  enforceAgreement: boolean;
  errors: boolean;
  compression: boolean;
  fiveHourCapFlag: boolean;
  registration: boolean;
  password: boolean;
  emailOAuth: boolean;
  emailDomain?: string;
  emailClient?: string;
  oidc: boolean;
  ssoProvider?: SsoProviderId;
  keycloakRealm?: string;
  issuer?: string;
  oidcClient?: string;
  samlMetadataUrl?: string;
  session: number;
  defaultConcurrency: number;
  defaultRpm: number;
  gateway: string;
  timeout: number;
  retries: number;
  payment: boolean;
  currency: 'USD';
  smtp: boolean;
  smtpHost: string;
  smtpPort: number;
  sender: string;
  enableLocalModelsSlot: boolean;
  enableIsolatedAgentsSlot: boolean;
}

export interface AppDatabase {
  version: number;
  groups: UserGroup[];
  users: User[];
  sources: ModelSource[];
  roles: AccessRole[];
  memberships: RoleMembership[];
  keys: ApiKey[];
  usage: UsageRecord[];
  audit: AuditEvent[];
  attributes: UserAttributeDef[];
  settings: WorkspaceSettings;
}

export type RouteName =
  | 'dashboard'
  | 'roles'
  | 'role-detail'
  | 'role-wizard'
  | 'models'
  | 'model-detail'
  | 'users'
  | 'user-detail'
  | 'usage'
  | 'keys'
  | 'my-rules'
  | 'my-models'
  | 'audit'
  | 'settings'
  | 'profile';

export interface RouteState {
  page: RouteName;
  id?: string;
  tab?: string;
}
