import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Eye,
  EyeOff,
  Lock,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { CyfoLogo } from './CyfoLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { CYFO_IMAGES } from '../lib/utils';

interface LoginScreenProps {
  onMemberSignIn: (memberCode: string, password: string) => Promise<void>;
  onOwnerPasswordSignIn: (password: string) => Promise<void>;
  error?: string | null;
}

export function LoginScreen({
  onMemberSignIn,
  onOwnerPasswordSignIn,
  error,
}: LoginScreenProps) {
  const [portal, setPortal] = useState<'member' | 'owner'>('member');

  // Member login fields (Owner-generated credentials only; no self-registration)
  const [memberCode, setMemberCode] = useState('');
  const [memberPassword, setMemberPassword] = useState('');

  // Owner login (strictly single password input field)
  const [ownerPassword, setOwnerPassword] = useState('');

  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const activeError = localError ?? error;

  const switchPortal = (target: 'member' | 'owner') => {
    setPortal(target);
    setLocalError(null);
    setShowPass(false);
    setMemberPassword('');
    setOwnerPassword('');
  };

  const handleMemberLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLoading(true);
    try {
      await onMemberSignIn(memberCode, memberPassword);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleOwnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLoading(true);
    try {
      await onOwnerPasswordSignIn(ownerPassword);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Incorrect owner password. Access denied.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#080C14] text-slate-100">
      {/* Left architectural gym hero */}
      <div className="relative hidden lg:flex lg:col-span-7 flex-col justify-between p-12 overflow-hidden border-r border-slate-800/80">
        <img
          src={CYFO_IMAGES.loginHero}
          alt="CYFO luxury modern gym floor"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#080C14] via-[#080C14]/65 to-[#080C14]/45" />

        <div className="relative z-10">
          <CyfoLogo />
        </div>

        <div className="relative z-10 max-w-xl">
          <p className="text-sm font-medium text-cyan-400 mb-3">
            Train Smart. Track Progress. Stay Strong.
          </p>
          <h1 className="font-display text-4xl xl:text-5xl font-bold tracking-tight text-white leading-[1.1] text-balance mb-6">
            One platform to run every floor, coach, and member.
          </h1>
          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-slate-700/70">
            <div>
              <QrCode className="w-4 h-4 text-cyan-400 mb-2" />
              <p className="text-sm font-medium text-white">Daily Attendance</p>
              <p className="text-xs text-slate-400 mt-1">One entry per day with duplicate protection.</p>
            </div>
            <div>
              <BarChart3 className="w-4 h-4 text-blue-400 mb-2" />
              <p className="text-sm font-medium text-white">Revenue & Plans</p>
              <p className="text-xs text-slate-400 mt-1">Verified fee ledger, receipts & expiry tracking.</p>
            </div>
            <div>
              <ShieldCheck className="w-4 h-4 text-emerald-400 mb-2" />
              <p className="text-sm font-medium text-white">Role Security</p>
              <p className="text-xs text-slate-400 mt-1">Attendance-only Member view & dedicated Owner Portal.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Sign-In Column */}
      <div className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-10 lg:p-12 relative">
        {/* Top bar: Mobile logo + separate Install & Owner Portal icon trigger */}
        <div className="flex items-center justify-between gap-3">
          <div className="lg:hidden">
            <CyfoLogo />
          </div>
          <div className="ml-auto flex items-center gap-3">
            <PWAInstallButton variant="login" />
            {portal === 'member' && (
              <button
                type="button"
                onClick={() => switchPortal('owner')}
                title="Open Owner Portal"
                aria-label="Open Owner Portal"
                className="group flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-2xl border border-cyan-500/30 bg-[#0B1221]/90 hover:bg-cyan-500/10 hover:border-cyan-400/60 shadow-[0_0_24px_rgba(6,182,212,0.16)] hover:shadow-[0_0_28px_rgba(6,182,212,0.3)] transition-all"
              >
                <span className="relative w-9 h-9 rounded-xl overflow-hidden shrink-0 ring-1 ring-cyan-400/35">
                  <img
                    src={CYFO_IMAGES.ownerPortalIcon}
                    alt="CYFO Owner Portal"
                    className="w-full h-full object-cover scale-105 group-hover:scale-110 transition-transform"
                  />
                </span>
                <span className="text-left leading-tight">
                  <span className="block text-[11px] font-semibold text-cyan-300 tracking-wide">
                    Owner Portal
                  </span>
                  <span className="block text-[10px] text-slate-400">Admin access</span>
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Centered Portal Form */}
        <div className="max-w-sm w-full mx-auto my-auto py-8">
          {portal === 'member' ? (
            <>
              <div className="mb-6">
                <p className="text-xs font-medium text-cyan-400 mb-2">Member Attendance Portal</p>
                <h2 className="font-display text-3xl font-bold text-white tracking-tight mb-2">
                  Member Login
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Enter the Member ID and password provided by the CYFO gym owner to mark your daily attendance.
                </p>
              </div>

              {activeError && (
                <div className="mb-5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
                  {activeError}
                </div>
              )}

              <form onSubmit={handleMemberLoginSubmit} className="space-y-4">
                <label className="block text-xs font-medium text-slate-300">
                  Member ID
                  <input
                    required
                    type="text"
                    autoComplete="username"
                    value={memberCode}
                    onChange={(e) => setMemberCode(e.target.value)}
                    placeholder="e.g. rahul123"
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900/90 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                </label>

                <label className="block text-xs font-medium text-slate-300">
                  Password
                  <div className="relative mt-1.5">
                    <input
                      required
                      type={showPass ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={memberPassword}
                      onChange={(e) => setMemberPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-slate-700 bg-slate-900/90 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  <span>{loading ? 'Signing in...' : 'Sign in to Attendance'}</span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>

              <p className="mt-6 text-xs text-slate-500 leading-relaxed">
                Don&apos;t have login credentials yet? Ask the CYFO front desk or gym owner to generate your Member ID and password.
              </p>
            </>
          ) : (
            <div className="rounded-2xl border border-cyan-500/25 bg-[#0B1221]/90 p-7 shadow-[0_0_50px_rgba(6,182,212,0.12)] backdrop-blur-sm">
              <div className="flex flex-col items-center text-center mb-6">
                <div className="relative mb-4">
                  <div className="absolute -inset-1.5 rounded-3xl bg-cyan-500/20 blur-md" />
                  <img
                    src={CYFO_IMAGES.ownerPortalIcon}
                    alt="CYFO Owner Portal Shield"
                    className="relative w-20 h-20 rounded-2xl object-cover ring-1 ring-cyan-400/40 shadow-[0_0_24px_rgba(6,182,212,0.3)]"
                  />
                </div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-cyan-400 mb-1.5">
                  <Lock className="w-3 h-3" />
                  CYFO Admin
                </p>
                <h2 className="font-display text-2xl font-bold text-white tracking-tight">
                  Owner Portal
                </h2>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Enter the owner password to open the full administrative dashboard.
                </p>
              </div>

              {activeError && (
                <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                  {activeError}
                </div>
              )}

              <form onSubmit={handleOwnerSubmit} className="space-y-4">
                <div className="relative">
                  <input
                    required
                    autoFocus
                    type={showPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    aria-label="Owner password"
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="Enter owner password"
                    className="w-full pl-4 pr-11 py-3 rounded-lg border border-slate-700 bg-slate-950/90 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 disabled:opacity-60 text-white text-sm font-semibold shadow-lg shadow-blue-900/30 transition-all"
                >
                  <span>{loading ? 'Verifying...' : 'Open Owner Dashboard'}</span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-slate-800/80 text-center">
                <button
                  type="button"
                  onClick={() => switchPortal('member')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Member Login
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="text-xs text-slate-500 text-center lg:text-left">
          CYFO Smart Gym Management · Owner-Issued Member Credentials & Role Security
        </p>
      </div>
    </div>
  );
}
