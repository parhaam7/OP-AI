import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Copy,
  Download,
  Mail,
  RotateCcw,
  Save,
  ShieldCheck,
  Upload,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { isValidDatabaseBackup, isValidHttpUrl } from '../domain/logic.ts';
import type { SsoProviderId, WorkspaceSettings } from '../domain/types.ts';
import { PageHeader, Switch } from '../components/ui/Primitives.tsx';

type SectionId =
  | 'general'
  | 'agreement'
  | 'features'
  | 'security'
  | 'user-defaults'
  | 'gateway'
  | 'payment'
  | 'email'
  | 'backup';

const SSO_PROVIDER_TEMPLATES: Record<
  SsoProviderId,
  {
    label: string;
    protocol: 'OIDC' | 'SAML 2.0';
    issuerPlaceholder: string;
    realmDefault?: string;
    samlPlaceholder?: string;
  }
> = {
  keycloak: {
    label: 'Keycloak (OIDC)',
    protocol: 'OIDC',
    issuerPlaceholder: 'https://auth.onprem.example/realms/enterprise',
    realmDefault: 'enterprise',
  },
  oidc: {
    label: 'OpenID Connect (Generic OIDC)',
    protocol: 'OIDC',
    issuerPlaceholder: 'https://sso.onprem.example',
  },
  saml: {
    label: 'SAML 2.0 (Enterprise IdP)',
    protocol: 'SAML 2.0',
    issuerPlaceholder: 'https://auth.onprem.example/realms/enterprise',
    samlPlaceholder: 'https://auth.onprem.example/realms/enterprise/protocol/saml/descriptor',
  },
  okta: {
    label: 'Okta Workforce Identity (OIDC)',
    protocol: 'OIDC',
    issuerPlaceholder: 'https://org.okta.com/oauth2/default',
  },
  entra: {
    label: 'Microsoft Entra ID (OIDC)',
    protocol: 'OIDC',
    issuerPlaceholder: 'https://login.microsoftonline.com/common/v2.0',
  },
  authentik: {
    label: 'Authentik (OIDC)',
    protocol: 'OIDC',
    issuerPlaceholder: 'https://authentik.onprem.example/application/o/onprem-ai/',
  },
};

