/** Shared palette for Ant Design and the shell's CSS variables. */
export const palettes = {
  light: {
    primary: '#2459c9',
    background: '#f3f5f9',
    surface: '#ffffff',
    elevated: '#ffffff',
    border: '#dce2eb',
    text: '#182437',
    textSecondary: '#526176',
    hover: '#edf2fa',
    selected: '#e3edff',
    success: '#187341',
    warning: '#956000',
    error: '#b4232c',
    scrollbar: '#bcc8d8'
  },
  dark: {
    primary: '#8ab4ff',
    background: '#111827',
    surface: '#192335',
    elevated: '#202d40',
    border: '#344358',
    text: '#edf2fa',
    textSecondary: '#aab9cf',
    hover: '#25344a',
    selected: '#284269',
    success: '#6cdaa0',
    warning: '#ffd080',
    error: '#ff949b',
    scrollbar: '#506078'
  }
} as const

export function getDesignPalette(mode: 'light' | 'dark'): (typeof palettes)[typeof mode] {
  return palettes[mode]
}

export function getCssTokens(mode: 'light' | 'dark'): Record<string, string> {
  const p = getDesignPalette(mode)
  return {
    '--ff-primary': p.primary,
    '--ff-bg': p.background,
    '--ff-surface': p.surface,
    '--ff-surface-elevated': p.elevated,
    '--ff-border': p.border,
    '--ff-text': p.text,
    '--ff-text-secondary': p.textSecondary,
    '--ff-hover': p.hover,
    '--ff-selected': p.selected,
    '--ff-success': p.success,
    '--ff-warning': p.warning,
    '--ff-error': p.error,
    '--ff-scrollbar': p.scrollbar
  }
}
