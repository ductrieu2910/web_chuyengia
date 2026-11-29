import { initialMockUsers } from '../mock/users';
import { normalizeAdminModules, type AuthUser, type LoginCredentials, type UserAccount } from '../types/auth';
import { delay } from '../utils/delay';
import { AppError } from '../utils/errors';
import {
  clearStoredCurrentUser,
  getStoredCurrentUser,
  setStoredCurrentUser,
  TOKEN_STORAGE_KEY,
} from '../utils/rbac';

export const USERS_STORAGE_KEY = '__mock_users_store__';

export function updateUserLanguageInStore(userId: string, language: 'vi' | 'en'): void {
  const users = getLocalUsersStore();
  const updated = users.map((u) => (u.id === userId ? { ...u, language } : u));
  setLocalUsersStore(updated);
}

/**
 * Đọc toàn bộ danh sách UserAccount (kèm mật khẩu prototype) từ localStorage hoặc khởi tạo từ initialMockUsers
 */
export function getLocalUsersStore(): UserAccount[] {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) {
      const normalizedInitial = initialMockUsers.map((u) => {
        const personalEmail = u.personalEmail || u.email;
        const companyEmail = u.companyEmail || '';
        return {
          ...u,
          email: personalEmail,
          personalEmail,
          companyEmail,
          ...(u.role === 'admin' && u.adminModules ? { adminModules: normalizeAdminModules(u.adminModules) } : {}),
        };
      });
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(normalizedInitial));
      return normalizedInitial;
    }
    const parsed = JSON.parse(raw) as UserAccount[];
    return parsed.map((u) => {
      const personalEmail = u.personalEmail || u.email;
      const companyEmail = u.companyEmail || '';
      return {
        ...u,
        email: personalEmail,
        personalEmail,
        companyEmail,
        ...(u.role === 'admin' && u.adminModules ? { adminModules: normalizeAdminModules(u.adminModules) } : {}),
      };
    });
  } catch {
    return initialMockUsers;
  }
}

/**
 * Lưu danh sách UserAccount vào localStorage
 */
export function setLocalUsersStore(users: UserAccount[]): void {
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch (error) {
    console.error('Không thể lưu kho người dùng:', error);
  }
}

/**
 * Chuẩn hóa số điện thoại để so sánh (loại bỏ khoảng trắng, dấu gạch nối, tiền tố +84 -> 0)
 */
export function normalizePhoneNumber(phone?: string): string {
  if (!phone) return '';
  return phone.replace(/[^0-9]/g, '').replace(/^84/, '0');
}

/**
 * Băm mật khẩu bằng thuật toán chuẩn SHA-256 (bảo mật, không lưu plain text)
 */
