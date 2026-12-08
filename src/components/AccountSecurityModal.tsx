import React, { useState } from 'react';
import {
  AuthService,
  validatePasswordStrength,
  type AuthSecurityState,
  type TotpEnrollmentData,
  type UserProfileSummary,
  type UserRole,
} from '../services/authService';
import {
  X,
  ShieldCheck,
  KeyRound,
  Smartphone,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
  Users,
  ShieldAlert,
  LogOut,
} from 'lucide-react';

interface AccountSecurityModalProps {
  isOpen: boolean;
  onClose: () => void;
  securityState: AuthSecurityState;
  onSecurityUpdated: () => Promise<void>;
  onNotify: (title: string, message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  onLogout?: () => void;
}

export const AccountSecurityModal: React.FC<AccountSecurityModalProps> = ({
  isOpen,
  onClose,
  securityState,
  onSecurityUpdated,
  onNotify,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<'password' | 'authenticator' | 'users'>('password');

  // Admin User Roles State
  const [usersList, setUsersList] = useState<UserProfileSummary[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  // Google Authenticator Re-enroll State
  const [newEnrollment, setNewEnrollment] = useState<TotpEnrollmentData | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [isMfaWorking, setIsMfaWorking] = useState(false);
  const [mfaError, setMfaError] = useState<string | null>(null);

  const resetFormState = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError(null);
    setPasswordSuccess(null);
    setNewEnrollment(null);
    setVerifyCode('');
    setMfaError(null);
    setUsersError(null);
    setActiveTab('password');
  };

  const loadUsers = async () => {
    if (!securityState.isAdmin) return;
    setIsLoadingUsers(true);
    setUsersError(null);
    try {
      const profiles = await AuthService.listUserProfiles();
      setUsersList(profiles);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to load user list.';
      setUsersError(msg);
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const handleToggleUserRole = async (profile: UserProfileSummary) => {
    const nextRole: UserRole = profile.role === 'Admin' ? 'IOC' : 'Admin';
    setUpdatingUserId(profile.id);
    setUsersError(null);
    try {
      await AuthService.updateUserRole(profile.id, nextRole);
      setUsersList((prev) =>
        prev.map((u) => (u.id === profile.id ? { ...u, role: nextRole } : u))
      );
      onNotify(
        'Role Updated',
        `${profile.username} (${profile.email}) is now ${nextRole === 'Admin' ? 'an Admin' : 'a Regular User (IOC)'}.`,
        'success'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update role.';
      setUsersError(msg);
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleClose = () => {
    resetFormState();
    onClose();
  };

  if (!isOpen) return null;

  const strength = validatePasswordStrength(newPassword);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }

    if (!strength.valid) {
      setPasswordError(strength.error || 'New password is too weak.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setIsSavingPassword(true);
    try {
      await AuthService.changePassword(newPassword, {
        currentPassword,
        userEmail: securityState.user?.email,
      });

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess('Your password has been updated successfully.');
      onNotify('Password Updated', 'Your personal password was changed securely.', 'success');
      await onSecurityUpdated();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to update password.';
      setPasswordError(msg);
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleStartReenroll = async () => {
    setMfaError(null);
    setIsMfaWorking(true);
    try {
      const enroll = await AuthService.startTotpEnrollment('Google Authenticator');
      setNewEnrollment(enroll);
      setVerifyCode('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to start Google Authenticator setup.';
      setMfaError(msg);
    } finally {
      setIsMfaWorking(false);
    }
  };

  const handleConfirmReenroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEnrollment) return;

    setMfaError(null);
    setIsMfaWorking(true);
    const oldFactorIds = securityState.verifiedTotpFactors.map((f) => f.id);

    try {
      await AuthService.verifyTotpCode(newEnrollment.factorId, verifyCode);

      // Remove previous TOTP factors only after the new one is verified
      for (const oldId of oldFactorIds) {
        if (oldId !== newEnrollment.factorId) {
          await AuthService.unenrollFactor(oldId);
        }
      }

      setNewEnrollment(null);
      setVerifyCode('');
      await onSecurityUpdated();
      onNotify('Google Authenticator Updated', 'Your new 2FA device is now active.', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to verify new authenticator code.';
      setMfaError(msg);
    } finally {
      setIsMfaWorking(false);
    }
  };

  const handleCopySecret = async () => {
    if (!newEnrollment?.secret) return;
    await navigator.clipboard.writeText(newEnrollment.secret);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
      <div
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-slide-up"
        role="dialog"
        aria-modal="true"
        aria-label="Account Security Settings"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Account & Security
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                {securityState.username} • {securityState.user?.email}
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close security modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status Summary Pill */}
        <div className="px-6 pt-4">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/50 text-xs">
            <span className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Google Authenticator 2FA Active
            </span>
            <div className="flex items-center gap-1.5">
              <span
                className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                  securityState.isAdmin
                    ? 'bg-amber-500 text-white'
                    : 'bg-blue-600 text-white'
                }`}
              >
                {securityState.isAdmin ? 'Admin' : 'Regular User'}
              </span>
              <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                {securityState.currentLevel?.toUpperCase() || 'AAL2'}
              </span>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-4 flex gap-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('password')}
            className={`pb-3 px-2 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'password'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Change Password</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('authenticator')}
            className={`pb-3 px-2 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'authenticator'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Google Authenticator</span>
          </button>
          {securityState.isAdmin && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('users');
                loadUsers();
              }}
              className={`pb-3 px-2 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'users'
                  ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Admin Roles</span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-6 max-h-[68vh] overflow-y-auto">
          {activeTab === 'password' && (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              {passwordError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{passwordError}</span>
                </div>
              )}

              {passwordSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{passwordSuccess}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                  Current Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter your current password"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords(!showPasswords)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                  >
                    {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                  New Password
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 8 chars (uppercase, lowercase, number)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {newPassword.length > 0 && (
                  <div className="mt-2 flex items-center gap-1.5">
                    {[1, 2, 3, 4].map((level) => (
                      <div
                        key={level}
                        className={`h-1.5 flex-1 rounded-full ${
                          strength.score >= level
                            ? strength.score <= 1
                              ? 'bg-rose-500'
                              : strength.score === 2
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                            : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                      />
                    ))}
                    <span className="text-[10px] font-mono font-bold text-slate-500 ml-1">
                      {strength.label}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirm New Password
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <button
                type="submit"
                disabled={isSavingPassword || !strength.valid}
                className="w-full py-2.5 px-4 rounded-xl font-semibold text-sm text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isSavingPassword ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Updating Password...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" />
                    <span>Update Password</span>
                  </>
                )}
              </button>
            </form>
          )}

          {activeTab === 'authenticator' && (
            <div className="space-y-4">
              {mfaError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{mfaError}</span>
                </div>
              )}

              {!newEnrollment ? (
                <>
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Registered Authenticator Devices
                    </p>
                    {securityState.verifiedTotpFactors.map((factor) => (
                      <div
                        key={factor.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Smartphone className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {factor.friendly_name || 'Google Authenticator'}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Added {new Date(factor.created_at).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                          Verified
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                    Switching phones? You can link a new Google Authenticator app first; your old device stays active until you verify the new 6-digit code.
                  </div>

                  <button
                    type="button"
                    onClick={handleStartReenroll}
                    disabled={isMfaWorking}
                    className="w-full py-2.5 px-4 rounded-xl font-semibold text-xs sm:text-sm text-white bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isMfaWorking ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Generating QR Code...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-4 h-4" />
                        <span>Replace / Link New Google Authenticator</span>
                      </>
                    )}
                  </button>
                </>
              ) : (
                <form onSubmit={handleConfirmReenroll} className="space-y-4">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Scan the QR code below in your new <strong>Google Authenticator</strong> app and enter the 6-digit code to switch devices.
                  </p>

                  <div className="flex justify-center p-4 rounded-2xl bg-white border border-slate-200">
                    <img
                      src={newEnrollment.qrCode}
                      alt="New Google Authenticator QR Code"
                      className="w-40 h-40 object-contain"
                    />
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-slate-800 dark:text-slate-200 truncate">
                      {newEnrollment.secret}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySecret}
                      className="px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {copiedSecret ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-center text-xl font-mono font-bold tracking-[0.45em]"
                  />

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setNewEnrollment(null)}
                      disabled={isMfaWorking}
                      className="flex-1 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isMfaWorking || verifyCode.length !== 6}
                      className="flex-1 py-2.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {isMfaWorking ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                      <span>Verify & Switch</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {activeTab === 'users' && securityState.isAdmin && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-900 dark:text-amber-200 leading-relaxed flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div>
                  <strong>Admin Access:</strong> Admins can edit/delete all case folders and promote a second Admin. Regular users (IOC) can only edit or delete the case folders they uploaded.
                </div>
              </div>

              {usersError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{usersError}</span>
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Registered Users ({usersList.length})
                </span>
                <button
                  type="button"
                  onClick={loadUsers}
                  disabled={isLoadingUsers}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isLoadingUsers ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              {isLoadingUsers ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  <span>Loading user accounts...</span>
                </div>
              ) : usersList.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No user profiles found yet. Make sure the latest Supabase SQL schema has been executed.
                </p>
              ) : (
                <div className="space-y-2">
                  {usersList.map((profile) => {
                    const isSelf = profile.id === securityState.user?.id;
                    const isPrimaryAdmin = profile.email.toLowerCase() === 'roniel.deguzman@pnp.gov.ph';
                    const isLocked = isSelf || isPrimaryAdmin;
                    return (
                      <div
                        key={profile.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {profile.username}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                                profile.role === 'Admin'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                  : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {profile.role === 'Admin' ? 'Admin' : 'Regular User'}
                            </span>
                          </div>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            {profile.email}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={isLocked || updatingUserId === profile.id}
                          onClick={() => handleToggleUserRole(profile)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors shrink-0 ${
                            isLocked
                              ? 'bg-slate-100 dark:bg-slate-900 text-slate-400 cursor-not-allowed'
                              : profile.role === 'Admin'
                              ? 'bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 cursor-pointer'
                              : 'bg-amber-500 hover:bg-amber-400 text-white cursor-pointer'
                          }`}
                          title={isLocked ? 'Primary/current admin role cannot be removed here' : undefined}
                        >
                          {updatingUserId === profile.id
                            ? 'Saving...'
                            : profile.role === 'Admin'
                            ? 'Set Regular'
                            : 'Make Admin'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer with Sign Out button for mobile convenience */}
        {onLogout && (
          <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
              {securityState.user?.email}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 dark:text-rose-400 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 dark:border-rose-900/60 flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
