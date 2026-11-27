import React, { useState } from 'react';
import {
  Download,
  Mail,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { isValidDatabaseBackup, isValidHttpUrl } from '../domain/logic.ts';
import type { WorkspaceSettings } from '../domain/types.ts';
import { PageHeader, Switch } from '../components/ui/Primitives.tsx';

type SectionId =
  | 'general'
  | 'agreement'
  | 'features'
  | 'security'
  | 'groups'
  | 'gateway'
  | 'payment'
  | 'email'
  | 'backup';

export const SettingsPage: React.FC = () => {
  const { db, updateDb, resetDemo, addAudit, showToast, downloadFile, tr, loc } = useApp();

  const [section, setSection] = useState<SectionId>('general');
  const [draft, setDraft] = useState<WorkspaceSettings>(() => ({ ...db.settings }));
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');

  const sections: Array<{ id: SectionId; label: string }> = [
    { id: 'general', label: tr('General', 'عمومی') },
    { id: 'agreement', label: tr('Agreement', 'توافق‌نامه') },
    { id: 'features', label: tr('Features & Modules', 'قابلیت‌ها و ماژول‌ها') },
    { id: 'security', label: tr('Security & Sign-In', 'امنیت و ورود') },
    { id: 'groups', label: tr('Users & Groups', 'کاربران و گروه‌ها') },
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
          'Configure workspace identity, authentication methods, user groups, gateway defaults, and backups.',
          'پیکربندی هویت محیط کار، روش‌های ورود، گروه‌های کاربری، درگاه API و پشتیبان‌گیری.'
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
                  placeholder={tr('e.g. Scheduled GPU maintenance Sunday 02:00 UTC', 'مثلاً بروزرسانی برنامه‌ریزی‌شده سرور GPU')}
                  className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--m3-surface-low)] px-4 py-3 text-xs">
                <div>
                  <div className="font-semibold text-[var(--m3-text)]">
                    {tr('On Premise AI — Release v1.2', 'هوش مصنوعی درون‌سازمانی — نسخه ۱.۲')}
                  </div>
                  <div className="text-[11px] text-[var(--m3-text-muted)]">
                    {tr('Google Material Design 3 · Real-Time Notification Center', 'طراحی متریال دیزاین ۳ گوگل · مرکز اعلان‌های زنده')}
                  </div>
                </div>
                <span className="font-mono text-[11px] font-semibold text-[var(--m3-primary)]">v1.2.0</span>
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
                  ['fiveHourCapFlag', tr('Enable 5-Hour USD Cap Field [backend ext.]', 'فعال‌سازی فیلد سقف ۵ ساعته'), tr('Shows the optional 5-hour spend cap in Rule limits.', 'فیلد اختیاری سقف ۵ ساعته را در قوانین نمایش می‌دهد.')],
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
            <div className="space-y-3">
              <h2 className="text-base font-semibold">{tr('Authentication & Security', 'امنیت و روش‌های ورود')}</h2>
              {(
                [
                  ['password', tr('Email & Password Sign-In', 'ورود با ایمیل و رمز عبور')],
                  ['emailOAuth', tr('Organization Email OAuth', 'ورود با ایمیل سازمانی OAuth')],
                  ['oidc', tr('Enterprise OIDC SSO', 'ورود یکپارچه OIDC')],
                  ['mfa', tr('Allow Two-Factor Authentication (2FA)', 'احراز هویت دومرحله‌ای (2FA)')],
                  ['passkeys', tr('Allow Passkeys (WebAuthn)', 'ورود با کلید عبور Passkey')],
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
              <div className="pt-2">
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

          {section === 'groups' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold">{tr('Users & Groups Defaults', 'پیش‌فرض کاربران و مدیریت گروه‌ها')}</h2>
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

              <div className="border-t border-[var(--m3-outline-subtle)] pt-4 space-y-3">
                <div className="text-xs font-semibold">{tr('User Groups', 'گروه‌های کاربری')}</div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder={tr('New group name', 'نام گروه جدید')}
                    className="flex-1 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={newGroupDesc}
                    onChange={(e) => setNewGroupDesc(e.target.value)}
                    placeholder={tr('Description', 'توضیح کوتاه')}
                    className="flex-1 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newGroupName.trim()) return;
                      const id = `grp-${Date.now()}`;
                      updateDb((prev) => ({
                        ...prev,
                        groups: [
                          ...prev.groups,
                          {
                            id,
                            name: [newGroupName.trim(), newGroupName.trim()],
                            description: [newGroupDesc.trim(), newGroupDesc.trim()],
                            created: Date.now(),
                          },
                        ],
                      }));
                      setNewGroupName('');
                      setNewGroupDesc('');
                      showToast(tr('Group created', 'گروه جدید ایجاد شد'));
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-[var(--m3-primary)] px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{tr('Add Group', 'افزودن گروه')}</span>
                  </button>
                </div>

                <div className="divide-y divide-[var(--m3-outline-subtle)] rounded-xl border border-[var(--m3-outline-subtle)]">
                  {db.groups.map((g) => (
                    <div key={g.id} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                      <div>
                        <div className="font-semibold">{loc(g.name)}</div>
                        <div className="text-[11px] text-[var(--m3-text-muted)]">{loc(g.description)}</div>
                      </div>
                      <button
                        type="button"
                        disabled={db.groups.length <= 1}
                        onClick={() =>
                          updateDb((prev) => ({
                            ...prev,
                            groups: prev.groups.filter((x) => x.id !== g.id),
                          }))
                        }
                        className="rounded-lg p-1.5 text-[var(--m3-text-muted)] hover:text-[var(--m3-error)] disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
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
                <span>{tr('Enable SMTP notifications', 'فعال‌سازی ارسال ایمیل SMTP')}</span>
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
