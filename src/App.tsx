import React from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { Shell } from './components/Shell.tsx';
import { AuthPage, ForcePasswordChangeModal } from './pages/AuthPage.tsx';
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
import { MyRulesPage } from './pages/MyRulesPage.tsx';
import { MyModelsPage } from './pages/MyModelsPage.tsx';
import { AuditPage } from './pages/AuditPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';

const WorkspaceRouter: React.FC = () => {
  const { currentUser, isAdmin, isManagerOrAdmin, route } = useApp();

  if (!currentUser) {
    return <AuthPage />;
  }

  const renderPage = () => {
    switch (route.page) {
      case 'dashboard':
        return <DashboardPage />;
      case 'roles':
        return isManagerOrAdmin ? <RolesPage /> : <MyRulesPage />;
      case 'role-wizard':
        return isManagerOrAdmin ? <RoleWizardPage editRoleId={route.id} /> : <MyRulesPage />;
      case 'role-detail':
        return isManagerOrAdmin && route.id ? (
          <RoleDetailPage roleId={route.id} />
        ) : (
          <MyRulesPage />
        );
      case 'models':
        return isManagerOrAdmin ? <ModelsPage /> : <MyModelsPage />;
      case 'model-detail':
        return isManagerOrAdmin && route.id ? (
          <ModelDetailPage sourceId={route.id} />
        ) : (
          <MyModelsPage />
        );
      case 'users':
        return isManagerOrAdmin ? <UsersPage /> : <DashboardPage />;
      case 'user-detail':
        return isManagerOrAdmin && route.id ? (
          <UserDetailPage userId={route.id} />
        ) : (
          <DashboardPage />
        );
      case 'my-rules':
        return <MyRulesPage />;
      case 'my-models':
        return <MyModelsPage />;
      case 'usage':
        return <UsagePage initialKeyId={route.id} />;
      case 'keys':
        return <KeysPage initialTab={route.tab} />;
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
    <Shell>
      {renderPage()}
      {currentUser.mustChangePassword && <ForcePasswordChangeModal />}
    </Shell>
  );
};

export function App() {
  return (
    <AppProvider>
      <WorkspaceRouter />
    </AppProvider>
  );
}

export default App;
