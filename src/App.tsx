import React from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { Shell } from './components/Shell.tsx';
import { ToastContainer } from './components/ui/Primitives.tsx';
import { AuthPage, FirstLoginPasswordGate } from './pages/AuthPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { RolesPage } from './pages/RolesPage.tsx';
import { RoleWizardPage } from './pages/RoleWizardPage.tsx';
import { RoleDetailPage } from './pages/RoleDetailPage.tsx';
import { ModelsPage } from './pages/ModelsPage.tsx';
import { ModelDetailPage } from './pages/ModelDetailPage.tsx';
import { UsersPage } from './pages/UsersPage.tsx';
import { UserDetailPage } from './pages/UserDetailPage.tsx';
import { UsagePage } from './pages/UsagePage.tsx';
import { KeysPage } from './pages/KeysPage.tsx';
import { AuditPage } from './pages/AuditPage.tsx';
import { NotificationsPage } from './pages/NotificationsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';

const WorkspaceRouter: React.FC = () => {
  const { currentUser, isAdmin, isManagerOrAdmin, route } = useApp();

  if (!currentUser) {
    return (
      <>
        <AuthPage />
        <ToastContainer />
      </>
    );
  }

  if (currentUser.mustChangePassword) {
    return (
      <>
        <FirstLoginPasswordGate />
        <ToastContainer />
      </>
    );
  }

  const renderPage = () => {
    switch (route.page) {
      case 'dashboard':
        return <DashboardPage />;
      case 'roles':
        return isManagerOrAdmin ? <RolesPage /> : <DashboardPage />;
      case 'role-wizard':
        return isManagerOrAdmin ? <RoleWizardPage editRoleId={route.id} /> : <DashboardPage />;
      case 'role-detail':
        return isManagerOrAdmin && route.id ? (
          <RoleDetailPage roleId={route.id} />
        ) : (
          <DashboardPage />
        );
      case 'models':
        return isAdmin ? <ModelsPage /> : <DashboardPage />;
      case 'model-detail':
        return isAdmin && route.id ? (
          <ModelDetailPage sourceId={route.id} />
        ) : (
          <DashboardPage />
        );
      case 'users':
        return isManagerOrAdmin ? <UsersPage /> : <DashboardPage />;
      case 'user-detail':
        return isManagerOrAdmin && route.id ? (
          <UserDetailPage userId={route.id} />
        ) : (
          <DashboardPage />
        );
      case 'usage':
        return <UsagePage />;
      case 'keys':
        return !isAdmin ? <KeysPage initialTab={route.tab} /> : <DashboardPage />;
      case 'notifications':
        return <NotificationsPage />;
      case 'audit':
        return isManagerOrAdmin ? <AuditPage /> : <DashboardPage />;
      case 'settings':
        return isAdmin ? <SettingsPage /> : <DashboardPage />;
      case 'profile':
        return <ProfilePage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <>
      <Shell>{renderPage()}</Shell>
      <ToastContainer />
    </>
  );
};

export default function App() {
  return (
    <AppProvider>
      <WorkspaceRouter />
    </AppProvider>
  );
}
