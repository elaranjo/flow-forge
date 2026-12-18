/** Formats a decimal string without converting monetary value through binary floating point. */
export function formatCurrencyDecimal(value: string | null, currencyCode: string | null, locale = 'pt-BR'): string {
  if (value === null || currencyCode === null) return 'Moeda indisponível';
  const [integerPart = '0', rawFraction = ''] = value.split('.');
  const integer = BigInt(integerPart || '0');
  const currencyDigits = new Intl.NumberFormat(locale, { style: 'currency', currency: currencyCode })
    .resolvedOptions().maximumFractionDigits ?? 2;
  const whole = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currencyCode,
    maximumFractionDigits: 0,
  }).format(integer);
  const significantFraction = rawFraction.replace(/0+$/, '');
  const shownDigits = Math.max(currencyDigits, significantFraction.length);
  const fraction = rawFraction.padEnd(shownDigits, '0').slice(0, shownDigits);
  if (!fraction || !/[1-9]/.test(fraction)) return whole;
  const decimalSeparator = new Intl.NumberFormat(locale).formatToParts(1.1)
    .find((part) => part.type === 'decimal')?.value ?? '.';
  return `${whole}${decimalSeparator}${fraction}`;
}
