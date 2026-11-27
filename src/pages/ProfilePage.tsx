import React, { useState } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { ACCOUNT_ROLE_LABELS } from '../domain/i18n.ts';
import { PageHeader, Switch } from '../components/ui/Primitives.tsx';

export const ProfilePage: React.FC = () => {
  const {
    db,
    updateDb,
    currentUser,
    latinDigits,
    setLatinDigits,
    addAudit,
    showToast,
    lang,
    tr,
    loc,
  } = useApp();

  const [displayName, setDisplayName] = useState(currentUser ? loc(currentUser.name) : '');
  const [newPassword, setNewPassword] = useState('');

  if (!currentUser) return null;

  const group = db.groups.find((g) => g.id === currentUser.groupId);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateDb((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === currentUser.id
          ? {
              ...u,
              name: Array.isArray(u.name)
                ? lang === 'fa'
                  ? [u.name[0], displayName.trim() || u.name[1]]
                  : [displayName.trim() || u.name[0], u.name[1]]
                : displayName.trim() || u.name,
            }
          : u
      ),
    }));
    showToast(tr('Profile updated', 'پروفایل ذخیره شد'));
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast(tr('Password must be at least 8 characters.', 'رمز عبور باید حداقل ۸ کاراکتر باشد.'), {
        problem: true,
      });
      return;
    }
    updateDb((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === currentUser.id ? { ...u, password: newPassword } : u
      ),
    }));
    addAudit('profile.password', [`Updated account password`, `تغییر رمز عبور حساب`], {
      targetUserId: currentUser.id,
    });
    setNewPassword('');
    showToast(tr('Password updated', 'رمز عبور با موفقیت تغییر یافت'));
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={tr('My Account', 'حساب کاربری من')}
        subtitle={`${currentUser.email} · ${loc(ACCOUNT_ROLE_LABELS[currentUser.role])} · ${loc(group?.name)}`}
      />

      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-6 space-y-4"
      >
        <h2 className="text-sm font-semibold">{tr('Profile & Display Preferences', 'پروفایل و نمایش')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
              {tr('Display Name', 'نام نمایشی')}
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
              {tr('Assigned Group', 'گروه سازمانی')}
            </label>
            <div className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs text-[var(--m3-text-secondary)]">
              {loc(group?.name)}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-3.5 text-xs">
          <div>
            <div className="font-semibold">{tr('Use Latin digits (123) in Persian UI', 'نمایش اعداد لاتین (123) در رابط فارسی')}</div>
            <div className="text-[11px] text-[var(--m3-text-muted)]">
              {tr('Applies to tables, currency, and charts when viewing in Persian.', 'برای جداول، مبالغ دلاری و نمودارها در حالت فارسی اعمال می‌شود.')}
            </div>
          </div>
          <Switch checked={latinDigits} onChange={setLatinDigits} />
        </div>

        <button
          type="submit"
          className="rounded-xl bg-[var(--m3-primary)] px-4 py-2 text-xs font-semibold text-white"
        >
          {tr('Save profile', 'ذخیره پروفایل')}
        </button>
      </form>

      <div className="rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-6 space-y-4">
        <h2 className="text-sm font-semibold">{tr('Security & Sign-In Methods', 'امنیت و روش‌های ورود')}</h2>

        <div className="flex items-center justify-between rounded-xl border border-[var(--m3-outline-subtle)] p-3.5 text-xs">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[var(--m3-primary)]" />
            <div>
              <div className="font-semibold">{tr('Two-Factor Authentication (2FA)', 'احراز هویت دومرحله‌ای')}</div>
              <div className="text-[11px] text-[var(--m3-text-muted)]">
                {tr('Protect your account with TOTP codes', 'محافظت از حساب با کدهای یک‌بارمصرف')}
              </div>
            </div>
          </div>
          <Switch
            checked={currentUser.mfa}
            onChange={(next) => {
              updateDb((prev) => ({
                ...prev,
                users: prev.users.map((u) => (u.id === currentUser.id ? { ...u, mfa: next } : u)),
              }));
              showToast(next ? tr('2FA enabled', '2FA فعال شد') : tr('2FA disabled', '2FA غیرفعال شد'));
            }}
          />
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[var(--m3-outline-subtle)] p-3.5 text-xs">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 text-[var(--m3-primary)]" />
            <div>
              <div className="font-semibold">{tr('Passkey / Biometrics', 'کلید عبور Passkey')}</div>
              <div className="text-[11px] text-[var(--m3-text-muted)]">
                {tr('Sign in faster with Touch ID or security key', 'ورود سریع‌تر با اثر انگشت یا کلید امنیتی')}
              </div>
            </div>
          </div>
          <Switch
            checked={currentUser.passkey}
            onChange={(next) => {
              updateDb((prev) => ({
                ...prev,
                users: prev.users.map((u) =>
                  u.id === currentUser.id ? { ...u, passkey: next } : u
                ),
              }));
              showToast(tr('Passkey preference updated', 'تنظیم کلید عبور ذخیره شد'));
            }}
          />
        </div>

        <form onSubmit={handleChangePassword} className="flex flex-wrap items-end gap-2 pt-2">
          <div className="flex-1 min-w-[200px]">
            <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
              {tr('Change Password', 'تغییر رمز عبور')}
            </label>
            <input
              type="password"
              dir="ltr"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={tr('Minimum 8 characters', 'حداقل ۸ کاراکتر')}
              className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 font-mono text-xs"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl border border-[var(--m3-outline)] px-4 py-2 text-xs font-semibold hover:border-[var(--m3-primary)]"
          >
            {tr('Update Password', 'تغییر رمز')}
          </button>
        </form>
      </div>
    </div>
  );
};
