import React, { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import Navbar from '@/components/Navbar';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Settings,
  LayoutDashboard,
  Home,
  FileText,
  User,
  Save,
  Loader2,
  UserCog,
  Plus,
  Database,
  HandHeart,
  IndianRupee,
  Ruler,
  BriefcaseBusiness,
  Hash,
  CreditCard,
  TestTube,
  Axe,
  Package,
  Cpu,
  ChevronDown,
  SwatchBook,
  Drill,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePermissions } from '@/hooks/usePermissions';
import ConfigDrivenPage from '@/components/common/ConfigDrivenPage';
import { VIEWS } from '@/data/config';
import AdminLogin from '@/components/admin/AdminLogin';
import UpdatePassword from '@/components/admin/UpdatePassword';
import { useToast } from '@/components/ui/use-toast';

import { apiClient } from '@/lib/apiClient';

import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getSiteContent } from '@/data/config';

const SETTINGS_TABS = new Set([
  'settings',
  'users',
  'system',
  'clients',
  'field_tests',
  'lab_tests',
  'packages',
  'sampling',
  'client_pricing',
  'organization',
  'email',
  'utilities',
]);

const getPathForTab = (tabName) =>
  SETTINGS_TABS.has(tabName) ? `/settings/${tabName}` : `/${tabName}`;

const AdminPage = ({ defaultTab, isSettingsRoute = false }) => {
  const { user, loading, logout } = useAuth();
  const siteName = getSiteContent().global?.siteName;
  const { tab, id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const currentTab = tab || defaultTab || (isSettingsRoute ? 'system' : 'dashboard');
  const { canView } = usePermissions();

  const URL_TO_VIEW = {
    dashboard: VIEWS.DASHBOARD,
    analyst_dashboard: VIEWS.ANALYST_DASHBOARD,
    accounts_dashboard: VIEWS.ACCOUNTS_DASHBOARD,
    technician_dashboard: VIEWS.TECHNICIAN_DASHBOARD,
    mro_dashboard: VIEWS.MRO_DASHBOARD,
    hr_dashboard: VIEWS.HR_DASHBOARD,
    jobs: VIEWS.JOBS,
    expenses: VIEWS.EXPENSES,
    work_log: VIEWS.WORK_LOG,
    utilities: VIEWS.UTILITIES,
    testing: VIEWS.TESTING,
    documents: VIEWS.DOCUMENTS,
    approvals: VIEWS.APPROVALS,
    settings: VIEWS.SETTINGS,
    users: VIEWS.SETTINGS,
    system: VIEWS.SETTINGS,
    clients: VIEWS.SETTINGS,
    field_tests: VIEWS.SETTINGS,
    lab_tests: VIEWS.SETTINGS,
    packages: VIEWS.SETTINGS,
    sampling: VIEWS.SETTINGS,
    client_pricing: VIEWS.CLIENT_PRICING,
    organization: VIEWS.ORGANIZATION,
    email: VIEWS.EMAIL,
    my_leaves: VIEWS.MY_LEAVES,
    tickets: VIEWS.TICKETS,
  };

  // Redirect legacy /settings/<non-settings-tab> URLs to clean top-level paths
  useEffect(() => {
    if (isSettingsRoute && tab && !SETTINGS_TABS.has(tab)) {
      if (tab === 'logs') {
        navigate(`/settings/organization/audit_logs${location.search || ''}`, { replace: true });
        return;
      }
      if (URL_TO_VIEW[tab]) {
        const suffix = id ? `/${id}` : '';
        navigate(`/${tab}${suffix}${location.search || ''}`, { replace: true });
      }
    }
  }, [isSettingsRoute, tab, id, location.search, navigate]);

  useEffect(() => {
    if (user && !loading) {
      const currentView = URL_TO_VIEW[currentTab];
      if (currentView && !canView(currentView)) {
        const orderedTabs = [
          'dashboard',
          'analyst_dashboard',
          'accounts_dashboard',
          'technician_dashboard',
          'mro_dashboard',
          'hr_dashboard',
          'jobs',
          'testing',
          'documents',
          'organization',
        ];
        const firstAllowed = orderedTabs.find((t) => canView(URL_TO_VIEW[t]));
        if (firstAllowed) {
          navigate(getPathForTab(firstAllowed), { replace: true });
        }
      }
    }
  }, [user, loading, currentTab, canView, navigate]);

  const handleTabChange = (value) => {
    navigate(getPathForTab(value));
  };

  if (loading)
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-12 h-12 animate-spin text-primary opacity-50" />
      </div>
    );

  if (!user) return <AdminLogin onLoginSuccess={() => {}} />;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <Helmet>
        <title>
          {currentTab.charAt(0).toUpperCase() + currentTab.slice(1).replace('_', ' ')} | {siteName}
        </title>
      </Helmet>

      <Navbar />

      <main className="flex-grow w-full px-6 py-6 relative">
        <Tabs value={currentTab} onValueChange={handleTabChange} className="w-full space-y-6">
          <div className="mt-4">
            <ConfigDrivenPage viewName={URL_TO_VIEW[currentTab]} subView={currentTab} id={id} />
          </div>
        </Tabs>
      </main>
    </div>
  );
};

export default AdminPage;
