export class AppError extends Error {
  code: string;
  params?: Record<string, any>;

  constructor(code: string, message?: string, params?: Record<string, any>) {
    super(message || code);
    this.name = 'AppError';
    this.code = code;
    this.params = params;
  }
}

export function getErrorMessage(error: unknown, t: (key: string, options?: any) => string): string {
  if (error instanceof AppError) {
    const key = `validation:errors.${error.code}`;
    const translated = t(key, error.params);
    if (translated && translated !== key) {
      return translated;
    }
    return error.message;
  }
  if (error instanceof Error) {
    const key = `validation:errors.${error.message}`;
    const translated = t(key);
    if (translated && translated !== key) {
      return translated;
    }
    return error.message;
  }
  return t('common:error_occurred', { defaultValue: 'Đã xảy ra lỗi' });
}
