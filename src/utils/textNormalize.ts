/**
 * Chuẩn hóa chuỗi tiếng Việt phục vụ so sánh và chặn trùng lặp:
 * - Chuyển sang chữ thường (lowercase)
 * - Xóa bỏ dấu tiếng Việt (unaccent/strip diacritics: ă, â, đ, ê, ô, ơ, ư,...)
 * - Bỏ khoảng trắng dư thừa ở đầu, cuối và giữa các từ
 */
export function normalizeVietnameseText(text: string): string {
  if (!text) return '';
  return text
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/\s+/g, ' ');
}

/**
 * Kiểm tra xem 2 tên có trùng lặp hay không (không phân biệt hoa thường, dấu tiếng Việt, khoảng trắng)
 */
export function isDuplicateName(name1: string, name2: string): boolean {
  return normalizeVietnameseText(name1) === normalizeVietnameseText(name2);
}

/**
 * Tính khoảng cách Levenshtein giữa 2 chuỗi
 */
export function levenshteinDistance(s1: string, s2: string): number {
  const m = s1.length;
  const n = s2.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(
        dp[i - 1]![j]! + 1,       // Xóa
        dp[i]![j - 1]! + 1,       // Thêm
        dp[i - 1]![j - 1]! + cost // Thay thế
      );
    }
  }

  return dp[m]![n]!;
}

/**
 * Tính độ tương đồng giữa 2 chuỗi (tỷ lệ từ 0 đến 1)
 */
export function calculateSimilarity(str1: string, str2: string): number {
  const n1 = normalizeVietnameseText(str1);
  const n2 = normalizeVietnameseText(str2);

  if (n1 === n2) return 1.0;
  if (!n1 || !n2) return 0.0;

  // Nếu chuỗi này chứa chuỗi kia
  if (n1.includes(n2) || n2.includes(n1)) {
    const minLen = Math.min(n1.length, n2.length);
    const maxLen = Math.max(n1.length, n2.length);
    return Math.max(0.75, minLen / maxLen);
  }

  const distance = levenshteinDistance(n1, n2);
  const maxLen = Math.max(n1.length, n2.length);
  if (maxLen === 0) return 1.0;

  return 1.0 - distance / maxLen;
}
