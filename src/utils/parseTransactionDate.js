import { parseISO } from 'date-fns';

/** Parse API/MySQL dates whether ISO or "YYYY-MM-DD HH:mm:ss". */
export function parseTransactionDate(value) {
  if (!value) return new Date(NaN);
  if (value instanceof Date) return value;
  const str = String(value);
  const parsed = parseISO(str.includes('T') ? str : str.replace(' ', 'T'));
  if (!Number.isNaN(parsed.getTime())) return parsed;
  const fallback = new Date(str);
  return fallback;
}

export function isValidTransactionDate(value) {
  return !Number.isNaN(parseTransactionDate(value).getTime());
}