export const SettingsPage: React.FC = () => {
  const {
    db,
    updateDb,
    resetDemo,
    navigate,
    addAudit,
    showToast,
    copyToClipboard,
    downloadFile,
    downloadStandaloneHtml,
    tr,
  } = useApp();

  const [section, setSection] = useState<SectionId>('general');
  const [draft, setDraft] = useState<WorkspaceSettings>(() => ({ ...db.settings }));

  const activeSsoProvider: SsoProviderId = draft.ssoProvider || 'keycloak';
  const activeSsoMeta = SSO_PROVIDER_TEMPLATES[activeSsoProvider];
  const callbackUri = `${(draft.gateway || 'https://gateway.onprem.example').replace(/\/$/, '')}/auth/callback/${activeSsoProvider}`;

  const sections: Array<{ id: SectionId; label: string }> = [
    { id: 'general', label: tr('General', 'عمومی') },
    { id: 'agreement', label: tr('Agreement', 'توافق‌نامه') },
    { id: 'features', label: tr('Features & Modules', 'قابلیت‌ها و ماژول‌ها') },
    { id: 'security', label: tr('Authentication & SSO', 'احراز هویت و ورود سازمانی') },
    { id: 'user-defaults', label: tr('User Defaults', 'پیش‌فرض کاربران') },
    { id: 'gateway', label: tr('API Gateway', 'درگاه API') },
    { id: 'payment', label: tr('Payment', 'پرداخت') },
    { id: 'email', label: tr('Email (SMTP)', 'ایمیل (SMTP)') },
    { id: 'backup', label: tr('Backup & Restore', 'پشتیبان‌گیری') },
  ];

  const handleSave = () => {
    if (!isValidHttpUrl(draft.gateway)) {
      showToast(tr('Gateway Base URL must be a valid HTTP(S) URL.', 'نشانی درگاه باید یک URL معتبر HTTP/HTTPS باشد.'), {
        problem: true,
      });
      return;
    }
    updateDb((prev) => ({ ...prev, settings: { ...draft } }));
    addAudit('settings.update', [`Updated workspace settings (${section})`, `ذخیره تنظیمات بخش ${section}`]);
    showToast(tr('Settings saved', 'تنظیمات ذخیره شد'));
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!isValidDatabaseBackup(parsed)) {
          showToast(tr('Invalid backup JSON schema.', 'ساختار فایل پشتیبان نامعتبر است.'), { problem: true });
          return;
        }
        updateDb(() => parsed);
        setDraft({ ...parsed.settings });
        showToast(tr('Backup restored successfully', 'نسخه پشتیبان با موفقیت بازیابی شد'));
      } catch {
        showToast(tr('Could not parse JSON file.', 'خواندن فایل JSON ناموفق بود.'), { problem: true });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={tr('Settings', 'تنظیمات')}
        subtitle={tr(
          'Configure workspace identity, Keycloak / standard SSO, user defaults, gateway settings, and backups.',
          'پیکربندی هویت محیط کار، ورود سازمانی Keycloak و SSO، پیش‌فرض کاربران، درگاه API و پشتیبان‌گیری.'
        )}
        actions={
          section !== 'backup' && (
            <button
              type="button"
              onClick={handleSave}
              className="m3-btn-filled inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{tr('Save Changes', 'ذخیره تنظیمات')}</span>
            </button>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-[236px_1fr]">
        {/* Left Navigation */}
        <nav className="flex gap-1 overflow-x-auto lg:flex-col">
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`whitespace-nowrap rounded-full px-4 py-2.5 text-start text-xs font-medium transition-colors ${
                section === s.id
                  ? 'bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)] font-semibold'
                  : 'text-[var(--m3-text-secondary)] hover:bg-[var(--m3-surface-high)]/60 hover:text-[var(--m3-text)]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </nav>

        {/* Right Form Card */}
        <div className="m3-card p-6 space-y-5">
          {section === 'general' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold">{tr('General Workspace', 'تنظیمات عمومی')}</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Workspace Name', 'نام محیط کار')}
                  </label>
                  <input
                    type="text"
                    value={draft.siteName}
                    onChange={(e) => setDraft({ ...draft, siteName: e.target.value })}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Support Email', 'ایمیل پشتیبانی')}
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    value={draft.support}
                    onChange={(e) => setDraft({ ...draft, support: e.target.value })}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Default Timezone', 'منطقه زمانی')}
                  </label>
                  <select
                    value={draft.timezone}
                    onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
                  >
                    <option value="Asia/Tehran">Asia/Tehran (UTC+3:30)</option>
                    <option value="UTC">UTC</option>
                    <option value="Europe/London">Europe/London</option>
                    <option value="America/New_York">America/New_York</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                  {tr('Sign-In Announcement Banner (optional)', 'پیام اعلان در صفحه ورود (اختیاری)')}
                </label>
                <input
                  type="text"
                  value={draft.announcement}
                  onChange={(e) => setDraft({ ...draft, announcement: e.target.value })}
                  placeholder={tr('e.g. Scheduled gateway maintenance Sunday 02:00 UTC', 'مثلاً بروزرسانی برنامه‌ریزی‌شده درگاه در روز یکشنبه')}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--m3-surface-low)] px-4 py-3 text-xs">
                <div>
                  <div className="font-semibold text-[var(--m3-text)]">
                    {tr('On Premise AI — Release v1.3', 'هوش مصنوعی درون‌سازمانی — نسخه ۱.۳')}
                  </div>
                  <div className="text-[11px] text-[var(--m3-text-muted)]">
                    {tr(
                      'Material Design 3 · Enterprise SSO · Multi-Rule Keys · Tiered Priorities',
                      'متریال دیزاین ۳ · ورود سازمانی SSO · کلیدهای چندقانونی · اولویت‌بندی رتبه‌ای'
                    )}
                  </div>
                </div>
                <span className="font-mono text-[11px] font-semibold text-[var(--m3-primary)]">v1.3.0</span>
              </div>
            </div>
          )}

          {section === 'agreement' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold">{tr('Acceptable Use Agreement', 'توافق‌نامهٔ استفاده')}</h2>
              <div className="flex items-center justify-between rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-3.5 text-xs">
                <span>{tr('Require acceptance on sign-in', 'الزام پذیرش هنگام ورود')}</span>
                <Switch
                  checked={draft.enforceAgreement}
                  onChange={(v) => setDraft({ ...draft, enforceAgreement: v })}
                />
              </div>
              <textarea
                rows={5}
                value={draft.agreement}
                onChange={(e) => setDraft({ ...draft, agreement: e.target.value })}
                className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] p-3 text-xs"
              />
            </div>
          )}

          {section === 'features' && (
            <div className="space-y-3">
              <h2 className="text-base font-semibold">{tr('Features & Future Module Slots', 'قابلیت‌ها و ماژول‌های آینده')}</h2>
              {(
                [
                  ['fiveHourCapFlag', tr('Enable 5-Hour USD Cap Field', 'فعال‌سازی فیلد سقف ۵ ساعته'), tr('Shows the optional 5-hour spend cap in Rule limits.', 'فیلد اختیاری سقف ۵ ساعته را در قوانین نمایش می‌دهد.')],
                  ['errors', tr('Detailed Upstream Error Forwarding', 'ارسال جزئیات خطای بالادستی'), tr('Include sanitized upstream status details in responses.', 'نمایش جزئیات تمیزشده خطا در پاسخ‌ها.')],
                  ['compression', tr('Prompt Context Compaction', 'فشرده‌سازی خودکار زمینه'), tr('Allow compaction requests for long coding sessions.', 'اجازه فشرده‌سازی نشست‌های طولانی کدنویسی.')],
                  ['enableLocalModelsSlot', tr('Preview Slot: Local Models Manager', 'اسلات آینده: مدیریت مدل‌های محلی'), tr('Hidden in MVP by default; toggle to preview sidebar slot.', 'در نسخه MVP مخفی است؛ برای پیش‌نمایش روشن کنید.')],
                  ['enableIsolatedAgentsSlot', tr('Preview Slot: Isolated Agents', 'اسلات آینده: عامل‌های ایزوله'), tr('Hidden in MVP by default; toggle to preview sidebar slot.', 'در نسخه MVP مخفی است؛ برای پیش‌نمایش روشن کنید.')],
                ] as const
              ).map(([key, title, desc]) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-4 rounded-xl border border-[var(--m3-outline-subtle)] p-3.5"
                >
                  <div>
                    <div className="text-xs font-semibold">{title}</div>
                    <div className="text-[11px] text-[var(--m3-text-muted)]">{desc}</div>
                  </div>
                  <Switch
                    checked={Boolean(draft[key])}
                    onChange={(v) => setDraft({ ...draft, [key]: v })}
                  />
                </div>
              ))}
            </div>
          )}

          {section === 'security' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[var(--m3-primary)]" />
                  <h2 className="text-base font-semibold">
                    {tr('Keycloak & Standard Organizational SSO', 'احراز هویت سازمانی (Keycloak / SSO)')}
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--m3-primary-container)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--m3-on-primary-container)]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {activeSsoMeta.label}
                </span>
              </div>

              {(
                [
                  ['oidc', tr('Enable Standard SSO (Keycloak / OIDC / SAML 2.0)', 'فعال‌سازی ورود سازمانی استاندارد (Keycloak / OIDC / SAML 2.0)')],
                  ['emailOAuth', tr('Organization Work Email OAuth', 'ورود با ایمیل سازمانی OAuth')],
                  ['password', tr('Email & Password Sign-In', 'ورود با ایمیل و رمز عبور')],
                  ['registration', tr('Allow Demo Self-Registration', 'اجازه ثبت‌نام کاربری دمو')],
                ] as const
              ).map(([key, label]) => (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-xl border border-[var(--m3-outline-subtle)] p-3.5 text-xs"
                >
                  <span className="font-medium">{label}</span>
                  <Switch
                    checked={Boolean(draft[key])}
                    onChange={(v) => setDraft({ ...draft, [key]: v })}
                  />
                </div>
              ))}

              {/* Standard Identity Provider Configuration */}
              {(draft.oidc || draft.emailOAuth) && (
                <div className="space-y-3.5 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[var(--m3-text)]">
                      {tr('Identity Provider Configuration', 'پیکربندی ارائه‌دهنده هویت (IdP)')}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const targetUrl =
                          activeSsoProvider === 'saml'
                            ? draft.samlMetadataUrl || draft.issuer || ''
                            : draft.issuer || '';
                        if (!isValidHttpUrl(targetUrl)) {
                          showToast(
                            tr(
                              'Enter a valid HTTPS Issuer or SAML Metadata URL first.',
                              'ابتدا یک نشانی معتبر HTTPS برای Issuer یا متادیتای SAML وارد کنید.'
                            ),
                            { problem: true }
                          );
                          return;
                        }
                        showToast(
                          tr(
                            `${activeSsoMeta.label} discovery metadata verified`,
                            `پیکربندی ${activeSsoMeta.label} با موفقیت بررسی و تأیید شد`
                          )
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--m3-primary)] hover:text-[var(--m3-primary)]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--m3-success)]" />
                      <span>{tr('Test IdP Connection', 'آزمون اتصال IdP')}</span>
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-[var(--m3-text-secondary)]">
                        {tr('Identity Provider', 'ارائه‌دهنده هویت استاندارد')}
                      </label>
                      <select
                        aria-label={tr('Identity Provider', 'ارائه‌دهنده هویت استاندارد')}
                        value={activeSsoProvider}
                        onChange={(e) => {
                          const nextId = e.target.value as SsoProviderId;
                          const tpl = SSO_PROVIDER_TEMPLATES[nextId];
                          const prevDefaults = Object.values(SSO_PROVIDER_TEMPLATES).map(
                            (x) => x.issuerPlaceholder
                          );
                          const shouldReplaceIssuer =
                            !draft.issuer || prevDefaults.includes(draft.issuer);
                          setDraft({
                            ...draft,
                            ssoProvider: nextId,
                            issuer: shouldReplaceIssuer ? tpl.issuerPlaceholder : draft.issuer,
                            keycloakRealm:
                              nextId === 'keycloak'
                                ? draft.keycloakRealm || tpl.realmDefault || 'enterprise'
                                : draft.keycloakRealm,
                            samlMetadataUrl:
                              nextId === 'saml'
                                ? draft.samlMetadataUrl || tpl.samlPlaceholder
                                : draft.samlMetadataUrl,
                          });
                        }}
                        className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 text-xs font-medium"
                      >
                        {(Object.keys(SSO_PROVIDER_TEMPLATES) as SsoProviderId[]).map((id) => (
                          <option key={id} value={id}>
                            {SSO_PROVIDER_TEMPLATES[id].label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {activeSsoProvider === 'keycloak' ? (
                      <div>
                        <label className="mb-1 block text-[11px] text-[var(--m3-text-secondary)]">
                          {tr('Keycloak Realm', 'حوزه (Realm) کی‌کلاک')}
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={draft.keycloakRealm || 'enterprise'}
                          onChange={(e) => {
                            const realm = e.target.value;
                            const baseHost = (draft.issuer || 'https://auth.onprem.example/realms/enterprise').split('/realms/')[0];
                            setDraft({
                              ...draft,
                              keycloakRealm: realm,
                              issuer: realm.trim() ? `${baseHost}/realms/${realm.trim()}` : draft.issuer,
                            });
                          }}
                          placeholder="enterprise"
                          className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 font-mono text-xs"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="mb-1 block text-[11px] text-[var(--m3-text-secondary)]">
                          {tr('Protocol', 'پروتکل استاندارد')}
                        </label>
                        <div className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] px-3 py-2 font-mono text-xs text-[var(--m3-text-secondary)]">
                          {activeSsoMeta.protocol === 'SAML 2.0'
                            ? 'SAML 2.0 · XML Assertions'
                            : 'OpenID Connect · Authorization Code + PKCE'}
                        </div>
                      </div>
                    )}

                    {activeSsoProvider === 'saml' ? (
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] text-[var(--m3-text-secondary)]">
                          {tr('SAML 2.0 IdP Metadata URL', 'نشانی فراداده SAML 2.0')}
                        </label>
                        <input
                          type="url"
                          dir="ltr"
                          value={draft.samlMetadataUrl || ''}
                          onChange={(e) => setDraft({ ...draft, samlMetadataUrl: e.target.value })}
                          placeholder={SSO_PROVIDER_TEMPLATES.saml.samlPlaceholder}
                          className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 font-mono text-xs"
                        />
                      </div>
                    ) : (
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] text-[var(--m3-text-secondary)]">
                          {activeSsoProvider === 'keycloak'
                            ? tr('Keycloak Realm Issuer URL', 'نشانی Issuer حوزه Keycloak')
                            : tr('OIDC Issuer / Discovery URL', 'نشانی Issuer OIDC')}
                        </label>
                        <input
                          type="url"
                          dir="ltr"
                          value={draft.issuer || ''}
                          onChange={(e) => setDraft({ ...draft, issuer: e.target.value })}
                          placeholder={activeSsoMeta.issuerPlaceholder}
                          className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 font-mono text-xs"
                        />
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-[11px] text-[var(--m3-text-secondary)]">
                        {activeSsoProvider === 'saml'
                          ? tr('SP Entity ID', 'شناسه SP Entity')
                          : tr('Client ID', 'شناسه Client')}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={draft.oidcClient || ''}
                        onChange={(e) => setDraft({ ...draft, oidcClient: e.target.value })}
                        placeholder="onprem-ai-control-plane"
                        className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-[var(--m3-text-secondary)]">
                        {tr('Allowed Organization Domain', 'دامنه ایمیل سازمانی مجاز')}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={draft.emailDomain || ''}
                        onChange={(e) => setDraft({ ...draft, emailDomain: e.target.value })}
                        placeholder="onprem.example"
                        className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 py-2 font-mono text-xs"
                      />
                    </div>
                  </div>

                  {/* Copyable Callback / Redirect URI */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] px-3 py-2 text-[11px]">
                    <div className="min-w-0">
                      <div className="text-[10.5px] text-[var(--m3-text-muted)]">
                        {activeSsoProvider === 'saml'
                          ? tr('ACS / Callback URL', 'نشانی بازگشت ACS')
                          : tr('Redirect / Callback URI', 'نشانی بازگشت (Redirect URI)')}
                      </div>
                      <div className="truncate font-mono text-[11px] text-[var(--m3-text)] ltr-isolate">
                        {callbackUri}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(callbackUri, tr('Callback URI copied', 'نشانی بازگشت کپی شد'))}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--m3-outline-subtle)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--m3-primary)] hover:text-[var(--m3-primary)]"
                    >
                      <Copy className="h-3 w-3" />
                      <span>{tr('Copy', 'کپی')}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="pt-1">
                <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                  {tr('Session Timeout (hours)', 'مدت اعتبار نشست (ساعت)')}
                </label>
                <input
                  type="number"
                  min={1}
                  dir="ltr"
                  value={draft.session}
                  onChange={(e) => setDraft({ ...draft, session: Number(e.target.value) || 24 })}
                  className="w-32 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>
          )}

          {section === 'user-defaults' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold">
                {tr('Default User Guardrails', 'پیش‌فرض محدودیت کاربران')}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Default User Concurrency', 'هم‌زمانی پیش‌فرض کاربر')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    dir="ltr"
                    value={draft.defaultConcurrency}
                    onChange={(e) =>
                      setDraft({ ...draft, defaultConcurrency: Number(e.target.value) || 4 })
                    }
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Default User Max RPM', 'سقف RPM پیش‌فرض کاربر')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    dir="ltr"
                    value={draft.defaultRpm}
                    onChange={(e) => setDraft({ ...draft, defaultRpm: Number(e.target.value) || 60 })}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-4 text-xs">
                <div className="flex items-start gap-2.5">
                  <Users className="mt-0.5 h-4 w-4 shrink-0 text-[var(--m3-primary)]" />
                  <div>
                    <div className="font-semibold text-[var(--m3-text)]">
                      {tr('Group management lives in User Details', 'مدیریت گروه‌ها در بخش جزئیات کاربر انجام می‌شود')}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--m3-text-secondary)]">
                      {tr(
                        'Assign existing groups or create new ones directly from any user’s details page.',
                        'برای انتخاب از گروه‌های موجود یا ایجاد گروه جدید، به صفحه جزئیات هر کاربر مراجعه کنید.'
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('users')}
                  className="m3-btn-tonal px-3 py-1.5 text-xs font-semibold"
                >
                  {tr('Open Users', 'مشاهده کاربران')}
                </button>
              </div>
            </div>
          )}

          {section === 'gateway' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold">{tr('API Gateway Configuration', 'پیکربندی درگاه API')}</h2>
              <div>
                <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                  {tr('Gateway Base URL', 'نشانی پایه درگاه')}
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={draft.gateway}
                  onChange={(e) => setDraft({ ...draft, gateway: e.target.value })}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Upstream Timeout (seconds)', 'مهلت پاسخ سرویس (ثانیه)')}
                  </label>
                  <input
                    type="number"
                    dir="ltr"
                    value={draft.timeout}
                    onChange={(e) => setDraft({ ...draft, timeout: Number(e.target.value) || 60 })}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
                    {tr('Automatic Retries', 'تعداد تلاش مجدد')}
                  </label>
                  <input
                    type="number"
                    dir="ltr"
                    value={draft.retries}
                    onChange={(e) => setDraft({ ...draft, retries: Number(e.target.value) || 0 })}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {section === 'payment' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold">{tr('Payment & Currency', 'پرداخت و واحد پول')}</h2>
              <div className="flex items-center justify-between rounded-xl border border-[var(--m3-outline-subtle)] p-3.5 text-xs">
                <div>
                  <div className="font-semibold">{tr('Enable Self-Service Top-Ups', 'فعال‌سازی شارژ خودخدمت')}</div>
                  <div className="text-[11px] text-[var(--m3-text-muted)]">
                    {tr('Currency is locked to USD to match upstream AI provider metering.', 'واحد پول برای هم‌خوانی با تعرفه ارائه‌دهندگان روی دلار (USD) تنظیم شده است.')}
                  </div>
                </div>
                <Switch checked={draft.payment} onChange={(v) => setDraft({ ...draft, payment: v })} />
              </div>
            </div>
          )}

          {section === 'email' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold">{tr('Email & SMTP Relay', 'ایمیل و سرور SMTP')}</h2>
              <div className="flex items-center justify-between rounded-xl border border-[var(--m3-outline-subtle)] p-3.5 text-xs">
                <span>{tr('Enable SMTP email delivery', 'فعال‌سازی ارسال ایمیل SMTP')}</span>
                <Switch checked={draft.smtp} onChange={(v) => setDraft({ ...draft, smtp: v })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  dir="ltr"
                  value={draft.smtpHost}
                  onChange={(e) => setDraft({ ...draft, smtpHost: e.target.value })}
                  placeholder="smtp.internal"
                  className="rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                />
                <input
                  type="number"
                  dir="ltr"
                  value={draft.smtpPort}
                  onChange={(e) => setDraft({ ...draft, smtpPort: Number(e.target.value) || 587 })}
                  className="rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                />
                <input
                  type="email"
                  dir="ltr"
                  value={draft.sender}
                  onChange={(e) => setDraft({ ...draft, sender: e.target.value })}
                  className="rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  showToast(tr(`Test email sent via ${draft.smtpHost}:${draft.smtpPort}`, `ایمیل آزمایشی از طریق ${draft.smtpHost} ارسال شد`))
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--m3-outline)] px-3.5 py-2 text-xs font-medium hover:border-[var(--m3-primary)]"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>{tr('Send Test Email', 'ارسال ایمیل آزمایشی')}</span>
              </button>
            </div>
          )}

          {section === 'backup' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold">{tr('Backup, Restore & Reset', 'پشتیبان‌گیری و بازیابی')}</h2>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    downloadFile(
                      `onprem-ai-backup-${new Date().toISOString().slice(0, 10)}.json`,
                      JSON.stringify(db, null, 2),
                      'application/json'
                    );
                    showToast(tr('Workspace JSON backup exported', 'فایل پشتیبان JSON دریافت شد'));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--m3-primary)] px-4 py-2.5 text-xs font-semibold text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{tr('Export Full Backup JSON', 'دریافت نسخه پشتیبان JSON')}</span>
                </button>

                <button
                  type="button"
                  onClick={downloadStandaloneHtml}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--m3-primary)]/40 bg-[var(--m3-primary-container)]/40 px-4 py-2.5 text-xs font-semibold text-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{tr('Download Standalone HTML', 'دانلود نسخه HTML مستقل')}</span>
                </button>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-4 py-2.5 text-xs font-semibold hover:border-[var(--m3-primary)]">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{tr('Restore from JSON', 'بازیابی از فایل JSON')}</span>
                  <input type="file" accept="application/json" onChange={handleImportJson} className="hidden" />
                </label>

                <button
                  type="button"
                  onClick={resetDemo}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--m3-error)]/40 px-4 py-2.5 text-xs font-semibold text-[var(--m3-error)] hover:bg-[var(--m3-error-bg)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{tr('Reset Demo Data', 'بازنشانی داده‌های دمو')}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
