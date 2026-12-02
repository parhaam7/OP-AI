import React, { useState } from 'react';
import { Building2, Lock } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { ACCOUNT_ROLE_LABELS } from '../domain/i18n.ts';
import { PageHeader, Switch } from '../components/ui/Primitives.tsx';

export const ProfilePage: React.FC = () => {
  const {
    db,
    updateDb,
    currentUser,
    addAudit,
    showToast,
    lang,
    latinDigits,
    setLatinDigits,
    tr,
    loc,
  } = useApp();

  const [displayName, setDisplayName] = useState(currentUser ? loc(currentUser.name) : '');
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');

  if (!currentUser) return null;
  const group = db.groups.find((g) => g.id === currentUser.groupId);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    updateDb((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === currentUser.id
          ? {
              ...u,
              name: Array.isArray(u.name)
                ? lang === 'fa'
                  ? [u.name[0], displayName.trim()]
                  : [displayName.trim(), u.name[1]]
                : displayName.trim(),
            }
          : u
      ),
    }));
    showToast(tr('Profile updated', 'پروفایل به‌روزرسانی شد'));
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (curPw !== currentUser.password) {
      showToast(tr('Current password is incorrect.', 'رمز عبور فعلی اشتباه است.'), { problem: true });
      return;
    }
    if (newPw.length < 8) {
      showToast(tr('New password must be at least 8 characters.', 'رمز جدید باید حداقل ۸ کاراکتر باشد.'), {
        problem: true,
      });
      return;
    }
    updateDb((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === currentUser.id ? { ...u, password: newPw } : u
      ),
    }));
    addAudit('profile.password', ['Changed account password', 'تغییر رمز عبور حساب'], {
      targetUserId: currentUser.id,
    });
    setCurPw('');
    setNewPw('');
    showToast(tr('Password changed successfully', 'رمز عبور با موفقیت تغییر یافت'));
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={tr('My Account', 'حساب من')}
        subtitle={`${currentUser.email} · ${loc(ACCOUNT_ROLE_LABELS[currentUser.role])} · ${loc(group?.name)}`}
      />

      {/* Profile Identity */}
      <form
        onSubmit={handleSaveName}
        className="m3-card p-6 space-y-4"
      >
        <h2 className="text-sm font-semibold">{tr('Profile & Display', 'پروفایل و نمایش')}</h2>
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
              {loc(group?.name) || '–'}
            </div>
          </div>
        </div>

        {lang === 'fa' && (
          <div className="flex items-center justify-between rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3.5 py-2.5 text-xs">
            <span>{tr('Use Latin digits (0-9) in Persian UI', 'نمایش اعداد لاتین (0-9) در رابط فارسی')}</span>
            <Switch checked={latinDigits} onChange={setLatinDigits} />
          </div>
        )}

        <button
          type="submit"
          className="m3-btn-filled px-4 py-2 text-xs font-semibold"
        >
          {tr('Save Profile', 'ذخیره پروفایل')}
        </button>
      </form>

      {/* Organizational SSO Status */}
      <div className="m3-card p-6 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Building2 className="h-4 w-4 text-[var(--m3-primary)]" />
            <div>
              <div className="text-xs font-semibold">
                {tr('Organizational Single Sign-On (SSO)', 'ورود سازمانی یکپارچه (SSO)')}
              </div>
              <div className="text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                {db.settings.issuer || 'https://sso.onprem.example'} · {currentUser.email}
              </div>
            </div>
          </div>
          <span
            className={`text-xs font-semibold ${
              currentUser.oidcLinked !== false ? 'text-[var(--m3-success)]' : 'text-[var(--m3-text-muted)]'
            }`}
          >
            {currentUser.oidcLinked !== false ? tr('Connected', 'متصل') : tr('Local account', 'حساب محلی')}
          </span>
        </div>
      </div>

      {/* Password Update */}
      <form
        onSubmit={handleChangePassword}
        className="m3-card p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Lock className="h-4 w-4 text-[var(--m3-primary)]" />
          <span>{tr('Change Password', 'تغییر رمز عبور')}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
              {tr('Current Password', 'رمز عبور فعلی')}
            </label>
            <input
              type="password"
              dir="ltr"
              required
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--m3-text-secondary)]">
              {tr('New Password', 'رمز عبور جدید')}
            </label>
            <input
              type="password"
              dir="ltr"
              required
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs"
            />
          </div>
        </div>
        <button
          type="submit"
          className="m3-btn-tonal px-4 py-2 text-xs font-semibold"
        >
          {tr('Update Password', 'تغییر رمز عبور')}
        </button>
      </form>
    </div>
  );
};
