import {
  LayoutDashboard,
  Users,
  QrCode,
  CreditCard,
  Award,
  UserCog,
  Bell,
  FileBarChart2,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  LogOut,
  Cloud,
  X,
} from 'lucide-react';
import { CyfoLogo } from './CyfoLogo';
import { Avatar } from './Avatar';
import type { NavPage, UserProfile, UserRole } from '../types/cyfo';

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  user: UserProfile;
  effectiveRole: UserRole;
  onSwitchRolePreview: (role: UserRole) => void;
  unreadCount: number;
  dark: boolean;
  onToggleTheme: () => void;
  isLocalMode: boolean;
  onConnectCloud: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: NavPage; label: string; icon: typeof LayoutDashboard; roles: UserRole[] }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'trainer', 'member'] },
  { id: 'members', label: 'Members', icon: Users, roles: ['admin', 'trainer'] },
  { id: 'attendance', label: 'Attendance', icon: QrCode, roles: ['admin', 'trainer', 'member'] },
  { id: 'payments', label: 'Fees & Payments', icon: CreditCard, roles: ['admin', 'member'] },
  { id: 'memberships', label: 'Memberships', icon: Award, roles: ['admin', 'member'] },
  { id: 'trainers', label: 'Trainers', icon: UserCog, roles: ['admin', 'member'] },
  { id: 'notifications', label: 'Notifications', icon: Bell, roles: ['admin', 'trainer', 'member'] },
  { id: 'reports', label: 'Reports', icon: FileBarChart2, roles: ['admin'] },
  { id: 'settings', label: 'Settings', icon: Settings, roles: ['admin', 'trainer', 'member'] },
];

export function Sidebar({
  activePage,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  user,
  effectiveRole,
  onSwitchRolePreview,
  unreadCount,
  dark,
  onToggleTheme,
  isLocalMode,
  onConnectCloud,
  onSignOut,
}: SidebarProps) {
  const visibleItems =
    user.role === 'member'
      ? [{ id: 'dashboard' as NavPage, label: 'Attendance', icon: QrCode, roles: ['member'] as UserRole[] }]
      : NAV_ITEMS.filter((item) => item.roles.includes(effectiveRole));

  const renderNavContent = (isMobile = false) => (
    <div className="flex flex-col h-full">
      <div className={`flex items-center justify-between px-4 h-16 border-b border-slate-200 dark:border-slate-800/80 ${collapsed && !isMobile ? 'justify-center px-2' : ''}`}>
        <CyfoLogo compact={collapsed && !isMobile} />
        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${collapsed ? 'hidden' : ''}`}
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {!isMobile && collapsed && (
        <div className="flex justify-center pt-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation items */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
              title={collapsed && !isMobile ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-600/12 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70'
              } ${collapsed && !isMobile ? 'justify-center px-0' : ''}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {(!collapsed || isMobile) && (
                <span className="truncate flex-1 text-left">{item.label}</span>
              )}
              {(!collapsed || isMobile) && item.id === 'notifications' && unreadCount > 0 && (
                <span className="text-xs font-mono tabular-nums text-cyan-600 dark:text-cyan-400 shrink-0">
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Admin Role View Switcher */}
      {user.role === 'admin' && (!collapsed || isMobile) && (
        <div className="px-3 pb-3">
          <div className="p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-1">
            {(['admin', 'trainer', 'member'] as UserRole[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onSwitchRolePreview(r)}
                className={`py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                  effectiveRole === r
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Footer user profile + theme + logout */}
      <div className="border-t border-slate-200 dark:border-slate-800/80 p-3 space-y-2">
        <div className={`flex items-center gap-2.5 ${collapsed && !isMobile ? 'justify-center' : 'px-1'}`}>
          <Avatar name={user.displayName} src={user.photoUrl} size="sm" />
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {user.displayName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 capitalize truncate">
                {user.role}
              </p>
            </div>
          )}
        </div>
        <div className={`flex items-center gap-1.5 ${collapsed && !isMobile ? 'flex-col' : ''}`}>
          <button
            type="button"
            onClick={onToggleTheme}
            title={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex-1 flex items-center justify-center gap-2 py-2 px-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {(!collapsed || isMobile) && <span>{dark ? 'Light' : 'Dark'}</span>}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            className="flex-1 flex items-center justify-center gap-2 py-2 px-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {(!collapsed || isMobile) && <span>Sign out</span>}
          </button>
          {isLocalMode && user.role === 'admin' && !collapsed && (
            <button
              type="button"
              onClick={onConnectCloud}
              title="Optional Google Cloud Sync"
              className="p-2 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 transition-colors"
            >
              <Cloud className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B1120] transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={onCloseMobile} />
          <aside className="relative w-[264px] max-w-[82vw] bg-white dark:bg-[#0B1120] border-r border-slate-200 dark:border-slate-800 h-full z-10">
            {renderNavContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
