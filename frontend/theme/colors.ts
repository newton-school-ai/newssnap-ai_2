/**
 * NewsSnap AI - Theme Color Palette
 * Editorial newsprint neutral ramp: warm paper surfaces, printer's ink text,
 * restrained vermilion accent, and 19 muted category markers.
 */

export const colors = {
  // Brand & Editorial Accent (used sparingly for active selection & key actions)
  primary: '#181613', // Deep Editorial Ink (primary controls & active nav)
  primaryLight: '#3B3630',
  primaryDark: '#0F0E0C',
  accent: '#B93815', // Editorial Vermilion (highlights, selected states, live markers)

  // Warm Newsprint Neutral Ramp
  background: '#FAF8F5', // Morning broadsheet paper
  surface: '#F4F0E8', // Raised paper surface / grouped sections
  card: '#FFFFFF', // Crisp article sheet
  cardAlt: '#EFEBE2', // Secondary interactive chip / button surface
  divider: 'rgba(24, 22, 19, 0.08)', // 8% ink hairline
  border: 'rgba(24, 22, 19, 0.12)', // 12% ink hairline border

  // Typography (Three distinct ink roles)
  textPrimary: '#181613', // Printer's Ink
  textSecondary: '#57524A', // Secondary editorial grey
  textMuted: '#7D766B', // Meta, timestamps, captions (~4.5:1 contrast)
  textInverse: '#FAF8F5',

  // Semantic Status (toned to sit inside the paper ramp)
  success: '#15803D',
  warning: '#B45309',
  error: '#C22E2E',
  info: '#1D4ED8',

  // 19 News Content Categories (used strictly for small category dots & labels)
  categories: {
    national: '#1D4ED8',
    international: '#4338CA',
    politics: '#B91C1C',
    business: '#047857',
    finance: '#15803D',
    sports: '#C2410C',
    technology: '#6D28D9',
    science: '#0E7490',
    automobile: '#B45309',
    education: '#2563EB',
    health: '#0F766E',
    entertainment: '#BE185D',
    lifestyle: '#BE123C',
    crime: '#475569',
    environment: '#166534',
    jobs: '#4F46E5',
    defence: '#334155',
    real_estate: '#92400E',
    opinion: '#7C3AED',
  } as Record<string, string>,
};

export const getCategoryColor = (categorySlug?: string): string => {
  if (!categorySlug) return colors.accent;
  const slug = categorySlug.toLowerCase().trim();
  return colors.categories[slug] || colors.accent;
};
