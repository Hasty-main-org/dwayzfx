import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabaseConfig';
import { AccessState, AccountRole, ApprovalStatus, MemberProfile } from '../types';

export interface AuthActionResult {
  ok: boolean;
  message: string;
  requiresApproval?: boolean;
}

export interface SignUpLearnerInput {
  fullName: string;
  email: string;
  password: string;
}

interface AuthContextValue {
  isSupabaseConfigured: boolean;
  isLoading: boolean;
  session: Session | null;
  user: User | null;
  profile: MemberProfile | null;
  accessState: AccessState;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signUpLearner: (input: SignUpLearnerInput) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function deriveAccessState(
  user: User | null,
  profile: MemberProfile | null
): AccessState {
  if (!user || !profile) {
    return 'anonymous';
  }
  if (profile.approvalStatus === 'rejected') {
    return 'rejected';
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
  if (raw === 'approved' || raw === 'rejected') {
    return raw;
  }
  return 'pending';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<MemberProfile | null>(null);

  const fetchMemberProfile = useCallback(async (authUser: User | null) => {
    const client = getSupabaseClient();
    if (!client || !authUser) {
      setProfile(null);
      return;
    }

    const { data, error } = await client
      .from('profiles')
      .select('id, full_name, email, role, approval_status, created_at')
      .eq('id', authUser.id)
      .maybeSingle();

    if (error || !data) {
      // Fail closed to pending learner profile view if profile row is unavailable
      setProfile({
        id: authUser.id,
        fullName: String(authUser.user_metadata?.full_name || 'DWAYZ Learner'),
        email: authUser.email ?? '',
        role: 'learner',
        approvalStatus: 'pending',
      });
      return;
    }

    setProfile({
      id: String(data.id),
      fullName: String(data.full_name || authUser.user_metadata?.full_name || 'DWAYZ Member'),
      email: String(data.email || authUser.email || ''),
      role: normalizeRole(data.role),
      approvalStatus: normalizeApproval(data.approval_status),
      createdAt: typeof data.created_at === 'string' ? data.created_at : undefined,
    });
  }, []);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setIsLoading(false);
      return;
    }

    let mounted = true;

    void client.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      const currentSession = data.session ?? null;
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      await fetchMemberProfile(currentSession?.user ?? null);
      if (mounted) {
        setIsLoading(false);
      }
    });

    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      void fetchMemberProfile(nextSession?.user ?? null).finally(() => {
        if (mounted) {
          setIsLoading(false);
        }
      });
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [fetchMemberProfile]);

  const signInWithEmail = async (
    email: string,
    password: string
  ): Promise<AuthActionResult> => {
    const client = getSupabaseClient();
    if (!client) {
      return {
        ok: false,
        message:
          'Authentication backend is not connected yet. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable member login.',
      };
    }

    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      return {
        ok: false,
        message: error.message || 'Unable to sign in. Please verify your credentials.',
      };
    }

    await fetchMemberProfile(data.user ?? null);
    return {
      ok: true,
      message: 'Signed in successfully.',
    };
  };

  /**
   * Public registration creates Learner accounts only (`pending` approval by default).
   * Administrator accounts can never be self-registered from the frontend.
   */
  const signUpLearner = async (
    input: SignUpLearnerInput
  ): Promise<AuthActionResult> => {
    const client = getSupabaseClient();
    if (!client) {
      return {
        ok: false,
        message:
          'Registration backend is not connected yet. Configure Supabase environment variables to submit live learner registrations for admin approval.',
      };
    }

    const { data, error } = await client.auth.signUp({
      email: input.email.trim(),
      password: input.password,
      options: {
        data: {
          full_name: input.fullName.trim(),
          account_type: 'learner',
        },
      },
    });

    if (error) {
      return {
        ok: false,
        message: error.message || 'Unable to create learner registration.',
      };
    }

    if (data.user) {
      await fetchMemberProfile(data.user);
    }

    return {
      ok: true,
      requiresApproval: true,
      message:
        'Your learner registration has been submitted with pending approval status. An administrator must approve your account before full LMS access is unlocked.',
    };
  };

  const signOut = async (): Promise<void> => {
    const client = getSupabaseClient();
    if (client) {
      await client.auth.signOut();
    }
    setSession(null);
    setUser(null);
    setProfile(null);
  };

  const refreshProfile = async (): Promise<void> => {
    await fetchMemberProfile(user);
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
        accessState,
        signInWithEmail,
        signUpLearner,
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
