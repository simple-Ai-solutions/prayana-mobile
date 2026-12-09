// The one Book colour across the app (Prayana team pick, 2026-12-08: "Midnight").
// Near-black with white text in light mode; it flips to near-white with
// near-black text in dark mode, so it is the strongest thing on either ground
// and never fights the trek photos or the orange/teal accents.
export type BookColors = {
  /** Button fill. */ bg: string;
  /** Label and icon on the fill. */ fg: string;
  /** Outline of a picked option (date, pickup). */ border: string;
  /** Faint wash behind a picked option. */ tint: string;
  /** Text in the Book colour on the page ground. */ ink: string;
};

export function bookColors(dark: boolean): BookColors {
  return dark
    ? { bg: '#F9FAFB', fg: '#111827', border: '#F9FAFB', tint: 'rgba(255,255,255,0.08)', ink: '#F9FAFB' }
    : { bg: '#111827', fg: '#FFFFFF', border: '#111827', tint: 'rgba(17,24,39,0.05)', ink: '#111827' };
}