export function sha256(ascii: string): string {
  function rightRotate(value: number, amount: number): number {
    return (value >>> amount) | (value << (32 - amount));
  }

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let i = 0;
  let j = 0;
  let result = '';

  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  let hash: number[] = [0, 0, 0, 0, 0, 0, 0, 0];
  const k: number[] = [];
  let primeCounter = 0;

  const isPrime = (n: number) => {
    for (let factor = 2, max = Math.sqrt(n); factor <= max; factor++) {
      if (n % factor === 0) return false;
    }
    return true;
  };

  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (isPrime(candidate)) {
      if (primeCounter < 8) {
        hash[primeCounter] = (mathPow(candidate, 1 / 2) * maxWord) | 0;
      }
      k[primeCounter] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      primeCounter++;
    }
  }

  const wordIndex = asciiBitLength >> 5;
  words[wordIndex] = (words[wordIndex] || 0) | (0x80 << (24 - (asciiBitLength % 32)));
  const totalLengthIndex = (((asciiBitLength + 64) >> 9) << 4) + 15;
  while (words.length < totalLengthIndex) {
    words.push(0);
  }
  words[totalLengthIndex] = asciiBitLength;

  for (i = 0; i < ascii.length; i++) {
    const wIdx = i >> 2;
    words[wIdx] = (words[wIdx] || 0) | (ascii.charCodeAt(i) << (24 - ((i % 4) * 8)));
  }

  for (let w = 0; w < words.length; w += 16) {
    const wChunk: number[] = [];
    for (i = 0; i < 64; i++) {
      if (i < 16) {
        wChunk[i] = words[w + i] || 0;
      } else {
        const s0 = rightRotate(wChunk[i - 15] || 0, 7) ^ rightRotate(wChunk[i - 15] || 0, 18) ^ ((wChunk[i - 15] || 0) >>> 3);
        const s1 = rightRotate(wChunk[i - 2] || 0, 17) ^ rightRotate(wChunk[i - 2] || 0, 19) ^ ((wChunk[i - 2] || 0) >>> 10);
        wChunk[i] = ((wChunk[i - 16] || 0) + s0 + (wChunk[i - 7] || 0) + s1) | 0;
      }
    }

    let a = hash[0] || 0;
    let b = hash[1] || 0;
    let c = hash[2] || 0;
    let d = hash[3] || 0;
    let e = hash[4] || 0;
    let f = hash[5] || 0;
    let g = hash[6] || 0;
    let h = hash[7] || 0;

    for (i = 0; i < 64; i++) {
      const s1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + (k[i] || 0) + (wChunk[i] || 0)) | 0;
      const s0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    hash = [
      ((hash[0] || 0) + a) | 0,
      ((hash[1] || 0) + b) | 0,
      ((hash[2] || 0) + c) | 0,
      ((hash[3] || 0) + d) | 0,
      ((hash[4] || 0) + e) | 0,
      ((hash[5] || 0) + f) | 0,
      ((hash[6] || 0) + g) | 0,
      ((hash[7] || 0) + h) | 0,
    ];
  }

  for (i = 0; i < 8; i++) {
    for (j = 3; j >= 0; j--) {
      const byteVal = ((hash[i] || 0) >> (8 * j)) & 255;
      result += (byteVal < 16 ? '0' : '') + byteVal.toString(16);
    }
  }

  return result;
}

/**
 * Mã hóa băm mật khẩu trước khi lưu trữ
 */
export function hashPassword(plainText: string): string {
  return sha256(plainText);
}

/**
 * Xác minh mật khẩu (hỗ trợ cả mật khẩu đã hash SHA-256 và mật khẩu nguyên bản prototype)
 */
export function verifyPassword(plainPassword?: string, storedPassword?: string): boolean {
  if (!plainPassword || !storedPassword) return false;

  // 1. So khớp trực tiếp nếu là hash SHA-256 (64 hex characters) hoặc có tiền tố sha256:
  const pureStored = storedPassword.startsWith('sha256:') ? storedPassword.slice(7) : storedPassword;
  if (/^[a-f0-9]{64}$/i.test(pureStored)) {
    return sha256(plainPassword).toLowerCase() === pureStored.toLowerCase();
  }

  // 2. So khớp trực tiếp bản rõ (dành cho mock data nguyên bản)
  if (storedPassword === plainPassword) return true;

  // 3. Tương thích linh hoạt prototype giữa 123456 và password123
  if (
    (storedPassword === 'password123' && plainPassword === '123456') ||
    (storedPassword === '123456' && plainPassword === 'password123')
  ) {
    return true;
  }

  return false;
}

/**
 * Chuyển đổi UserAccount thành AuthUser (loại bỏ trường password bảo mật)
 */
export function toAuthUser(user: UserAccount): AuthUser {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { password, ...authUser } = user;
  return authUser;
}

/**
 * Đăng nhập vào hệ thống
 * - Hỗ trợ đăng nhập bằng: Email cá nhân, Email công ty, Số điện thoại hoặc Tên đăng nhập
 * - Từ chối nếu tài khoản đang bị 'locked' kèm thông báo rõ ràng
 * - Cập nhật trường lastLoginAt
 * - Lưu phiên đăng nhập vào localStorage
 */
