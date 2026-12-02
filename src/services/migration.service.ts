import type { Expert } from '../types/expert';
import type { MasterDataItem, MasterDataType } from '../types/masterData';
import { MASTER_DATA_MODULES } from '../types/masterData';
import { calculateSimilarity, isDuplicateName, normalizeVietnameseText } from '../utils/textNormalize';
import { recordAuditLog } from './auditLog.service';
import { getExpertsSnapshot, setExpertsStore } from './expert.service';
import { getLocalMasterDataStore, setLocalMasterDataStore } from './masterData.service';
import { getLocalUsersStore, setLocalUsersStore } from './auth.service';

export const MIGRATION_BACKUP_STORAGE_KEY = '__master_data_migration_backup__';
export const MIGRATION_REPORT_STORAGE_KEY = '__master_data_migration_report__';

export interface SuspectedDuplicateItem {
  type: MasterDataType;
  moduleTitle: string;
  itemA: { id: string; code: string; name: string };
  itemB: { id: string; code: string; name: string };
  similarity: number;
  reason: string;
}

export interface ModuleMigrationSummary {
  createdCount: number;
  existingCount: number;
  totalCount: number;
}

export interface MigrationReport {
  timestamp: string;
  status: 'completed' | 'rolled_back' | 'ready';
  totalExpertsScanned: number;
  totalExpertsUpdated: number;
  moduleSummary: Record<MasterDataType, ModuleMigrationSummary>;
  suspectedDuplicates: SuspectedDuplicateItem[];
}

interface MigrationBackupData {
  timestamp: string;
  masterDataStore: MasterDataItem[];
  expertsStore: Expert[];
}

const MODULE_CODE_PREFIX: Record<MasterDataType, string> = {
  personnel_type: 'HD',
  contract_type: 'HD',
  professional_role: 'VT',
  specialization: 'LV',
  standard: 'TC',
  training_course: 'DT',
  certification: 'CC',
  skill: 'KN',
  certification_standard: 'CM',
};

