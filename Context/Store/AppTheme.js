import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_STORAGE_KEY = 'app-theme-mode';

const PALETTES = {
  light: {
    background: '#F1F5F9',
    surface: '#FFFFFF',
    mutedSurface: '#F8FAFC',
    text: '#0F172A',
    secondaryText: '#64748B',
    border: '#CBD5E1',
    primary: '#0F766E',
    primaryText: '#FFFFFF',
    primarySurface: '#CCFBF1',
    success: '#15803D',
    successSurface: '#DCFCE7',
    warning: '#B45309',
    warningSurface: '#FEF3C7',
    warningAction: '#B45309',
    warningActionText: '#FFFFFF',
    danger: '#DC2626',
    dangerSurface: '#FEE2E2',
    info: '#0369A1',
    infoSurface: '#E0F2FE',
  },
  dark: {
    background: '#0B1220',
    surface: '#111C2E',
    mutedSurface: '#172337',
    text: '#E2E8F0',
    secondaryText: '#A3B3C7',
    border: '#334155',
    primary: '#14B8A6',
    primaryText: '#062A27',
    primarySurface: '#123B3A',
    success: '#34D399',
    successSurface: '#064E3B',
    warning: '#FBBF24',
    warningSurface: '#422006',
    warningAction: '#FBBF24',
    warningActionText: '#422006',
    danger: '#F87171',
    dangerSurface: '#451A1A',
    info: '#7DD3FC',
    infoSurface: '#0C354D',
  },
};

const AppThemeContext = createContext(null);

export const AppThemeProvider = ({ children }) => {
  const [mode, setMode] = useState('light');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((storedMode) => {
        if (active && (storedMode === 'light' || storedMode === 'dark')) {
          setMode(storedMode);
        }
      })
      .catch((error) => {
        console.error('Unable to load the saved theme preference.', error);
      })
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const toggleTheme = useCallback(async () => {
    const nextMode = mode === 'light' ? 'dark' : 'light';
    await AsyncStorage.setItem(THEME_STORAGE_KEY, nextMode);
    setMode(nextMode);
  }, [mode]);

  const value = useMemo(
    () => ({ mode, colors: PALETTES[mode], ready, toggleTheme }),
    [mode, ready, toggleTheme]
  );

  return (
    <AppThemeContext.Provider value={value}>
      {children}
    </AppThemeContext.Provider>
  );
};

export const useAppTheme = () => {
  const context = useContext(AppThemeContext);
  if (!context) {
    throw new Error('useAppTheme must be used within AppThemeProvider.');
  }
  return context;
};
