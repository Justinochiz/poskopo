import React, { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';

import { clearCart } from '../../Redux/Actions/cartActions';
import { isSupabaseConfigured, supabase } from '../../services/supabaseClient';
import AuthGlobal from './AuthGlobal';

const STAFF_ROLES = ['admin', 'cashier'];

const Auth = ({ children }) => {
  const dispatch = useDispatch();
  const [session, setSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [roleLoading, setRoleLoading] = useState(false);
  const [role, setRole] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    let receivedAuthEvent = false;
    let activeUserId = null;

    if (!isSupabaseConfigured() || !supabase) {
      setError('Supabase is not configured. Check the project .env file.');
      setSessionLoading(false);
      return () => {
        mounted = false;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      receivedAuthEvent = true;
      if (!mounted) return;
      setSession(nextSession);
      const nextUserId = nextSession?.user?.id || null;
      if (nextUserId !== activeUserId) {
        activeUserId = nextUserId;
        setRole(null);
        setError('');
      }
      setSessionLoading(false);
    });

    supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!mounted || receivedAuthEvent) return;
        if (sessionError) {
          setError(sessionError.message);
          setSession(null);
        } else {
          setSession(data.session);
          activeUserId = data.session?.user?.id || null;
        }
        setSessionLoading(false);
      })
      .catch((sessionError) => {
        if (!mounted) return;
        setError(sessionError.message || 'Unable to restore your session.');
        setSession(null);
        setSessionLoading(false);
      });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    dispatch(clearCart());
  }, [dispatch, session?.user?.id]);

  useEffect(() => {
    let mounted = true;

    if (!session?.user || !supabase) {
      setRole(null);
      setRoleLoading(false);
      return () => {
        mounted = false;
      };
    }

    setRoleLoading(true);
    setRole(null);
    setError('');

    supabase
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      .maybeSingle()
      .then(({ data, error: profileError }) => {
        if (!mounted) return;
        if (profileError) {
          setError(`Unable to load your staff role: ${profileError.message}`);
        } else if (!data || !STAFF_ROLES.includes(data.role)) {
          setError('No valid staff role is assigned to this account. Contact an admin.');
        } else {
          setRole(data.role);
        }
        setRoleLoading(false);
      })
      .catch((profileError) => {
        if (!mounted) return;
        setError(profileError.message || 'Unable to load your staff role.');
        setRoleLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [session?.user?.id, dispatch]);

  const signIn = async (email, password) => {
    if (!supabase) {
      throw new Error('Supabase is not configured. Check the project .env file.');
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (signInError) throw signInError;
  };

  const signOut = async () => {
    if (!supabase) return;
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) throw signOutError;
  };

  return (
    <AuthGlobal.Provider
      value={{
        user: session?.user || null,
        role,
        loading:
          sessionLoading ||
          roleLoading ||
          Boolean(session?.user && !role && !error),
        error,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthGlobal.Provider>
  );
};

export default Auth;