const RECOMMENDED_DEFAULTS: Record<MasterDataType, { name: string; description: string; durationValue?: number; durationUnit?: 'day' | 'month' | 'year' }[]> = {
  personnel_type: [],
  contract_type: [
    { name: 'Full time', description: 'Chuyên gia làm việc toàn thời gian theo hợp đồng', durationValue: 1, durationUnit: 'year' },
    { name: 'Part time', description: 'Chuyên gia làm việc bán thời gian theo hợp đồng', durationValue: 6, durationUnit: 'month' },
    { name: 'Hợp đồng lao động', description: 'Hợp đồng lao động chính thức xác định hoặc không xác định thời hạn', durationValue: 1, durationUnit: 'year' },
    { name: 'Hợp đồng chuyên gia tư vấn', description: 'Hợp đồng thuê khoán chuyên gia theo đợt đánh giá', durationValue: 1, durationUnit: 'year' },
    { name: 'Hợp đồng tư vấn', description: 'Hợp đồng tư vấn chuyên môn kỹ thuật theo năm', durationValue: 1, durationUnit: 'year' },
    { name: 'Hợp đồng dịch vụ', description: 'Hợp đồng cung cấp dịch vụ chuyên môn theo vụ việc', durationValue: 6, durationUnit: 'month' },
    { name: 'Hợp đồng dự án', description: 'Hợp đồng chuyên gia cộng tác theo từng dự án cụ thể', durationValue: 1, durationUnit: 'year' },
    { name: 'Hợp đồng thời vụ', description: 'Hợp đồng ngắn hạn hỗ trợ cao điểm', durationValue: 3, durationUnit: 'month' },
    { name: 'Cộng tác viên (Contractor)', description: 'Chuyên gia cộng tác theo dự án đánh giá/đào tạo', durationValue: 1, durationUnit: 'year' },
    { name: 'Tư vấn độc lập (Independent Consultant)', description: 'Chuyên gia tự do ký hợp đồng dịch vụ tư vấn', durationValue: 1, durationUnit: 'year' },
    { name: 'Partner', description: 'Đối tác chuyên gia cộng tác theo thỏa thuận', durationValue: 3, durationUnit: 'month' },
    { name: 'Cố vấn', description: 'Chuyên gia cố vấn chuyên môn cấp cao', durationValue: 1, durationUnit: 'year' },
  ],
  professional_role: [
    { name: 'Trưởng đoàn đánh giá (Lead Auditor)', description: 'Chủ trì và điều phối toàn bộ đoàn đánh giá chứng nhận' },
    { name: 'Chuyên gia đánh giá (Auditor)', description: 'Thực hiện đánh giá các yêu cầu của tiêu chuẩn' },
    { name: 'Chuyên gia kỹ thuật (Technical Expert)', description: 'Cung cấp kiến thức chuyên sâu về công nghệ và lĩnh vực đặc thù' },
    { name: 'Giám sát viên (Observer / Supervisor)', description: 'Theo dõi, giám sát tuân thủ quy trình đánh giá' },
    { name: 'Chuyên gia tư vấn cao cấp (Senior Consultant)', description: 'Tư vấn xây dựng và tối ưu hóa hệ thống quản trị' },
  ],
  specialization: [
    { name: 'Công nghệ thông tin (IT)', description: 'Phần mềm, an toàn mạng, hạ tầng dữ liệu và viễn thông' },
    { name: 'Tài chính - Ngân hàng (Finance)', description: 'Quản trị rủi ro tài chính, kiểm toán và bảo hiểm' },
    { name: 'Marketing & Truyền thông', description: 'Quản trị thương hiệu, truyền thông số và quan hệ công chúng' },
    { name: 'Quản trị nhân lực (HR)', description: 'Quản lý nhân tài, chế độ chính sách và tiền lương' },
    { name: 'Pháp lý & Tuân thủ (Legal)', description: 'Tư vấn pháp luật doanh nghiệp và kiểm soát tuân thủ' },
    { name: 'Y tế & Chăm sóc sức khỏe (Healthcare)', description: 'Quản lý bệnh viện, trang thiết bị y tế và dược phẩm' },
    { name: 'Giáo dục & Đào tạo (Education)', description: 'Kiểm định chất lượng giáo dục và bồi dưỡng sư phạm' },
    { name: 'Lĩnh vực khác (Other)', description: 'Các ngành nghề đặc thù khác' },
  ],
  standard: [
    { name: 'ISO 9001 (Hệ thống quản lý chất lượng)', description: 'Tiêu chuẩn quốc tế về hệ thống quản lý chất lượng' },
    { name: 'ISO 27001 (Hệ thống quản lý an toàn thông tin)', description: 'Tiêu chuẩn an toàn thông tin doanh nghiệp' },
    { name: 'ISO 14001 (Hệ thống quản lý môi trường)', description: 'Tiêu chuẩn bảo vệ và quản trị môi trường' },
    { name: 'ISO 45001 (Hệ thống quản lý an toàn sức khỏe nghề nghiệp)', description: 'An toàn và sức khỏe tại nơi làm việc' },
    { name: 'ISO 22000 (Hệ thống quản lý an toàn thực phẩm)', description: 'Quản trị an toàn chuỗi cung ứng thực phẩm' },
    { name: 'ISO 13485 (Trang thiết bị y tế)', description: 'Hệ thống quản lý chất lượng cho thiết bị y tế' },
    { name: 'HACCP (Phân tích mối nguy và điểm kiểm soát tới hạn)', description: 'Kiểm soát an toàn vệ sinh thực phẩm' },
    { name: 'SOC 2 (Kiểm toán bảo mật dịch vụ đám mây)', description: 'Báo cáo kiểm toán tuân thủ bảo mật' },
    { name: 'CMMI (Mô hình trưởng thành năng lực phần mềm)', description: 'Năng lực quy trình kỹ nghệ phần mềm' },
    { name: 'GMP (Thực hành sản xuất tốt)', description: 'Quy chuẩn sản xuất dược phẩm và hóa mỹ phẩm' },
  ],
  training_course: [
    { name: 'ISO 9001:2015 Lead Auditor', description: 'Khóa đào tạo Trưởng đoàn đánh giá chất lượng' },
    { name: 'ISO 27001:2022 Lead Implementer', description: 'Khóa đào tạo triển khai an toàn thông tin' },
    { name: 'ISO 27001:2022 Lead Auditor', description: 'Khóa đào tạo đánh giá trưởng an ninh mạng' },
    { name: 'CISA - Information Systems Auditor', description: 'Kiểm toán hệ thống thông tin chuyên nghiệp' },
    { name: 'Khóa bồi dưỡng nghiệp vụ thẩm định giá', description: 'Chứng chỉ nghiệp vụ thẩm định chuyên sâu' },
    { name: 'Bồi dưỡng Giảng viên nội bộ', description: 'Kỹ năng sư phạm và chuyển giao năng lực' },
  ],
  certification: [
    { name: 'ISO 9001 Lead Auditor (IRCA)', description: 'Chứng chỉ đánh giá viên trưởng IRCA quốc tế' },
    { name: 'ISO 27001 Lead Auditor (IRCA)', description: 'Chứng chỉ chuyên gia đánh giá an toàn thông tin IRCA' },
    { name: 'CISA (ISACA)', description: 'Chứng chỉ kiểm toán viên hệ thống thông tin' },
    { name: 'CISSP (ISC2)', description: 'Chứng chỉ chuyên gia bảo mật thông tin được chứng nhận' },
    { name: 'PMP (Project Management Professional)', description: 'Chứng chỉ quản lý dự án chuyên nghiệp PMI' },
    { name: 'CPA (Certified Public Accountant)', description: 'Chứng chỉ kiểm toán viên công chứng' },
  ],
  skill: [
    { name: 'Đánh giá An toàn thông tin', description: 'Phân tích lỗ hổng, rà soát chính sách bảo mật' },
    { name: 'Quản trị rủi ro mạng', description: 'Nhận diện và giảm thiểu nguy cơ an ninh mạng' },
    { name: 'Kiểm toán hệ thống ERP', description: 'Kiểm tra quy trình SAP, Oracle, Odoo' },
    { name: 'Bảo mật đám mây (Cloud Security)', description: 'Kiểm soát AWS, Azure, Google Cloud tuân thủ' },
    { name: 'Kiểm toán tuân thủ (Compliance Audit)', description: 'Đo lường mức độ tuân thủ luật định và tiêu chuẩn' },
    { name: 'Quản trị chất lượng toàn diện (TQM)', description: 'Áp dụng công cụ cải tiến Kaizen, 5S, Six Sigma' },
  ],
  certification_standard: [],
};

