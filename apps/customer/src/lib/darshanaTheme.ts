// Divya Darshana's warm palette (ink, saffron, cream), in a light and a dark
// version. The pages follow the app's own Appearance switch like every other
// screen; the dark one keeps the warmth (brown-black, not grey).
import { useTheme } from '@prayana/shared-ui';
import { bookColors } from './bookButton';

const LIGHT = {
  INK: '#2A1A12', // text
  MUTED: '#8A6E5A',
  SAFFRON: '#E8772E',
  RUST: '#B4441B',
  CREAM: '#FDF8F1', // page
  CARD: '#FFFFFF',
  SAND: '#F1E6D6', // borders, photo placeholders
  PEACH: '#FBE3D2', // soft saffron tags
  SOFT_TEXT: '#7A4A2C',
  PLACEHOLDER: '#A8907E',
  DASH: '#E7C9B2',
  SOLID: '#2A1A12', // picked chip / date
  ON_SOLID: '#FFFFFF',
  BAR: '#FFFFFF', // bottom bar: white, grey + black buttons
  BAR_SOFT: '#F1F1F0',
  BOOK: bookColors(false).bg, // Reserve: the app's one Book colour, as on monuments
  ON_BOOK: bookColors(false).fg,
};

export type DDPalette = typeof LIGHT;

const DARK: DDPalette = {
  INK: '#F5EBDD',
  MUTED: '#BFA690',
  SAFFRON: '#E8772E',
  RUST: '#F0915A',
  CREAM: '#16100C',
  CARD: '#221913',
  SAND: '#3A2C22',
  PEACH: '#3D2618',
  SOFT_TEXT: '#E9C9AE',
  PLACEHOLDER: '#8A7464',
  DASH: '#5A4030',
  SOLID: '#F5EBDD',
  ON_SOLID: '#1C140F',
  BAR: '#221913',
  BAR_SOFT: '#33281F',
  BOOK: bookColors(true).bg,
  ON_BOOK: bookColors(true).fg,
};

export const useDDPalette = (): DDPalette => (useTheme().isDarkMode ? DARK : LIGHT);
