export const palette = {
  bg: '#0A0D12',
  bgSunken: '#080A0E',
  surface: '#10141B',
  surfaceElevated: '#151B24',
  surfacePressed: '#1B2230',
  border: '#1D2530',
  borderStrong: '#2B3644',
  borderFaint: '#141A22',

  textPrimary: '#EDF2F7',
  textSecondary: '#96A2B1',
  textMuted: '#5C6878',
  textOnAccent: '#1A1102',

  accent: '#FFB224',
  accentDim: '#FFC95C',
  accentDimBg: 'rgba(255, 178, 36, 0.10)',

  success: '#3EDC88',
  successDimBg: 'rgba(62, 220, 136, 0.10)',

  danger: '#FF5A5F',
  dangerDimBg: 'rgba(255, 90, 95, 0.10)',

  info: '#4DA3FF',
  infoDimBg: 'rgba(77, 163, 255, 0.10)',

  pending: '#8B96A3',
  pendingDimBg: 'rgba(139, 150, 163, 0.12)',

  warningDimBg: 'rgba(255, 178, 36, 0.10)',

  scrim: 'rgba(4, 6, 9, 0.72)',
  overlayStrong: 'rgba(13, 17, 23, 0.96)',
} as const;

export type ColorRole = 'accent' | 'success' | 'danger' | 'info' | 'pending' | 'muted';

export const colorForRole = (role: ColorRole) => {
  switch (role) {
    case 'accent':
      return palette.accent;
    case 'success':
      return palette.success;
    case 'danger':
      return palette.danger;
    case 'info':
      return palette.info;
    case 'pending':
      return palette.pending;
    case 'muted':
      return palette.textMuted;
  }
};

export const bgForRole = (role: ColorRole) => {
  switch (role) {
    case 'accent':
      return palette.accentDimBg;
    case 'success':
      return palette.successDimBg;
    case 'danger':
      return palette.dangerDimBg;
    case 'info':
      return palette.infoDimBg;
    case 'pending':
      return palette.pendingDimBg;
    case 'muted':
      return palette.pendingDimBg;
  }
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  pill: 999,
} as const;

export const shadow = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 4,
  },
} as const;

export const FONT = {
  display: 'SpaceGrotesk_700Bold',
  displayMedium: 'SpaceGrotesk_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemiBold: 'Inter_600SemiBold',
  mono: 'SpaceGrotesk_500Medium',
  monoBold: 'SpaceGrotesk_700Bold',
} as const;
