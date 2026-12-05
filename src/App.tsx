import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  ScanSearch,
  MapPin,
  FileText,
  Shield,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  Eye,
  RotateCcw,
} from 'lucide-react';
import { NavSection, ROLE_PERMISSIONS, UserRole } from './types';
import { useInfraScanStore } from './store/useInfraScanStore';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { AssetsInspectionsView } from './components/AssetsInspectionsView';
import { AIAnalysisView } from './components/AIAnalysisView';
import { DamageMapView } from './components/DamageMapView';
import { ReportsView } from './components/ReportsView';
import { AdminPanelView } from './components/AdminPanelView';

interface NavContext {
  assetId?: string;
  inspectionId?: string;
}

const PRIMARY_NAV: {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'assets', label: 'Assets & Inspections', icon: Building2 },
  { id: 'analysis', label: 'AI Damage Analysis', icon: ScanSearch },
  { id: 'map', label: 'Damage Map', icon: MapPin },
  { id: 'reports', label: 'Reports', icon: FileText },
];

const OVERRIDE_ROLES: UserRole[] = [
  'Administrator',
  'Infrastructure Manager',
  'Infrastructure Inspector',
  'Civil Engineer',
  'Maintenance Engineer',
];

function getSectionLabel(section: NavSection, role: UserRole): string {
  if (section === 'assets') {
    if (role === 'Maintenance Engineer') return 'Maintenance Queue';
    if (role === 'Infrastructure Inspector') return 'Assigned Inspections';
    return 'Assets & Inspections';
  }
  if (section === 'analysis' && role === 'Civil Engineer') {
    return 'AI Damage Review';
  }
  const map: Record<NavSection, string> = {
    dashboard: 'Dashboard',
    assets: 'Assets & Inspections',
    analysis: 'AI Damage Analysis',
    map: 'Damage Map',
    reports: 'Reports',
    admin: 'User Access & Logs',
  };
  return map[section];
}

