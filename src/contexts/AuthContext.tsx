import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabaseConfig';
import { LEGAL_POLICY_VERSION } from '../data/legalComplianceData';
import {
  AccessState,
  AccountRole,
  ApprovalStatus,
  MemberProfile,
  ProfileFetchState,
} from '../types';

export interface AuthActionResult {
  ok: boolean;
  message: string;
  requiresEmailVerification?: boolean;
  needsEmailConfirmation?: boolean;
  accessState?: AccessState;
}

export interface AuthNotice {
  type: 'success' | 'info' | 'error';
  message: string;
}

export interface SignUpLearnerInput {
  fullName: string;
  email: string;
  password: string;
  termsAccepted: boolean;
  riskDisclosureAccepted: boolean;
}

interface AuthContextValue {
  isSupabaseConfigured: boolean;
  isLoading: boolean;
  session: Session | null;
  user: User | null;
  profile: MemberProfile | null;
  profileStatus: ProfileFetchState;
  profileError: string | null;
  accessState: AccessState;
  isPasswordRecovery: boolean;
  authNotice: AuthNotice | null;
  clearAuthNotice: () => void;
  clearPasswordRecovery: () => void;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signUpLearner: (input: SignUpLearnerInput) => Promise<AuthActionResult>;
  resendVerificationEmail: (email: string) => Promise<AuthActionResult>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  updatePassword: (newPassword: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function deriveAccessState(
  user: User | null,
  profile: MemberProfile | null
): AccessState {
  if (!user) {
    return 'anonymous';
  }
  if (!profile) {
    return 'profile_unavailable';
  }
  if (profile.approvalStatus === 'rejected') {
    return 'rejected';
  }
  if (profile.approvalStatus === 'suspended') {
    return 'suspended';
  }
  if (profile.approvalStatus !== 'approved') {
    return 'pending_learner';
  }
  if (profile.role === 'admin') {
    return 'admin';
  }
  return 'approved_learner';
}

function normalizeRole(raw: unknown): AccountRole {
  return raw === 'admin' ? 'admin' : 'learner';
}

function normalizeApproval(raw: unknown): ApprovalStatus {
  if (
    raw === 'approved' ||
    raw === 'rejected' ||
    raw === 'suspended' ||
    raw === 'pending'
  ) {
    return raw;
  }
  return 'pending';
}

type SupabaseAuthErrorInput =
  | string
  | {
      message?: string;
      code?: string;
      status?: number;
    };

function logSupabaseAuthError(
  operation: 'signUp' | 'resendVerification' | 'passwordReset' | 'verifyOtp' | 'signIn' | 'updatePassword',
  err: { message?: string; code?: string; status?: number }
): void {
  console.error(`[DWAYZ Auth] ${operation} failed`, {
    status: err.status ?? null,
    code: err.code ?? null,
    message: err.message ?? 'Unknown error',
  });
}

function mapSupabaseAuthError(err: SupabaseAuthErrorInput, fallback: string): string {
  const rawMessage = typeof err === 'string' ? err : err.message ?? '';
  const code = typeof err === 'string' ? '' : (err.code ?? '').toLowerCase();
  const status = typeof err === 'string' ? undefined : err.status;
  const normalized = rawMessage.toLowerCase();

  if (normalized.includes('invalid login credentials') || code === 'invalid_credentials') {
    return 'Invalid email or password. Please try again.';
  }
  if (normalized.includes('email not confirmed') || code === 'email_not_confirmed') {
    return 'Verify your email using the link in your inbox before signing in.';
  }
  if (
    normalized.includes('user already registered') ||
    code === 'user_already_exists' ||
    code === 'email_exists'
  ) {
    return 'This email is already registered. Sign in or reset your password.';
  }
  if (
    code === 'over_email_send_rate_limit' ||
    normalized.includes('email rate limit')
  ) {
    return 'Email sending limit reached. Please wait a few minutes and try again.';
  }
  if (
    code === 'over_request_rate_limit' ||
    normalized.includes('rate limit') ||
    normalized.includes('too many requests') ||
    status === 429
  ) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (
    normalized.includes('same password') ||
    normalized.includes('different from the old password') ||
    code === 'same_password'
  ) {
    return 'New password must differ from your previous password.';
  }
  if (
    normalized.includes('expired') ||
    normalized.includes('invalid token') ||
    normalized.includes('otp') ||
    code === 'otp_expired'
  ) {
    return 'This verification or reset link has expired. Please request a new one.';
  }
  return rawMessage || fallback;
}

function getAuthRedirectUrl(path: '/login' | '/reset-password'): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return `${window.location.origin}${path}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

interface ParsedUrlAuthSignals {
  notice: AuthNotice | null;
  isRecovery: boolean;
  shouldCleanParams: boolean;
  tokenHash: string | null;
  otpType: 'recovery' | 'signup' | 'email' | 'email_change' | null;
}

function parseInitialUrlAuthSignals(): ParsedUrlAuthSignals {
  if (typeof window === 'undefined') {
    return {
      notice: null,
      isRecovery: false,
      shouldCleanParams: false,
      tokenHash: null,
      otpType: null,
    };
  }

  const hashRaw = window.location.hash.replace(/^#/, '');
  const hashParams = new URLSearchParams(hashRaw);
  const searchParams = new URLSearchParams(window.location.search);

  const urlError =
    hashParams.get('error_description') ||
    searchParams.get('error_description') ||
    hashParams.get('error') ||
    searchParams.get('error');

  if (urlError) {
    const cleanText = decodeURIComponent(urlError.replace(/\+/g, ' '));
    return {
      notice: {
        type: 'error',
        message: mapSupabaseAuthError(
          cleanText,
          'The authentication link could not be verified. Please request a fresh link.'
        ),
      },
      isRecovery: window.location.pathname.startsWith('/reset-password'),
      shouldCleanParams: true,
      tokenHash: null,
      otpType: null,
    };
  }

  const authType = hashParams.get('type') || searchParams.get('type');
  const tokenHash = searchParams.get('token_hash');
  const validOtpType =
    authType === 'recovery' ||
    authType === 'signup' ||
    authType === 'email' ||
    authType === 'email_change'
      ? authType
      : null;

  if (authType === 'recovery') {
    return {
      notice: null,
      isRecovery: true,
      shouldCleanParams: Boolean(tokenHash),
      tokenHash,
      otpType: validOtpType,
    };
  }

  if (authType === 'signup' || authType === 'email' || authType === 'email_change') {
    return {
      notice: {
        type: 'success',
        message:
          'Email verified. Sign in to open your Free Course learner portal immediately.',
      },
      isRecovery: false,
      shouldCleanParams: Boolean(tokenHash),
      tokenHash,
      otpType: validOtpType,
    };
  }

  return {
    notice: null,
    isRecovery: false,
    shouldCleanParams: false,
    tokenHash: null,
    otpType: null,
  };
}

function isInvalidSessionError(err: { status?: number; message?: string } | null): boolean {
  if (!err) return false;
  if (err.status === 401 || err.status === 403) return true;
  const msg = (err.message ?? '').toLowerCase();
  return (
    msg.includes('jwt expired') ||
    msg.includes('invalid jwt') ||
    msg.includes('user from sub claim in jwt does not exist') ||
    msg.includes('session not found') ||
    msg.includes('refresh_token_not_found')
  );
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialSignalsRef = useRef<ParsedUrlAuthSignals | null>(null);
  if (!initialSignalsRef.current) {
    initialSignalsRef.current = parseInitialUrlAuthSignals();
  }

  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [profileStatus, setProfileStatus] = useState<ProfileFetchState>('idle');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(
    initialSignalsRef.current.isRecovery
  );
  const [authNotice, setAuthNotice] = useState<AuthNotice | null>(
    initialSignalsRef.current.notice
  );

  const fetchSeqRef = useRef(0);
  const mountedRef = useRef(true);

  const clearAuthNotice = useCallback(() => {
    setAuthNotice(null);
  }, []);

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
  }, []);

  const clearSessionState = useCallback(() => {
    setSession(null);
    setUser(null);
    setProfile(null);
    setProfileStatus('idle');
    setProfileError(null);
  }, []);

  const fetchMemberProfile = useCallback(
    async (
      authUser: User | null,
      options?: { retryOnMissing?: boolean; verifyServerUser?: boolean }
    ): Promise<MemberProfile | null> => {
      const seq = ++fetchSeqRef.current;
      const client = getSupabaseClient();

      if (!client || !authUser) {
        if (mountedRef.current && seq === fetchSeqRef.current) {
          setProfile(null);
          setProfileStatus('idle');
          setProfileError(null);
        }
        return null;
      }

      if (mountedRef.current && seq === fetchSeqRef.current) {
        setProfileStatus('loading');
        setProfileError(null);
      }

      if (options?.verifyServerUser) {
        const { data: userCheck, error: userError } = await client.auth.getUser();
        if (!mountedRef.current || seq !== fetchSeqRef.current) return null;

        if (userError && isInvalidSessionError(userError)) {
          await client.auth.signOut();
          if (mountedRef.current && seq === fetchSeqRef.current) {
            clearSessionState();
            setIsPasswordRecovery(false);
            setAuthNotice({
              type: 'info',
              message: 'Your session expired. Please sign in again to continue.',
            });
          }
          return null;
        }
        if (!userError && !userCheck.user) {
          if (mountedRef.current && seq === fetchSeqRef.current) {
            clearSessionState();
          }
          return null;
        }
      }

      const maxAttempts = options?.retryOnMissing ? 3 : 1;

      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        const { data, error } = await client
          .from('profiles')
          .select(
            'id, full_name, email, role, approval_status, enrolled_track, reviewed_at, status_reason, created_at'
          )
          .eq('id', authUser.id)
          .maybeSingle();

        if (!mountedRef.current || seq !== fetchSeqRef.current) {
          return null;
        }

        if (error) {
          setProfile(null);
          setProfileStatus('error');
          setProfileError(
            'Unable to load your member profile from Supabase right now. Please try again.'
          );
          return null;
        }

        if (data) {
          const loadedProfile: MemberProfile = {
            id: String(data.id),
            fullName: String(data.full_name || 'DWAYZ Member'),
            email: String(data.email || authUser.email || ''),
            role: normalizeRole(data.role),
            approvalStatus: normalizeApproval(data.approval_status),
            enrolledTrack:
              typeof data.enrolled_track === 'string' ? data.enrolled_track : null,
            reviewedAt: typeof data.reviewed_at === 'string' ? data.reviewed_at : null,
            statusReason:
              typeof data.status_reason === 'string' ? data.status_reason : null,
            createdAt: typeof data.created_at === 'string' ? data.created_at : undefined,
          };
          setProfile(loadedProfile);
          setProfileStatus('loaded');
          setProfileError(null);
          return loadedProfile;
        }

        if (attempt < maxAttempts - 1) {
          await sleep(attempt === 0 ? 450 : 850);
          if (!mountedRef.current || seq !== fetchSeqRef.current) {
            return null;
          }
        }
      }

      // Fail closed if the profile row does not exist yet
      setProfile(null);
      setProfileStatus('missing');
      setProfileError(
        'Your member profile is still initializing or could not be found. Retry below or sign out and try again.'
      );
      return null;
    },
    [clearSessionState]
  );

  useEffect(() => {
    mountedRef.current = true;

    const initialSignals = initialSignalsRef.current;
    if (initialSignals?.shouldCleanParams && typeof window !== 'undefined') {
      const cleanPath = window.location.pathname || '/';
      window.history.replaceState(null, '', cleanPath);
    }

    const client = getSupabaseClient();
    if (!client) {
      setIsLoading(false);
      return () => {
        mountedRef.current = false;
      };
    }

    let initialResolved = false;

    const initializeAuth = async () => {
      try {
        if (initialSignals?.tokenHash && initialSignals?.otpType) {
          const { error: otpError } = await client.auth.verifyOtp({
            token_hash: initialSignals.tokenHash,
            type: initialSignals.otpType,
          });

          if (!mountedRef.current) return;

          if (otpError) {
            logSupabaseAuthError('verifyOtp', otpError);
            setIsPasswordRecovery(false);
            setAuthNotice({
              type: 'error',
              message: mapSupabaseAuthError(
                otpError,
                'This verification or reset link has expired or is invalid. Please request a fresh link.'
              ),
            });
          } else if (initialSignals.otpType === 'recovery') {
            setIsPasswordRecovery(true);
          }
        }

        const { data, error } = await client.auth.getSession();
        if (!mountedRef.current) return;

        if (error && isInvalidSessionError(error)) {
          await client.auth.signOut();
          if (mountedRef.current) {
            clearSessionState();
            setIsPasswordRecovery(false);
          }
          return;
        }

        const currentSession = data.session ?? null;
        if (currentSession?.access_token) {
          void client.realtime.setAuth(currentSession.access_token);
        }
        setSession(currentSession);
        setUser(currentSession?.user ?? null);

        if (currentSession?.user) {
          await fetchMemberProfile(currentSession.user, {
            retryOnMissing: true,
            verifyServerUser: true,
          });
        } else {
          setProfile(null);
          setProfileStatus('idle');
          setProfileError(null);
        }
      } finally {
        initialResolved = true;
        if (mountedRef.current) {
          setIsLoading(false);
        }
      }
    };

    void initializeAuth();

    const { data: listener } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!mountedRef.current) return;

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }

      if (event === 'SIGNED_OUT' || !nextSession?.user) {
        if (event === 'INITIAL_SESSION' && !initialResolved) {
          return;
        }
        fetchSeqRef.current += 1;
        clearSessionState();
        setIsPasswordRecovery(false);
        if (initialResolved) {
          setIsLoading(false);
        }
        return;
      }

      if (nextSession.access_token) {
        void client.realtime.setAuth(nextSession.access_token);
      }
      setSession(nextSession);
      setUser(nextSession.user);

      // Avoid double-fetching before initial getSession check settles unless event is a new transition
      if (event === 'INITIAL_SESSION' && !initialResolved) {
        return;
      }

      void fetchMemberProfile(nextSession.user, {
        retryOnMissing: event === 'SIGNED_IN' || event === 'USER_UPDATED',
      }).finally(() => {
        if (mountedRef.current && initialResolved) {
          setIsLoading(false);
        }
      });
    });

    return () => {
      mountedRef.current = false;
      listener.subscription.unsubscribe();
    };
  }, [clearSessionState, fetchMemberProfile]);

  const signInWithEmail = async (
    email: string,
    password: string
  ): Promise<AuthActionResult> => {
    const client = getSupabaseClient();
    if (!client) {
      return {
        ok: false,
        message:
          'Authentication backend is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
      };
    }

    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      logSupabaseAuthError('signIn', error);
      const needsEmailConfirmation =
        error.code === 'email_not_confirmed' ||
        error.message.toLowerCase().includes('email not confirmed');
      return {
        ok: false,
        needsEmailConfirmation,
        message: mapSupabaseAuthError(
          error,
          'Unable to sign in. Please verify your credentials.'
        ),
      };
    }

    setSession(data.session ?? null);
    setUser(data.user ?? null);
    setIsPasswordRecovery(false);
    setAuthNotice(null);

    const loadedProfile = await fetchMemberProfile(data.user ?? null, {
      retryOnMissing: true,
    });
    const resolvedState = deriveAccessState(data.user ?? null, loadedProfile);

    return {
      ok: true,
      message: 'Signed in successfully.',
      accessState: resolvedState,
    };
  };

  /**
   * Public registration creates approved Learner accounts on the Free Course (free_pool).
   * Administrator roles and elevated statuses are never accepted from client metadata.
   */
  const signUpLearner = async (
    input: SignUpLearnerInput
  ): Promise<AuthActionResult> => {
    const client = getSupabaseClient();
    if (!client) {
      return {
        ok: false,
        message:
          'Registration backend is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
      };
    }

    if (!input.termsAccepted || !input.riskDisclosureAccepted) {
      return {
        ok: false,
        message:
          'You must accept the Terms of Service, Privacy Policy, and Forex Risk Disclosure to create an account.',
      };
    }

    const trimmedName = input.fullName.trim();
    const trimmedEmail = input.email.trim();

    const { data, error } = await client.auth.signUp({
      email: trimmedEmail,
      password: input.password,
      options: {
        emailRedirectTo: getAuthRedirectUrl('/login'),
        data: {
          full_name: trimmedName,
          terms_accepted: true,
          risk_disclosure_accepted: true,
          legal_policy_version: LEGAL_POLICY_VERSION,
        },
      },
    });

    if (error) {
      logSupabaseAuthError('signUp', error);
      return {
        ok: false,
        message: mapSupabaseAuthError(
          error,
          'Unable to submit learner registration.'
        ),
      };
    }

    // Supabase returns a user object with an empty identities array when email confirmation
    // is enabled and an account already exists for that address.
    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      return {
        ok: false,
        message:
          'An account with this email address is already registered. Please sign in or use Forgot Password to recover access.',
      };
    }

    if (data.session && data.user) {
      setSession(data.session);
      setUser(data.user);
      const loadedProfile = await fetchMemberProfile(data.user, { retryOnMissing: true });
      const resolvedState = deriveAccessState(data.user, loadedProfile);
      return {
        ok: true,
        requiresEmailVerification: false,
        accessState: resolvedState,
        message:
          'Account created! Your Free Course lessons and General Community Chat are ready.',
      };
    }

    return {
      ok: true,
      requiresEmailVerification: true,
      message:
        'Check your inbox to confirm your email. Once verified, you can sign in and access your Free Course immediately.',
    };
  };

  const resendVerificationEmail = async (email: string): Promise<AuthActionResult> => {
    const client = getSupabaseClient();
    if (!client) {
      return {
        ok: false,
        message: 'Supabase authentication is not configured.',
      };
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      return {
        ok: false,
        message: 'Enter your email address first so we know where to send the verification link.',
      };
    }

    const { error } = await client.auth.resend({
      type: 'signup',
      email: trimmedEmail,
      options: {
        emailRedirectTo: getAuthRedirectUrl('/login'),
      },
    });

    if (error) {
      logSupabaseAuthError('resendVerification', error);
      return {
        ok: false,
        message: mapSupabaseAuthError(
          error,
          'Unable to resend verification email right now.'
        ),
      };
    }

    return {
      ok: true,
      message: `A fresh verification link has been sent to ${trimmedEmail}. Please check your inbox and spam folder.`,
    };
  };

  const requestPasswordReset = async (email: string): Promise<AuthActionResult> => {
    const client = getSupabaseClient();
    if (!client) {
      return {
        ok: false,
        message: 'Supabase authentication is not configured.',
      };
    }

    const trimmedEmail = email.trim();
    const { error } = await client.auth.resetPasswordForEmail(trimmedEmail, {
      redirectTo: getAuthRedirectUrl('/reset-password'),
    });

    if (error) {
      logSupabaseAuthError('passwordReset', error);
      return {
        ok: false,
        message: mapSupabaseAuthError(
          error,
          'Unable to send password reset email right now.'
        ),
      };
    }

    return {
      ok: true,
      message:
        'If an account exists for that email address, a password reset link has been sent. Open the link in your email to set a new password.',
    };
  };

  const updatePassword = async (newPassword: string): Promise<AuthActionResult> => {
    const client = getSupabaseClient();
    if (!client) {
      return {
        ok: false,
        message: 'Supabase authentication is not configured.',
      };
    }

    const { data: currentSessionData } = await client.auth.getSession();
    if (!currentSessionData.session) {
      return {
        ok: false,
        message:
          'Your password reset session is missing or expired. Please request a new reset link.',
      };
    }

    const { data, error } = await client.auth.updateUser({ password: newPassword });
    if (error) {
      logSupabaseAuthError('updatePassword', error);
      return {
        ok: false,
        message: mapSupabaseAuthError(
          error,
          'Unable to update your password. Please try again.'
        ),
      };
    }

    setIsPasswordRecovery(false);
    if (data.user) {
      setUser(data.user);
      await fetchMemberProfile(data.user, { retryOnMissing: true });
    }

    return {
      ok: true,
      message: 'Your password has been updated successfully.',
    };
  };

  const signOut = async (): Promise<void> => {
    const client = getSupabaseClient();
    fetchSeqRef.current += 1;
    if (client) {
      await client.auth.signOut();
    }
    clearSessionState();
    setIsPasswordRecovery(false);
    setAuthNotice(null);
  };

  const refreshProfile = async (): Promise<void> => {
    const client = getSupabaseClient();
    if (!client) return;

    const { data } = await client.auth.getSession();
    const activeUser = data.session?.user ?? null;
    setSession(data.session ?? null);
    setUser(activeUser);

    await fetchMemberProfile(activeUser, {
      retryOnMissing: false,
      verifyServerUser: true,
    });
  };

  const accessState = deriveAccessState(user, profile);

  return (
    <AuthContext.Provider
      value={{
        isSupabaseConfigured,
        isLoading,
        session,
        user,
        profile,
        profileStatus,
        profileError,
        accessState,
        isPasswordRecovery,
        authNotice,
        clearAuthNotice,
        clearPasswordRecovery,
        signInWithEmail,
        signUpLearner,
        resendVerificationEmail,
        requestPasswordReset,
        updatePassword,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
