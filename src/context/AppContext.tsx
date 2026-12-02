import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createSeedDatabase, DEMO_PASSWORD } from '../domain/seed.ts';
import { isValidDatabaseBackup } from '../domain/logic.ts';
import { pickText, t } from '../domain/i18n.ts';
import type {
  AppDatabase,
  AuditEvent,
  Lang,
  LocalizedText,
  RouteName,
  RouteState,
  Theme,
  User,
} from '../domain/types.ts';

const STORAGE_PREFIX = 'onprem.m3.v5.';

export interface ToastItem {
  id: string;
  message: string;
  problem?: boolean;
  undo?: () => void;
}

interface AppContextValue {
  db: AppDatabase;
  updateDb: (updater: (prev: AppDatabase) => AppDatabase) => void;
  resetDemo: () => void;
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  latinDigits: boolean;
  setLatinDigits: (v: boolean) => void;
  currentUser: User | null;
  isAdmin: boolean;
  isManagerOrAdmin: boolean;
  route: RouteState;
  navigate: (page: RouteName, id?: string, tab?: string) => void;
  login: (
    email: string,
    password: string,
    method?: AuditEvent['auth']
  ) => { ok: boolean; error?: string; user?: User };
  completePasswordChange: (newPassword: string) => void;
  logout: () => void;
  toasts: ToastItem[];
  showToast: (message: string, opts?: { problem?: boolean; undo?: () => void }) => void;
  dismissToast: (id: string) => void;
  addAudit: (
    action: string,
    summary: LocalizedText,
    opts?: {
      method?: AuditEvent['method'];
      result?: AuditEvent['result'];
      auth?: AuditEvent['auth'];
      targetUserId?: string;
      emailOverride?: string;
    }
  ) => void;
  copyToClipboard: (text: string, successMessage?: string) => void;
  downloadFile: (filename: string, content: string, mimeType: string) => void;
  downloadStandaloneHtml: () => Promise<void>;
  tr: (en: string, fa: string) => string;
  loc: (value: LocalizedText | undefined | null) => string;
}

const AppContext = createContext<AppContextValue | null>(null);

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(STORAGE_PREFIX + key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, value);
  } catch {
    // ignore storage quota errors
  }
}

