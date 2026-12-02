import type {
  CertificationStandardClause,
  CertificationStandardCodeLink,
  CertificationStandardDetail,
  CertificationStandardSubGroup,
} from '../types/masterData';
import { delay } from '../utils/delay';
import {
  assertMasterDataPermission,
  getLocalMasterDataStore,
  setLocalMasterDataStore,
} from './masterData.service';

const DETAILS_OVERRIDE_STORAGE_KEY = '__cert_standard_details_override__';

let cachedSeedDetails: Record<string, CertificationStandardDetail> | null = null;

async function loadSeedDetails(): Promise<Record<string, CertificationStandardDetail>> {
  if (cachedSeedDetails) return cachedSeedDetails;
  const mod = await import('../mock/certificationStandardDetails.json');
  cachedSeedDetails = (mod.default || mod) as Record<string, CertificationStandardDetail>;
  return cachedSeedDetails;
}

function getOverrideMap(): Record<string, CertificationStandardDetail> {
  try {
    const raw = localStorage.getItem(DETAILS_OVERRIDE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, CertificationStandardDetail>) : {};
  } catch {
    return {};
  }
}

function saveOverride(standardId: string, detail: CertificationStandardDetail): void {
  const map = getOverrideMap();
  map[standardId] = detail;
  localStorage.setItem(DETAILS_OVERRIDE_STORAGE_KEY, JSON.stringify(map));

  // Đồng bộ số lượng lên bản ghi cha trong Master Data store
  const items = getLocalMasterDataStore();
  const idx = items.findIndex((i) => i.id === standardId && i.type === 'certification_standard');
  if (idx !== -1) {
    items[idx] = {
      ...items[idx]!,
      subGroupCount: detail.subGroups.length,
      clauseCount: detail.clauses.length,
      codeCount: detail.codes.length,
      updatedAt: new Date().toISOString(),
    };
    setLocalMasterDataStore(items);
  }
}

export async function getCertificationStandardDetail(
  standardId: string,
): Promise<CertificationStandardDetail> {
  await delay(60);
  assertMasterDataPermission('certification_standard', 'view');

  const overrides = getOverrideMap();
  if (overrides[standardId]) {
    return overrides[standardId]!;
  }

  const seed = await loadSeedDetails();
  const base = seed[standardId];
  return {
    subGroups: base?.subGroups ? [...base.subGroups] : [],
    clauses: base?.clauses ? [...base.clauses] : [],
    codes: base?.codes ? [...base.codes] : [],
  };
}

// ==================== TAB 1: NHÓM PHỤ ====================

export async function addSubGroup(
  standardId: string,
  dto: { code: string; name: string },
): Promise<CertificationStandardDetail> {
  await delay(60);
  assertMasterDataPermission('certification_standard', 'edit');

  const detail = await getCertificationStandardDetail(standardId);
  const code = dto.code.trim();
  const name = dto.name.trim();
  if (!name) throw new Error('Tên nhóm phụ không được để trống.');

  const newItem: CertificationStandardSubGroup = {
    id: `sg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    code,
    name,
  };
  const updated: CertificationStandardDetail = {
    ...detail,
    subGroups: [...detail.subGroups, newItem],
  };
  saveOverride(standardId, updated);
  return updated;
}

export async function updateSubGroup(
  standardId: string,
  subGroupId: string,
  dto: { code: string; name: string },
): Promise<CertificationStandardDetail> {
  await delay(60);
  assertMasterDataPermission('certification_standard', 'edit');

  const detail = await getCertificationStandardDetail(standardId);
  const name = dto.name.trim();
  if (!name) throw new Error('Tên nhóm phụ không được để trống.');

  const updated: CertificationStandardDetail = {
    ...detail,
    subGroups: detail.subGroups.map((sg) =>
      sg.id === subGroupId ? { ...sg, code: dto.code.trim(), name } : sg,
    ),
  };
  saveOverride(standardId, updated);
  return updated;
}

export async function deleteSubGroup(
  standardId: string,
  subGroupId: string,
): Promise<CertificationStandardDetail> {
  await delay(60);
  assertMasterDataPermission('certification_standard', 'edit');

  const detail = await getCertificationStandardDetail(standardId);
  const updated: CertificationStandardDetail = {
    ...detail,
    subGroups: detail.subGroups.filter((sg) => sg.id !== subGroupId),
  };
  saveOverride(standardId, updated);
  return updated;
}

// ==================== TAB 2: MÃ (ĐIỀU KHOẢN) ====================

export async function addClause(
  standardId: string,
  dto: { code: string; name: string; description?: string },
): Promise<CertificationStandardDetail> {
  await delay(60);
  assertMasterDataPermission('certification_standard', 'edit');

  const detail = await getCertificationStandardDetail(standardId);
  const code = dto.code.trim();
  const name = dto.name.trim();
  const description = (dto.description || '').trim();
  if (!code && !name) throw new Error('Vui lòng nhập Mã hoặc Tên điều khoản.');

  const newItem: CertificationStandardClause = {
    id: `cl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    code,
    name,
    description,
  };
  const updated: CertificationStandardDetail = {
    ...detail,
    clauses: [...detail.clauses, newItem],
  };
  saveOverride(standardId, updated);
  return updated;
}

export async function updateClause(
  standardId: string,
  clauseId: string,
  dto: { code: string; name: string; description?: string },
): Promise<CertificationStandardDetail> {
  await delay(60);
  assertMasterDataPermission('certification_standard', 'edit');

  const detail = await getCertificationStandardDetail(standardId);
  const updated: CertificationStandardDetail = {
    ...detail,
    clauses: detail.clauses.map((cl) =>
      cl.id === clauseId
        ? {
            ...cl,
            code: dto.code.trim(),
            name: dto.name.trim(),
            description: (dto.description || '').trim(),
          }
        : cl,
    ),
  };
  saveOverride(standardId, updated);
  return updated;
}

export async function deleteClause(
  standardId: string,
  clauseId: string,
): Promise<CertificationStandardDetail> {
  await delay(60);
  assertMasterDataPermission('certification_standard', 'edit');

  const detail = await getCertificationStandardDetail(standardId);
  const updated: CertificationStandardDetail = {
    ...detail,
    clauses: detail.clauses.filter((cl) => cl.id !== clauseId),
  };
  saveOverride(standardId, updated);
  return updated;
}

// ==================== TAB 3: CODES (LIÊN KẾT BẢNG CODES) ====================

export async function addLinkedCodes(
  standardId: string,
  links: CertificationStandardCodeLink[],
): Promise<CertificationStandardDetail> {
  await delay(60);
  assertMasterDataPermission('certification_standard', 'edit');

  const detail = await getCertificationStandardDetail(standardId);
  const existingSet = new Set(detail.codes.map((c) => c.code));
  const toAdd = links.filter((l) => l.code && !existingSet.has(l.code));

  const updated: CertificationStandardDetail = {
    ...detail,
    codes: [...detail.codes, ...toAdd],
  };
  saveOverride(standardId, updated);
  return updated;
}

export async function removeLinkedCode(
  standardId: string,
  code: string,
): Promise<CertificationStandardDetail> {
  await delay(60);
  assertMasterDataPermission('certification_standard', 'edit');

  const detail = await getCertificationStandardDetail(standardId);
  const updated: CertificationStandardDetail = {
    ...detail,
    codes: detail.codes.filter((c) => c.code !== code),
  };
  saveOverride(standardId, updated);
  return updated;
}
