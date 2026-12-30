import { useState } from 'react';
import { ArrowRight, ShieldCheck, QrCode, BarChart3, Eye, EyeOff, KeyRound, UserCheck, Cloud } from 'lucide-react';
import { CyfoLogo } from './CyfoLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { CYFO_IMAGES } from '../lib/utils';

interface LoginScreenProps {
  hasOwnerPassword: boolean;
  onMemberSignIn: (memberCode: string, password: string) => Promise<void>;
  onOwnerPasswordSignIn: (password: string) => Promise<void>;
  onOwnerPasswordSetup: (password: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  error?: string | null;
}

export function LoginScreen({
  hasOwnerPassword,
  onMemberSignIn,
  onOwnerPasswordSignIn,
  onOwnerPasswordSetup,
  onGoogleSignIn,
  error,
}: LoginScreenProps) {
  const [tab, setTab] = useState<'member' | 'owner'>('member');
  const [memberCode, setMemberCode] = useState('');
  const [memberPassword, setMemberPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerConfirm, setOwnerConfirm] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const activeError = localError ?? error;

  const handleMemberSubmit = async (e: React.FormEvent) => {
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
    if (!hasOwnerPassword && ownerPassword !== ownerConfirm) {
      setLocalError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      if (hasOwnerPassword) {
        await onOwnerPasswordSignIn(ownerPassword);
      } else {
        await onOwnerPasswordSetup(ownerPassword);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleClick = async () => {
    setLocalError(null);
    setLoading(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled.';
      setLocalError(
        msg.includes('unauthorized-domain')
          ? 'Google sign-in requires this domain in Firebase Console. Use Owner password above for instant access.'
          : msg
      );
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
              <p className="text-sm font-medium text-white">QR & Self Check-In</p>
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
              <p className="text-xs text-slate-400 mt-1">Private Member accounts & full Owner control.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Sign-In Column */}
      <div className="lg:col-span-5 flex flex-col justify-between p-8 sm:p-12 lg:p-14">
        <div className="flex items-center justify-between gap-3">
          <div className="lg:hidden">
            <CyfoLogo />
          </div>
          <div className="ml-auto">
            <PWAInstallButton variant="login" />
          </div>
        </div>

        <div className="max-w-sm w-full mx-auto my-auto py-8">
          <div className="hidden lg:block mb-5">
            <p className="text-xs font-medium text-slate-400">Member & Owner Portal</p>
          </div>
          <h2 className="font-display text-3xl font-bold text-white tracking-tight mb-2">
            Sign in to CYFO
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed mb-6">
            {tab === 'member'
              ? 'Sign in with the Member ID and password provided by your gym owner.'
              : hasOwnerPassword
              ? 'Sign in as the gym owner to manage members, fees, and attendance.'
              : 'Create your Owner password once to lock and manage your gym workspace.'}
          </p>

          {/* Role tab switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 mb-6 rounded-lg bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setTab('member');
                setLocalError(null);
              }}
              className={`inline-flex items-center justify-center gap-2 py-2 rounded-md text-xs font-semibold transition-colors ${
                tab === 'member'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              Member Login
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('owner');
                setLocalError(null);
              }}
              className={`inline-flex items-center justify-center gap-2 py-2 rounded-md text-xs font-semibold transition-colors ${
                tab === 'owner'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              Owner Login
            </button>
          </div>

          {activeError && (
            <div className="mb-5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              {activeError}
            </div>
          )}

          {tab === 'member' ? (
            <form onSubmit={handleMemberSubmit} className="space-y-4">
              <label className="block text-xs font-medium text-slate-300">
                Member ID
                <input
                  required
                  type="text"
                  autoComplete="username"
                  value={memberCode}
                  onChange={(e) => setMemberCode(e.target.value)}
                  placeholder="e.g. CYFO-1001"
                  className="mt-1.5 w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900/90 text-sm font-mono uppercase text-white placeholder:text-slate-500 placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-blue-500/50"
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
                <span>{loading ? 'Signing in...' : 'Sign in as Member'}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleOwnerSubmit} className="space-y-4">
                <label className="block text-xs font-medium text-slate-300">
                  {hasOwnerPassword ? 'Owner Password' : 'Create Owner Password'}
                  <div className="relative mt-1.5">
                    <input
                      required
                      minLength={4}
                      type={showPass ? 'text' : 'password'}
                      autoComplete={hasOwnerPassword ? 'current-password' : 'new-password'}
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      placeholder={hasOwnerPassword ? 'Enter owner password' : 'Minimum 4 characters'}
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

                {!hasOwnerPassword && (
                  <label className="block text-xs font-medium text-slate-300">
                    Confirm Owner Password
                    <input
                      required
                      minLength={4}
                      type={showPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={ownerConfirm}
                      onChange={(e) => setOwnerConfirm(e.target.value)}
                      placeholder="Re-enter password"
                      className="mt-1.5 w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900/90 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    />
                  </label>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  <span>
                    {loading
                      ? 'Please wait...'
                      : hasOwnerPassword
                      ? 'Sign in as Owner'
                      : 'Set Password & Open Dashboard'}
                  </span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-800" />
                </div>
                <div className="relative flex justify-center text-[11px]">
                  <span className="bg-[#080C14] px-2 text-slate-500">or optional cloud sync</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleGoogleClick()}
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-900/70 hover:bg-slate-800 disabled:opacity-60 text-slate-200 text-xs font-medium transition-colors"
              >
                <Cloud className="w-3.5 h-3.5 text-cyan-400" />
                <span>Continue with Google (Cloud Sync)</span>
              </button>
            </div>
          )}

          <div className="mt-7 pt-5 border-t border-slate-800 space-y-2 text-xs text-slate-400">
            <p className="font-medium text-slate-300">Access permissions</p>
            <p>Owner — Full control: member IDs, passwords, block/activate, fees & attendance edits</p>
            <p>Member — Private portal: own profile, self attendance & history only</p>
          </div>
        </div>

        <p className="text-xs text-slate-500 text-center lg:text-left">
          CYFO Smart Gym Management · Hashed Passwords & Role Isolation
        </p>
      </div>
    </div>
  );
}