function loadInitialDb(): AppDatabase {
  const raw = readStorage('db');
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (isValidDatabaseBackup(parsed)) {
        const seedFallback = createSeedDatabase();
        return {
          ...parsed,
          settings: {
            ...seedFallback.settings,
            ...parsed.settings,
          },
        };
      }
    } catch {
      // reseed
    }
  }
  return createSeedDatabase();
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<AppDatabase>(() => loadInitialDb());
  const [lang, setLangState] = useState<Lang>(() => (readStorage('lang') === 'fa' ? 'fa' : 'en'));
  const [theme, setThemeState] = useState<Theme>(() => {
    const saved = readStorage('theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return 'light';
  });
  const [latinDigits, setLatinDigitsState] = useState<boolean>(
    () => readStorage('latinDigits') === '1'
  );
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    const saved = readStorage('userId');
    if (saved === '__logged_out__') return null;
    return saved || 'admin';
  });
  const [route, setRoute] = useState<RouteState>({ page: 'dashboard' });
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    writeStorage('db', JSON.stringify(db));
  }, [db]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
    writeStorage('lang', lang);
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    writeStorage('theme', theme);
  }, [theme]);

  useEffect(() => {
    writeStorage('latinDigits', latinDigits ? '1' : '0');
  }, [latinDigits]);

  const currentUser = useMemo(
    () => db.users.find((u) => u.id === currentUserId && u.active) || null,
    [db.users, currentUserId]
  );

  const isAdmin = currentUser?.role === 'admin';
  const isManagerOrAdmin = currentUser?.role === 'admin' || currentUser?.role === 'manager';

  const setLang = useCallback((next: Lang) => setLangState(next), []);
  const toggleLang = useCallback(() => setLangState((prev) => (prev === 'en' ? 'fa' : 'en')), []);
  const setTheme = useCallback((next: Theme) => setThemeState(next), []);
  const toggleTheme = useCallback(
    () => setThemeState((prev) => (prev === 'light' ? 'dark' : 'light')),
    []
  );
  const setLatinDigits = useCallback((v: boolean) => setLatinDigitsState(v), []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, opts?: { problem?: boolean; undo?: () => void }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, ...opts }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, opts?.undo ? 6500 : 4200);
    },
    []
  );

  const updateDb = useCallback((updater: (prev: AppDatabase) => AppDatabase) => {
    setDb((prev) => updater(prev));
  }, []);

  const addAudit = useCallback(
    (
      action: string,
      summary: LocalizedText,
      opts?: {
        method?: AuditEvent['method'];
        result?: AuditEvent['result'];
        auth?: AuditEvent['auth'];
        targetUserId?: string;
        emailOverride?: string;
      }
    ) => {
      setDb((prev) => {
        const actor = prev.users.find((u) => u.id === currentUserId);
        const now = Date.now();
        const event: AuditEvent = {
          id: `evt-${now}-${Math.random().toString(36).slice(2, 6)}`,
          time: now,
          actor: actor?.id || null,
          email: opts?.emailOverride || actor?.email || 'system@onprem.example',
          targetUserId: opts?.targetUserId,
          action,
          summary,
          method: opts?.method || 'PATCH',
          auth: opts?.auth || 'oidc',
          result: opts?.result || 'success',
          duration: 12 + Math.floor(Math.random() * 28),
          ip: '192.0.2.12',
        };
        return { ...prev, audit: [event, ...prev.audit] };
      });
    },
    [currentUserId]
  );

  const navigate = useCallback((page: RouteName, id?: string, tab?: string) => {
    setRoute({ page, id, tab });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const login = useCallback(
    (email: string, password: string, method: AuditEvent['auth'] = 'password') => {
      const normalized = email.trim().toLowerCase();
      const account = db.users.find((u) => u.email.toLowerCase() === normalized);
      if (!account || !account.active || (method === 'password' && account.password !== password)) {
        addAudit('session.login', ['Sign-in rejected', 'ورود رد شد'], {
          method: 'POST',
          result: 'denied',
          auth: method,
          emailOverride: normalized,
        });
        return {
          ok: false,
          error: t(
            lang,
            'Incorrect email or password, or account access is revoked.',
            'ایمیل یا رمز عبور اشتباه است یا دسترسی حساب غیرفعال شده است.'
          ),
        };
      }

      const now = Date.now();
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === account.id ? { ...u, online: true, lastLogin: now, lastActivity: now } : u
        ),
        audit: [
          {
            id: `evt-${now}`,
            time: now,
            actor: account.id,
            email: account.email,
            targetUserId: account.id,
            action: 'session.login',
            summary: [
              `Signed in via ${
                method === 'keycloak'
                  ? 'Keycloak SSO'
                  : method === 'saml'
                  ? 'SAML 2.0 SSO'
                  : method === 'oidc'
                  ? 'OpenID Connect SSO'
                  : method === 'emailOAuth'
                  ? 'Organization Email SSO'
                  : 'Password'
              }`,
              `ورود موفق با ${
                method === 'keycloak'
                  ? 'Keycloak SSO'
                  : method === 'saml'
                  ? 'SAML 2.0 SSO'
                  : method === 'oidc'
                  ? 'OpenID Connect SSO'
                  : method === 'emailOAuth'
                  ? 'ایمیل سازمانی SSO'
                  : 'رمز عبور'
              }`,
            ],
            method: 'POST',
            auth: method,
            result: 'success',
            duration: 14,
            ip: '192.0.2.12',
          },
          ...prev.audit,
        ],
      }));
      setCurrentUserId(account.id);
      writeStorage('userId', account.id);
      setRoute({ page: 'dashboard' });
      return { ok: true, user: account };
    },
    [db.users, lang, addAudit]
  );

  const completePasswordChange = useCallback(
    (newPassword: string) => {
      if (!currentUserId) return;
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === currentUserId
            ? { ...u, password: newPassword, mustChangePassword: false, lastActivity: Date.now() }
            : u
        ),
      }));
      addAudit(
        'profile.password',
        ['Updated temporary password on first sign-in', 'تغییر رمز موقت در اولین ورود'],
        { targetUserId: currentUserId }
      );
      showToast(t(lang, 'Password updated successfully', 'رمز عبور با موفقیت تغییر یافت'));
    },
    [currentUserId, addAudit, showToast, lang]
  );

  const logout = useCallback(() => {
    setCurrentUserId(null);
    writeStorage('userId', '__logged_out__');
    setRoute({ page: 'dashboard' });
  }, []);

  const resetDemo = useCallback(() => {
    const fresh = createSeedDatabase();
    setDb(fresh);
    setCurrentUserId('admin');
    writeStorage('userId', 'admin');
    setRoute({ page: 'dashboard' });
    showToast(t(lang, 'Demo data reset to defaults', 'داده‌های دمو به حالت اولیه بازنشانی شد'));
  }, [lang, showToast]);

  const copyToClipboard = useCallback(
    (text: string, successMessage?: string) => {
      const onSuccess = () =>
        showToast(successMessage || t(lang, 'Copied to clipboard', 'در کلیپ‌بورد کپی شد'));
      const fallbackCopy = () => {
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          ta.style.pointerEvents = 'none';
          document.body.appendChild(ta);
          ta.focus();
          ta.select();
          const ok = document.execCommand('copy');
          ta.remove();
          if (ok) {
            onSuccess();
          } else {
            showToast(t(lang, 'Copy failed — select manually', 'کپی خودکار ناموفق بود'), {
              problem: true,
            });
          }
        } catch {
          showToast(t(lang, 'Copy failed — select manually', 'کپی خودکار ناموفق بود'), {
            problem: true,
          });
        }
      };
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(onSuccess, fallbackCopy);
      } else {
        fallbackCopy();
      }
    },
    [lang, showToast]
  );

  const downloadFile = useCallback((filename: string, content: string, mimeType: string) => {
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15_000);
  }, []);

  const downloadStandaloneHtml = useCallback(async () => {
    const filename = 'on-premise-ai-v1.3.html';
    try {
      if (document.documentElement.dataset.standalone === '1') {
        const clone = document.documentElement.cloneNode(true) as HTMLElement;
        const rootEl = clone.querySelector('#root');
        if (rootEl) rootEl.innerHTML = '';
        downloadFile(filename, `<!doctype html>\n${clone.outerHTML}`, 'text/html;charset=utf-8');
        showToast(t(lang, 'Standalone HTML downloaded', 'فایل HTML مستقل دانلود شد'));
        return;
      }
      const baseUrl = (import.meta.env.BASE_URL || './').replace(/\/?$/, '/');
      const res = await fetch(`${baseUrl}${filename}`);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const htmlContent = await res.text();
      downloadFile(filename, htmlContent, 'text/html;charset=utf-8');
      showToast(t(lang, 'Standalone HTML downloaded', 'فایل HTML مستقل دانلود شد'));
    } catch {
      showToast(
        t(lang, 'Could not download standalone HTML', 'دانلود فایل HTML با خطا مواجه شد'),
        { problem: true }
      );
    }
  }, [downloadFile, lang, showToast]);

  const tr = useCallback((en: string, fa: string) => t(lang, en, fa), [lang]);
  const loc = useCallback((val: LocalizedText | undefined | null) => pickText(val, lang), [lang]);

  void DEMO_PASSWORD;

  const value = useMemo<AppContextValue>(
    () => ({
      db,
      updateDb,
      resetDemo,
      lang,
      setLang,
      toggleLang,
      theme,
      setTheme,
      toggleTheme,
      latinDigits,
      setLatinDigits,
      currentUser,
      isAdmin,
      isManagerOrAdmin,
      route,
      navigate,
      login,
      completePasswordChange,
      logout,
      toasts,
      showToast,
      dismissToast,
      addAudit,
      copyToClipboard,
      downloadFile,
      downloadStandaloneHtml,
      tr,
      loc,
    }),
    [
      db,
      updateDb,
      resetDemo,
      lang,
      setLang,
      toggleLang,
      theme,
      setTheme,
      toggleTheme,
      latinDigits,
      setLatinDigits,
      currentUser,
      isAdmin,
      isManagerOrAdmin,
      route,
      navigate,
      login,
      completePasswordChange,
      logout,
      toasts,
      showToast,
      dismissToast,
      addAudit,
      copyToClipboard,
      downloadFile,
      downloadStandaloneHtml,
      tr,
      loc,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
