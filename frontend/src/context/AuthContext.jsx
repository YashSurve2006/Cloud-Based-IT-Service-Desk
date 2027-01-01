import { createContext, useCallback, useEffect, useState } from 'react';
import * as authService from '../services/authService';
import { onAuthFailure, setAccessToken } from '../services/axiosClient';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      try {
        const data = await authService.refreshSession();
        if (active && data?.user) {
          setUser(data.user);
        }
      } catch {
        if (active) {
          setAccessToken(null);
          setUser(null);
        }
      } finally {
        if (active) {
          setIsInitializing(false);
        }
      }
    }

    bootstrapSession();

    const unsubscribe = onAuthFailure(() => {
      if (active) {
        setUser(null);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const login = useCallback(async (email, password) => {
    const data = await authService.login(email, password);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
  }, []);

  const logoutAll = useCallback(async () => {
    const result = await authService.logoutAllSessions();
    setUser(null);
    return result;
  }, []);

  const refreshProfile = useCallback(async () => {
    const freshUser = await authService.getMe();
    setUser(freshUser);
    return freshUser;
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const updatedUser = await authService.updateMe(payload);
    setUser(updatedUser);
    return updatedUser;
  }, []);

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    const data = await authService.changePassword(currentPassword, newPassword);
    if (data?.user) {
      setUser(data.user);
    }
    return data;
  }, []);

  const value = {
    user,
    isAuthenticated: Boolean(user),
    isInitializing,
    login,
    logout,
    logoutAll,
    refreshProfile,
    updateProfile,
    changePassword,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
