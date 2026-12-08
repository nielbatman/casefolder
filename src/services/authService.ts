import { createClient, type Factor, type Session, type User } from '@supabase/supabase-js';
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from '../lib/supabase';

export type UserRole = 'IOC' | 'Supervisor' | 'Admin';

export interface UserProfileSummary {
  id: string;
  username: string;
  email: string;
  full_name: string | null;
  role: UserRole;
  must_change_password: boolean;
  created_at: string;
}

export interface AuthSecurityState {
  hasSession: boolean;
  session: Session | null;
  user: User | null;
  displayName: string;
  username: string;
  role: UserRole;
  isAdmin: boolean;
  currentLevel: string | null;
  nextLevel: string | null;
  verifiedTotpFactors: Factor[];
  needsMfaVerification: boolean;
  needsMfaEnrollment: boolean;
  needsPasswordChange: boolean;
  isFullyAuthenticated: boolean;
}

export interface TotpEnrollmentData {
  factorId: string;
  qrCode: string;
  secret: string;
  uri: string;
}

export interface PasswordValidationResult {
  valid: boolean;
  score: number; // 0 to 4
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  checks: {
    minLength: boolean;
    hasUpper: boolean;
    hasLower: boolean;
    hasNumber: boolean;
    hasSpecial: boolean;
  };
  error?: string;
}

export function validatePasswordStrength(password: string): PasswordValidationResult {
  const checks = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };

  let score = 0;
  if (checks.minLength) score++;
  if (checks.hasUpper && checks.hasLower) score++;
  if (checks.hasNumber) score++;
  if (checks.hasSpecial || password.length >= 12) score++;

  const labels: Array<'Weak' | 'Fair' | 'Good' | 'Strong'> = ['Weak', 'Weak', 'Fair', 'Good', 'Strong'];
  const label = labels[score];

  let error: string | undefined;
  if (!checks.minLength) {
    error = 'Password must be at least 8 characters long.';
  } else if (!checks.hasUpper || !checks.hasLower || !checks.hasNumber) {
    error = 'Password must include uppercase, lowercase, and at least one number.';
  }

  return {
    valid: checks.minLength && checks.hasUpper && checks.hasLower && checks.hasNumber,
    score,
    label,
    checks,
    error,
  };
}

export class AuthService {
  /**
   * Resolves a username or email to an account email for Supabase Auth.
   */
  public static async resolveEmailFromIdentifier(identifier: string): Promise<string> {
    const trimmed = identifier.trim().toLowerCase();
    if (!trimmed) {
      throw new Error('Please enter your username or email.');
    }

    if (trimmed.includes('@')) {
      return trimmed;
    }

    try {
      const { data, error } = await supabase.rpc('resolve_login_email', {
        p_identifier: trimmed,
      });

      if (!error && typeof data === 'string' && data.includes('@')) {
        return data.trim().toLowerCase();
      }
    } catch {
      // RPC may not exist yet if SQL script hasn't been re-run; fall back below
    }

    return `${trimmed}@ccps.local`;
  }

