import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { en, type Translation } from './locales/en';
import { pl } from './locales/pl';

export type Locale = 'en' | 'pl';
type TranslationKey = string;
type InterpolationValues = Record<string, string | number>;

const resources: Record<Locale, Translation> = { en, pl };
const storageKey = 'car-log-locale';

function readStoredLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  return window.localStorage.getItem(storageKey) === 'pl' ? 'pl' : 'en';
}

function getValue(source: Translation, key: TranslationKey): string {
  const value = key.split('.').reduce<unknown>((current, part) => {
    if (current && typeof current === 'object' && part in current) {
      return (current as Record<string, unknown>)[part];
    }
    return undefined;
  }, source);
  return typeof value === 'string' ? value : key;
}

function interpolate(value: string, values?: InterpolationValues) {
  if (!values) return value;
  return value.replace(/\{\{(\w+)\}\}/g, (_, key: string) => String(values[key] ?? ''));
}

function localeTag(locale: Locale) {
  return locale === 'pl' ? 'pl-PL' : 'en-GB';
}

type I18nContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey, values?: InterpolationValues) => string;
  formatNumber: (value: number) => string;
  formatDecimal: (value: number, fractionDigits?: number) => string;
  formatCurrency: (value: number, currency: string) => string;
  formatDate: (value?: string | null, options?: Intl.DateTimeFormatOptions) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(readStoredLocale);

  const setLocale = (nextLocale: Locale) => {
    setLocaleState(nextLocale);
    window.localStorage.setItem(storageKey, nextLocale);
  };

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const value = useMemo<I18nContextValue>(() => ({
    locale,
    setLocale,
    t: (key, values) => interpolate(getValue(resources[locale], key), values),
    formatNumber: value => new Intl.NumberFormat(localeTag(locale)).format(value),
    formatDecimal: (value, fractionDigits = 1) => new Intl.NumberFormat(localeTag(locale), {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(value),
    formatCurrency: (value, currency) => currency === 'PLN'
      ? `${new Intl.NumberFormat(localeTag(locale), { maximumFractionDigits: 2 }).format(value)} zł`
      : new Intl.NumberFormat(localeTag(locale), {
        style: 'currency',
        currency,
        maximumFractionDigits: 2,
      }).format(value),
    formatDate: (value, options = { day: 'numeric', month: 'short', year: 'numeric' }) =>
      value ? new Intl.DateTimeFormat(localeTag(locale), options).format(new Date(value)) : getValue(resources[locale], 'common.notSet'),
  }), [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used within I18nProvider');
  return context;
}