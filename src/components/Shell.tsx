import React, { useState } from 'react';
import {
  Activity,
  Bell,
  Bot,
  ChevronRight,
  Cpu,
  Download,
  Globe,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  ScrollText,
  Server,
  Settings,
  ShieldCheck,
  Sun,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatNum } from '../domain/i18n.ts';
import { getKeyState, getRoleStats } from '../domain/logic.ts';
import type { RouteName } from '../domain/types.ts';
import { NotificationCenter } from './ui/NotificationCenter.tsx';

export const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    db,
    currentUser,
    isAdmin,
    isManagerOrAdmin,
    route,
    navigate,
    lang,
    toggleLang,
    theme,
    toggleTheme,
    latinDigits,
    unreadNotificationCount,
    logout,
    tr,
    loc,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  if (!currentUser) return <>{children}</>;

  const roleWarningsCount = db.roles.filter(
    (r) => r.active && getRoleStats(db, r).warnings.length > 0
  ).length;
  const unhealthySources = db.sources.filter((s) => !s.healthy).length;
  const onlineUsers = db.users.filter((u) => u.active && u.online).length;
  const myActiveKeys = db.keys.filter(
    (k) => k.user === currentUser.id && getKeyState(db, k) === 'active'
  ).length;

  const isRouteActive = (target: RouteName) => {
    if (route.page === target) return true;
    if (target === 'roles' && (route.page === 'role-detail' || route.page === 'role-wizard')) {
      return true;
    }
    if (target === 'models' && route.page === 'model-detail') return true;
    if (target === 'users' && route.page === 'user-detail') return true;
    return false;
  };

  const routeTitleMap: Record<RouteName, string> = {
    dashboard: isManagerOrAdmin ? tr('Dashboard', 'داشبورد') : tr('My Home', 'خانهٔ من'),
    roles: tr('Rules', 'قوانین'),
    'role-detail': tr('Rule Details', 'جزئیات قانون'),
    'role-wizard': tr('Configure Rule', 'تنظیم قانون'),
    models: tr('Models', 'مدل‌ها'),
    'model-detail': tr('Model Source Details', 'جزئیات منبع مدل'),
    users: tr('Users', 'کاربران'),
    'user-detail': tr('User Details', 'جزئیات کاربر'),
    usage: isManagerOrAdmin ? tr('Current Usage', 'مصرف فعلی') : tr('My Usage', 'مصرف من'),
    keys: tr('My Keys', 'کلیدهای من'),
    notifications: tr('Notifications', 'اعلان‌ها'),
    audit: tr('Activity Log', 'تاریخچهٔ تغییرات'),
    settings: tr('Settings', 'تنظیمات'),
    profile: tr('My Account', 'حساب من'),
  };

  const navItem = (
    target: RouteName,
    label: string,
    Icon: React.ComponentType<{ className?: string }>,
    count?: number,
    alert?: boolean
  ) => {
    const active = isRouteActive(target);
    return (
      <button
        key={target}
        type="button"
        onClick={() => {
          navigate(target);
          setMobileOpen(false);
        }}
        aria-current={active ? 'page' : undefined}
        className={`flex h-11 w-full items-center gap-3 rounded-full px-4 text-[13.5px] transition-all duration-150 ${
          active
            ? 'bg-[var(--m3-secondary-container)] font-semibold text-[var(--m3-on-secondary-container)]'
            : 'font-medium text-[var(--m3-text-secondary)] hover:bg-[var(--m3-surface-container)] hover:text-[var(--m3-text)]'
        }`}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" />
        <span className="truncate">{label}</span>
        {count !== undefined && count > 0 && (
          <span
            className={`ms-auto font-mono text-xs tabular-nums ${
              alert
                ? 'font-bold text-[var(--m3-error)]'
                : active
                ? 'font-semibold text-[var(--m3-on-secondary-container)]'
                : 'text-[var(--m3-text-muted)]'
            }`}
          >
            {formatNum(count, lang, latinDigits)}
          </span>
        )}
      </button>
    );
  };

  const initials = loc(currentUser.name)
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between gap-2 px-5">
        <button
          type="button"
          onClick={() => {
            navigate('dashboard');
            setMobileOpen(false);
          }}
          className="flex min-w-0 items-center gap-3 text-start"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--m3-primary)] text-[var(--m3-on-primary)] m3-surface-elevation-1">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <span className="truncate font-display text-[15px] font-bold tracking-tight text-[var(--m3-text)]">
            {db.settings.siteName}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="m3-icon-btn h-8 w-8 lg:hidden"
          aria-label={tr('Close navigation', 'بستن منو')}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* M3 Extended FAB in Navigation Drawer */}
      <div className="px-4 pb-3 pt-1">
        {isManagerOrAdmin ? (
          <button
            type="button"
            onClick={() => {
              navigate('role-wizard');
              setMobileOpen(false);
            }}
            className="m3-fab w-full justify-start text-xs"
          >
            <Plus className="h-4.5 w-4.5" />
            <span>{tr('New Access Rule', 'ساخت قانون جدید')}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              navigate('keys', undefined, 'create');
              setMobileOpen(false);
            }}
            className="m3-fab w-full justify-start text-xs"
          >
            <Plus className="h-4.5 w-4.5" />
            <span>{tr('Create API Key', 'ساخت کلید API')}</span>
          </button>
        )}
      </div>

      {/* Navigation groups */}
      <nav
        aria-label={tr('Main navigation', 'ناوبری اصلی')}
        className="flex-1 space-y-5 overflow-y-auto px-3 py-2"
      >
        {isManagerOrAdmin ? (
          <>
            <div className="space-y-1">
              {navItem('dashboard', tr('Dashboard', 'داشبورد'), LayoutDashboard)}
              {navItem(
                'notifications',
                tr('Notifications', 'اعلان‌ها'),
                Bell,
                unreadNotificationCount,
                unreadNotificationCount > 0
              )}
            </div>

            <div className="space-y-1">
              <div className="px-4 pb-1 text-xs font-semibold text-[var(--m3-text-muted)]">
                {tr('Access & Usage', 'دسترسی و مصرف')}
              </div>
              {navItem(
                'roles',
                tr('Rules', 'قوانین'),
                ShieldCheck,
                roleWarningsCount || db.roles.filter((r) => r.active).length,
                roleWarningsCount > 0
              )}
              {navItem(
                'models',
                tr('Models', 'مدل‌ها'),
                Server,
                unhealthySources > 0 ? unhealthySources : undefined,
                unhealthySources > 0
              )}
              {navItem('users', tr('Users', 'کاربران'), Users, onlineUsers)}
              {navItem('usage', tr('Current Usage', 'مصرف فعلی'), Activity)}
            </div>

            {/* Architectural Future Slots (Hidden in MVP per DESIGN-BRIEF §9 unless toggled) */}
            {db.settings.enableLocalModelsSlot && (
              <div className="space-y-1">
                <div className="px-4 pb-1 text-xs font-semibold text-[var(--m3-text-muted)]">
                  {tr('Local Models', 'مدل‌های محلی')}
                </div>
                <button
                  type="button"
                  onClick={() => navigate('models')}
                  className="flex h-10 w-full items-center gap-3 rounded-full px-4 text-sm text-[var(--m3-text-secondary)] hover:bg-[var(--m3-surface-container)]"
                >
                  <Cpu className="h-4 w-4" />
                  <span>{tr('GPU Runtime', 'اجرای GPU')}</span>
                </button>
              </div>
            )}
            {db.settings.enableIsolatedAgentsSlot && (
              <div className="space-y-1">
                <div className="px-4 pb-1 text-xs font-semibold text-[var(--m3-text-muted)]">
                  {tr('Isolated Agents', 'دستیارهای ایزوله')}
                </div>
                <button
                  type="button"
                  onClick={() => navigate('dashboard')}
                  className="flex h-10 w-full items-center gap-3 rounded-full px-4 text-sm text-[var(--m3-text-secondary)] hover:bg-[var(--m3-surface-container)]"
                >
                  <Bot className="h-4 w-4" />
                  <span>{tr('Agent Workspaces', 'محیط دستیارها')}</span>
                </button>
              </div>
            )}

            {isAdmin && (
              <div className="space-y-1">
                <div className="px-4 pb-1 text-xs font-semibold text-[var(--m3-text-muted)]">
                  {tr('System', 'سیستم')}
                </div>
                {navItem('audit', tr('Activity Log', 'تاریخچهٔ تغییرات'), ScrollText)}
                {navItem('settings', tr('Settings', 'تنظیمات'), Settings)}
              </div>
            )}

            {!isAdmin && (
              <div className="space-y-1">
                <div className="px-4 pb-1 text-xs font-semibold text-[var(--m3-text-muted)]">
                  {tr('Personal', 'شخصی')}
                </div>
                {navItem('keys', tr('My Keys', 'کلیدهای من'), KeyRound, myActiveKeys)}
              </div>
            )}
          </>
        ) : (
          <div className="space-y-1">
            <div className="px-4 pb-1 text-xs font-semibold text-[var(--m3-text-muted)]">
              {tr('My Workspace', 'فضای من')}
            </div>
            {navItem('dashboard', tr('My Home', 'خانهٔ من'), LayoutDashboard)}
            {navItem(
              'notifications',
              tr('Notifications', 'اعلان‌ها'),
              Bell,
              unreadNotificationCount,
              unreadNotificationCount > 0
            )}
            {navItem('keys', tr('My Keys', 'کلیدهای من'), KeyRound, myActiveKeys)}
            {navItem('usage', tr('My Usage', 'مصرف من'), Activity)}
            {navItem('profile', tr('My Account', 'حساب من'), UserCircle2)}
          </div>
        )}
      </nav>

      {/* Bottom Account, Standalone HTML Export & Quiet v1.2 Release Marker */}
      <div className="space-y-1 border-t border-[var(--m3-outline-subtle)]/75 p-3">
        <a
          href={`${import.meta.env.BASE_URL}on-premise-ai-redesign.html`}
          download="on-premise-ai-redesign.html"
          className="flex h-10 w-full items-center gap-3 rounded-full px-4 text-xs font-medium text-[var(--m3-text-secondary)] hover:bg-[var(--m3-surface-container)] hover:text-[var(--m3-text)]"
        >
          <Download className="h-4 w-4 shrink-0" />
          <span className="truncate">{tr('Download HTML Mockup', 'دانلود موکاپ HTML')}</span>
        </a>
        {isManagerOrAdmin && navItem('profile', tr('My Account', 'حساب من'), UserCircle2)}
        <button
          type="button"
          onClick={logout}
          className="flex h-10 w-full items-center gap-3 rounded-full px-4 text-sm font-medium text-[var(--m3-text-secondary)] hover:bg-[var(--m3-error-bg)] hover:text-[var(--m3-error)]"
        >
          <LogOut className="h-[18px] w-[18px] shrink-0" />
          <span>{tr('Sign out', 'خروج')}</span>
        </button>
        <div className="px-4 pt-1.5 text-[11px] text-[var(--m3-text-muted)]">
          {tr('Release v1.2 · Material Design 3', 'نسخه ۱.۲ · Material Design 3')}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-[var(--m3-bg)] text-[var(--m3-text)]">
      {/* Desktop M3 Tonal Navigation Drawer */}
      <aside className="sticky top-0 hidden h-dvh w-[272px] shrink-0 border-e border-[var(--m3-outline-subtle)]/70 bg-[var(--m3-surface-low)] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile M3 Modal Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[280px] rounded-e-[28px] bg-[var(--m3-surface-low)] m3-surface-elevation-3">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* M3 Top App Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--m3-outline-subtle)]/70 bg-[var(--m3-bg)]/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="m3-icon-btn h-10 w-10 lg:hidden"
              aria-label={tr('Open navigation', 'باز کردن منو')}
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="hidden text-[var(--m3-text-muted)] sm:inline whitespace-nowrap">
                {isManagerOrAdmin
                  ? tr('Access & Usage', 'دسترسی و مصرف')
                  : tr('My Workspace', 'فضای من')}
              </span>
              <ChevronRight className="hidden h-3.5 w-3.5 text-[var(--m3-text-muted)] sm:inline rtl:rotate-180" />
              <span className="truncate font-display text-[15px] font-semibold text-[var(--m3-text)]">
                {routeTitleMap[route.page]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* M3 Notification Bell with Live Error Badge */}
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label={
                unreadNotificationCount > 0
                  ? tr(
                      `Notifications (${unreadNotificationCount} unread)`,
                      `اعلان‌ها (${unreadNotificationCount} خوانده‌نشده)`
                    )
                  : tr('Notifications', 'اعلان‌ها')
              }
              title={tr('Notifications', 'اعلان‌ها')}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--m3-surface)] text-[var(--m3-text-secondary)] m3-surface-elevation-1 transition-colors hover:bg-[var(--m3-secondary-container)] hover:text-[var(--m3-on-secondary-container)]"
            >
              <Bell className="h-[18px] w-[18px]" />
              {unreadNotificationCount > 0 && (
                <span className="absolute -end-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--m3-error)] px-1 font-mono text-[10px] font-bold leading-none text-[var(--m3-on-error)] tabular-nums">
                  {unreadNotificationCount > 9
                    ? tr('9+', '۹+')
                    : formatNum(unreadNotificationCount, lang, latinDigits)}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--m3-surface)] px-3.5 text-xs font-semibold text-[var(--m3-text)] m3-surface-elevation-1 transition-colors hover:bg-[var(--m3-surface-container)] whitespace-nowrap"
              title={tr('Switch language', 'تغییر زبان')}
            >
              <Globe className="h-3.5 w-3.5 text-[var(--m3-primary)]" />
              <span>{lang === 'en' ? 'فارسی' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--m3-surface)] text-[var(--m3-text)] m3-surface-elevation-1 transition-colors hover:bg-[var(--m3-surface-container)]"
              aria-label={theme === 'dark' ? tr('Light mode', 'تم روشن') : tr('Dark mode', 'تم تیره')}
            >
              {theme === 'dark' ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
            </button>

            <button
              type="button"
              onClick={() => navigate('profile')}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--m3-surface)] ps-1.5 pe-3.5 text-xs font-semibold text-[var(--m3-text)] m3-surface-elevation-1 transition-colors hover:bg-[var(--m3-surface-container)]"
              title={loc(currentUser.name)}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--m3-primary-container)] text-[11px] font-bold text-[var(--m3-on-primary-container)]">
                {initials}
              </span>
              <span className="hidden max-w-[110px] truncate sm:inline">
                {loc(currentUser.name)}
              </span>
            </button>
          </div>
        </header>

        {/* Global Announcement Banner (from Settings -> General) */}
        {db.settings.announcement && (
          <div className="border-b border-[var(--m3-outline-subtle)] bg-[var(--m3-primary-container)] px-6 py-2.5 text-xs font-semibold text-[var(--m3-on-primary-container)]">
            {db.settings.announcement}
          </div>
        )}

        {/* Main Page Content */}
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>

      {/* M3 Notification Center Side Sheet */}
      <NotificationCenter open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
};