export default function App() {
  const store = useInfraScanStore();
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [navContext, setNavContext] = useState<NavContext>({});
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [overrideBusy, setOverrideBusy] = useState(false);

  const effectiveRole = store.effectiveUser?.role || null;
  const effectiveAllowedSections = effectiveRole
    ? ROLE_PERMISSIONS[effectiveRole].allowedSections
    : [];

  // Enforce strict section access whenever role or Administrator Override changes
  useEffect(() => {
    if (
      effectiveRole &&
      !ROLE_PERMISSIONS[effectiveRole].allowedSections.includes(activeSection)
    ) {
      setActiveSection('dashboard');
    }
  }, [effectiveRole, activeSection]);

  const handleNavigate = (section: NavSection, context?: NavContext) => {
    if (effectiveRole && !ROLE_PERMISSIONS[effectiveRole].allowedSections.includes(section)) {
      return;
    }
    setActiveSection(section);
    if (context) {
      setNavContext(context);
    }
    setMobileMenuOpen(false);
  };

  if (!store.trueUser || !store.effectiveUser) {
    return (
      <AuthScreen
        onAuthenticated={(session) => {
          store.handleAuthenticated(session);
          setActiveSection('dashboard');
        }}
      />
    );
  }

  const trueUser = store.trueUser;
  const effectiveUser = store.effectiveUser;
  const effectivePerms = ROLE_PERMISSIONS[effectiveUser.role];

  const handleAdminOverrideRoleChange = async (value: string) => {
    if (!store.isTrueAdmin) return;
    setOverrideBusy(true);
    try {
      if (value === 'Administrator') {
        await store.applyAdminOverride(null, null);
      } else if (value.startsWith('USER::')) {
        const targetId = value.slice('USER::'.length);
        const targetUser = store.users.find((u) => u.id === targetId);
        if (targetUser) {
          await store.applyAdminOverride(targetUser.role, targetUser.id);
        }
      } else {
        const nextRole = value as UserRole;
        await store.applyAdminOverride(nextRole, null);
      }
    } finally {
      setOverrideBusy(false);
    }
  };

  const handleExitOverride = async () => {
    if (!store.isTrueAdmin) return;
    setOverrideBusy(true);
    try {
      await store.applyAdminOverride(null, null);
    } finally {
      setOverrideBusy(false);
    }
  };

  const currentOverrideSelectValue = store.isAdminOverrideActive
    ? store.overrideUserId
      ? `USER::${store.overrideUserId}`
      : store.overrideRole || 'Administrator'
    : 'Administrator';

  const nonAdminUsers = store.users.filter((u) => u.active && u.role !== 'Administrator');
  const visiblePrimaryNav = PRIMARY_NAV.filter((item) =>
    effectiveAllowedSections.includes(item.id)
  );

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0F172A] text-slate-100">
      {/* Brand Header */}
      <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-base font-bold text-white tracking-tight truncate">
              InfraScan
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              Civil Damage Assessment
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1 text-slate-400 hover:text-white cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Role-Scoped Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {visiblePrimaryNav.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-white text-slate-900'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{getSectionLabel(item.id, effectiveUser.role)}</span>
            </button>
          );
        })}

        {effectivePerms.canManageUsers && (
          <div className="pt-4 mt-4 border-t border-slate-800 space-y-1">
            <button
              type="button"
              onClick={() => handleNavigate('admin')}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeSection === 'admin'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
              }`}
            >
              <Shield className="w-4 h-4 shrink-0" />
              <span className="truncate">User Access & Logs</span>
            </button>
          </div>
        )}
      </nav>

      {/* Bottom Account Profile & Administrator-Only Role Override */}
      <div className="p-4 border-t border-slate-800 space-y-3 bg-slate-950/40">
        {store.isTrueAdmin && (
          <div className="space-y-1.5">
            <label
              htmlFor="admin-override-select"
              className="flex items-center gap-1.5 text-[11px] font-medium text-amber-300"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>Administrator Override</span>
            </label>
            <select
              id="admin-override-select"
              disabled={overrideBusy}
              value={currentOverrideSelectValue}
              onChange={(e) => handleAdminOverrideRoleChange(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-amber-400 disabled:opacity-50"
            >
              <optgroup label="Switch Role View">
                {OVERRIDE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r === 'Administrator' ? 'Administrator (Full Access)' : `Inspect as ${r}`}
                  </option>
                ))}
              </optgroup>
              {nonAdminUsers.length > 0 && (
                <optgroup label="Inspect Specific User">
                  {nonAdminUsers.map((u) => (
                    <option key={u.id} value={`USER::${u.id}`}>
                      {u.name} — {u.role}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
        )}

        <div className="text-xs">
          <div className="font-semibold text-white truncate">{trueUser.name}</div>
          <div className="text-[11px] text-slate-400 truncate">
            {trueUser.role} · {trueUser.email}
          </div>
        </div>

        <button
          type="button"
          onClick={store.signOut}
          className="w-full py-1.5 px-3 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-700/80 rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full shadow-2xl">{renderSidebarContent()}</div>
          <div
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Minimal Top Contextual Bar */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-display font-semibold text-slate-900 whitespace-nowrap">
                InfraScan
              </span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="text-slate-600 truncate">
                {getSectionLabel(activeSection, effectiveUser.role)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600 shrink-0">
            <span className="hidden sm:inline font-medium text-slate-900">
              {effectiveUser.name}
            </span>
            <span className="hidden sm:inline text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-600 whitespace-nowrap">{effectiveUser.role}</span>
          </div>
        </header>

        {/* Administrator Override Banner */}
        {store.isAdminOverrideActive && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                <strong>Administrator Override Active:</strong> Viewing workspace as{' '}
                <strong>{effectiveUser.role}</strong>
                {store.overrideUserId ? ` (${effectiveUser.name})` : ''}. Navigation and actions
                are restricted to this role&apos;s permissions.
              </span>
            </div>
            <button
              type="button"
              disabled={overrideBusy}
              onClick={handleExitOverride}
              className="px-3 py-1 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-center cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Return to Administrator</span>
            </button>
          </div>
        )}

        {/* Active Section Viewport (strictly role-guarded) */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activeSection === 'dashboard' && (
            <DashboardView
              currentUser={effectiveUser}
              assets={store.assets}
              inspections={store.inspections}
              onNavigate={handleNavigate}
            />
          )}

          {activeSection === 'assets' && effectiveAllowedSections.includes('assets') && (
            <AssetsInspectionsView
              currentUser={effectiveUser}
              users={store.users}
              assets={store.assets}
              inspections={store.inspections}
              onAddAsset={store.addAsset}
              onAttachImageToAsset={store.attachImageToAsset}
              onScheduleInspection={store.scheduleInspection}
              onUpdateInspectionStatus={store.updateInspectionStatus}
              onUpdateMaintenance={store.updateMaintenanceRecord}
              onNavigate={handleNavigate}
            />
          )}

          {activeSection === 'analysis' && effectiveAllowedSections.includes('analysis') && (
            <AIAnalysisView
              currentUser={effectiveUser}
              assets={store.assets}
              inspections={store.inspections}
              initialAssetId={navContext.assetId}
              initialInspectionId={navContext.inspectionId}
              onAttachImageToAsset={store.attachImageToAsset}
              onSaveAnalysis={store.saveAnalysisToInspection}
              onSubmitEngineerReview={store.submitEngineerReview}
            />
          )}

          {activeSection === 'map' && effectiveAllowedSections.includes('map') && (
            <DamageMapView
              assets={store.assets}
              inspections={store.inspections}
              onNavigate={handleNavigate}
            />
          )}

          {activeSection === 'reports' && effectiveAllowedSections.includes('reports') && (
            <ReportsView
              currentUser={effectiveUser}
              assets={store.assets}
              inspections={store.inspections}
              initialInspectionId={navContext.inspectionId}
              onSubmitEngineerReview={store.submitEngineerReview}
            />
          )}

          {activeSection === 'admin' && effectivePerms.canManageUsers && (
            <AdminPanelView
              trueUser={trueUser}
              users={store.users}
              auditLogs={store.auditLogs}
              onAddUser={store.addUser}
              onUpdateUserRole={store.updateUserRole}
              onToggleUserActive={store.toggleUserActive}
              onInspectAsUser={async (role, userId) => {
                await store.applyAdminOverride(role, userId);
                setActiveSection('dashboard');
              }}
              onResetSampleRecords={store.resetSampleRecords}
            />
          )}
        </main>
      </div>
    </div>
  );
}
