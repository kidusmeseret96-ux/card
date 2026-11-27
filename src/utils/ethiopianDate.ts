// Accurate Ethiopian <-> Gregorian calendar conversion via Julian Day Number (JDN)

const JD_OFFSET_ETHIOPIAN = 1723856; // 1 Meskerem 1 EC = JDN 1724221 -> 1723856 + 365

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function gregorianToJdn(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return (
    d +
    Math.floor((153 * mm + 2) / 5) +
    365 * yy +
    Math.floor(yy / 4) -
    Math.floor(yy / 100) +
    Math.floor(yy / 400) -
    32045
  );
}

export function jdnToGregorian(jdn: number): { year: number; month: number; day: number } {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return { year, month, day };
}

export function ethiopianToJdn(y: number, m: number, d: number): number {
  return (
    JD_OFFSET_ETHIOPIAN +
    365 +
    365 * (y - 1) +
    Math.floor(y / 4) +
    30 * m +
    d -
    31
  );
}

export function jdnToEthiopian(jdn: number): { year: number; month: number; day: number } {
  const r = (jdn - JD_OFFSET_ETHIOPIAN) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year =
    4 * Math.floor((jdn - JD_OFFSET_ETHIOPIAN) / 1461) +
    Math.floor(r / 365) -
    Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  const day = (n % 30) + 1;
  return { year, month, day };
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export function parseYmd(input: string): { year: number; month: number; day: number } | null {
  const m = input.trim().match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const day = parseInt(m[3], 10);
  if (month < 1 || month > 13 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function formatDualDateFromGregorian(gcStr: string, monthAsWord = false): string | null {
  const p = parseYmd(gcStr);
  if (!p || p.month > 12) return null;
  const jdn = gregorianToJdn(p.year, p.month, p.day);
  const ec = jdnToEthiopian(jdn);
  const gcFormatted = monthAsWord
    ? `${p.year}/${MONTHS_SHORT[p.month - 1]}/${pad2(p.day)}`
    : `${p.year}/${pad2(p.month)}/${pad2(p.day)}`;
  const ecFormatted = `${ec.year}/${pad2(ec.month)}/${pad2(ec.day)}`;
  return `${gcFormatted} | ${ecFormatted}`;
}

export function formatDualDateFromEthiopian(ecStr: string, monthAsWord = false): string | null {
  const p = parseYmd(ecStr);
  if (!p) return null;
  const jdn = ethiopianToJdn(p.year, p.month, p.day);
  const gc = jdnToGregorian(jdn);
  const gcFormatted = monthAsWord
    ? `${gc.year}/${MONTHS_SHORT[gc.month - 1]}/${pad2(gc.day)}`
    : `${gc.year}/${pad2(gc.month)}/${pad2(gc.day)}`;
  const ecFormatted = `${p.year}/${pad2(p.month)}/${pad2(p.day)}`;
  return `${gcFormatted} | ${ecFormatted}`;
}

export function addYearsDualExpiry(baseGcStr: string, yearsToAdd = 8): string | null {
  const p = parseYmd(baseGcStr);
  if (!p || p.month > 12) return null;
  return formatDualDateFromGregorian(`${p.year + yearsToAdd}/${p.month}/${p.day}`, true);
}
