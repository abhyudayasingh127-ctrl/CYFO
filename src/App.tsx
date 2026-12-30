import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Menu, Search, Bell } from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  authenticateMemberByIdPassword,
  fetchWorkspaceData,
  registerMemberSelf,
  syncUserProfile,
  verifyLocalOwnerPassword,
} from './lib/db';
import { getLocalProfile } from './lib/localStore';
import { seedInitialGymData } from './lib/seed';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { Sidebar } from './components/Sidebar';
import { CyfoLogo } from './components/CyfoLogo';
import { PWAInstallButton } from './components/PWAInstallButton';
import { AdminDashboard } from './pages/AdminDashboard';
import { MemberDashboard } from './pages/MemberDashboard';
import { MembersView } from './pages/MembersView';
import { AttendanceView } from './pages/AttendanceView';
import { PaymentsView } from './pages/PaymentsView';
import { MembershipsView } from './pages/MembershipsView';
import { TrainersView } from './pages/TrainersView';
import { NotificationsView } from './pages/NotificationsView';
import { ReportsView } from './pages/ReportsView';
import { SettingsView } from './pages/SettingsView';
import type {
  AppNotification,
  AttendanceRecord,
  AuditLog,
  GymSettings,
  Member,
  Membership,
  MembershipPlan,
  NavPage,
  Payment,
  Trainer,
  UserProfile,
  UserRole,
} from './types/cyfo';

