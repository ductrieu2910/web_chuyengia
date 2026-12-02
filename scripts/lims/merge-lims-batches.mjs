/**
 * Gộp các batch dữ liệu thô lấy từ LIMS VinaCert (QA → Chuẩn mực chứng nhận)
 * thành 1 file JSON + 1 file CSV để kiểm tra.
 *
 * - Đầu vào : data/lims/raw_batches/step_*.json (kết quả trích xuất chỉ-đọc từ LIMS)
 *             + step_16.json là danh sách 71 dòng ở trang list (dùng để đối chiếu).
 * - Đầu ra  : data/lims/lims_chuan_muc_chung_nhan.json
 *             data/lims/lims_chuan_muc_chung_nhan.csv (UTF-8 BOM)
 *             data/lims/lims_chuan_muc_chung_nhan_nhom_phu.csv (UTF-8 BOM)
 *
 * Không chứa và không cần thông tin đăng nhập LIMS.
 * Chạy: node scripts/lims/merge-lims-batches.mjs
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const rawDir = join(root, 'data', 'lims', 'raw_batches');
const outDir = join(root, 'data', 'lims');

const LIST_FILE = 'step_16.json';
const LIMS_TOTAL_DISPLAYED = 71; // LIMS hiển thị "1 - 71 | 71" (page size 200)

const readJson = (file) => JSON.parse(readFileSync(join(rawDir, file), 'utf8'));

// 1. Danh sách ở trang list (đối chiếu)
const listRecords = readJson(LIST_FILE).value.listRecords;

// 2. Các batch chi tiết
const batchFiles = readdirSync(rawDir)
  .filter((f) => /^step_\d+\.json$/.test(f) && f !== LIST_FILE)
  .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));

const byId = new Map();
for (const f of batchFiles) {
  const json = readJson(f);
  const records = json?.value?.records;
  if (!Array.isArray(records)) continue;
  for (const r of records) {
    if (byId.has(r.id)) {
      console.warn(`⚠ Trùng id ${r.id} ở ${f} – giữ bản đầu tiên`);
      continue;
    }
    byId.set(r.id, r);
  }
}

const clean = (v) => (typeof v === 'string' ? v.replace(/\u00a0/g, ' ').trim() : v);

// 3. Chuẩn hóa: giữ nguyên nhãn cột LIMS làm key, thêm mảng "Nhóm phụ (chi tiết)"
const records = listRecords.map((row, idx) => {
  const d = byId.get(row.id);
  if (!d) throw new Error(`Thiếu chi tiết cho bản ghi list #${idx + 1} (${row.id})`);
  if (clean(d['Tên']) !== clean(row.ten) || clean(d['Mã']) !== clean(row.ma)) {
    throw new Error(`Lệch dữ liệu list/chi tiết ở bản ghi ${row.id}`);
  }
  const nhomPhu = (d.nhomPhuRows || []).map((cells) => ({
    'Mã': clean(cells[4]),
    'Tên': clean(cells[5]),
    'Trình tự': clean(cells[6]),
  }));
  return {
    STT: idx + 1,
    'LIMS ID': row.id,
    'Mã': clean(d['Mã']),
    'Tên': clean(d['Tên']),
    'Trình tự': clean(d['Trình tự']),
    'Ngày cảnh báo': clean(d['Ngày cảnh báo']),
    'Chu kỳ': clean(d['Chu kỳ']),
    'Loại': clean(d['Loại']),
    'Yêu cầu': clean(d['Yêu cầu']),
    'Tên sản phẩm': clean(d['Tên sản phẩm']),
    Type: Array.isArray(d.Type) ? d.Type : [],
    'Nhóm phụ': nhomPhu,
  };
});

if (byId.size !== listRecords.length) {
  console.warn(`⚠ Số bản ghi chi tiết (${byId.size}) khác số dòng list (${listRecords.length})`);
}

const output = {
  source: 'https://lims.vinacert.vn/ → QA → Chuẩn mực chứng nhận',
  extractedAt: '2026-12-01',
  mode: 'read-only',
  limsTotalDisplayed: LIMS_TOTAL_DISPLAYED,
  extractedCount: records.length,
  fields: [
    { key: 'LIMS ID', type: 'uuid', note: 'ID nội bộ LIMS (lấy từ checkbox/edit link)', example: records[0]['LIMS ID'] },
    { key: 'Mã', type: 'string', note: 'Cột "Mã" ở list – KHÔNG duy nhất trên LIMS', example: '2.1' },
    { key: 'Tên', type: 'string', note: 'Cột "Tên" ở list', example: 'ISO 14001:2015' },
    { key: 'Trình tự', type: 'decimal (dấu phẩy)', note: 'Cột "Trình tự" ở list', example: '2,100000' },
    { key: 'Ngày cảnh báo', type: 'integer', note: 'Trang chi tiết', example: '0' },
    { key: 'Chu kỳ', type: 'integer', note: 'Trang chi tiết', example: '12' },
    { key: 'Loại', type: 'enum DAY | MONTH | YEAR', note: 'Trang chi tiết – đơn vị của Chu kỳ', example: 'DAY' },
    { key: 'Yêu cầu', type: 'string', note: 'Trang chi tiết', example: 'HT' },
    { key: 'Tên sản phẩm', type: 'string', note: 'Trang chi tiết', example: 'Sản phẩm hợp chuẩn' },
    { key: 'Type', type: 'string[] ⊂ {A, LA, TE, O, ANLM, LNLM, TNLM, NLM}', note: 'Trang chi tiết – checkbox', example: ['A', 'LA', 'TE', 'O'] },
    { key: 'Nhóm phụ', type: 'array<{Mã, Tên, Trình tự}>', note: 'Tab "Nhóm phụ" trên trang chi tiết', example: [] },
  ],
  notExtracted: [
    'Tab "Mã" (danh sách điều khoản của từng chuẩn mực, vd 181 dòng với ISO 14001:2015) – bảng con riêng, chưa lấy',
    'Tab "Codes" (danh sách mã ngành gắn với chuẩn mực, vd 525 dòng với ISO 14001:2015) – bảng con riêng, chưa lấy',
  ],
  records,
};

writeFileSync(join(outDir, 'lims_chuan_muc_chung_nhan.json'), JSON.stringify(output, null, 2) + '\n', 'utf8');

// 4. CSV
const csvCell = (v) => {
  const s = Array.isArray(v) ? v.join('|') : String(v ?? '');
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const headers = ['STT', 'LIMS ID', 'Mã', 'Tên', 'Trình tự', 'Ngày cảnh báo', 'Chu kỳ', 'Loại', 'Yêu cầu', 'Tên sản phẩm', 'Type', 'Số nhóm phụ'];
const lines = [headers.join(',')];
for (const r of records) {
  lines.push(headers.map((h) => csvCell(h === 'Số nhóm phụ' ? r['Nhóm phụ'].length : r[h])).join(','));
}
writeFileSync(join(outDir, 'lims_chuan_muc_chung_nhan.csv'), '\uFEFF' + lines.join('\r\n') + '\r\n', 'utf8');

const subHeaders = ['LIMS ID chuẩn mực', 'Tên chuẩn mực', 'Mã nhóm phụ', 'Tên nhóm phụ', 'Trình tự'];
const subLines = [subHeaders.join(',')];
for (const r of records) {
  for (const s of r['Nhóm phụ']) {
    subLines.push([r['LIMS ID'], r['Tên'], s['Mã'], s['Tên'], s['Trình tự']].map(csvCell).join(','));
  }
}
writeFileSync(join(outDir, 'lims_chuan_muc_chung_nhan_nhom_phu.csv'), '\uFEFF' + subLines.join('\r\n') + '\r\n', 'utf8');

// 5. Báo cáo
const subTotal = records.reduce((n, r) => n + r['Nhóm phụ'].length, 0);
const dupCodes = Object.entries(
  records.reduce((m, r) => ((m[r['Mã']] = (m[r['Mã']] || 0) + 1), m), {}),
).filter(([, c]) => c > 1);
console.log(`LIMS hiển thị : ${LIMS_TOTAL_DISPLAYED}`);
console.log(`Dòng ở list   : ${listRecords.length}`);
console.log(`Đã trích xuất : ${records.length} (chi tiết: ${byId.size})`);
console.log(`Nhóm phụ      : ${subTotal} dòng ở ${records.filter((r) => r['Nhóm phụ'].length).length} chuẩn mực`);
console.log(`Mã LIMS trùng : ${dupCodes.map(([k, c]) => `${k}×${c}`).join(', ') || 'không'}`);
console.log(records.length === LIMS_TOTAL_DISPLAYED ? '✔ KHỚP tổng số LIMS' : '✘ KHÔNG KHỚP tổng số LIMS');