  /**
   * Evaluates current session, AAL level, TOTP factors, and password status.
   */
  public static async getAuthSecurityState(existingSession?: Session | null): Promise<AuthSecurityState> {
    const session =
      existingSession !== undefined
        ? existingSession
        : (await supabase.auth.getSession()).data.session;

    if (!session?.user) {
      return {
        hasSession: false,
        session: null,
        user: null,
        displayName: '',
        username: '',
        role: 'IOC',
        isAdmin: false,
        currentLevel: null,
        nextLevel: null,
        verifiedTotpFactors: [],
        needsMfaVerification: false,
        needsMfaEnrollment: false,
        needsPasswordChange: false,
        isFullyAuthenticated: false,
      };
    }

    const user = session.user;
    const email = user.email || '';
    const username =
      (typeof user.user_metadata?.username === 'string' && user.user_metadata.username.trim()) ||
      email.split('@')[0] ||
      'officer';
    const displayName =
      (typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) ||
      email ||
      username;

    const [{ data: aalData }, { data: factorsData }, profileRes] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
      supabase
        .from('user_profiles')
        .select('role, username, full_name')
        .eq('id', user.id)
        .maybeSingle(),
    ]);

    const profileRole = profileRes.data?.role as UserRole | undefined;
    const isPrimaryAdminEmail = email.toLowerCase() === 'roniel.deguzman@pnp.gov.ph';
    const role: UserRole =
      profileRole === 'Admin' || isPrimaryAdminEmail
        ? 'Admin'
        : profileRole === 'Supervisor'
        ? 'Supervisor'
        : 'IOC';
    const isAdmin = role === 'Admin';
    const resolvedUsername =
      (typeof profileRes.data?.username === 'string' && profileRes.data.username.trim()) ||
      username;
    const resolvedDisplayName =
      (typeof profileRes.data?.full_name === 'string' && profileRes.data.full_name.trim()) ||
      displayName;

    const currentLevel = aalData?.currentLevel ?? null;
    const nextLevel = aalData?.nextLevel ?? null;
    const verifiedTotpFactors = (factorsData?.totp || []).filter((f) => f.status === 'verified');

    const hasVerifiedTotp = verifiedTotpFactors.length > 0;
    const needsMfaEnrollment = !hasVerifiedTotp;
    const needsMfaVerification = hasVerifiedTotp && currentLevel !== 'aal2';
    const needsPasswordChange = user.user_metadata?.password_changed !== true;

    const isFullyAuthenticated =
      hasVerifiedTotp &&
      currentLevel === 'aal2' &&
      !needsPasswordChange;

    return {
      hasSession: true,
      session,
      user,
      displayName: resolvedDisplayName,
      username: resolvedUsername,
      role,
      isAdmin,
      currentLevel,
      nextLevel,
      verifiedTotpFactors,
      needsMfaVerification,
      needsMfaEnrollment,
      needsPasswordChange,
      isFullyAuthenticated,
    };
  }

  /**
   * Signs in with username or email + password and returns the resulting security state.
   */
  public static async signIn(identifier: string, password: string): Promise<AuthSecurityState> {
    const email = await this.resolveEmailFromIdentifier(identifier);

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      if (error.message.toLowerCase().includes('invalid login credentials')) {
        throw new Error('Invalid username/email or password. Please check your credentials.');
      }
      throw error;
    }

    if (!data.session) {
      throw new Error('Unable to establish an authenticated session.');
    }

    return this.getAuthSecurityState(data.session);
  }

  /**
   * Cleans up stale unverified TOTP factors and initiates a new Google Authenticator enrollment.
   */
  public static async startTotpEnrollment(friendlyName = 'Google Authenticator'): Promise<TotpEnrollmentData> {
    const { data: existingFactors } = await supabase.auth.mfa.listFactors();
    const unverifiedTotp = (existingFactors?.all || []).filter(
      (f) => f.factor_type === 'totp' && f.status === 'unverified'
    );

    for (const stale of unverifiedTotp) {
      await supabase.auth.mfa.unenroll({ factorId: stale.id });
    }

    const uniqueName = `${friendlyName} #${Date.now().toString().slice(-4)}`;
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: uniqueName,
      issuer: 'CCPS E-Case Folder',
    });

    if (error || !data) {
      throw error || new Error('Failed to start Google Authenticator setup.');
    }

    return {
      factorId: data.id,
      qrCode: data.totp.qr_code,
      secret: data.totp.secret,
      uri: data.totp.uri,
    };
  }

  /**
   * Verifies a 6-digit TOTP code from Google Authenticator and promotes session to AAL2.
   */
  public static async verifyTotpCode(factorId: string, rawCode: string): Promise<void> {
    const code = rawCode.replace(/\s+/g, '').trim();
    if (!/^\d{6}$/.test(code)) {
      throw new Error('Please enter a valid 6-digit code from Google Authenticator.');
    }

    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code,
    });

    if (error) {
      if (error.message.toLowerCase().includes('invalid totp')) {
        throw new Error('Invalid or expired 6-digit code. Check the timer in Google Authenticator and try again.');
      }
      throw error;
    }
  }

  /**
   * Verifies current password using an isolated non-persistent client so the primary AAL2 session stays intact.
   */
  public static async verifyCurrentPassword(email: string, currentPassword: string): Promise<void> {
    const isolatedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const { error } = await isolatedClient.auth.signInWithPassword({
      email,
      password: currentPassword,
    });

    if (error) {
      throw new Error('Current password is incorrect.');
    }
  }

  /**
   * Changes the signed-in user's password and marks the default password as replaced.
   */
  public static async changePassword(
    newPassword: string,
    options?: { currentPassword?: string; userEmail?: string }
  ): Promise<void> {
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      throw new Error(strength.error || 'Password does not meet security requirements.');
    }

    if (options?.currentPassword !== undefined) {
      if (!options.userEmail) {
        throw new Error('User email is required to verify current password.');
      }
      if (options.currentPassword === newPassword) {
        throw new Error('New password must be different from your current password.');
      }
      await this.verifyCurrentPassword(options.userEmail, options.currentPassword);
    }

    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
      data: {
        password_changed: true,
        password_changed_at: new Date().toISOString(),
      },
    });

    if (error) {
      throw error;
    }

    // Best-effort sync to user_profiles table if it exists
    if (data.user) {
      try {
        await supabase
          .from('user_profiles')
          .update({
            must_change_password: false,
            updated_at: new Date().toISOString(),
          })
          .eq('id', data.user.id);
      } catch {
        // Ignore if user_profiles table hasn't been created yet
      }
    }
  }

  /**
   * Removes an enrolled MFA factor (requires AAL2 session).
   */
  public static async unenrollFactor(factorId: string): Promise<void> {
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) {
      throw error;
    }
  }

  /**
   * Lists all user profiles (Admin only via RLS).
   */
  public static async listUserProfiles(): Promise<UserProfileSummary[]> {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('id, username, email, full_name, role, must_change_password, created_at')
      .order('created_at', { ascending: true });

    if (error) {
      throw error;
    }

    return (data || []) as UserProfileSummary[];
  }

  /**
   * Updates a user's role (Admin only via RLS + trigger).
   */
  public static async updateUserRole(userId: string, role: UserRole): Promise<void> {
    const { data, error } = await supabase
      .from('user_profiles')
      .update({
        role,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId)
      .select('id')
      .maybeSingle();

    if (error) {
      throw error;
    }
    if (!data) {
      throw new Error('Permission denied or user profile not found.');
    }
  }

  public static async signOut(): Promise<void> {
    await supabase.auth.signOut();
  }
}
