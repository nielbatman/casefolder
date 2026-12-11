import React, { useState, useEffect, useCallback } from 'react';
import {
  AuthService,
  validatePasswordStrength,
  type AuthSecurityState,
  type TotpEnrollmentData,
} from '../services/authService';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  Loader2,
  ArrowRight,
  Sun,
  Moon,
  Smartphone,
  KeyRound,
  Copy,
  Check,
  LogOut,
  CheckCircle2,
} from 'lucide-react';

interface LoginPageProps {
  onLoginSuccess: (securityState: AuthSecurityState) => void;
  initialSecurityState?: AuthSecurityState | null;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

type AuthStep = 'credentials' | 'mfa-verify' | 'mfa-enroll' | 'change-password';

function getStepFromState(state: AuthSecurityState | null): AuthStep {
  if (!state?.hasSession) return 'credentials';
  if (state.needsMfaEnrollment) return 'mfa-enroll';
  if (state.needsMfaVerification) return 'mfa-verify';
  if (state.needsPasswordChange) return 'change-password';
  return 'credentials';
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  initialSecurityState = null,
  theme = 'light',
  onToggleTheme,
}) => {
  const [step, setStep] = useState<AuthStep>(() => getStepFromState(initialSecurityState));
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // MFA states
  const [activeState, setActiveState] = useState<AuthSecurityState | null>(initialSecurityState);
  const [totpCode, setTotpCode] = useState('');
  const [enrollmentData, setEnrollmentData] = useState<TotpEnrollmentData | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // First-login password change states
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const routeFromSecurityState = useCallback(
    async (state: AuthSecurityState) => {
      setActiveState(state);
      setErrorMessage(null);

      if (!state.hasSession) {
        setStep('credentials');
        return;
      }

      if (state.needsMfaEnrollment) {
        setIsLoading(true);
        try {
          const enroll = await AuthService.startTotpEnrollment();
          setEnrollmentData(enroll);
          setTotpCode('');
          setStep('mfa-enroll');
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Unable to initialize Google Authenticator setup.';
          setErrorMessage(msg);
          setStep('credentials');
        } finally {
          setIsLoading(false);
        }
        return;
      }

      if (state.needsMfaVerification) {
        setTotpCode('');
        setStep('mfa-verify');
        return;
      }

      if (state.needsPasswordChange) {
        setNewPassword('');
        setConfirmPassword('');
        setStep('change-password');
        return;
      }

      onLoginSuccess(state);
    },
    [onLoginSuccess]
  );

  useEffect(() => {
    if (step !== 'mfa-enroll' || enrollmentData) return;

    let active = true;
    AuthService.startTotpEnrollment()
      .then((enroll) => {
        if (active) {
          setEnrollmentData(enroll);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Unable to initialize Google Authenticator setup.';
          setErrorMessage(msg);
        }
      });

    return () => {
      active = false;
    };
  }, [step, enrollmentData]);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!identifier.trim() || !password) {
      setErrorMessage('Please enter both your username/email and password.');
      return;
    }

    setIsLoading(true);
    try {
      const state = await AuthService.signIn(identifier, password);
      await routeFromSecurityState(state);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed. Please verify your credentials.';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const factorId =
      step === 'mfa-enroll'
        ? enrollmentData?.factorId
        : activeState?.verifiedTotpFactors[0]?.id;

    if (!factorId) {
      setErrorMessage('Authenticator factor not found. Please sign in again.');
      return;
    }

    setIsLoading(true);
    try {
      await AuthService.verifyTotpCode(factorId, totpCode);
      const updatedState = await AuthService.getAuthSecurityState();
      await routeFromSecurityState(updatedState);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid verification code.';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangeDefaultPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      setErrorMessage(strength.error || 'Please choose a stronger password.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('New password and confirmation do not match.');
      return;
    }

    if (password && newPassword === password) {
      setErrorMessage('Please choose a new password different from your temporary/default password.');
      return;
    }

    setIsLoading(true);
    try {
      await AuthService.changePassword(newPassword);
      const updatedState = await AuthService.getAuthSecurityState();
      await routeFromSecurityState(updatedState);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update password.';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSwitchAccount = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      await AuthService.signOut();
    } catch {
      // ignore
    } finally {
      setActiveState(null);
      setEnrollmentData(null);
      setTotpCode('');
      setPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setStep('credentials');
      setIsLoading(false);
    }
  };

  const handleCopySecret = async () => {
    if (!enrollmentData?.secret) return;
    await navigator.clipboard.writeText(enrollmentData.secret);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  };

  const passwordStrength = validatePasswordStrength(newPassword);

  return (
    <div
      className={`min-h-screen text-slate-900 dark:text-slate-100 flex items-center justify-center p-4 relative overflow-hidden transition-colors duration-300 ${theme === 'dark' ? 'bg-[#0B0F17] aurora-bg-dark' : 'bg-[#F8FAFC] aurora-bg-light'
        }`}
    >
      {/* Background Ambient Mesh & Rich Glows */}
      <div className="fixed inset-0 bg-mesh-pattern pointer-events-none opacity-40 dark:opacity-20" />
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[450px] h-[450px] bg-blue-500/15 dark:bg-blue-600/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-1/4 left-1/2 -translate-x-1/2 w-[400px] h-[400px] bg-amber-400/12 dark:bg-amber-500/10 rounded-full blur-[120px] pointer-events-none" />

      {/* Top right theme toggle */}
      {onToggleTheme && (
        <div className="absolute top-4 right-4 z-20">
          <button
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to Light Template' : 'Switch to Dark Template'}
            aria-label="Toggle theme mode"
            className="p-2.5 rounded-xl text-slate-600 hover:text-slate-900 bg-white/90 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow transition-all cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" />
            )}
          </button>
        </div>
      )}

      <div className="w-full max-w-md relative z-10 animate-fade-in">
        <div className="bg-white/95 dark:bg-slate-900/90 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xl shadow-blue-950/15 dark:shadow-2xl">
          {/* Official CCPS Navy & Gold Top Header Banner */}
          <div className="relative px-6 pt-7 pb-6 bg-gradient-to-br from-[#07173E] via-[#0B2A6F] to-[#113D99] border-b-2 border-amber-400/80 flex flex-col items-center text-center overflow-hidden">
            {/* Gold top accent stripe */}
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500" />
            <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-amber-400/10 blur-2xl pointer-events-none" />

            <div className="relative mb-3.5 group z-10">
              <div className="absolute -inset-2 rounded-full bg-gradient-to-tr from-amber-400/35 via-blue-400/25 to-amber-300/35 blur-md opacity-80 group-hover:opacity-100 transition-opacity pointer-events-none" />
              <div className="relative w-28 h-28 rounded-full flex items-center justify-center transition-transform duration-300 group-hover:scale-105">
                <img
                  src="/folder.png"
                  alt="Caloocan Police Case Docket Logo"
                  className="w-full h-full object-contain drop-shadow-[0_8px_18px_rgba(0,0,0,0.5)]"
                />
              </div>
            </div>

            <div className="relative z-10 flex items-center justify-center gap-2 flex-wrap mb-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-800/85 text-white border border-red-400/30 text-[10px] font-mono uppercase font-bold tracking-wider shadow-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-white/90 animate-ping" />
                PHILIPPINE NATIONAL POLICE
              </span>
              <span className="text-amber-300/60 text-xs">•</span>
              <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-amber-300">
                Northern Police District
              </span>
            </div>

            <h1 className="relative z-10 text-xl sm:text-2xl font-black tracking-tight text-white drop-shadow-sm">
              Caloocan City Police Station
            </h1>
            <div className="relative z-10 mt-1.5 h-0.5 w-20 rounded-full bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
            <p className="relative z-10 text-xs text-blue-100/90 mt-1.5 font-medium">
              E-Case Folder • Secure Multi-User Access
            </p>
          </div>

          <div className="p-6 sm:p-7">

          {/* Error Alert Box */}
          {errorMessage && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5 animate-slide-down">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-500 dark:text-rose-400 mt-0.5" />
              <div className="flex-1 leading-relaxed">{errorMessage}</div>
            </div>
          )}

          {/* STEP 1: USERNAME/EMAIL & PASSWORD */}
          {step === 'credentials' && (
            <form onSubmit={handleCredentialsSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                  Username or Email
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500" />
                  <input
                    type="text"
                    required
                    autoFocus
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. name.lastname@pnp.gov.ph"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950 focus:border-transparent transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter account password"
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950 focus:border-transparent transition-all font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-2 py-3 px-4 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-[#0B2A6F] via-[#1342A8] to-[#1D4ED8] hover:from-[#0E3385] hover:to-[#2563EB] active:scale-[0.99] disabled:opacity-60 transition-all shadow-lg shadow-blue-950/25 border border-amber-400/30 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying Credentials...</span>
                  </>
                ) : (
                  <>
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 pt-1">
                Protected by Google Authenticator 2FA. First-time users will be guided through setup.
              </p>
            </form>
          )}

          {/* STEP 2A: GOOGLE AUTHENTICATOR VERIFICATION */}
          {step === 'mfa-verify' && (
            <form onSubmit={handleVerifyMfa} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 flex items-start gap-3">
                <div className="p-2 rounded-xl bg-blue-600 text-white shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Google Authenticator Verification
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                    Account: <span className="font-mono font-semibold">{activeState?.user?.email}</span>
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                  6-Digit Authenticator Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full py-3 px-4 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-center text-2xl font-mono font-bold tracking-[0.45em] placeholder-slate-300 dark:placeholder-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 text-center">
                  Open the Google Authenticator app and enter the 6-digit code.
                </p>
              </div>

              <button
                type="submit"
                disabled={isLoading || totpCode.length !== 6}
                className="w-full py-3 px-4 rounded-xl font-semibold text-sm text-white bg-blue-600 hover:bg-blue-500 active:scale-[0.99] disabled:opacity-50 transition-all shadow-glow-primary border border-blue-400/30 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying Code...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Verify & Sign In</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSwitchAccount}
                disabled={isLoading}
                className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign in with a different account</span>
              </button>
            </form>
          )}

          {/* STEP 2B: MANDATORY GOOGLE AUTHENTICATOR ENROLLMENT */}
          {step === 'mfa-enroll' && (
            <form onSubmit={handleVerifyMfa} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/50">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300 font-bold text-xs">
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>First-Time Setup: Link Google Authenticator</span>
                </div>
                <p className="text-[11px] text-amber-800 dark:text-amber-200/90 mt-1 leading-relaxed">
                  Scan this QR code using <strong>Google Authenticator</strong> on your phone, then enter the 6-digit code to activate 2FA.
                </p>
              </div>

              {enrollmentData ? (
                <>
                  {/* Always keep white backdrop so QR scanner works in dark mode */}
                  <div className="flex flex-col items-center p-4 rounded-2xl bg-white border border-slate-200 shadow-inner">
                    <img
                      src={enrollmentData.qrCode}
                      alt="Google Authenticator QR Code"
                      className="w-44 h-44 object-contain"
                    />
                  </div>

                  {/* Manual Secret Key fallback */}
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Manual Setup Key
                      </span>
                      <span className="block font-mono text-xs text-slate-800 dark:text-slate-200 truncate">
                        {enrollmentData.secret}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopySecret}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {copiedSecret ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                      Enter 6-Digit Code from App
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      required
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="w-full py-2.5 px-4 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-center text-xl font-mono font-bold tracking-[0.45em] placeholder-slate-300 dark:placeholder-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading || totpCode.length !== 6}
                    className="w-full py-3 px-4 rounded-xl font-semibold text-sm text-white bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] disabled:opacity-50 transition-all shadow-glow-emerald flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Activating 2FA...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Activate Google Authenticator</span>
                      </>
                    )}
                  </button>
                </>
              ) : (
                <div className="py-8 flex flex-col items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                  <span>Generating Authenticator QR Code...</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleSwitchAccount}
                disabled={isLoading}
                className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cancel & Sign Out</span>
              </button>
            </form>
          )}

          {/* STEP 3: FIRST-LOGIN PASSWORD CHANGE */}
          {step === 'change-password' && (
            <form onSubmit={handleChangeDefaultPassword} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-blue-50/90 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 flex items-start gap-3">
                <div className="p-2 rounded-xl bg-blue-600 text-white shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Change Default Password
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                    Google Authenticator is verified. Please set your own personal password before entering the terminal.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                  New Personal Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    autoFocus
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 chars (A-Z, a-z, 0-9)"
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Strength indicator */}
                {newPassword.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4].map((level) => (
                        <div
                          key={level}
                          className={`h-1.5 flex-1 rounded-full transition-colors ${passwordStrength.score >= level
                              ? passwordStrength.score <= 1
                                ? 'bg-rose-500'
                                : passwordStrength.score === 2
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                              : 'bg-slate-200 dark:bg-slate-800'
                            }`}
                        />
                      ))}
                      <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 ml-1">
                        {passwordStrength.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                      <span className={`flex items-center gap-1 ${passwordStrength.checks.minLength ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                        <CheckCircle2 className="w-3 h-3" /> 8+ characters
                      </span>
                      <span className={`flex items-center gap-1 ${passwordStrength.checks.hasUpper && passwordStrength.checks.hasLower ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                        <CheckCircle2 className="w-3 h-3" /> Upper & lower case
                      </span>
                      <span className={`flex items-center gap-1 ${passwordStrength.checks.hasNumber ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                        <CheckCircle2 className="w-3 h-3" /> At least 1 number
                      </span>
                      <span className={`flex items-center gap-1 ${passwordStrength.checks.hasSpecial ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                        <CheckCircle2 className="w-3 h-3" /> Symbol (bonus)
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading || !passwordStrength.valid}
                className="w-full py-3 px-4 rounded-xl font-semibold text-sm text-white bg-blue-600 hover:bg-blue-500 active:scale-[0.99] disabled:opacity-50 transition-all shadow-glow-primary border border-blue-400/30 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Password...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Save Password & Enter Terminal</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSwitchAccount}
                disabled={isLoading}
                className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </form>
          )}

          {/* Official Security Footer */}
          <div className="mt-6 pt-3 text-center border-t border-slate-200 dark:border-slate-800/60">
            <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono uppercase tracking-wider">
              OFFICIAL USE ONLY • CCPS SIDMS E-CASE FOLDER
            </p>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
