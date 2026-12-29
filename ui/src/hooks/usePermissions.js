import { useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { VIEWS } from '@/data/config';

const SETTINGS_SUB_VIEWS = new Set([
  'settings',
  'system',
  'users',
  'clients',
  'client_pricing',
  'field_tests',
  'lab_tests',
  'packages',
  'sampling',
  'utilities',
  'organization',
  'email',
]);

/**
 * Dumb UI permission hook: reads strictly from backend-resolved `permissions`
 * returned by /api/auth/login and /api/auth/me. Performs zero client-side role
 * logic or lookups against static role tables.
 */
export const usePermissions = () => {
  const { user, permissions } = useAuth();

  const canAccessSystemTab = useCallback(
    (tabId) => {
      if (!user || !permissions) return false;
      const targetTab = tabId || 'unit_types';
      return Array.isArray(permissions.allowed_system_tabs)
        ? permissions.allowed_system_tabs.includes(targetTab)
        : false;
    },
    [user, permissions]
  );

  const canAccessOrganizationTab = useCallback(
    (tabId) => {
      if (!user || !permissions) return false;
      const allowed = Array.isArray(permissions.allowed_organization_tabs)
        ? permissions.allowed_organization_tabs
        : [];
      if (!tabId) return allowed.length > 0;
      return allowed.includes(tabId);
    },
    [user, permissions]
  );

  const canView = useCallback(
    (viewName, subView = null, id = null) => {
      if (!user || !permissions || !viewName) return false;

      const allowedViews = Array.isArray(permissions.views) ? permissions.views : [];
      if (!allowedViews.includes(viewName)) return false;

      if (subView && SETTINGS_SUB_VIEWS.has(subView)) {
        const allowedSubViews = Array.isArray(permissions.allowed_settings_sub_views)
          ? permissions.allowed_settings_sub_views
          : [];
        if (!allowedSubViews.includes(subView)) return false;

        if (subView === 'system' || subView === 'settings') {
          return canAccessSystemTab(id || 'unit_types');
        }
        if (subView === 'users') {
          return canAccessSystemTab('users');
        }
        if (subView === 'organization') {
          return canAccessOrganizationTab(id);
        }
      }

      if (viewName === VIEWS.ORGANIZATION) {
        return canAccessOrganizationTab(id);
      }

      return true;
    },
    [user, permissions, canAccessSystemTab, canAccessOrganizationTab]
  );

  const canPerformAction = useCallback(
    (state, actionId) => {
      if (!user || !permissions || !state || !actionId) return false;
      const stateActions = permissions.workflow_actions?.[state];
      return Array.isArray(stateActions) ? stateActions.includes(actionId) : false;
    },
    [user, permissions]
  );

  const canShowNavbarAction = useCallback(
    (actionId) => {
      if (!user || !permissions) return false;
      return Array.isArray(permissions.navbar_actions)
        ? permissions.navbar_actions.includes(actionId)
        : false;
    },
    [user, permissions]
  );

  const canShowNavItem = useCallback(
    (itemId) => {
      if (!user || !permissions) return false;
      return Array.isArray(permissions.nav_items)
        ? permissions.nav_items.includes(itemId)
        : false;
    },
    [user, permissions]
  );

  const canShowSettingsItem = useCallback(
    (itemId) => {
      if (!user || !permissions) return false;
      return Array.isArray(permissions.settings_items)
        ? permissions.settings_items.includes(itemId)
        : false;
    },
    [user, permissions]
  );

  const hasCapability = useCallback(
    (capabilityName) => {
      if (!user || !permissions) return false;
      return Boolean(permissions.capabilities?.[capabilityName]);
    },
    [user, permissions]
  );

  return {
    canView,
    canAccessSystemTab,
    canAccessOrganizationTab,
    canPerformAction,
    canShowNavbarAction,
    canShowNavItem,
    canShowSettingsItem,
    hasCapability,
    defaultRoute: permissions?.default_route || '/',
    role: user?.role,
    departments: user?.departments || [],
  };
};
