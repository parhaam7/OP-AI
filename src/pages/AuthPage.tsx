import React, { useState } from 'react';
import {
  KeyRound,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  UserPlus,
  Globe,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { DEMO_PASSWORD } from '../domain/seed.ts';
import { ACCOUNT_ROLE_LABELS } from '../domain/i18n.ts';

export const AuthPage: React.FC = () => {
  const {
    db,
    updateDb,
    lang,
    toggleLang,
    theme,
    toggleTheme,
    login,
    addAudit,
    showToast,
    tr,
    loc,
  } = useApp();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('admin@onprem.example');
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [fullName, setFullName] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(!db.settings.enforceAgreement);
  const [error, setError] = useState('');

  const demoPersonas = [
    db.users.find((u) => u.id === 'admin'),
    db.users.find((u) => u.id === 'parham'),
    db.users.find((u) => u.id === 'sara'),
    db.users.find((u) => u.id === 'nima'),
  ].filter((u): u is NonNullable<typeof u> => Boolean(u));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (db.settings.enforceAgreement && !acceptedTerms) {
      setError(
        tr(
          'Please accept the workspace agreement before continuing.',
          'لطفاً پیش از ادامه، توافق‌نامهٔ محیط کار را بپذیرید.'
        )
      );
      return;
    }

    if (mode === 'register') {
      const normalized = email.trim().toLowerCase();
      if (!normalized || !fullName.trim() || password.length < 8) {
        setError(
          tr(
            'Enter your name, email, and a password of at least 8 characters.',
            'نام، ایمیل و رمز عبور حداقل ۸ کاراکتری وارد کنید.'
          )
        );
        return;
      }
      if (db.users.some((u) => u.email.toLowerCase() === normalized)) {
        setError(tr('An account with this email already exists.', 'حسابی با این ایمیل از قبل وجود دارد.'));
        return;
      }
      const newId = `u-${Date.now()}`;
      const now = Date.now();
      updateDb((prev) => ({
        ...prev,
        users: [
          ...prev.users,
          {
            id: newId,
            email: normalized,
            handle: normalized.split('@')[0],
            name: [fullName.trim(), fullName.trim()],
            role: 'user',
            groupId: prev.groups[1]?.id || prev.groups[0]?.id || 'grp-eng',
            active: true,
            online: true,
            lastActivity: now,
            lastLogin: now,
            password,
            concurrency: prev.settings.defaultConcurrency,
            rpm: prev.settings.defaultRpm,
            balance: 0,
            ledger: [],
            attributes: {},
            notes: 'Self-registered demo user',
            mfa: false,
            passkey: false,
            identity: true,
            created: now,
          },
        ],
      }));
      addAudit('user.register', [`Registered ${normalized}`, `ثبت‌نام کاربر ${normalized}`], {
        method: 'POST',
        targetUserId: newId,
        emailOverride: normalized,
      });
      showToast(tr('Account created. You can now sign in.', 'حساب ایجاد شد. اکنون وارد شوید.'));
      setMode('login');
      return;
    }

    const res = login(email, password, 'password');
    if (!res.ok && res.error) {
      setError(res.error);
    }
  };

  const quickSso = (method: 'emailOAuth' | 'oidc' | 'passkey') => {
    const res = login('sara@onprem.example', DEMO_PASSWORD, method);
    if (!res.ok && res.error) setError(res.error);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--m3-bg)] text-[var(--m3-text)]">
      {/* Top bar */}
      <div className="flex items-center justify-between px-6 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--m3-primary)] text-sm font-bold text-white">
            AI
          </div>
          <div>
            <div className="font-display text-sm font-bold">{db.settings.siteName}</div>
            <div className="text-[11px] text-[var(--m3-text-muted)]">
              {tr('On-Premise AI Access Portal · v1.2', 'پرتال دسترسی هوش مصنوعی درون‌سازمانی · نسخه ۱.۲')}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            className="m3-btn-outlined inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'فارسی' : 'English'}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="m3-icon-btn border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)]"
            aria-label={tr('Toggle theme', 'تغییر پوسته')}
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main centered M3 card */}
      <div className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-md space-y-5">
          {db.settings.announcement && (
            <div className="rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-primary-container)] px-4 py-3 text-xs text-[var(--m3-on-primary-container)]">
              {db.settings.announcement}
            </div>
          )}

          <div className="m3-card p-6 sm:p-7">
            <h1 className="font-display text-2xl font-bold tracking-tight">
              {mode === 'login'
                ? tr('Sign in to your workspace', 'ورود به محیط کار')
                : tr('Create an account', 'ساخت حساب کاربری')}
            </h1>
            <p className="mt-1 text-xs text-[var(--m3-text-secondary)]">
              {mode === 'login'
                ? tr(
                    'Access your assigned AI rules, personal API keys, and live usage.',
                    'دسترسی به قوانین هوش مصنوعی، کلیدهای شخصی API و مصرف لحظه‌ای.'
                  )
                : tr(
                    'Demo registration creates a standard member account.',
                    'ثبت‌نام دمو یک حساب کاربر عادی ایجاد می‌کند.'
                  )}
            </p>

            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-[var(--m3-error-bg)] px-3.5 py-2.5 text-xs text-[var(--m3-error)]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--m3-text-secondary)]">
                    {tr('Full name', 'نام و نام خانوادگی')}
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={tr('e.g. Mina Rostami', 'مثلاً مینا رستمی')}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--m3-primary)]"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--m3-text-secondary)]">
                  {tr('Work email', 'ایمیل سازمانی')}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--m3-text-muted)]" />
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] py-2.5 ps-10 pe-3.5 font-mono text-sm outline-none focus:border-[var(--m3-primary)]"
                  />
                </div>
              </div>

              {(db.settings.password || mode === 'register') && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--m3-text-secondary)]">
                    {tr('Password', 'رمز عبور')}
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--m3-text-muted)]" />
                    <input
                      type="password"
                      required
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] py-2.5 ps-10 pe-3.5 font-mono text-sm outline-none focus:border-[var(--m3-primary)]"
                    />
                  </div>
                </div>
              )}

              {db.settings.enforceAgreement && (
                <label className="flex items-start gap-2.5 rounded-xl bg-[var(--m3-surface-low)] p-3 text-xs text-[var(--m3-text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-[var(--m3-primary)]"
                  />
                  <span>
                    {tr('I agree to the workspace policy:', 'توافق‌نامهٔ استفاده را می‌پذیرم:')}{' '}
                    <span className="text-[var(--m3-text)]">{db.settings.agreement}</span>
                  </span>
                </label>
              )}

              <button
                type="submit"
                className="m3-btn-filled w-full py-2.5 text-sm font-semibold"
              >
                {mode === 'login' ? tr('Sign in', 'ورود') : tr('Create account', 'ایجاد حساب')}
              </button>
            </form>

            {/* Conditional Enterprise SSO & Passkeys */}
            {mode === 'login' &&
              (db.settings.emailOAuth || db.settings.oidc || db.settings.passkeys) && (
                <div className="mt-5 space-y-2 border-t border-[var(--m3-outline-subtle)] pt-4">
                  <div className="text-center text-[11px] font-medium text-[var(--m3-text-muted)]">
                    {tr('Or continue with enterprise sign-in', 'یا ورود با روش‌های سازمانی')}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {db.settings.emailOAuth && (
                      <button
                        type="button"
                        onClick={() => quickSso('emailOAuth')}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs font-medium hover:border-[var(--m3-primary)]"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        <span>{tr('Org Email OAuth', 'ایمیل سازمانی')}</span>
                      </button>
                    )}
                    {db.settings.oidc && (
                      <button
                        type="button"
                        onClick={() => quickSso('oidc')}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs font-medium hover:border-[var(--m3-primary)]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>{tr('OIDC SSO', 'ورود یکپارچه OIDC')}</span>
                      </button>
                    )}
                    {db.settings.passkeys && (
                      <button
                        type="button"
                        onClick={() => quickSso('passkey')}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3 py-2 text-xs font-medium hover:border-[var(--m3-primary)] sm:col-span-2"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>{tr('Sign in with Passkey', 'ورود با کلید عبور (Passkey)')}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

            {db.settings.registration && (
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode(mode === 'login' ? 'register' : 'login');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--m3-primary)] hover:underline"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>
                    {mode === 'login'
                      ? tr('Create a new member account', 'ساخت حساب کاربری جدید')
                      : tr('Back to sign in', 'بازگشت به صفحه ورود')}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Instant Demo Persona Switcher */}
          <div className="m3-card p-5">
            <div className="mb-2.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--m3-text)]">
                {tr('Quick Demo Sign-In', 'ورود سریع دمو')}
              </span>
              <span className="font-mono text-[11px] text-[var(--m3-text-muted)] ltr-isolate">
                {DEMO_PASSWORD}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {demoPersonas.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setEmail(u.email);
                    setPassword(u.password);
                    login(u.email, u.password, 'password');
                  }}
                  className="flex flex-col items-start rounded-xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] px-3 py-2 text-start transition-colors hover:border-[var(--m3-primary)]"
                >
                  <span className="text-xs font-semibold text-[var(--m3-text)]">{loc(u.name)}</span>
                  <span className="text-[11px] text-[var(--m3-text-secondary)]">
                    {loc(ACCOUNT_ROLE_LABELS[u.role])}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const FirstLoginPasswordGate: React.FC = () => {
  const { currentUser, completePasswordChange, logout, tr, loc } = useApp();
  const [nextPw, setNextPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [err, setErr] = useState('');

  if (!currentUser) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (nextPw.length < 8) {
      setErr(tr('Choose a password with at least 8 characters.', 'رمز عبور باید حداقل ۸ کاراکتر باشد.'));
      return;
    }
    if (nextPw !== confirmPw) {
      setErr(tr('Passwords do not match.', 'رمز عبور و تکرار آن یکسان نیستند.'));
      return;
    }
    completePasswordChange(nextPw);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--m3-bg)] p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)] p-6">
        <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]">
          <CheckCircle2 className="h-5 w-5" />
        </div>
        <h1 className="text-lg font-semibold text-[var(--m3-text)]">
          {tr('Set your personal password', 'رمز عبور شخصی خود را تعیین کنید')}
        </h1>
        <p className="mt-1 text-xs text-[var(--m3-text-secondary)]">
          {tr(
            `Welcome ${loc(currentUser.name)}. You signed in with a temporary password — choose a permanent one to continue.`,
            `${loc(currentUser.name)} خوش آمدید. با رمز موقت وارد شدید؛ برای ادامه یک رمز دائمی انتخاب کنید.`
          )}
        </p>

        {err && (
          <div className="mt-4 rounded-xl bg-[var(--m3-error-bg)] px-3 py-2 text-xs text-[var(--m3-error)]">
            {err}
          </div>
        )}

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
              className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3.5 py-2.5 font-mono text-sm outline-none focus:border-[var(--m3-primary)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--m3-text-secondary)]">
              {tr('Confirm password', 'تکرار رمز عبور')}
            </label>
            <input
              type="password"
              dir="ltr"
              required
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              className="w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-low)] px-3.5 py-2.5 font-mono text-sm outline-none focus:border-[var(--m3-primary)]"
            />
          </div>
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={logout}
              className="text-xs font-medium text-[var(--m3-text-secondary)] hover:underline"
            >
              {tr('Sign out', 'خروج')}
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[var(--m3-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--m3-primary-hover)]"
            >
              {tr('Save & continue', 'ذخیره و ادامه')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
