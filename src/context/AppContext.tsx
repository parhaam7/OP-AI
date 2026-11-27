import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createSeedDatabase, DEMO_PASSWORD } from '../domain/seed.ts';
import {
  createNotificationItem,
  getEffectiveNotificationPrefs,
  getUnreadNotificationCount,
  isNotificationCategoryEnabled,
  isValidDatabaseBackup,
} from '../domain/logic.ts';
import { pickText, t } from '../domain/i18n.ts';
import type {
  AppDatabase,
  AuditEvent,
  Lang,
  LocalizedText,
  NotificationAudience,
  NotificationCategory,
  NotificationPreferences,
  NotificationSeverity,
  RouteName,
  RouteState,
  Theme,
  User,
} from '../domain/types.ts';

const STORAGE_PREFIX = 'onprem.m3.v4.';

export interface ToastItem {
  id: string;
  message: string;
  problem?: boolean;
  undo?: () => void;
}

export interface PushNotificationInput {
  category: NotificationCategory;
  severity: NotificationSeverity;
  audience?: NotificationAudience;
  targetUserId?: string;
  title: LocalizedText;
  body: LocalizedText;
  actionLabel?: LocalizedText;
  actionRoute?: RouteState;
  forceToast?: boolean;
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
  unreadNotificationCount: number;
  notificationPrefs: NotificationPreferences;
  pushNotification: (input: PushNotificationInput) => void;
  markNotificationRead: (id: string, read?: boolean) => void;
  markAllNotificationsRead: () => void;
  dismissNotification: (id: string) => void;
  clearReadNotifications: () => void;
  updateNotificationPrefs: (patch: Partial<NotificationPreferences>) => void;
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
  copyToClipboard: (text: string) => void;
  downloadFile: (filename: string, content: string, mimeType: string) => void;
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

function migrateRoleCopy(text: string): string {
  return text
    .replace(/\bRoles\b/g, 'Rules')
    .replace(/\bRole\b/g, 'Rule')
    .replace(/\broles\b/g, 'rules')
    .replace(/\brole\b/g, 'rule')
    .replace(/نقش‌های/g, 'قوانین')
    .replace(/نقش‌ها/g, 'قوانین')
    .replace(/نقش/g, 'قانون');
}

function migrateLocalizedRoleCopy(val: LocalizedText): LocalizedText {
  if (Array.isArray(val)) {
    return [migrateRoleCopy(val[0]), migrateRoleCopy(val[1])];
  }
  return migrateRoleCopy(val);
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
          roles: parsed.roles.map((r) => ({
            ...r,
            notes: r.notes ? migrateRoleCopy(r.notes) : r.notes,
          })),
          audit: parsed.audit.map((evt) => ({
            ...evt,
            action: evt.action.startsWith('role.') ? `rule.${evt.action.slice(5)}` : evt.action,
            summary: migrateLocalizedRoleCopy(evt.summary),
          })),
          notifications: (Array.isArray(parsed.notifications)
            ? parsed.notifications
            : seedFallback.notifications
          ).map((n) => ({
            ...n,
            title: migrateLocalizedRoleCopy(n.title),
            body: migrateLocalizedRoleCopy(n.body),
            actionLabel: n.actionLabel ? migrateLocalizedRoleCopy(n.actionLabel) : n.actionLabel,
          })),
          settings: {
            ...seedFallback.settings,
            ...parsed.settings,
            notificationPrefs: getEffectiveNotificationPrefs(parsed.settings?.notificationPrefs),
          },
        };
      }
    } catch {
      // reseed
    }
  }
  return createSeedDatabase();
}

