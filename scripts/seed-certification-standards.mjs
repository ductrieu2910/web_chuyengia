/**
 * Script import (seed) toàn bộ dữ liệu "Chuẩn mực chứng nhận" từ file LIMS gốc
 * (data/lims/lims_chuan_muc_chung_nhan.json) vào:
 *   1. src/mock/certificationStandards.json        (70 chuẩn mực chính cho Master Data list)
 *   2. src/mock/certificationStandardDetails.json  (Chi tiết 3 tab: Nhóm phụ, Mã, Codes theo từng chuẩn mực)
 *   3. data/migrations/002_seed_certification_standards.sql (SQL seed chống trùng cho PostgreSQL)
 *
 * Chống trùng (Idempotent):
 *   - Chạy lại nhiều lần KHÔNG sinh bản ghi lặp (khớp theo limsId hoặc normalizedName).
 *   - Không chứa hay đọc bất kỳ thông tin đăng nhập LIMS nào.
 *
 * Chạy: node scripts/seed-certification-standards.mjs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = join(root, 'data', 'lims', 'lims_chuan_muc_chung_nhan.json');
const targetJsonPath = join(root, 'src', 'mock', 'certificationStandards.json');
const targetDetailsJsonPath = join(root, 'src', 'mock', 'certificationStandardDetails.json');
const targetSqlPath = join(root, 'data', 'migrations', '002_seed_certification_standards.sql');

function normalizeVietnameseText(text) {
  if (!text) return '';
  return String(text)
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/\s+/g, ' ');
}

function sqlEscape(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sqlTextArray(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return `'{}'::text[]`;
  const inner = arr.map((s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',');
  return `'{${inner}}'::text[]`;
}

if (!existsSync(sourcePath)) {
  console.error(`Không tìm thấy file nguồn LIMS: ${sourcePath}`);
  process.exit(1);
}

const limsPayload = JSON.parse(readFileSync(sourcePath, 'utf8'));
const limsRecords = Array.isArray(limsPayload.records) ? limsPayload.records : [];
const limsTotalDisplayed = limsPayload.limsTotalDisplayed ?? limsRecords.length;

// Đọc dữ liệu đã seed trước đó (nếu có) để đảm bảo chạy lại không sinh trùng
let existingItems = [];
if (existsSync(targetJsonPath)) {
  try {
    const parsed = JSON.parse(readFileSync(targetJsonPath, 'utf8'));
    if (Array.isArray(parsed)) {
      existingItems = parsed;
    }
  } catch {
    existingItems = [];
  }
}

const existingByLimsId = new Map();
const existingByNormName = new Map();
let maxSeq = 0;

for (const item of existingItems) {
  if (item.limsId) existingByLimsId.set(item.limsId, item);
  if (item.normalizedName) existingByNormName.set(item.normalizedName, item);
  const m = /^CM-(\d+)$/.exec(item.code || '');
  if (m) maxSeq = Math.max(maxSeq, Number(m[1]));
}

const seenNormNamesInRun = new Set();
const skippedDuplicatesInSource = [];
let insertedCount = 0;
let alreadyExistedCount = 0;

const resultItems = [...existingItems];
const detailsMap = {};

let totalSubGroups = 0;
let totalClauses = 0;
let totalCodes = 0;

for (const rec of limsRecords) {
  const name = String(rec['Tên'] || '').replace(/\u00a0/g, ' ').trim();
  if (!name) continue;

  const normalizedName = normalizeVietnameseText(name);
  const limsId = String(rec['LIMS ID'] || '').trim() || undefined;

  if (seenNormNamesInRun.has(normalizedName)) {
    skippedDuplicatesInSource.push({
      stt: rec.STT,
      limsId,
      limsCode: rec['Mã'],
      name,
    });
    continue;
  }
  seenNormNamesInRun.add(normalizedName);

  const cycleUnitRaw = String(rec['Loại'] || 'DAY').toUpperCase();
  const cycleUnit = cycleUnitRaw === 'MONTH' || cycleUnitRaw === 'YEAR' ? cycleUnitRaw : 'DAY';
  const cycle = Math.max(0, Number.parseInt(String(rec['Chu kỳ'] ?? '0'), 10) || 0);
  const warningDays = Math.max(0, Number.parseInt(String(rec['Ngày cảnh báo'] ?? '0'), 10) || 0);
  const requirement = String(rec['Yêu cầu'] || '').trim();
  const productName = String(rec['Tên sản phẩm'] || '').trim();
  const applicableTypes = Array.isArray(rec.Type)
    ? rec.Type.map((t) => String(t).trim()).filter(Boolean)
    : [];

  const subGroups = Array.isArray(rec['Nhóm phụ'])
    ? rec['Nhóm phụ'].map((s, idx) => ({
        id: `sg-${idx + 1}`,
        code: String(s['Mã'] || '').trim(),
        name: String(s['Tên'] || '').trim(),
      }))
    : [];

  const clauses = Array.isArray(rec['Mã (chi tiết)'])
    ? rec['Mã (chi tiết)'].map((m, idx) => ({
        id: `cl-${idx + 1}`,
        code: String(m['Mã'] || '').trim(),
        name: String(m['Tên'] || '').trim(),
        description: String(m['Mô tả'] || '').trim(),
      }))
    : [];

  // Chống trùng mã code trong cùng 1 chuẩn mực (giữ thứ tự xuất hiện đầu tiên)
  const seenCodeSet = new Set();
  const codes = [];
  for (const c of Array.isArray(rec['Codes']) ? rec['Codes'] : []) {
    const code = String(c.code || '').trim();
    const cname = String(c.name || '').trim();
    if (!code && !cname) continue;
    const dedupKey = code || cname;
    if (seenCodeSet.has(dedupKey)) continue;
    seenCodeSet.add(dedupKey);
    codes.push({ code, name: cname });
  }

  totalSubGroups += subGroups.length;
  totalClauses += clauses.length;
  totalCodes += codes.length;

  const matched = (limsId && existingByLimsId.get(limsId)) || existingByNormName.get(normalizedName);
  let targetId;

  if (matched) {
    matched.name = name;
    matched.normalizedName = normalizedName;
    matched.productName = productName;
    matched.requirement = requirement;
    matched.cycle = cycle;
    matched.cycleUnit = cycleUnit;
    matched.warningDays = warningDays;
    matched.applicableTypes = applicableTypes;
    matched.subGroupCount = subGroups.length;
    matched.clauseCount = clauses.length;
    matched.codeCount = codes.length;
    delete matched.subGroups;
    if (limsId) matched.limsId = limsId;
    targetId = matched.id;
    alreadyExistedCount++;
  } else {
    maxSeq += 1;
    const seqStr = String(maxSeq).padStart(3, '0');
    targetId = `md-cm-${seqStr}`;
    const newItem = {
      id: targetId,
      type: 'certification_standard',
      code: `CM-${seqStr}`,
      name,
      normalizedName,
      description: '',
      productName,
      requirement,
      cycle,
      cycleUnit,
      warningDays,
      applicableTypes,
      subGroupCount: subGroups.length,
      clauseCount: clauses.length,
      codeCount: codes.length,
      limsId,
    };
    resultItems.push(newItem);
    if (limsId) existingByLimsId.set(limsId, newItem);
    existingByNormName.set(normalizedName, newItem);
    insertedCount++;
  }

  detailsMap[targetId] = {
    subGroups,
    clauses,
    codes,
  };
}

// 1. Ghi file JSON seed (bản gọn cho list + bản chi tiết 3 tab)
mkdirSync(dirname(targetJsonPath), { recursive: true });
writeFileSync(targetJsonPath, JSON.stringify(resultItems, null, 2) + '\n', 'utf8');
writeFileSync(targetDetailsJsonPath, JSON.stringify(detailsMap) + '\n', 'utf8');

// 2. Sinh file SQL seed chống trùng (PostgreSQL)
mkdirSync(dirname(targetSqlPath), { recursive: true });
const sqlLines = [
  '-- Seed dữ liệu Master Data: Chuẩn mực chứng nhận + 3 tab chi tiết (Nhóm phụ, Mã, Codes)',
  `-- Nguồn: LIMS VinaCert | Tổng trên LIMS: ${limsTotalDisplayed} | Chuẩn mực duy nhất: ${resultItems.length}`,
  `-- Chi tiết: ${totalSubGroups} Nhóm phụ, ${totalClauses} Mã điều khoản, ${totalCodes} Codes liên kết`,
  '-- Chống trùng: Chạy lại nhiều lần không sinh bản ghi lặp (ON CONFLICT DO NOTHING).',
  '',
  'BEGIN;',
  '',
];

for (const item of resultItems) {
  const det = detailsMap[item.id] || { subGroups: [], clauses: [], codes: [] };
  sqlLines.push(
    `INSERT INTO "certification_standards" ("code", "name", "normalized_name", "description", "product_name", "requirement", "cycle", "cycle_unit", "warning_days", "applicable_types", "sub_groups", "lims_id", "is_enabled", "created_at", "updated_at", "hide")`,
    `VALUES (${sqlEscape(item.code)}, ${sqlEscape(item.name)}, ${sqlEscape(item.normalizedName)}, ${sqlEscape(item.description || '')}, ${sqlEscape(item.productName || '')}, ${sqlEscape(item.requirement || '')}, ${item.cycle}, ${sqlEscape(item.cycleUnit)}, ${item.warningDays}, ${sqlTextArray(item.applicableTypes)}, ${sqlEscape(JSON.stringify(det.subGroups))}::jsonb, ${item.limsId ? `${sqlEscape(item.limsId)}::uuid` : 'NULL'}, true, now(), now(), false)`,
    `ON CONFLICT ("normalized_name") DO NOTHING;`,
  );

  for (const sg of det.subGroups) {
    sqlLines.push(
      `INSERT INTO "certification_standard_sub_groups" ("certification_standard_id", "code", "name", "created_at", "hide")`,
      `SELECT cs."id", ${sqlEscape(sg.code)}, ${sqlEscape(sg.name)}, now(), false FROM "certification_standards" cs WHERE cs."normalized_name" = ${sqlEscape(item.normalizedName)}`,
      `ON CONFLICT ("certification_standard_id", "code", "name") DO NOTHING;`,
    );
  }

  for (let i = 0; i < det.clauses.length; i++) {
    const cl = det.clauses[i];
    sqlLines.push(
      `INSERT INTO "certification_standard_clauses" ("certification_standard_id", "seq_no", "code", "name", "description", "created_at", "hide")`,
      `SELECT cs."id", ${i + 1}, ${sqlEscape(cl.code)}, ${sqlEscape(cl.name)}, ${sqlEscape(cl.description)}, now(), false FROM "certification_standards" cs WHERE cs."normalized_name" = ${sqlEscape(item.normalizedName)}`,
      `ON CONFLICT ("certification_standard_id", "seq_no") DO NOTHING;`,
    );
  }

  for (const c of det.codes) {
    sqlLines.push(
      `INSERT INTO "certification_standard_codes" ("certification_standard_id", "code", "industry_code_id", "name", "created_at")`,
      `SELECT cs."id", ${sqlEscape(c.code)}, (SELECT ic."id" FROM "industry_codes" ic WHERE ic."class_code" = ${sqlEscape(c.code)} LIMIT 1), ${sqlEscape(c.name)}, now() FROM "certification_standards" cs WHERE cs."normalized_name" = ${sqlEscape(item.normalizedName)}`,
      `ON CONFLICT ("certification_standard_id", "code") DO NOTHING;`,
    );
  }

  sqlLines.push('');
}

sqlLines.push('COMMIT;', '');
writeFileSync(targetSqlPath, sqlLines.join('\n'), 'utf8');

console.log('=== KẾT QUẢ NẠP DỮ LIỆU CHUẨN MỰC CHỨNG NHẬN (KÈM CHI TIẾT 3 TAB) ===');
console.log(`- Tổng số bản ghi LIMS hiển thị        : ${limsTotalDisplayed}`);
console.log(`- Bản ghi trùng tên trong nguồn bỏ qua : ${skippedDuplicatesInSource.length}`);
console.log(`- Thêm mới lần chạy này                : ${insertedCount}`);
console.log(`- Đã tồn tại (bỏ qua chống trùng)      : ${alreadyExistedCount}`);
console.log(`- Tổng chuẩn mực trong kho seed        : ${resultItems.length}`);
console.log(`- Tổng dòng tab Nhóm phụ               : ${totalSubGroups}`);
console.log(`- Tổng dòng tab Mã                     : ${totalClauses}`);
console.log(`- Tổng dòng tab Codes (đã chống trùng) : ${totalCodes}`);
