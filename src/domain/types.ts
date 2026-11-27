export type Lang = 'en' | 'fa';
export type Theme = 'light' | 'dark';
export type LocalizedText = string | [string, string];

export type AccountRole = 'admin' | 'manager' | 'user';
export type SourceType = 'local' | 'internet';
export type ProtocolType = 'openai' | 'anthropic';
export type PrivacyType = 'private' | 'shared';
export type AccessRoleType = 'local' | 'internet' | 'mixed';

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
  mfa: boolean;
  passkey: boolean;
  identity: boolean;
  oidcLinked?: boolean;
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

export interface LocalHardwareSpec {
  presetId?: 'workstation-24' | 'dual-48' | 'enterprise-80' | 'cluster-320' | 'cpu-64' | 'custom';
  gpuModel: string;
  gpuCount: number;
  vramGb: number;
  cpuCores: number;
  ramGb: number;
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
  chat?: boolean;
  /** Local on-premise hardware & calibrated token capacity */
  hardwareSpec?: LocalHardwareSpec;
  capacityBenchmark?: LocalCapacityBenchmark;
}

export interface RoleAssignmentRule {
  field: 'groupId' | 'role' | 'mfa' | 'online' | 'attribute';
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

export interface RoleSchedule {
  startDate: string;
  endDate: string;
  repeatEnabled: boolean;
  /** 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat */
  daysOfWeek: number[];
  timeSlots: TimeWindowSlot[];
}

export interface AccessRole {
  id: string;
  name: LocalizedText;
  type: AccessRoleType;
  sources: string[];
  mode: 'all' | 'pick';
  models: string[];
  patterns: string[];
  /** Cloud limits (USD per member) */
  five: number | null;
  daily: number | null;
  weekly: number | null;
  monthly: number | null;
  /** Legacy / optional local request counts */
  localDailyRequests: number | null;
  localWeeklyRequests: number | null;
  /** Hardware-calibrated local compute allowance (tokens/hr & tokens/day) */
  localLimits?: LocalRoleLimits;
  /** Local-model-only user precedence hierarchy (user IDs ordered highest -> lowest) */
  localPriorityOrder?: string[];
  /** Calendar date range + optional weekly repeat days and daily time slots */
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
  roleId: string;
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
  auth: 'password' | 'emailOAuth' | 'oidc' | 'passkey';
  result: 'success' | 'denied' | 'error';
  duration: number;
  ip: string;
}

export type NotificationCategory = 'quota' | 'health' | 'schedule' | 'security' | 'system';
export type NotificationSeverity = 'critical' | 'warning' | 'info' | 'success';
export type NotificationAudience = 'admin' | 'user' | 'all';

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  audience: NotificationAudience;
  targetUserId?: string;
  title: LocalizedText;
  body: LocalizedText;
  createdAt: number;
  read: boolean;
  actionLabel?: LocalizedText;
  actionRoute?: RouteState;
}

export interface NotificationPreferences {
  quota: boolean;
  health: boolean;
  schedule: boolean;
  security: boolean;
  system: boolean;
  liveToasts: boolean;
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
  issuer?: string;
  oidcClient?: string;
  mfa: boolean;
  passkeys: boolean;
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
  /** Architectural slots hidden in MVP per DESIGN-BRIEF §9 */
  enableLocalModelsSlot: boolean;
  enableIsolatedAgentsSlot: boolean;
  /** Notification channel preferences (v1.2) */
  notificationPrefs?: NotificationPreferences;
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
  notifications: NotificationItem[];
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
  | 'notifications'
  | 'audit'
  | 'settings'
  | 'profile';

export interface RouteState {
  page: RouteName;
  id?: string;
  tab?: string;
}