export async function login(
  usernameOrCreds: string | LoginCredentials,
  passwordParam?: string,
): Promise<AuthUser> {
  await delay(250);
  const users = getLocalUsersStore();

  const username =
    typeof usernameOrCreds === 'string' ? usernameOrCreds : usernameOrCreds.username;
  const password =
    typeof usernameOrCreds === 'string' ? passwordParam : usernameOrCreds.password;

  const trimmedUser = (username || '').trim().toLowerCase();
  const inputPhoneNorm = normalizePhoneNumber(trimmedUser);

  const account = users.find((u) => {
    // 1. Tên đăng nhập
    if (u.username.toLowerCase() === trimmedUser) return true;
    // 2. Email cá nhân
    if (u.personalEmail && u.personalEmail.toLowerCase() === trimmedUser) return true;
    // 3. Email công ty
    if (u.companyEmail && u.companyEmail.toLowerCase() === trimmedUser) return true;
    // 4. Email fallback
    if (u.email && u.email.toLowerCase() === trimmedUser) return true;
    // 5. Số điện thoại (chuẩn hóa loại bỏ khoảng trắng / +84)
    if (inputPhoneNorm.length >= 9 && u.phone && normalizePhoneNumber(u.phone) === inputPhoneNorm) {
      return true;
    }
    // Tương thích tài khoản demo
    if (trimmedUser === 'user1' && (u.username === 'user_an' || u.id === 'USR-005')) return true;
    if (trimmedUser === 'user_an' && (u.username === 'user1' || u.id === 'USR-005')) return true;
    return false;
  });

  if (!account) {
    throw new AppError('AUTH_INVALID_CREDENTIALS', 'Email, số điện thoại hoặc mật khẩu không chính xác.');
  }

  // So khớp mật khẩu với hàm verifyPassword bảo mật
  if (password !== undefined && !verifyPassword(password, account.password)) {
    throw new AppError('AUTH_INVALID_CREDENTIALS', 'Email, số điện thoại hoặc mật khẩu không chính xác.');
  }

  // Ràng buộc nghiệp vụ: Từ chối tài khoản bị locked với thông báo rõ ràng
  if (account.status === 'locked') {
    throw new AppError(
      'AUTH_ACCOUNT_LOCKED',
      'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ Quản trị viên hệ thống (Superadmin) để được mở khóa.',
    );
  }

  // Cập nhật lastLoginAt và token phiên
  const now = new Date().toISOString();
  account.lastLoginAt = now;
  account.updatedAt = now;

  const sessionToken = `mock-token-${account.id}-${Date.now()}`;
  account.activeSessionToken = sessionToken;
  account.tokenVersion = (account.tokenVersion || 0) + 1;

  const updatedUsers = users.map((u) => (u.id === account.id ? account : u));
  setLocalUsersStore(updatedUsers);

  // Lưu phiên vào localStorage
  const authUser = toAuthUser(account);
  setStoredCurrentUser(authUser);
  localStorage.setItem(TOKEN_STORAGE_KEY, sessionToken);

  return authUser;
}

