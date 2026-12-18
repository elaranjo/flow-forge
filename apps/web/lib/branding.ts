export type BrandingTheme = Record<string, string>;

function toKebabCase(str: string): string {
  return str.replace(/([a-z0-9]|(?=[A-Z]))([A-Z])/g, '$1-$2').toLowerCase();
}

function hexToHsl(hex: string): string | null {
  const normalized = hex.trim().replace('#', '');
  if (![3, 6].includes(normalized.length)) return null;

  const full =
    normalized.length === 3
      ? normalized
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : normalized;

  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return null;

  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        break;
      case g:
        h = ((b - r) / d + 2) / 6;
        break;
      case b:
        h = ((r - g) / d + 4) / 6;
        break;
    }
  }

  h = Math.round(h * 360);
  s = Math.round(s * 100);
  const lPercent = Math.round(l * 100);

  return `hsl(${h} ${s}% ${lPercent}%)`;
}

function getLuminance(hex: string): number {
  const normalized = hex.trim().replace('#', '');
  const full =
    normalized.length === 3
      ? normalized
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : normalized;

  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return 1;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;

  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function getContrastColor(hex: string): string {
  const luminance = getLuminance(hex);
  return luminance > 0.45 ? 'hsl(222.2 84% 4.9%)' : 'hsl(210 40% 98%)';
}

export function buildBrandingCssVariables(theme: BrandingTheme): Record<string, string> {
  const vars: Record<string, string> = {};

  // Standard color keys to process directly
  Object.entries(theme).forEach(([key, value]) => {
    if (!value || typeof value !== 'string') return;
    if (!value.startsWith('#') && value.length !== 3 && value.length !== 6) return;

    const kebabKey = toKebabCase(key);
    const hsl = hexToHsl(value);
    if (hsl) {
      vars[`--brand-${kebabKey}`] = hsl;
      vars[`--brand-on-${kebabKey}`] = getContrastColor(value);
    }
  });

  // Calculate dynamic text/contrast tokens based on surface luminance
  if (theme.surface) {
    const luminance = getLuminance(theme.surface);
    const isLightSurface = luminance > 0.5;

    if (isLightSurface) {
      vars['--brand-foreground'] = 'hsl(222.2 84% 4.9%)';
      vars['--brand-foreground-strong'] = 'hsl(222.2 84% 4.9%)';
      vars['--brand-muted'] = 'hsl(215.4 16.3% 46.9%)';
      if (!theme.surfaceMuted) {
        vars['--brand-surface-muted'] = 'hsl(210 40% 96.1%)';
      }
      if (!theme.border) {
        vars['--brand-border'] = 'hsl(214.3 31.8% 91.4%)';
      }
      if (!theme.borderSubtle) {
        vars['--brand-border-subtle'] = 'hsl(214.3 31.8% 95%)';
      }
      vars['--brand-background'] = 'hsl(210 40% 98%)';
      vars['--brand-surface-highlight'] = 'hsl(210 40% 93%)';
    } else {
      vars['--brand-foreground'] = 'hsl(213 31% 85%)';
      vars['--brand-foreground-strong'] = 'hsl(210 40% 90%)';
      vars['--brand-muted'] = 'hsl(217.9 10.6% 50%)';
      if (!theme.surfaceMuted) {
        vars['--brand-surface-muted'] = 'hsl(215 27.9% 16.9%)';
      }
      if (!theme.border) {
        vars['--brand-border'] = 'hsl(215 27.9% 16.9%)';
      }
      if (!theme.borderSubtle) {
        vars['--brand-border-subtle'] = 'hsl(215 27.9% 12%)';
      }
      vars['--brand-background'] = 'hsl(224 71% 4%)';
      vars['--brand-surface-highlight'] = 'hsl(215 27.9% 22%)';
    }
  }

  // Derive light/dark surface badges for semantic colors
  if (theme.success) {
    vars['--brand-success-surface'] = 'hsl(142 71% 95%)';
    vars['--brand-success-foreground'] = 'hsl(142 71% 25%)';
  }
  if (theme.warning) {
    vars['--brand-warning-surface'] = 'hsl(45 96% 95%)';
    vars['--brand-warning-foreground'] = 'hsl(45 96% 25%)';
  }
  if (theme.danger) {
    vars['--brand-danger-surface'] = 'hsl(0 72% 95%)';
    vars['--brand-danger-foreground'] = 'hsl(0 72% 35%)';
  }
  if (theme.accent) {
    vars['--brand-accent-surface'] = 'hsl(210 40% 96.1%)';
    vars['--brand-accent-foreground'] = 'hsl(222.2 47.4% 11.2%)';
  }

  return vars;
}

export function buildBrandingCss(theme: BrandingTheme): string | null {
  const vars = buildBrandingCssVariables(theme);
  if (Object.keys(vars).length === 0) {
    return null;
  }

  const declarations = Object.entries(vars)
    .map(([name, value]) => `  ${name}: ${value};`)
    .join('\n');

  return `:root {\n${declarations}\n}`;
}

export function applyBrandingTheme(theme: BrandingTheme): void {
  if (typeof window === 'undefined') return;

  const vars = buildBrandingCssVariables(theme);
  if (Object.keys(vars).length === 0) return;

  const root = document.documentElement;

  // Remover estilos antigos de marca primeiro (incluindo variáveis com hífen)
  const existingBrandVars = Array.from(root.style.cssText.matchAll(/--brand-[\w-]+/g))
    .map((match) => match[0]);

  existingBrandVars.forEach((varName) => {
    root.style.removeProperty(varName);
  });

  // Aplicar novos estilos de marca
  Object.entries(vars).forEach(([name, value]) => {
    root.style.setProperty(name, value, 'important'); // Garantir prioridade
  });

  // Disparar evento para notificar mudanças de tema
  window.dispatchEvent(new CustomEvent('branding-theme-changed', { detail: theme }));
}
