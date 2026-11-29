import dayjs from 'dayjs';

/**
 * Định dạng ngày theo ngôn ngữ:
 * vi -> DD/MM/YYYY
 * en -> MM/DD/YYYY
 */
export function formatDate(
  date: string | number | Date | dayjs.Dayjs | null | undefined,
  lang: string = 'vi',
): string {
  if (!date) return '—';
  const d = dayjs(date);
  if (!d.isValid()) return '—';
  return lang.startsWith('en') ? d.format('MM/DD/YYYY') : d.format('DD/MM/YYYY');
}

/**
 * Định dạng ngày giờ theo ngôn ngữ:
 * vi -> DD/MM/YYYY HH:mm
 * en -> MM/DD/YYYY HH:mm
 */
export function formatDateTime(
  date: string | number | Date | dayjs.Dayjs | null | undefined,
  lang: string = 'vi',
): string {
  if (!date) return '—';
  const d = dayjs(date);
  if (!d.isValid()) return '—';
  return lang.startsWith('en') ? d.format('MM/DD/YYYY HH:mm') : d.format('DD/MM/YYYY HH:mm');
}

/**
 * Định dạng số theo chuẩn locale của ngôn ngữ
 */
export function formatNumber(
  num: number | null | undefined,
  lang: string = 'vi',
): string {
  if (num === null || num === undefined || isNaN(num)) return '0';
  return num.toLocaleString(lang.startsWith('en') ? 'en-US' : 'vi-VN');
}
