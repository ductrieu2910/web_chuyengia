import type { Expert } from '../types/expert';
import {
  PROFILE_FIELD_LABELS,
  type ProfileChangeRequest,
  type ProfileRequestConflict,
} from '../types/profileRequest';

/**
 * Hàm so sánh bằng sâu thuần (pure deep equal) hỗ trợ primitive, array và object lồng nhau.
 */
export function isDeepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null || b == null) return a === b;
  if (typeof a !== 'object' || typeof b !== 'object') return a === b;

  if (Array.isArray(a) !== Array.isArray(b)) return false;

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!isDeepEqual(a[i], b[i])) return false;
    }
    return true;
  }

  const keysA = Object.keys(a as object);
  const keysB = Object.keys(b as object);
  if (keysA.length !== keysB.length) return false;

  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
    if (!isDeepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])) {
      return false;
    }
  }

  return true;
}

/**
 * Phát hiện xung đột (conflicts) giữa yêu cầu thay đổi và dữ liệu hiện tại của chuyên gia:
 * So sánh oldValue của từng change với giá trị hiện tại (currentValue) của expert.
 * Trả danh sách { field, label, oldValue, currentValue, newValue } cho những field mà currentValue khác oldValue.
 */
export function detectConflicts(
  request: ProfileChangeRequest,
  currentExpert: Expert,
): ProfileRequestConflict[] {
  if (!request?.changes || !currentExpert) {
    return [];
  }

  const conflicts: ProfileRequestConflict[] = [];

  for (const change of request.changes) {
    const fieldKey = change.field as keyof Expert;
    const currentValue = currentExpert[fieldKey];
    const oldValue = change.oldValue;

    // So sánh sâu currentValue với oldValue
    if (!isDeepEqual(currentValue, oldValue)) {
      conflicts.push({
        field: change.field,
        label: change.label || PROFILE_FIELD_LABELS[change.field] || change.field,
        oldValue: change.oldValue,
        currentValue,
        newValue: change.newValue,
      });
    }
  }

  return conflicts;
}