function deriveNotificationCategoryFromAudit(action: string): NotificationCategory | null {
  if (
    action.startsWith('rule.priority') ||
    action.startsWith('role.priority') ||
    action.startsWith('key.') ||
    action === 'session.login'
  ) {
    return 'security';
  }
  if (action.startsWith('source.')) return 'health';
  if (action.startsWith('rule.') || action.startsWith('role.')) return 'schedule';
  if (action.startsWith('user.balance') || action.startsWith('user.quota')) return 'quota';
  if (action.startsWith('settings.')) return 'system';
  return null;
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
  // Default signed-in as Admin for immediate frictionless exploration; user can Sign Out to test Auth flow anytime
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

  const notificationPrefs = useMemo(
    () => getEffectiveNotificationPrefs(db.settings.notificationPrefs),
    [db.settings.notificationPrefs]
  );

  const unreadNotificationCount = useMemo(
    () => getUnreadNotificationCount(db.notifications, currentUser),
    [db.notifications, currentUser]
  );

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

  const pushNotification = useCallback(
    (input: PushNotificationInput) => {
      setDb((prev) => {
        const prefs = getEffectiveNotificationPrefs(prev.settings.notificationPrefs);
        if (!isNotificationCategoryEnabled(input.category, prefs)) return prev;
        const item = createNotificationItem({
          category: input.category,
          severity: input.severity,
          audience: input.audience ?? 'admin',
          targetUserId: input.targetUserId,
          title: input.title,
          body: input.body,
          actionLabel: input.actionLabel,
          actionRoute: input.actionRoute,
        });
        return {
          ...prev,
          notifications: [item, ...(prev.notifications || [])].slice(0, 80),
        };
      });
      if (input.forceToast || notificationPrefs.liveToasts) {
        const msg = pickText(input.title, lang);
        if (input.forceToast) {
          showToast(msg, { problem: input.severity === 'critical' });
        }
      }
    },
    [lang, notificationPrefs.liveToasts, showToast]
  );

  const markNotificationRead = useCallback((id: string, read = true) => {
    setDb((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).map((n) => (n.id === id ? { ...n, read } : n)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setDb((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const dismissNotification = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).filter((n) => n.id !== id),
    }));
  }, []);

  const clearReadNotifications = useCallback(() => {
    setDb((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).filter((n) => !n.read),
    }));
  }, []);

  const updateNotificationPrefs = useCallback((patch: Partial<NotificationPreferences>) => {
    setDb((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        notificationPrefs: {
          ...getEffectiveNotificationPrefs(prev.settings.notificationPrefs),
          ...patch,
        },
      },
    }));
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
          auth: opts?.auth || 'password',
          result: opts?.result || 'success',
          duration: 12 + Math.floor(Math.random() * 28),
          ip: '192.0.2.12',
        };

        // Also emit a structured real-time notification when relevant & enabled
        let nextNotifications = prev.notifications || [];
        const cat = deriveNotificationCategoryFromAudit(action);
        const prefs = getEffectiveNotificationPrefs(prev.settings.notificationPrefs);
        if (cat && action !== 'session.login' && isNotificationCategoryEnabled(cat, prefs)) {
          const notif = createNotificationItem({
            category: cat,
            severity: opts?.result === 'denied' || opts?.result === 'error' ? 'warning' : 'info',
            audience: opts?.targetUserId ? 'all' : 'admin',
            targetUserId: opts?.targetUserId,
            title: summary,
            body: [
              `Triggered by ${actor ? pickText(actor.name, 'en') : event.email} · ${action}`,
              `انجام‌شده توسط ${actor ? pickText(actor.name, 'fa') : event.email} · ${action}`,
            ],
            actionLabel: action.startsWith('rule.') || action.startsWith('role.')
              ? ['View rules', 'مشاهده قوانین']
              : action.startsWith('source.')
              ? ['View models', 'مشاهده مدل‌ها']
              : action.startsWith('key.')
              ? ['View keys', 'مشاهده کلیدها']
              : undefined,
            actionRoute: action.startsWith('rule.') || action.startsWith('role.')
              ? { page: 'roles' }
              : action.startsWith('source.')
              ? { page: 'models' }
              : action.startsWith('key.')
              ? { page: 'keys' }
              : undefined,
            now,
          });
          nextNotifications = [notif, ...nextNotifications].slice(0, 80);
        }

        return { ...prev, audit: [event, ...prev.audit], notifications: nextNotifications };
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
            summary: [`Signed in via ${method}`, `ورود موفق با ${method}`],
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
    (text: string) => {
      const onSuccess = () =>
        showToast(t(lang, 'Copied to clipboard', 'در کلیپ‌بورد کپی شد'));
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(onSuccess, () => {
          showToast(t(lang, 'Copy failed — select manually', 'کپی خودکار ناموفق بود'), {
            problem: true,
          });
        });
      } else {
        onSuccess();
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
      unreadNotificationCount,
      notificationPrefs,
      pushNotification,
      markNotificationRead,
      markAllNotificationsRead,
      dismissNotification,
      clearReadNotifications,
      updateNotificationPrefs,
      addAudit,
      copyToClipboard,
      downloadFile,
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
      unreadNotificationCount,
      notificationPrefs,
      pushNotification,
      markNotificationRead,
      markAllNotificationsRead,
      dismissNotification,
      clearReadNotifications,
      updateNotificationPrefs,
      addAudit,
      copyToClipboard,
      downloadFile,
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