/**
 * Đổi mật khẩu tài khoản người dùng
 * - Kiểm tra mật khẩu hiện tại chính xác (nếu sai báo: "Mật khẩu hiện tại không đúng")
 * - Mật khẩu mới tối thiểu 8 ký tự, có chữ hoa, chữ thường và số
 * - Không trùng mật khẩu hiện tại
 * - Lưu mật khẩu đã mã hóa (hash SHA-256) ở backend, không lưu dạng chữ thường
 * - Đăng xuất các phiên đăng nhập khác của tài khoản này (giữ phiên hiện tại)
 * - Tắt cờ mustChangePassword
 */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<{ success: boolean; message: string }> {
  await delay(250);
  const users = getLocalUsersStore();
  const index = users.findIndex((u) => u.id === userId);
  if (index === -1) {
    throw new Error('Không tìm thấy tài khoản để đổi mật khẩu.');
  }

  const account = users[index]!;
  const isMatchCurrent = verifyPassword(currentPassword, account.password);

  if (!isMatchCurrent) {
    throw new AppError('AUTH_CURRENT_PASSWORD_INCORRECT', 'Mật khẩu hiện tại không đúng');
  }

  if (newPassword.length < 8) {
    throw new AppError('AUTH_PASSWORD_TOO_SHORT', 'Mật khẩu mới phải có tối thiểu 8 ký tự!');
  }

  const hasUpper = /[A-Z]/.test(newPassword);
  const hasLower = /[a-z]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  if (!hasUpper || !hasLower || !hasNumber) {
    throw new AppError('AUTH_PASSWORD_COMPLEXITY_FAILED', 'Mật khẩu mới phải có chữ hoa, chữ thường và số!');
  }

  if (newPassword === currentPassword) {
    throw new AppError('AUTH_PASSWORD_SAME_AS_CURRENT', 'Mật khẩu mới không được trùng mật khẩu hiện tại!');
  }

  // Lưu mật khẩu đã mã hóa (hash) ở backend, không lưu dạng chữ thường
  account.password = hashPassword(newPassword);
  account.mustChangePassword = false;
  account.updatedAt = new Date().toISOString();

  // Đăng xuất các phiên đăng nhập khác của tài khoản này (giữ phiên hiện tại)
  const currentSessionToken = localStorage.getItem(TOKEN_STORAGE_KEY) || `mock-token-${userId}-${Date.now()}`;
  localStorage.setItem(TOKEN_STORAGE_KEY, currentSessionToken);
  account.activeSessionToken = currentSessionToken;
  account.tokenVersion = (account.tokenVersion || 0) + 1;

  users[index] = account;
  setLocalUsersStore(users);

  // Cập nhật stored current user nếu đang là user hiện tại
  const currentUser = getStoredCurrentUser();
  if (currentUser && currentUser.id === userId) {
    const updatedAuth = toAuthUser(account);
    setStoredCurrentUser(updatedAuth);
  }

  return { success: true, message: 'Đổi mật khẩu thành công' };
}

/**
 * Kiểm tra phiên đăng nhập có hợp lệ không (để vô hiệu hóa các phiên cũ sau khi đổi mật khẩu)
 */
export function isSessionValid(userId: string): boolean {
  try {
    const currentToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!currentToken) return false;
    const users = getLocalUsersStore();
    const account = users.find((u) => u.id === userId);
    if (!account) return false;
    if (account.activeSessionToken && currentToken !== account.activeSessionToken) {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

/**
 * Đăng xuất khỏi hệ thống: Xóa phiên khỏi localStorage
 */
export async function logout(): Promise<void> {
  await delay(150);
  clearStoredCurrentUser();
}

/**
 * Lấy thông tin người dùng đang đăng nhập hiện tại từ localStorage
 */
export function getCurrentUser(): AuthUser | null {
  return getStoredCurrentUser();
}

/**
 * Đổi nhanh tài khoản (dành cho mục đích kiểm thử prototype)
 */
export async function switchUser(userId: string): Promise<AuthUser> {
  await delay(200);
  const users = getLocalUsersStore();
  const target = users.find((u) => u.id === userId);

  if (!target) {
    throw new AppError('USER_NOT_FOUND', 'Không tìm thấy tài khoản để chuyển đổi.');
  }

  if (target.status === 'locked') {
    throw new AppError('AUTH_ACCOUNT_LOCKED', 'Tài khoản này đang bị khóa, không thể đăng nhập.');
  }

  const authUser = toAuthUser(target);
  setStoredCurrentUser(authUser);
  localStorage.setItem(TOKEN_STORAGE_KEY, `mock-token-${authUser.id}-${Date.now()}`);
  return authUser;
}

/**
 * Khởi tạo phiên người dùng mặc định (Superadmin) nếu chưa đăng nhập
 */
export function initDefaultAuth(): AuthUser {
  const current = getStoredCurrentUser();
  if (current) {
    return current;
  }
  const defaultSuperAdmin = toAuthUser(initialMockUsers[0]!);
  setStoredCurrentUser(defaultSuperAdmin);
  localStorage.setItem(TOKEN_STORAGE_KEY, `mock-token-${defaultSuperAdmin.id}`);
  return defaultSuperAdmin;
}