function CyfoApp() {
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLocalMode, setIsLocalMode] = useState(true);
  const [rolePreview, setRolePreview] = useState<UserRole | null>(null);
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('cyfo_theme');
    return saved ? saved === 'dark' : true;
  });

  // Live Firestore state
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [trainers, setTrainers] = useState<Trainer[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [settings, setSettings] = useState<GymSettings | null>(null);
  const [seeded, setSeeded] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const effectiveRole: UserRole = user?.role === 'admin' && rolePreview ? rolePreview : user?.role ?? 'member';
  const isAdminEffective = user?.role === 'admin' && effectiveRole === 'admin';

  const showToast = useCallback((msg: string, tone: 'success' | 'error' = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3400);
  }, []);

  // Theme sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('cyfo_theme', dark ? 'dark' : 'light');
  }, [dark]);

  // Auth listener — supports Google Cloud session when active; otherwise requires Member or Owner login
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        // Keep active local Owner or Member session in React memory until sign-out
        setAuthReady(true);
        return;
      }
      try {
        setAuthError(null);
        const profile = await syncUserProfile();
        if (profile) {
          setIsLocalMode(false);
          setUser(profile);
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to verify cloud account.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const refreshData = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      const data = await fetchWorkspaceData(user, effectiveRole);
      setPlans(data.plans);
      setTrainers(data.trainers);
      setMembers(data.members);
      setMemberships(data.memberships);
      setAttendance(data.attendance);
      setPayments(data.payments);
      setNotifications(data.notifications);
      setAuditLogs(data.auditLogs);
      setSettings(data.settings);
      setSeeded(data.seeded);
      if (isLocalMode && user.role === 'admin') {
        const localProfile = getLocalProfile();
        if (localProfile.displayName !== user.displayName) {
          setUser(localProfile);
        }
      }
    } catch {
      showToast('Failed to load latest data. Please refresh.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [user, effectiveRole, isLocalMode, showToast]);

  useEffect(() => {
    if (authReady && user) {
      void refreshData();
    }
  }, [authReady, user, refreshData]);

  const handleMemberSignIn = async (memberCode: string, password: string) => {
    setAuthError(null);
    const { user: memberUser } = await authenticateMemberByIdPassword(memberCode, password);
    setIsLocalMode(true);
    setRolePreview(null);
    setActivePage('dashboard');
    setUser(memberUser);
  };

  const handleMemberRegister = async (input: {
    fullName: string;
    mobile: string;
    memberCode: string;
    password: string;
    confirmPassword: string;
  }) => {
    setAuthError(null);
    const { user: memberUser } = await registerMemberSelf(input);
    setIsLocalMode(true);
    setRolePreview(null);
    setActivePage('dashboard');
    setUser(memberUser);
    showToast('Registration complete! You can now mark your attendance.');
  };

  const handleOwnerPasswordSignIn = async (password: string) => {
    setAuthError(null);
    const ownerProfile = await verifyLocalOwnerPassword(password);
    setIsLocalMode(true);
    setRolePreview(null);
    setActivePage('dashboard');
    setUser(ownerProfile);
  };

  const handleConnectCloud = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
      showToast('Google Cloud Sync connected.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('unauthorized-domain')) {
        showToast('Cloud sync needs this domain added in Firebase Console.', 'error');
      } else {
        showToast('Google sign-in cancelled.', 'error');
      }
      throw err;
    }
  };

  const handleSignOut = async () => {
    if (auth.currentUser) {
      await signOutUser();
    }
    setUser(null);
    setRolePreview(null);
    setActivePage('dashboard');
    setIsLocalMode(true);
    setMembers([]);
    setMemberships([]);
    setAttendance([]);
    setPayments([]);
    setTrainers([]);
    setPlans([]);
    setNotifications([]);
    setAuditLogs([]);
  };

  const handleSeed = async () => {
    if (!user || user.role !== 'admin') return;
    setSeeding(true);
    try {
      await seedInitialGymData(user);
      await refreshData();
      showToast('Starter CYFO gym data loaded.');
    } catch {
      showToast('Could not load starter data.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleSwitchRole = (role: UserRole) => {
    setRolePreview(role === user?.role ? null : role);
    setActivePage('dashboard');
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  // Member portal scoped record (strictly matched by memberId or linked cloud userUid)
  const previewMember =
    user?.role === 'member'
      ? members.find((m) => (user.memberId ? m.id === user.memberId : m.userUid === user.uid))
      : members[0];
  const previewTrainer = trainers.find((t) => t.id === previewMember?.trainerId);

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#080C14] gap-4">
        <CyfoLogo />
        <p className="text-xs text-slate-400">Train Smart. Track Progress. Stay Strong.</p>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginScreen
        onMemberSignIn={handleMemberSignIn}
        onMemberRegister={handleMemberRegister}
        onOwnerPasswordSignIn={handleOwnerPasswordSignIn}
        error={authError}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 dark:bg-[#080C14] dark:text-slate-100">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        user={user}
        effectiveRole={effectiveRole}
        onSwitchRolePreview={handleSwitchRole}
        unreadCount={unreadCount}
        dark={dark}
        onToggleTheme={() => setDark((d) => !d)}
        isLocalMode={isLocalMode}
        onConnectCloud={() => void handleConnectCloud()}
        onSignOut={() => void handleSignOut()}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="h-16 shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B1120] sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            {user.role !== 'member' && (
              <div className="relative max-w-md w-full hidden sm:block">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={globalQuery}
                  onChange={(e) => {
                    setGlobalQuery(e.target.value);
                    if (e.target.value && activePage === 'dashboard' && effectiveRole !== 'member') {
                      setActivePage('members');
                    }
                  }}
                  placeholder="Search members, IDs, or contacts"
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs font-medium text-slate-500 capitalize">
              {user.role === 'member' ? 'Member attendance' : `${effectiveRole} view`}
            </span>
            <PWAInstallButton variant="header" />
            {user.role !== 'member' && (
              <button
                type="button"
                onClick={() => setActivePage('notifications')}
                aria-label="Notifications"
                className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-[10px] font-mono text-white flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {loadingData && members.length === 0 && plans.length === 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] animate-pulse"
                />
              ))}
            </div>
          ) : (
            <>
              {user.role === 'member' ? (
                <MemberDashboard
                  user={user}
                  member={previewMember}
                  trainer={previewTrainer}
                  attendance={previewMember ? attendance.filter((a) => a.memberId === previewMember.id) : attendance}
                  payments={[]}
                  notifications={[]}
                  settings={settings}
                  onRefresh={refreshData}
                  onToast={showToast}
                />
              ) : (
                <>
                  {activePage === 'dashboard' && effectiveRole === 'admin' && (
                    <AdminDashboard
                      members={members}
                      memberships={memberships}
                      attendance={attendance}
                      payments={payments}
                      settings={settings}
                      seeded={seeded}
                      seeding={seeding}
                      onSeed={handleSeed}
                      onNavigate={setActivePage}
                      dark={dark}
                    />
                  )}

                  {activePage === 'dashboard' && effectiveRole === 'trainer' && (
                    <AttendanceView
                      user={user}
                      effectiveRole="trainer"
                      members={members}
                      attendance={attendance}
                      onRefresh={refreshData}
                      onToast={showToast}
                    />
                  )}

                  {activePage === 'dashboard' && effectiveRole === 'member' && (
                    <MemberDashboard
                      user={user}
                      member={previewMember}
                      trainer={previewTrainer}
                      attendance={previewMember ? attendance.filter((a) => a.memberId === previewMember.id) : attendance}
                      payments={previewMember ? payments.filter((p) => p.memberId === previewMember.id) : payments}
                      notifications={notifications}
                      settings={settings}
                      onRefresh={refreshData}
                      onToast={showToast}
                    />
                  )}

                  {activePage === 'members' && effectiveRole !== 'member' && (
                    <MembersView
                      user={user}
                      isAdmin={isAdminEffective}
                      members={members}
                      plans={plans}
                      trainers={trainers}
                      attendance={attendance}
                      warningDays={settings?.expiryWarningDays ?? 7}
                      globalQuery={globalQuery}
                      onRefresh={refreshData}
                      onToast={showToast}
                    />
                  )}

                  {activePage === 'attendance' && (
                    <AttendanceView
                      user={user}
                      effectiveRole={effectiveRole}
                      members={effectiveRole === 'member' && previewMember ? [previewMember] : members}
                      attendance={
                        effectiveRole === 'member' && previewMember
                          ? attendance.filter((a) => a.memberId === previewMember.id)
                          : attendance
                      }
                      onRefresh={refreshData}
                      onToast={showToast}
                    />
                  )}

                  {activePage === 'payments' && isAdminEffective && (
                    <PaymentsView
                      user={user}
                      isAdmin={isAdminEffective}
                      members={members}
                      plans={plans}
                      payments={payments}
                      settings={settings}
                      onRefresh={refreshData}
                      onToast={showToast}
                    />
                  )}

                  {activePage === 'memberships' && isAdminEffective && (
                    <MembershipsView
                      user={user}
                      isAdmin={isAdminEffective}
                      plans={plans}
                      members={members}
                      settings={settings}
                      onRefresh={refreshData}
                      onToast={showToast}
                    />
                  )}

                  {activePage === 'trainers' && isAdminEffective && (
                    <TrainersView
                      user={user}
                      isAdmin={isAdminEffective}
                      trainers={trainers}
                      members={members}
                      onRefresh={refreshData}
                      onToast={showToast}
                    />
                  )}

                  {activePage === 'notifications' && (
                    <NotificationsView
                      isAdmin={isAdminEffective}
                      notifications={notifications}
                      members={members}
                      onRefresh={refreshData}
                      onToast={showToast}
                    />
                  )}

                  {activePage === 'reports' && isAdminEffective && (
                    <ReportsView
                      members={members}
                      attendance={attendance}
                      payments={payments}
                      settings={settings}
                      onToast={showToast}
                    />
                  )}

                  {activePage === 'settings' && (
                    <SettingsView
                      user={user}
                      isAdmin={isAdminEffective}
                      isLocalMode={isLocalMode}
                      settings={settings}
                      auditLogs={auditLogs}
                      backupData={{ members, trainers, plans, payments }}
                      onRefresh={refreshData}
                      onToast={showToast}
                    />
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>

      {/* Inline Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg border text-sm font-medium shadow-xl no-print ${
            toast.tone === 'error'
              ? 'bg-rose-950/95 border-rose-500/50 text-rose-200'
              : 'bg-slate-900/95 border-blue-500/40 text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CyfoApp />
    </ErrorBoundary>
  );
}
