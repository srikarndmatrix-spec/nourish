export interface WeekDay {
  date: string; // YYYY-MM-DD
  weekdayShort: string; // Mon
  weekdayLong: string; // Monday
  dayNumber: number; // 14
  monthShort: string; // Dec
  isToday: boolean;
}

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function toDateString(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDateString(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateString(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function addDays(dateStr: string, days: number): string {
  const dt = parseDateString(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return toDateString(dt);
}

// Returns Monday of the ISO week containing dateStr
export function getWeekStart(dateStr: string): string {
  const dt = parseDateString(dateStr);
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return toDateString(dt);
}

export function getWeekKey(dateStr: string): string {
  const dt = parseDateString(dateStr);
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getWeekDays(weekStartStr: string, todayStr: string): WeekDay[] {
  const monday = getWeekStart(weekStartStr);
  const days: WeekDay[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(monday, i);
    const dt = parseDateString(date);
    const dow = dt.getUTCDay();
    days.push({
      date,
      weekdayShort: WEEKDAYS_SHORT[dow],
      weekdayLong: WEEKDAYS_LONG[dow],
      dayNumber: dt.getUTCDate(),
      monthShort: MONTHS_SHORT[dt.getUTCMonth()],
      isToday: date === todayStr,
    });
  }
  return days;
}

export function formatWeekRange(weekStartStr: string): string {
  const monday = parseDateString(getWeekStart(weekStartStr));
  const sunday = parseDateString(addDays(getWeekStart(weekStartStr), 6));

  const startMonth = MONTHS_LONG[monday.getUTCMonth()];
  const endMonth = MONTHS_LONG[sunday.getUTCMonth()];
  const startDay = monday.getUTCDate();
  const endDay = sunday.getUTCDate();
  const startYear = monday.getUTCFullYear();
  const endYear = sunday.getUTCFullYear();

  if (startYear !== endYear) {
    return `${MONTHS_SHORT[monday.getUTCMonth()]} ${startDay}, ${startYear} – ${MONTHS_SHORT[sunday.getUTCMonth()]} ${endDay}, ${endYear}`;
  }
  if (startMonth === endMonth) {
    return `${startMonth} ${startDay} – ${endDay}, ${endYear}`;
  }
  return `${MONTHS_SHORT[monday.getUTCMonth()]} ${startDay} – ${MONTHS_SHORT[sunday.getUTCMonth()]} ${endDay}, ${endYear}`;
}

export function formatShortDay(dateStr: string): string {
  const dt = parseDateString(dateStr);
  return WEEKDAYS_SHORT[dt.getUTCDay()];
}

export function formatFullDay(dateStr: string): string {
  const dt = parseDateString(dateStr);
  return `${WEEKDAYS_SHORT[dt.getUTCDay()]}, ${MONTHS_SHORT[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
}

export function getMonthStart(dateStr: string): string {
  const dt = parseDateString(dateStr);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-01`;
}

export function getMonthKey(dateStr: string): string {
  const dt = parseDateString(dateStr);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function getDaysInMonth(dateStr: string): number {
  const dt = parseDateString(dateStr);
  return new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
}

export function addMonths(dateStr: string, deltaMonths: number): string {
  const dt = parseDateString(dateStr);
  const next = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + deltaMonths, 1));
  return toDateString(next);
}

export function getMonthDays(monthStartStr: string, todayStr: string): WeekDay[] {
  const start = parseDateString(getMonthStart(monthStartStr));
  const year = start.getUTCFullYear();
  const month = start.getUTCMonth();
  const total = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const days: WeekDay[] = [];
  for (let d = 1; d <= total; d++) {
    const dt = new Date(Date.UTC(year, month, d));
    const date = toDateString(dt);
    const dow = dt.getUTCDay();
    days.push({
      date,
      weekdayShort: WEEKDAYS_SHORT[dow],
      weekdayLong: WEEKDAYS_LONG[dow],
      dayNumber: d,
      monthShort: MONTHS_SHORT[month],
      isToday: date === todayStr,
    });
  }
  return days;
}

export function formatMonthYear(dateStr: string): string {
  const dt = parseDateString(dateStr);
  return `${MONTHS_LONG[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

export function formatShortMonth(dateStr: string): string {
  const dt = parseDateString(dateStr);
  return MONTHS_SHORT[dt.getUTCMonth()];
}

export function createId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rand}`;
}
