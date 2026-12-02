import React, { useState } from 'react';
import {
  Activity,
  Bot,
  Box,
  Cpu,
  Download,
  FileSearch,
  KeyRound,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Shield,
  Sun,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { ACCOUNT_ROLE_LABELS, formatNum } from '../domain/i18n.ts';
import type { RouteName } from '../domain/types.ts';
import { getActiveRolesForUser } from '../domain/logic.ts';

interface NavItem {
  page: RouteName;
  label: string;
  icon: React.ReactNode;
  badge?: string;
}

export const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    db,
    currentUser,
    isAdmin,
    isManagerOrAdmin,
    route,
    navigate,
    logout,
    lang,
    toggleLang,
    theme,
    toggleTheme,
    latinDigits,
    toasts,
    dismissToast,
    downloadStandaloneHtml,
    tr,
    loc,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const onlineUsersCount = db.users.filter((u) => u.active && u.online).length;
  const userActiveRulesCount = currentUser
    ? getActiveRolesForUser(db, currentUser.id).length
    : 0;

  const primaryNav: NavItem[] = isManagerOrAdmin
    ? [
        {
          page: 'dashboard',
          label: tr('Dashboard', 'داشبورد'),
          icon: <LayoutDashboard className="h-[18px] w-[18px]" />,
        },
        {
          page: 'roles',
          label: tr('Rules', 'قوانین'),
          icon: <Shield className="h-[18px] w-[18px]" />,
          badge: formatNum(db.roles.length, lang, latinDigits),
        },
        {
          page: 'models',
          label: tr('Models', 'مدل‌ها'),
          icon: <Cpu className="h-[18px] w-[18px]" />,
        },
        {
          page: 'users',
          label: tr('Users', 'کاربران'),
          icon: <Users className="h-[18px] w-[18px]" />,
          badge: formatNum(onlineUsersCount, lang, latinDigits),
        },
        {
          page: 'usage',
          label: tr('Current Usage', 'مصرف جاری'),
          icon: <Activity className="h-[18px] w-[18px]" />,
        },
      ]
    : [
        {
          page: 'dashboard',
          label: tr('My Home', 'خانه من'),
          icon: <LayoutDashboard className="h-[18px] w-[18px]" />,
        },
        {
          page: 'my-rules',
          label: tr('My Rules', 'قوانین من'),
          icon: <Shield className="h-[18px] w-[18px]" />,
          badge: formatNum(userActiveRulesCount, lang, latinDigits),
        },
        {
          page: 'my-models',
          label: tr('My Models', 'مدل‌های من'),
          icon: <Cpu className="h-[18px] w-[18px]" />,
        },
        {
          page: 'keys',
          label: tr('My Keys', 'کلیدهای من'),
          icon: <KeyRound className="h-[18px] w-[18px]" />,
        },
        {
          page: 'usage',
          label: tr('My Usage', 'مصرف من'),
          icon: <Activity className="h-[18px] w-[18px]" />,
        },
        {
          page: 'profile',
          label: tr('My Account', 'حساب من'),
          icon: <UserCircle2 className="h-[18px] w-[18px]" />,
        },
      ];

  const secondaryNav: NavItem[] = isManagerOrAdmin
    ? [
        ...(currentUser?.role === 'manager'
          ? [
              {
                page: 'my-rules' as RouteName,
                label: tr('My Rules', 'قوانین من'),
                icon: <Shield className="h-[18px] w-[18px]" />,
              },
              {
                page: 'my-models' as RouteName,
                label: tr('My Models', 'مدل‌های من'),
                icon: <Cpu className="h-[18px] w-[18px]" />,
              },
              {
                page: 'keys' as RouteName,
                label: tr('My Keys', 'کلیدهای من'),
                icon: <KeyRound className="h-[18px] w-[18px]" />,
              },
            ]
          : []),
        {
          page: 'audit',
          label: tr('Audit Log', 'گزارش ممیزی'),
          icon: <FileSearch className="h-[18px] w-[18px]" />,
        },
        ...(isAdmin
          ? [
              {
                page: 'settings' as RouteName,
                label: tr('Settings', 'تنظیمات'),
                icon: <Settings className="h-[18px] w-[18px]" />,
              },
            ]
          : []),
        {
          page: 'profile',
          label: tr('Account', 'حساب کاربری'),
          icon: <UserCircle2 className="h-[18px] w-[18px]" />,
        },
      ]
    : [];

  const isActive = (page: RouteName) => {
    if (route.page === page) return true;
    if (page === 'roles' && (route.page === 'role-detail' || route.page === 'role-wizard')) return true;
    if (page === 'users' && route.page === 'user-detail') return true;
    if (page === 'models' && route.page === 'model-detail') return true;
    return false;
  };

  const handleNav = (page: RouteName) => {
    navigate(page);
    setMobileMenuOpen(false);
  };

  const renderNavButton = (item: NavItem) => {
    const active = isActive(item.page);
    return (
      <button
        key={item.page}
        type="button"
        onClick={() => handleNav(item.page)}
        className={`group flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-[13.5px] font-medium transition-all ${
          active
            ? 'bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)] font-semibold'
            : 'text-[var(--m3-text-secondary)] hover:bg-[var(--m3-surface-high)]/70 hover:text-[var(--m3-text)]'
        }`}
      >
        <span
          className={
            active
              ? 'text-[var(--m3-on-secondary-container)]'
              : 'text-[var(--m3-text-muted)] group-hover:text-[var(--m3-text)]'
          }
        >
          {item.icon}
        </span>
        <span className="flex-1 truncate text-start">{item.label}</span>
        {item.badge && (
          <span
            className={`font-mono text-[11px] tabular-nums ${
              active
                ? 'font-semibold text-[var(--m3-on-secondary-container)]'
                : 'text-[var(--m3-text-muted)]'
            }`}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand Lockup */}
      <div className="flex items-center justify-between px-5 py-5">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-3 text-start"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--m3-primary)] text-[var(--m3-on-primary)] shadow-sm">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1">
              <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
              <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="font-display truncate text-[15px] font-bold tracking-tight text-[var(--m3-text)]">
              {db.settings.siteName}
            </div>
            <div className="truncate text-[11px] text-[var(--m3-text-muted)]">
              {tr('Release v1.3 · Material Design 3', 'نسخه ۱.۳ · متریال دیزاین ۳')}
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-full p-2 text-[var(--m3-text-muted)] hover:bg-[var(--m3-surface-high)] lg:hidden"
          aria-label={tr('Close menu', 'بستن منو')}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Drawer Sections */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-1">
        <div className="space-y-1">
          <div className="px-4 pb-1.5 text-[11px] font-semibold tracking-wider text-[var(--m3-text-muted)] uppercase">
            {isManagerOrAdmin ? tr('Workspace', 'مدیریت سامانه') : tr('My Workspace', 'فضای شخصی')}
          </div>
          {primaryNav.map(renderNavButton)}
        </div>

        {(db.settings.enableLocalModelsSlot || db.settings.enableIsolatedAgentsSlot) && (
          <div className="space-y-1">
            <div className="px-4 pb-1.5 text-[11px] font-semibold tracking-wider text-[var(--m3-text-muted)] uppercase">
              {tr('Modules', 'ماژول‌ها')}
            </div>
            {db.settings.enableLocalModelsSlot && (
              <div className="flex items-center gap-3 rounded-full px-4 py-2 text-xs text-[var(--m3-text-muted)]">
                <Box className="h-4 w-4" />
                <span>{tr('Local Models (Preview)', 'مدل‌های محلی')}</span>
              </div>
            )}
            {db.settings.enableIsolatedAgentsSlot && (
              <div className="flex items-center gap-3 rounded-full px-4 py-2 text-xs text-[var(--m3-text-muted)]">
                <Bot className="h-4 w-4" />
                <span>{tr('Isolated Agents (Preview)', 'عامل‌های ایزوله')}</span>
              </div>
            )}
          </div>
        )}

        {secondaryNav.length > 0 && (
          <div className="space-y-1 border-t border-[var(--m3-outline-subtle)] pt-4">
            <div className="px-4 pb-1.5 text-[11px] font-semibold tracking-wider text-[var(--m3-text-muted)] uppercase">
              {tr('Governance', 'حاکمیت و تنظیمات')}
            </div>
            {secondaryNav.map(renderNavButton)}
          </div>
        )}
      </nav>

      {/* Signed-In User Card */}
      {currentUser && (
        <div className="p-3">
          <div className="flex items-center gap-3 rounded-2xl bg-[var(--m3-surface-high)]/65 p-3">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--m3-primary-container)] text-xs font-bold text-[var(--m3-on-primary-container)]">
              {loc(currentUser.name).slice(0, 2).toUpperCase()}
              <span className="absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-[var(--m3-surface)] bg-[var(--m3-success)]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-[var(--m3-text)]">
                {loc(currentUser.name)}
              </div>
              <div className="truncate text-[11px] text-[var(--m3-text-muted)]">
                {loc(ACCOUNT_ROLE_LABELS[currentUser.role])}
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              title={tr('Sign out', 'خروج')}
              aria-label={tr('Sign out', 'خروج')}
              className="rounded-full p-2 text-[var(--m3-text-muted)] transition-colors hover:bg-[var(--m3-error-bg)] hover:text-[var(--m3-error)]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--m3-bg)] text-[var(--m3-text)]">
      {/* Desktop Navigation Drawer */}
      <aside className="hidden w-[272px] shrink-0 border-e border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 h-full w-72 bg-[var(--m3-surface-low)] shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* M3 Top App Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-surface)]/92 px-4 backdrop-blur-md sm:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-full p-2 text-[var(--m3-text-secondary)] hover:bg-[var(--m3-surface-high)] lg:hidden"
              aria-label={tr('Open menu', 'باز کردن منو')}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 text-xs text-[var(--m3-text-muted)] sm:flex">
              <span className="font-mono text-[11.5px] text-[var(--m3-text-secondary)] ltr-isolate">
                {db.settings.gateway}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Download Standalone HTML */}
            <button
              type="button"
              data-testid="download-html-btn"
              onClick={downloadStandaloneHtml}
              className="m3-btn-outlined inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-2 text-xs"
              title={tr(
                'Download self-contained standalone HTML file',
                'دانلود فایل HTML مستقل و آفلاین'
              )}
            >
              <Download className="h-3.5 w-3.5 shrink-0 text-[var(--m3-primary)]" />
              <span className="hidden sm:inline">{tr('Download HTML', 'دانلود HTML')}</span>
            </button>

            {/* Language Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className="m3-btn-tonal inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
              aria-label={tr('Switch language', 'تغییر زبان')}
            >
              <Languages className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'فارسی' : 'English'}</span>
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="m3-btn-tonal !p-0 inline-flex h-9 w-9 items-center justify-center"
              aria-label={tr('Toggle color theme', 'تغییر تم رنگی')}
              title={theme === 'dark' ? tr('Light theme', 'تم روشن') : tr('Dark theme', 'تم تیره')}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 shrink-0" /> : <Moon className="h-4 w-4 shrink-0" />}
            </button>
          </div>
        </header>

        {/* Workspace Main Viewport */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-7 sm:py-7">
          {children}
        </main>
      </div>

      {/* M3 Snackbar / Toast Stack */}
      <div
        className="pointer-events-none fixed bottom-5 end-5 z-[60] flex max-w-sm flex-col gap-2"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center gap-3 rounded-2xl px-4 py-3 text-xs font-medium shadow-xl ${
              toast.problem
                ? 'bg-[var(--m3-error)] text-white'
                : 'bg-[var(--m3-inverse-surface)] text-[var(--m3-inverse-on-surface)]'
            }`}
          >
            <span className="flex-1 leading-relaxed">{toast.message}</span>
            {toast.undo && (
              <button
                type="button"
                onClick={() => {
                  toast.undo?.();
                  dismissToast(toast.id);
                }}
                className="rounded-full px-2.5 py-1 font-semibold text-[var(--m3-inverse-primary)] hover:bg-white/10"
              >
                {tr('Undo', 'بازگردانی')}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label={tr('Dismiss', 'بستن')}
              className="rounded-full p-1 opacity-75 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