function getNextCode(existingItems: MasterDataItem[], type: MasterDataType): string {
  const prefix = MODULE_CODE_PREFIX[type];
  const regex = new RegExp(`^${prefix}-(\\d+)$`);
  let maxNum = 0;

  for (const item of existingItems) {
    if (item.type === type) {
      const match = item.code.match(regex);
      if (match && match[1]) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }
  }

  const nextNum = maxNum + 1;
  return `${prefix}-${nextNum.toString().padStart(2, '0')}`;
}

/**
 * Tìm hoặc tạo mới 1 mục MasterDataItem
 */
function findOrCreateItem(
  allItems: MasterDataItem[],
  type: MasterDataType,
  rawName: string,
  rawDesc = '',
  durationValue?: number,
  durationUnit?: 'day' | 'month' | 'year',
): { item: MasterDataItem; isNew: boolean } {
  const cleanName = rawName.trim();
  const existing = allItems.find(
    (i) => i.type === type && isDuplicateName(i.name, cleanName),
  );

  if (existing) {
    if (durationValue && !existing.durationValue) {
      existing.durationValue = durationValue;
      existing.durationUnit = durationUnit;
    }
    return { item: existing, isNew: false };
  }

  const now = new Date().toISOString();
  const newItem: MasterDataItem = {
    id: `md-${type.slice(0, 3)}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    code: getNextCode(allItems, type),
    name: cleanName,
    normalizedName: normalizeVietnameseText(cleanName),
    description: rawDesc || `Danh mục ${cleanName} được tự động chuẩn hóa từ dữ liệu hồ sơ chuyên gia`,
    durationValue,
    durationUnit,
    createdBy: 'Hệ thống (Migration)',
    updatedBy: 'Hệ thống (Migration)',
    createdAt: now,
    updatedAt: now,
  };

  allItems.push(newItem);
  return { item: newItem, isNew: true };
}

/**
 * Phát hiện các bản ghi nghi ngờ trùng lặp (Fuzzy duplicate detection)
 * Thuật toán so khớp độ tương đồng Levenshtein/Jaccard >= 70%
 */
export function detectSuspectedDuplicates(items: MasterDataItem[]): SuspectedDuplicateItem[] {
  const results: SuspectedDuplicateItem[] = [];

  for (const mod of MASTER_DATA_MODULES) {
    const modItems = items.filter((i) => i.type === mod.type);

    for (let i = 0; i < modItems.length; i++) {
      for (let j = i + 1; j < modItems.length; j++) {
        const a = modItems[i]!;
        const b = modItems[j]!;

        // Bỏ qua nếu đã trùng tuyệt đối sau chuẩn hóa (đã được lọc)
        if (a.normalizedName === b.normalizedName) continue;

        const sim = calculateSimilarity(a.name, b.name);
        if (sim >= 0.7) {
          results.push({
            type: mod.type,
            moduleTitle: mod.title,
            itemA: { id: a.id, code: a.code, name: a.name },
            itemB: { id: b.id, code: b.code, name: b.name },
            similarity: Math.round(sim * 100),
            reason: `Tên 2 mục có độ tương đồng ${Math.round(sim * 100)}% (có thể là biến thể chính tả, viết tắt hoặc gõ nhầm).`,
          });
        }
      }
    }
  }

  return results;
}

/**
 * Chạy Migration chuyển đổi toàn bộ text tự do của 40 chuyên gia sang Master Data
 * - Idempotent: Chạy nhiều lần không sinh bản ghi trùng, không mất dữ liệu
 * - Có Rollback: Sao lưu trước khi thực thi
 * - Liên kết khóa ngoại: Foreign Keys & Multi-select arrays
 */
export async function runMasterDataMigration(): Promise<MigrationReport> {
  const currentExperts = getExpertsSnapshot();
  const currentMasterData = getLocalMasterDataStore();

  // 1. Lưu bản backup cho khả năng Rollback
  const backup: MigrationBackupData = {
    timestamp: new Date().toISOString(),
    masterDataStore: JSON.parse(JSON.stringify(currentMasterData)),
    expertsStore: JSON.parse(JSON.stringify(currentExperts)),
  };
  localStorage.setItem(MIGRATION_BACKUP_STORAGE_KEY, JSON.stringify(backup));

  const allItems: MasterDataItem[] = [...currentMasterData];
  const moduleSummary = {} as Record<MasterDataType, ModuleMigrationSummary>;

  for (const mod of MASTER_DATA_MODULES) {
    moduleSummary[mod.type] = {
      createdCount: 0,
      existingCount: allItems.filter((i) => i.type === mod.type).length,
      totalCount: 0,
    };
  }

  // 2. Nạp các danh mục mặc định khuyến nghị (nếu chưa có)
  for (const mod of MASTER_DATA_MODULES) {
    const defaults = RECOMMENDED_DEFAULTS[mod.type] || [];
    for (const def of defaults) {
      const { isNew } = findOrCreateItem(
        allItems,
        mod.type,
        def.name,
        def.description,
        def.durationValue,
        def.durationUnit,
      );
      if (isNew) {
        moduleSummary[mod.type].createdCount++;
      }
    }
  }

  // 3. Quét toàn bộ 40 chuyên gia để gom giá trị text tự do vào Master Data
  for (const exp of currentExperts) {
    // 1. Loại hợp đồng & Loại hình nhân sự (Đã gộp Loại hình nhân sự vào Loại hợp đồng)
    if (exp.type && exp.type.trim()) {
      const { isNew } = findOrCreateItem(allItems, 'contract_type', exp.type);
      if (isNew) moduleSummary.contract_type.createdCount++;
    }

    if (exp.contract && exp.contract.trim()) {
      const { isNew } = findOrCreateItem(allItems, 'contract_type', exp.contract);
      if (isNew) moduleSummary.contract_type.createdCount++;
    }

    // 3. Vai trò chuyên môn (professional_role)
    const rawRoles: string[] = [];
    if (exp.role && exp.role.trim()) rawRoles.push(exp.role.trim());
    if (exp.roles && Array.isArray(exp.roles)) {
      exp.roles.forEach((r) => r && r.trim() && rawRoles.push(r.trim()));
    }
    if (exp.codeRows && Array.isArray(exp.codeRows)) {
      exp.codeRows.forEach((cr) => cr.role && cr.role.trim() && rawRoles.push(cr.role.trim()));
    }
    for (const r of rawRoles) {
      const { isNew } = findOrCreateItem(allItems, 'professional_role', r);
      if (isNew) moduleSummary.professional_role.createdCount++;
    }

    // 4. Lĩnh vực chuyên môn (specialization)
    if (exp.specialization && Array.isArray(exp.specialization)) {
      for (const spec of exp.specialization) {
        if (spec && spec.trim()) {
          const { isNew } = findOrCreateItem(allItems, 'specialization', spec);
          if (isNew) moduleSummary.specialization.createdCount++;
        }
      }
    }

    // 5. Tiêu chuẩn áp dụng (standard)
    const rawStds: string[] = [];
    if (exp.standards && Array.isArray(exp.standards)) {
      exp.standards.forEach((s) => s && s.trim() && rawStds.push(s.trim()));
    }
    if (exp.codeRows && Array.isArray(exp.codeRows)) {
      exp.codeRows.forEach((cr) => cr.standard && cr.standard.trim() && rawStds.push(cr.standard.trim()));
    }
    for (const s of rawStds) {
      const { isNew } = findOrCreateItem(allItems, 'standard', s);
      if (isNew) moduleSummary.standard.createdCount++;
    }

    // 6. Khóa đào tạo / bồi dưỡng nghiệp vụ (training_course)
    if (exp.training && Array.isArray(exp.training)) {
      for (const t of exp.training) {
        if (t && t.trim()) {
          const { isNew } = findOrCreateItem(allItems, 'training_course', t);
          if (isNew) moduleSummary.training_course.createdCount++;
        }
      }
    }

    // 7. Chứng chỉ chuyên nghiệp (certification)
    if (exp.certifications && Array.isArray(exp.certifications)) {
      for (const c of exp.certifications) {
        if (c && c.trim()) {
          const { isNew } = findOrCreateItem(allItems, 'certification', c);
          if (isNew) moduleSummary.certification.createdCount++;
        }
      }
    }

    // 8. Kỹ năng chuyên môn (skill)
    if (exp.skills && Array.isArray(exp.skills)) {
      for (const sk of exp.skills) {
        if (sk && sk.trim()) {
          const { isNew } = findOrCreateItem(allItems, 'skill', sk);
          if (isNew) moduleSummary.skill.createdCount++;
        }
      }
    }
  }

  // Cập nhật tổng số item cho từng module
  for (const mod of MASTER_DATA_MODULES) {
    moduleSummary[mod.type].totalCount = allItems.filter((i) => i.type === mod.type).length;
  }

  // 4. Liên kết khóa ngoại (Foreign Keys) cho từng chuyên gia
  let expertsUpdatedCount = 0;
  const updatedExperts = currentExperts.map((exp) => {
    let changed = false;

    // Contract Type (Đã gộp Loại hình nhân sự vào Loại hợp đồng)
    const contractCandidate = exp.contract || exp.type;
    if (contractCandidate) {
      const item = allItems.find((i) => i.type === 'contract_type' && isDuplicateName(i.name, contractCandidate));
      if (item) {
        exp.contractTypeId = item.id;
        exp.contract = item.name;
        changed = true;
      }
    }
    if (exp.type && exp.contract && !isDuplicateName(exp.type, exp.contract)) {
      exp.legacyPersonnelType = exp.type;
      changed = true;
    }
    if ((exp as any).personnelTypeId) {
      delete (exp as any).personnelTypeId;
      changed = true;
    }

    // Professional Roles (Multi-select)
    const existingRoles = Array.from(
      new Set(
        [exp.role, ...(exp.roles || [])].filter((r): r is string => Boolean(r && r.trim())),
      ),
    );
    const matchedRoleItems = existingRoles
      .map((r) => allItems.find((i) => i.type === 'professional_role' && isDuplicateName(i.name, r)))
      .filter((i): i is MasterDataItem => Boolean(i));

    if (matchedRoleItems.length > 0) {
      exp.roleIds = matchedRoleItems.map((i) => i.id);
      exp.roles = matchedRoleItems.map((i) => i.name);
      exp.role = matchedRoleItems[0]?.name || exp.role;
      changed = true;
    }

    // Specializations
    if (exp.specialization && exp.specialization.length > 0) {
      const matchedSpecs = exp.specialization
        .map((s) => allItems.find((i) => i.type === 'specialization' && isDuplicateName(i.name, s)))
        .filter((i): i is MasterDataItem => Boolean(i));
      if (matchedSpecs.length > 0) {
        exp.specializationIds = matchedSpecs.map((i) => i.id);
        exp.specialization = matchedSpecs.map((i) => i.name);
        changed = true;
      }
    }

    // Standards
    if (exp.standards && exp.standards.length > 0) {
      const matchedStds = exp.standards
        .map((s) => allItems.find((i) => i.type === 'standard' && isDuplicateName(i.name, s)))
        .filter((i): i is MasterDataItem => Boolean(i));
      if (matchedStds.length > 0) {
        exp.standardIds = matchedStds.map((i) => i.id);
        exp.standards = matchedStds.map((i) => i.name);
        changed = true;
      }
    }

    // Training Courses
    if (exp.training && exp.training.length > 0) {
      const matchedTrns = exp.training
        .map((t) => allItems.find((i) => i.type === 'training_course' && isDuplicateName(i.name, t)))
        .filter((i): i is MasterDataItem => Boolean(i));
      if (matchedTrns.length > 0) {
        exp.trainingIds = matchedTrns.map((i) => i.id);
        exp.training = matchedTrns.map((i) => i.name);
        changed = true;
      }
    }

    // Certifications
    if (exp.certifications && exp.certifications.length > 0) {
      const matchedCerts = exp.certifications
        .map((c) => allItems.find((i) => i.type === 'certification' && isDuplicateName(i.name, c)))
        .filter((i): i is MasterDataItem => Boolean(i));
      if (matchedCerts.length > 0) {
        exp.certificationIds = matchedCerts.map((i) => i.id);
        exp.certifications = matchedCerts.map((i) => i.name);
        changed = true;
      }
    }

    // Skills
    if (exp.skills && exp.skills.length > 0) {
      const matchedSkills = exp.skills
        .map((sk) => allItems.find((i) => i.type === 'skill' && isDuplicateName(i.name, sk)))
        .filter((i): i is MasterDataItem => Boolean(i));
      if (matchedSkills.length > 0) {
        exp.skillIds = matchedSkills.map((i) => i.id);
        exp.skills = matchedSkills.map((i) => i.name);
        changed = true;
      }
    }

    if (changed) {
      expertsUpdatedCount++;
    }

    return exp;
  });

  // 5. Lưu kết quả vào Store
  setLocalMasterDataStore(allItems);
  setExpertsStore(updatedExperts);

  // 6. Phát hiện các bản ghi nghi ngờ trùng lặp để quản trị viên gộp thủ công
  const suspectedDuplicates = detectSuspectedDuplicates(allItems);

  // 7. Tạo báo cáo Migration
  const report: MigrationReport = {
    timestamp: new Date().toISOString(),
    status: 'completed',
    totalExpertsScanned: currentExperts.length,
    totalExpertsUpdated: expertsUpdatedCount,
    moduleSummary,
    suspectedDuplicates,
  };

  localStorage.setItem(MIGRATION_REPORT_STORAGE_KEY, JSON.stringify(report));

  // 8. Ghi Audit Log
  const totalCreated = Object.values(moduleSummary).reduce((acc, curr) => acc + curr.createdCount, 0);
  recordAuditLog({
    entityType: 'system',
    entityId: `migration-${Date.now()}`,
    entityName: 'Migration Master Data',
    action: 'create',
    details: {
      description: `Thực thi Migration dữ liệu cũ: Tạo mới ${totalCreated} danh mục Master Data, chuẩn hóa và liên kết ${expertsUpdatedCount}/${currentExperts.length} hồ sơ chuyên gia. Phát hiện ${suspectedDuplicates.length} trường hợp nghi ngờ trùng cần rà soát.`,
      metadata: {
        totalCreated,
        expertsUpdatedCount,
        suspectedCount: suspectedDuplicates.length,
      },
    },
  });

  return report;
}

/**
 * Rollback phục hồi dữ liệu về trạng thái trước Migration
 */
export async function rollbackMasterDataMigration(): Promise<{ success: boolean; message: string }> {
  const rawBackup = localStorage.getItem(MIGRATION_BACKUP_STORAGE_KEY);
  if (!rawBackup) {
    throw new Error('Không tìm thấy bản sao lưu Migration để khôi phục (Rollback).');
  }

  const backup = JSON.parse(rawBackup) as MigrationBackupData;

  setLocalMasterDataStore(backup.masterDataStore);
  setExpertsStore(backup.expertsStore);

  // Cập nhật trạng thái báo cáo
  const rawReport = localStorage.getItem(MIGRATION_REPORT_STORAGE_KEY);
  if (rawReport) {
    const report = JSON.parse(rawReport) as MigrationReport;
    report.status = 'rolled_back';
    localStorage.setItem(MIGRATION_REPORT_STORAGE_KEY, JSON.stringify(report));
  }

  // Ghi Audit Log
  recordAuditLog({
    entityType: 'system',
    entityId: `rollback-${Date.now()}`,
    entityName: 'Rollback Master Data Migration',
    action: 'delete',
    details: {
      description: `Đã hoàn tất khôi phục (Rollback) toàn bộ dữ liệu Master Data và Danh sách Chuyên gia về thời điểm sao lưu: ${new Date(backup.timestamp).toLocaleString('vi-VN')}.`,
      metadata: { backupTimestamp: backup.timestamp },
    },
  });

  return {
    success: true,
    message: `Đã hoàn tất Rollback về phiên bản sao lưu lúc ${new Date(backup.timestamp).toLocaleString('vi-VN')}.`,
  };
}

/**
 * Lấy báo cáo Migration gần nhất
 */
export function getStoredMigrationReport(): MigrationReport | null {
  try {
    const raw = localStorage.getItem(MIGRATION_REPORT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as MigrationReport;
  } catch {
    return null;
  }
}

/**
 * Tự động đảm bảo Master Data được khởi tạo nếu chưa có dữ liệu nào trong kho
 */
export function ensureMasterDataInitialized(): void {
  const items = getLocalMasterDataStore();
  if (items.length === 0) {
    console.log('[Migration] Khởi tạo dữ liệu Master Data lần đầu...');
    runMasterDataMigration().catch((err) => {
      console.error('[Migration] Lỗi khởi tạo Master Data:', err);
    });
  } else {
    // Đảm bảo module Loại hợp đồng có "Full time" và "Part time"
    try {
      runAddFullTimePartTimeContractMigration();
    } catch (err) {
      console.error('[Migration] Lỗi bổ sung Full time/Part time:', err);
    }
  }
}

export interface PersonnelContractConflictItem {
  expertId: string;
  expertName: string;
  personnelType: string;
  contractType: string;
}

export interface PersonnelContractMergeReport {
  timestamp: string;
  status: 'completed' | 'rolled_back';
  totalExpertsScanned: number;
  conflicts: PersonnelContractConflictItem[];
  migratedContractTypesCount: number;
}

/**
 * Migration gộp Loại hình nhân sự vào Loại hợp đồng:
 * - Chuyển toàn bộ dữ liệu của Loại hình nhân sự sang module Loại hợp đồng.
 * - Loại trùng theo quy tắc chuẩn hóa.
 * - Phát hiện và xuất báo cáo xung đột nếu chuyên gia có cả 2 giá trị khác nhau.
 * - Có thể chạy lại an toàn (Idempotent) và hỗ trợ Rollback.
 */
export function runPersonnelContractMergeMigration(): PersonnelContractMergeReport {
  const currentExperts = getExpertsSnapshot();
  const currentMasterData = getLocalMasterDataStore();

  // Backup cho khả năng Rollback
  localStorage.setItem(
    '__personnel_contract_merge_backup__',
    JSON.stringify({
      timestamp: new Date().toISOString(),
      masterDataStore: currentMasterData,
      expertsStore: currentExperts,
    }),
  );

  const conflicts: PersonnelContractConflictItem[] = [];
  let migratedContractTypesCount = 0;

  const contractItems = currentMasterData.filter((i) => i.type === 'contract_type');
  const personnelItems = currentMasterData.filter((i) => i.type === 'personnel_type');

  for (const pItem of personnelItems) {
    const isDup = contractItems.some((c) => isDuplicateName(c.name, pItem.name));
    if (!isDup) {
      contractItems.push({
        ...pItem,
        id: `md-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'contract_type',
        code: `HD-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
        updatedAt: new Date().toISOString(),
      });
      migratedContractTypesCount++;
    }
  }

  const updatedMasterData = currentMasterData
    .filter((i) => i.type !== 'personnel_type')
    .concat(contractItems.filter((c) => !currentMasterData.some((m) => m.id === c.id)));

  const updatedExperts = currentExperts.map((exp) => {
    const updated = { ...exp };
    if (updated.type && updated.contract && !isDuplicateName(updated.type, updated.contract)) {
      conflicts.push({
        expertId: updated.id,
        expertName: updated.expertName,
        personnelType: updated.type,
        contractType: updated.contract,
      });
      updated.legacyPersonnelType = updated.type;
    } else if (updated.type && !updated.contract) {
      updated.contract = updated.type;
      const matched = contractItems.find((c) => isDuplicateName(c.name, updated.type!));
      if (matched) {
        updated.contractTypeId = matched.id;
      }
    }
    delete (updated as any).personnelTypeId;
    return updated;
  });

  setLocalMasterDataStore(updatedMasterData);
  setExpertsStore(updatedExperts);

  const report: PersonnelContractMergeReport = {
    timestamp: new Date().toISOString(),
    status: 'completed',
    totalExpertsScanned: currentExperts.length,
    conflicts,
    migratedContractTypesCount,
  };

  localStorage.setItem('__personnel_contract_merge_report__', JSON.stringify(report));

  recordAuditLog({
    entityType: 'system',
    entityId: `merge-personnel-${Date.now()}`,
    entityName: 'Gộp Loại hình nhân sự vào Loại hợp đồng',
    action: 'merge',
    details: {
      description: `Gộp toàn bộ Loại hình nhân sự vào Loại hợp đồng. Phát hiện ${conflicts.length} trường hợp chuyên gia có 2 giá trị khác nhau.`,
      metadata: { conflictCount: conflicts.length, migratedContractTypesCount },
    },
  });

  return report;
}

/**
 * Rollback hoàn tác gộp Loại hình nhân sự vào Loại hợp đồng
 */
export function rollbackPersonnelContractMerge(): { success: boolean; message: string } {
  const raw = localStorage.getItem('__personnel_contract_merge_backup__');
  if (!raw) {
    throw new Error('Không tìm thấy bản sao lưu trước khi gộp để khôi phục.');
  }
  const backup = JSON.parse(raw);
  setLocalMasterDataStore(backup.masterDataStore);
  setExpertsStore(backup.expertsStore);
  return { success: true, message: 'Đã hoàn tác gộp Loại hình nhân sự vào Loại hợp đồng thành công.' };
}

export interface RevokeAdminCodeReport {
  timestamp: string;
  status: 'completed' | 'rolled_back';
  scannedAdminsCount: number;
  affectedAdmins: Array<{
    id: string;
    username: string;
    fullName: string;
    previousModules: string[];
    updatedModules: string[];
  }>;
}

export const REVOKE_CODE_REPORT_STORAGE_KEY = '__revoke_code_permission_report__';
export const REVOKE_CODE_BACKUP_STORAGE_KEY = '__revoke_code_permission_backup__';

/**
 * Migration thu hồi quyền Quản lý code khỏi tất cả các tài khoản Admin
 * - Chỉ Superadmin mới quản lý code
 * - An toàn (Idempotent), có báo cáo và rollback
 */
export function runRevokeAdminCodePermissionMigration(): RevokeAdminCodeReport {
  const users = getLocalUsersStore();

  // Backup trước khi thực thi (giữ nguyên backup gốc nếu đã có)
  if (!localStorage.getItem(REVOKE_CODE_BACKUP_STORAGE_KEY)) {
    localStorage.setItem(REVOKE_CODE_BACKUP_STORAGE_KEY, JSON.stringify(users));
  }

  const affectedAdmins: RevokeAdminCodeReport['affectedAdmins'] = [];
  let scannedAdminsCount = 0;

  const updatedUsers = users.map((u) => {
    if (u.role === 'admin') {
      scannedAdminsCount++;
      const currentModules = (u.adminModules || []) as string[];
      if (currentModules.includes('codes')) {
        const filteredModules = currentModules.filter((m) => m !== 'codes');
        affectedAdmins.push({
          id: u.id,
          username: u.username,
          fullName: u.fullName,
          previousModules: [...currentModules],
          updatedModules: [...filteredModules],
        });
        return {
          ...u,
          adminModules: filteredModules as any,
        };
      }
    }
    return u;
  });

  setLocalUsersStore(updatedUsers);

  const report: RevokeAdminCodeReport = {
    timestamp: new Date().toISOString(),
    status: 'completed',
    scannedAdminsCount,
    affectedAdmins,
  };

  localStorage.setItem(REVOKE_CODE_REPORT_STORAGE_KEY, JSON.stringify(report));

  recordAuditLog({
    entityType: 'system',
    entityId: `revoke-admin-code-${Date.now()}`,
    entityName: 'Thu hồi quyền Quản lý code của Admin',
    action: 'delete',
    details: {
      description: `Thu hồi quyền module Quản lý code từ ${affectedAdmins.length} tài khoản Quản trị viên (Admin). Chuyển toàn quyền quản lý sang Superadmin.`,
      metadata: { affectedCount: affectedAdmins.length, scannedAdminsCount },
    },
  });

  return report;
}

/**
 * Rollback hoàn tác thu hồi quyền Quản lý code của Admin
 */
export function rollbackRevokeAdminCodePermission(): { success: boolean; message: string } {
  const raw = localStorage.getItem(REVOKE_CODE_BACKUP_STORAGE_KEY);
  if (!raw) {
    throw new Error('Không tìm thấy bản sao lưu trước khi thu hồi quyền Quản lý code để khôi phục.');
  }
  const backupUsers = JSON.parse(raw);
  setLocalUsersStore(backupUsers);
  return { success: true, message: 'Đã hoàn tác thu hồi quyền Quản lý code của Admin thành công.' };
}

export interface FullTimePartTimeContractConflictItem {
  expertId: string;
  expertName: string;
  legacyPersonnelType: string;
  currentContract: string;
  suggestedContract: string;
}

export interface AddFullTimePartTimeReport {
  timestamp: string;
  status: 'completed' | 'rolled_back';
  addedItems: Array<{ id: string; code: string; name: string }>;
  conflicts: FullTimePartTimeContractConflictItem[];
  linkedExpertsCount: number;
}

export const FULLTIME_PARTTIME_BACKUP_STORAGE_KEY = '__fulltime_parttime_contract_backup__';
export const FULLTIME_PARTTIME_REPORT_STORAGE_KEY = '__fulltime_parttime_contract_report__';

/**
 * Migration bổ sung "Full time" và "Part time" vào module Loại hợp đồng:
 * - Chặn trùng lặp theo tên chuẩn hóa.
 * - Giữ nguyên các giá trị Loại hợp đồng đang có.
 * - Sinh ID ngẫu nhiên và mã chuẩn HD-xx.
 * - Liên kết lại dữ liệu chuyên gia:
 *    + Nếu chuyên gia chưa có Loại hợp đồng -> gán sang "Full time" hoặc "Part time".
 *    + Nếu chuyên gia đã có Loại hợp đồng khác -> KHÔNG ghi đè, xuất danh sách xung đột.
 * - An toàn (Idempotent) và có chức năng Rollback.
 */
export function runAddFullTimePartTimeContractMigration(): AddFullTimePartTimeReport {
  const currentMasterData = getLocalMasterDataStore();
  const currentExperts = getExpertsSnapshot();

  // Backup trước khi thực thi
  if (!localStorage.getItem(FULLTIME_PARTTIME_BACKUP_STORAGE_KEY)) {
    localStorage.setItem(
      FULLTIME_PARTTIME_BACKUP_STORAGE_KEY,
      JSON.stringify({
        timestamp: new Date().toISOString(),
        masterDataStore: currentMasterData,
        expertsStore: currentExperts,
      }),
    );
  }

  const addedItems: Array<{ id: string; code: string; name: string }> = [];
  const allMasterData = [...currentMasterData];

  // 1. Kiểm tra và bổ sung "Full time"
  let ftItem = allMasterData.find(
    (i) => i.type === 'contract_type' && isDuplicateName(i.name, 'Full time'),
  );
  if (!ftItem) {
    const now = new Date().toISOString();
    const id = `md-con-ft-${Date.now()}`;
    const code = getNextCode(allMasterData, 'contract_type');
    ftItem = {
      id,
      type: 'contract_type',
      code,
      name: 'Full time',
      normalizedName: normalizeVietnameseText('Full time'),
      description: 'Chuyên gia làm việc toàn thời gian theo hợp đồng',
      durationValue: 1,
      durationUnit: 'year',
      createdBy: 'Hệ thống (Migration)',
      updatedBy: 'Hệ thống (Migration)',
      createdAt: now,
      updatedAt: now,
    };
    allMasterData.push(ftItem);
    addedItems.push({ id: ftItem.id, code: ftItem.code, name: ftItem.name });
  } else if (!ftItem.durationValue) {
    ftItem.durationValue = 1;
    ftItem.durationUnit = 'year';
  }

  // 2. Kiểm tra và bổ sung "Part time"
  let ptItem = allMasterData.find(
    (i) => i.type === 'contract_type' && isDuplicateName(i.name, 'Part time'),
  );
  if (!ptItem) {
    const now = new Date().toISOString();
    const id = `md-con-pt-${Date.now() + 1}`;
    const code = getNextCode(allMasterData, 'contract_type');
    ptItem = {
      id,
      type: 'contract_type',
      code,
      name: 'Part time',
      normalizedName: normalizeVietnameseText('Part time'),
      description: 'Chuyên gia làm việc bán thời gian theo hợp đồng',
      durationValue: 6,
      durationUnit: 'month',
      createdBy: 'Hệ thống (Migration)',
      updatedBy: 'Hệ thống (Migration)',
      createdAt: now,
      updatedAt: now,
    };
    allMasterData.push(ptItem);
    addedItems.push({ id: ptItem.id, code: ptItem.code, name: ptItem.name });
  } else if (!ptItem.durationValue) {
    ptItem.durationValue = 6;
    ptItem.durationUnit = 'month';
  }

  // 3. Liên kết lại dữ liệu chuyên gia & xuất báo cáo xung đột
  const conflicts: FullTimePartTimeContractConflictItem[] = [];
  let linkedExpertsCount = 0;

  const updatedExperts = currentExperts.map((exp) => {
    const updated = { ...exp };
    const rawLegacyType = updated.legacyPersonnelType || updated.type || '';
    const normLegacy = normalizeVietnameseText(rawLegacyType);

    let targetContractItem: MasterDataItem | null = null;
    if (
      normLegacy.includes('toan thoi gian') ||
      normLegacy === 'full time' ||
      normLegacy === 'fulltime'
    ) {
      targetContractItem = ftItem!;
    } else if (
      normLegacy.includes('ban thoi gian') ||
      normLegacy === 'part time' ||
      normLegacy === 'parttime'
    ) {
      targetContractItem = ptItem!;
    }

    if (targetContractItem) {
      if (!updated.contract || updated.contract.trim() === '') {
        updated.contract = targetContractItem.name;
        updated.contractTypeId = targetContractItem.id;
        linkedExpertsCount++;
      } else if (isDuplicateName(updated.contract, targetContractItem.name)) {
        updated.contract = targetContractItem.name;
        updated.contractTypeId = targetContractItem.id;
      } else {
        // Có Loại hợp đồng khác với Loại hình nhân sự cũ -> KHÔNG tự ý ghi đè, ghi nhận xung đột
        conflicts.push({
          expertId: updated.id,
          expertName: updated.expertName,
          legacyPersonnelType: rawLegacyType,
          currentContract: updated.contract,
          suggestedContract: targetContractItem.name,
        });
      }
    }

    delete (updated as any).personnelTypeId;
    return updated;
  });

  setLocalMasterDataStore(allMasterData);
  setExpertsStore(updatedExperts);

  const report: AddFullTimePartTimeReport = {
    timestamp: new Date().toISOString(),
    status: 'completed',
    addedItems,
    conflicts,
    linkedExpertsCount,
  };

  localStorage.setItem(FULLTIME_PARTTIME_REPORT_STORAGE_KEY, JSON.stringify(report));

  recordAuditLog({
    entityType: 'system',
    entityId: `add-ft-pt-contract-${Date.now()}`,
    entityName: 'Bổ sung Full time và Part time vào Loại hợp đồng',
    action: 'update',
    details: {
      description: `Đảm bảo Loại hợp đồng có "Full time" và "Part time". Đã bổ sung ${addedItems.length} danh mục mới, liên kết ${linkedExpertsCount} chuyên gia, ghi nhận ${conflicts.length} trường hợp xung đột cần xử lý.`,
      metadata: { addedCount: addedItems.length, conflictCount: conflicts.length, linkedExpertsCount },
    },
  });

  return report;
}

export function rollbackAddFullTimePartTimeContractMigration(): { success: boolean; message: string } {
  const raw = localStorage.getItem(FULLTIME_PARTTIME_BACKUP_STORAGE_KEY);
  if (!raw) {
    throw new Error('Không tìm thấy bản sao lưu trước khi bổ sung Full time / Part time để khôi phục.');
  }
  const backup = JSON.parse(raw);
  setLocalMasterDataStore(backup.masterDataStore);
  setExpertsStore(backup.expertsStore);
  return { success: true, message: 'Đã hoàn tác bổ sung Full time và Part time thành công.' };
}


