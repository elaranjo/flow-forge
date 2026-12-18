'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { translations, type Locale, type TranslationTree } from '@/lib/i18n/translations';
import { resolveLocale as resolveAppLocale } from '@/lib/app-config';

type TranslateValues = Record<string, string | number>;

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, values?: TranslateValues) => string;
}

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

const STORAGE_KEY = 'flowforge:locale';
const DEFAULT_LOCALE: Locale = 'en';

function getNestedTranslation(
  tree: TranslationTree | string,
  path: string[],
): string | TranslationTree | undefined {
  return path.reduce<string | TranslationTree | undefined>((acc, segment) => {
    if (acc && typeof acc === 'object') {
      return acc[segment];
    }
    return undefined;
  }, tree);
}

function formatTemplate(template: string, values?: TranslateValues) {
  if (!values) return template;

  return template.replace(/\{(\w+)\}/g, (_match, key) =>
    key in values ? String(values[key]) : '',
  );
}

function translate(locale: Locale, key: string, values?: TranslateValues) {
  const localeTree = translations[locale];
  const fallbackTree = translations.en;
  const path = key.split('.');

  const value =
    getNestedTranslation(localeTree, path) ??
    getNestedTranslation(fallbackTree, path) ??
    key;

  if (typeof value !== 'string') {
    return key;
  }

  return formatTemplate(value, values);
}

function isLocale(value: string): value is Locale {
  return value === 'en' || value === 'pt' || value === 'es';
}

function resolveLocaleLabel(node: TranslationTree | string | undefined, fallback: string): string {
  return typeof node === 'string' ? node : fallback;
}

function resolveBrowserLocale(): Locale {
  if (typeof navigator === 'undefined') return DEFAULT_LOCALE;
  const candidate = navigator.languages?.[0] ?? navigator.language;
  return resolveAppLocale(candidate);
}

export function I18nProvider({
  children,
  initialLocale,
  preferBrowserLocale = false,
}: {
  children: ReactNode;
  initialLocale?: Locale;
  preferBrowserLocale?: boolean;
}) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    if (typeof window === 'undefined') return initialLocale ?? DEFAULT_LOCALE;
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored && isLocale(stored)) return stored;
    if (preferBrowserLocale) return resolveBrowserLocale();
    return initialLocale ?? DEFAULT_LOCALE;
  });

  const setLocale = useCallback((value: Locale) => {
    setLocaleState(value);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, value);
    }
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      t: (key: string, values?: TranslateValues) => translate(locale, key, values),
    }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return context;
}

export const availableLocales: Array<{ value: Locale; label: string }> = [
  { value: 'pt', label: resolveLocaleLabel(translations.pt.localeName, 'Português') },
  { value: 'en', label: resolveLocaleLabel(translations.en.localeName, 'English') },
  { value: 'es', label: resolveLocaleLabel(translations.es.localeName, 'Español') },
];
