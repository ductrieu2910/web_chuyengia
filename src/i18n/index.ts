import { initReactI18next } from 'react-i18next';
import i18next from 'i18next';
import viResources from './locales/vi.json';
import enResources from './locales/en.json';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import 'dayjs/locale/en';
import { getStoredCurrentUser, setStoredCurrentUser } from '../utils/rbac';
import { updateUserLanguageInStore } from '../services/auth.service';

export const LANGUAGE_STORAGE_KEY = 'crm_language';

/**
 * Thứ tự ưu tiên theo đặc tả:
 * 1. Ngôn ngữ trong tài khoản người dùng đang đăng nhập
 * 2. Ngôn ngữ lưu trong localStorage
 * 3. Mặc định "vi"
 */
export function getInitialLanguage(): 'vi' | 'en' {
  const currentUser = getStoredCurrentUser();
  if (currentUser?.language === 'vi' || currentUser?.language === 'en') {
    return currentUser.language;
  }

  const savedLang = localStorage.getItem(LANGUAGE_STORAGE_KEY);
  if (savedLang === 'vi' || savedLang === 'en') {
    return savedLang;
  }

  return 'vi';
}

const initialLang = getInitialLanguage();
document.documentElement.lang = initialLang;
dayjs.locale(initialLang);

i18next
  .use(initReactI18next)
  .init({
    resources: {
      vi: viResources,
      en: enResources,
    },
    lng: initialLang,
    fallbackLng: 'vi',
    defaultNS: 'common',
    fallbackNS: 'common',
    ns: [
      'common',
      'auth',
      'header',
      'dashboard',
      'account',
      'expert',
      'masterData',
      'program',
      'profile',
      'validation',
      'notification',
    ],
    interpolation: {
      escapeValue: false,
    },
    missingKeyHandler: (lngs, ns, key) => {
      if (import.meta.env.DEV) {
        console.warn(`[i18n] Missing key: "${key}" in namespace "${ns}" for language:`, lngs);
      }
    },
  });

/**
 * Đổi ngôn ngữ hệ thống:
 * - Cập nhật i18n instance
 * - Lưu localStorage
 * - Cập nhật thuộc tính lang của <html>
 * - Cập nhật locale của dayjs
 * - Nếu người dùng đã đăng nhập: lưu vào bảng user và phiên làm việc hiện tại
 */
export function setAppLanguage(lang: 'vi' | 'en', userId?: string): void {
  i18next.changeLanguage(lang);
  localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  document.documentElement.lang = lang;
  dayjs.locale(lang);

  const currentUser = getStoredCurrentUser();
  if (currentUser) {
    currentUser.language = lang;
    setStoredCurrentUser(currentUser);
    updateUserLanguageInStore(currentUser.id, lang);
  } else if (userId) {
    updateUserLanguageInStore(userId, lang);
  }
}

export default i18next;
