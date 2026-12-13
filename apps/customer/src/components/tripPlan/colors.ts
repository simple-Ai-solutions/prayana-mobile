// Black and white for the 1-min plan screens; inverted in dark mode.
import { useMemo } from 'react';
import { useTheme } from '@prayana/shared-ui';

export interface PlanColors {
  dark: boolean;
  ink: string;
  onInk: string;
  bg: string;
  card: string;
  soft: string;
  line: string;
  muted: string;
  faint: string;
  bad: string;
  warn: string;
}

export function usePlanColors(): PlanColors {
  const { isDarkMode } = useTheme();
  return useMemo(
    () => ({
      dark: isDarkMode,
      ink: isDarkMode ? '#FFFFFF' : '#111111',
      onInk: isDarkMode ? '#111111' : '#FFFFFF',
      bg: isDarkMode ? '#0B0B0C' : '#FFFFFF',
      card: isDarkMode ? '#17171A' : '#FFFFFF',
      soft: isDarkMode ? 'rgba(255,255,255,0.07)' : '#F4F4F5',
      line: isDarkMode ? 'rgba(255,255,255,0.14)' : '#E4E4E7',
      muted: isDarkMode ? '#A1A1AA' : '#52525B',
      faint: isDarkMode ? '#71717A' : '#A1A1AA',
      bad: isDarkMode ? '#F87171' : '#B91C1C',
      warn: isDarkMode ? '#FBBF24' : '#92400E',
    }),
    [isDarkMode],
  );
}
