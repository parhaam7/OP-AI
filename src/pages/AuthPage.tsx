import React, { useState } from 'react';
import {
  ArrowRight,
  KeyRound,
  Languages,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { DEMO_PASSWORD } from '../domain/seed.ts';
import { ACCOUNT_ROLE_LABELS } from '../domain/i18n.ts';
import type { AuditEvent, SsoProviderId } from '../domain/types.ts';

const IDP_META: Record<
  SsoProviderId,
  {
    name: string;
    shortName: string;
    protocol: string;
    authMethod: AuditEvent['auth'];
  }
> = {
  keycloak: {
    name: 'Keycloak',
    shortName: 'Keycloak',
    protocol: 'OIDC · PKCE',
    authMethod: 'keycloak',
  },
  oidc: {
    name: 'OpenID Connect (OIDC)',
    shortName: 'OIDC',
    protocol: 'OIDC · PKCE',
    authMethod: 'oidc',
  },
  saml: {
    name: 'SAML 2.0',
    shortName: 'SAML 2.0',
    protocol: 'SAML 2.0',
    authMethod: 'saml',
  },
  okta: {
    name: 'Okta',
    shortName: 'Okta',
    protocol: 'OIDC · PKCE',
    authMethod: 'oidc',
  },
  entra: {
    name: 'Microsoft Entra ID',
    shortName: 'Entra ID',
    protocol: 'OIDC · PKCE',
    authMethod: 'oidc',
  },
  authentik: {
    name: 'Authentik',
    shortName: 'Authentik',
    protocol: 'OIDC · PKCE',
    authMethod: 'oidc',
  },
};

export const AuthPage: React.FC = () => {
  const { db, login, lang, toggleLang, theme, toggleTheme, tr, loc } = useApp();
  const configuredProvider: SsoProviderId = db.settings.ssoProvider || 'keycloak';

  const [email, setEmail] = useState('admin@onprem.example');
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [ssoEmail, setSsoEmail] = useState('admin@onprem.example');
  const [selectedProvider, setSelectedProvider] = useState<SsoProviderId>(configuredProvider);
  const [error, setError] = useState<string | null>(null);
  const [showSsoPicker, setShowSsoPicker] = useState(false);

  const demoAccounts = db.users.filter((u) => u.active && ['admin', 'parham', 'sara', 'nima'].includes(u.id));
  const orgSsoEnabled = db.settings.oidc || db.settings.emailOAuth;
  const activeMeta = IDP_META[selectedProvider] || IDP_META.keycloak;

  const quickProtocols: SsoProviderId[] = Array.from(
    new Set<SsoProviderId>([configuredProvider, 'keycloak', 'oidc', 'saml'])
  ).slice(0, 3);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = login(email, password, 'password');
    if (!res.ok) setError(res.error || tr('Sign-in failed', 'ورود ناموفق بود'));
  };

  const handleOrgSsoSignIn = (targetEmail?: string, providerOverride?: SsoProviderId) => {
    setError(null);
    const prov = providerOverride || selectedProvider;
    const meta = IDP_META[prov] || IDP_META.keycloak;
    const resolvedEmail = (targetEmail || ssoEmail || email).trim();
    const method: AuditEvent['auth'] = db.settings.oidc ? meta.authMethod : 'emailOAuth';
    const res = login(resolvedEmail, '', method);
    if (!res.ok) {
      setError(
        res.error ||
          tr(
            'Organizational SSO account not found or access revoked.',
            'حساب ورود سازمانی پیدا نشد یا دسترسی آن غیرفعال است.'
          )
      );
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[var(--m3-bg)] px-4 py-6 text-[var(--m3-text)]">
      {/* Top Utility Bar */}
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--m3-primary)] text-[var(--m3-on-primary)] shadow-sm">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1">
              <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
              <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />
            </svg>
          </div>
          <div>
            <div className="font-display text-sm font-bold">{db.settings.siteName}</div>
            <div className="text-[11px] text-[var(--m3-text-muted)]">
              {tr('Version 1.3 · Enterprise AI Control Plane', 'نسخه ۱.۳ · سامانه مدیریت هوش مصنوعی')}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleLang}
            className="m3-btn-tonal inline-flex items-center gap-1 px-3 py-1.5 text-xs"
          >
            <Languages className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'فارسی' : 'EN'}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="m3-btn-tonal !p-0 flex h-8 w-8 items-center justify-center"
            aria-label={tr('Toggle theme', 'تغییر تم')}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 shrink-0" /> : <Moon className="h-4 w-4 shrink-0" />}
          </button>
        </div>
      </div>

      {/* Center Auth Card */}
      <div className="mx-auto my-8 w-full max-w-md">
        {db.settings.announcement && (
          <div className="mb-4 rounded-2xl bg-[var(--m3-primary-container)] px-4 py-3 text-xs text-[var(--m3-on-primary-container)]">
            {db.settings.announcement}
          </div>
        )}

        <div className="m3-card p-7">
          <h1 className="font-display text-2xl font-bold tracking-tight">
            {tr('Sign in to your workspace', 'ورود به سامانه')}
          </h1>
          <p className="mt-1 text-xs text-[var(--m3-text-secondary)]">
            {tr(
              'Authenticate via Keycloak, OIDC / SAML 2.0 SSO, or your organization credentials.',
              'از طریق Keycloak، ورود سازمانی OIDC / SAML 2.0 یا ایمیل و رمز عبور وارد شوید.'
            )}
          </p>

          {/* Primary Keycloak / Standard SSO Auth */}
          {orgSsoEnabled && (
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                data-testid="keycloak-sso-btn"
                onClick={() => {
                  if (!showSsoPicker) {
                    setShowSsoPicker(true);
                  } else {
                    handleOrgSsoSignIn();
                  }
                }}
                className="m3-btn-filled flex w-full items-center justify-center gap-2 py-3 text-sm font-semibold"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>
                  {tr(
                    `Sign in with ${activeMeta.name}`,
                    `ورود با ${activeMeta.name}`
                  )}
                </span>
              </button>

              {/* Standard IdP Protocol Selector (Keycloak / OIDC / SAML 2.0) */}
              <div className="grid grid-cols-3 gap-1.5">
                {quickProtocols.map((pid) => {
                  const meta = IDP_META[pid];
                  const isActive = selectedProvider === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => {
                        setSelectedProvider(pid);
                        setShowSsoPicker(true);
                      }}
                      className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                        isActive
                          ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)]/50 font-semibold text-[var(--m3-on-primary-container)]'
                          : 'border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] text-[var(--m3-text-secondary)] hover:border-[var(--m3-outline)]'
                      }`}
                    >
                      {meta.shortName}
                    </button>
                  );
                })}
              </div>

              {showSsoPicker && (
                <div
                  data-testid="sso-handoff-panel"
                  className="space-y-3 rounded-2xl border border-[var(--m3-primary)]/30 bg-[var(--m3-surface-low)] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--m3-primary)]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>{activeMeta.name}</span>
                      <span className="rounded bg-[var(--m3-primary-container)] px-1.5 py-0.5 font-mono text-[10px]">
                        {activeMeta.protocol}
                      </span>
                    </span>
                    {selectedProvider === 'keycloak' && (
                      <span className="font-mono text-[10.5px] text-[var(--m3-text-muted)] ltr-isolate">
                        realm: {db.settings.keycloakRealm || 'enterprise'}
                      </span>
                    )}
                  </div>

                  <div className="truncate rounded-lg bg-[var(--m3-surface)] px-2.5 py-1.5 font-mono text-[10.5px] text-[var(--m3-text-muted)] ltr-isolate">
                    {selectedProvider === 'saml'
                      ? db.settings.samlMetadataUrl ||
                        'https://auth.onprem.example/realms/enterprise/protocol/saml/descriptor'
                      : db.settings.issuer || 'https://auth.onprem.example/realms/enterprise'}
                    {' · '}
                    client: {db.settings.oidcClient || 'onprem-ai-control-plane'}
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[var(--m3-text-secondary)]">
                      {tr('Select organization account', 'انتخاب حساب سازمانی')}
                    </label>
                    <select
                      aria-label={tr('Select organization account', 'انتخاب حساب سازمانی')}
                      value={ssoEmail}
                      onChange={(e) => setSsoEmail(e.target.value)}
                      className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 text-xs font-medium outline-none focus:border-[var(--m3-primary)]"
                    >
                      {db.users
                        .filter((u) => u.active)
                        .map((u) => (
                          <option key={u.id} value={u.email}>
                            {loc(u.name)} · {u.email} ({loc(ACCOUNT_ROLE_LABELS[u.role])})
                          </option>
                        ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    data-testid="sso-continue-btn"
                    onClick={() => handleOrgSsoSignIn(ssoEmail, selectedProvider)}
                    className="m3-btn-tonal flex w-full items-center justify-center gap-1.5 py-2 text-xs font-semibold"
                  >
                    <span>
                      {tr(`Continue with ${activeMeta.shortName}`, `ادامه با ${activeMeta.shortName}`)}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                  </button>
                </div>
              )}

              <div className="relative py-2">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[var(--m3-outline-subtle)]" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-[var(--m3-surface)] px-3 text-[11px] text-[var(--m3-text-muted)]">
                    {tr('or sign in with email & password', 'یا ورود با ایمیل و رمز عبور')}
                  </span>
                </div>
              </div>
            </div>
          )}

          {db.settings.password && (
            <form onSubmit={handleSubmit} className="mt-2 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--m3-text-secondary)]">
                  {tr('Work email', 'ایمیل سازمانی')}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--m3-text-muted)]" />
                  <input
                    type="email"
                    dir="ltr"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] py-2.5 ps-10 pe-3.5 text-sm outline-none transition-colors focus:border-[var(--m3-primary)] focus:bg-[var(--m3-surface)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--m3-text-secondary)]">
                  {tr('Password', 'رمز عبور')}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--m3-text-muted)]" />
                  <input
                    type="password"
                    dir="ltr"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] py-2.5 ps-10 pe-3.5 text-sm outline-none transition-colors focus:border-[var(--m3-primary)] focus:bg-[var(--m3-surface)]"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-xl bg-[var(--m3-error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--m3-error)]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="m3-btn-outlined flex w-full items-center justify-center gap-2 py-2.5 text-sm font-semibold"
              >
                <span>{tr('Sign in with Password', 'ورود با رمز عبور')}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </button>
            </form>
          )}

          {/* Quick Demo Role Switcher */}
          <div className="mt-6 border-t border-[var(--m3-outline-subtle)] pt-5">
            <div className="mb-2.5 text-[11px] font-semibold tracking-wider text-[var(--m3-text-muted)] uppercase">
              {tr(`Quick Demo Accounts (${activeMeta.shortName})`, `ورود سریع حساب‌های دمو (${activeMeta.shortName})`)}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {demoAccounts.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setEmail(u.email);
                    setPassword(u.password);
                    setSsoEmail(u.email);
                    login(u.email, '', activeMeta.authMethod);
                  }}
                  className="flex flex-col items-start rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3.5 py-2.5 text-start transition-colors hover:border-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/35"
                >
                  <span className="text-xs font-semibold text-[var(--m3-text)]">{loc(u.name)}</span>
                  <span className="text-[11px] text-[var(--m3-text-muted)]">
                    {loc(ACCOUNT_ROLE_LABELS[u.role])}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <footer className="text-center text-[11px] text-[var(--m3-text-muted)]">
        {tr(
          `Private enterprise gateway · v1.3 · ${activeMeta.name} SSO enabled`,
          `درگاه خصوصی سازمانی · نسخه ۱.۳ · ورود سازمانی ${activeMeta.name} فعال`
        )}
      </footer>
    </div>
  );
};

export const ForcePasswordChangeModal: React.FC = () => {
  const { completePasswordChange, tr } = useApp();
  const [nextPw, setNextPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (nextPw.length < 8) {
      setErr(tr('Password must be at least 8 characters.', 'رمز عبور باید حداقل ۸ کاراکتر باشد.'));
      return;
    }
    if (nextPw !== confirmPw) {
      setErr(tr('Passwords do not match.', 'رمزهای عبور یکسان نیستند.'));
      return;
    }
    completePasswordChange(nextPw);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="m3-card w-full max-w-md p-7 shadow-2xl">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]">
          <KeyRound className="h-5 w-5" />
        </div>
        <h2 className="font-display text-lg font-bold">
          {tr('Set your permanent password', 'تعیین رمز عبور دائمی')}
        </h2>
        <p className="mt-1 text-xs text-[var(--m3-text-secondary)]">
          {tr(
            'Your account was provisioned with a temporary password. Choose a new password to continue.',
            'حساب شما با رمز عبور موقت ایجاد شده است. برای ادامه یک رمز عبور جدید تعیین کنید.'
          )}
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--m3-text-secondary)]">
              {tr('New password', 'رمز عبور جدید')}
            </label>
            <input
              type="password"
              dir="ltr"
              required
              value={nextPw}
              onChange={(e) => setNextPw(e.target.value)}
              className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--m3-primary)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--m3-text-secondary)]">
              {tr('Confirm new password', 'تکرار رمز عبور جدید')}
            </label>
            <input
              type="password"
              dir="ltr"
              required
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--m3-primary)]"
            />
          </div>
          {err && (
            <div className="rounded-xl bg-[var(--m3-error-bg)] px-3 py-2 text-xs text-[var(--m3-error)]">
              {err}
            </div>
          )}
          <button
            type="submit"
            className="m3-btn-filled w-full py-2.5 text-sm font-semibold"
          >
            {tr('Update password & continue', 'ذخیره رمز عبور و ادامه')}
          </button>
        </form>
      </div>
    </div>
  );
};
