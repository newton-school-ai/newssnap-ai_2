/**
 * NewsSnap AI - Typography Scale & Font Weights
 * Editorial hierarchy built through size and ink role rather than heavy weights.
 */

export const typography = {
  fontSizes: {
    xs: 12,
    sm: 13,
    base: 15,
    md: 17,
    lg: 20,
    xl: 24,
    xxl: 28,
    hero: 36,
  },
  fontWeights: {
    regular: '400' as const,
    medium: '500' as const,
    semiBold: '600' as const,
    bold: '600' as const,
    extraBold: '600' as const,
  },
  lineHeights: {
    tight: 1.15,
    normal: 1.4,
    relaxed: 1.55,
  },
};
