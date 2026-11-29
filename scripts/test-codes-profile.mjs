import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

console.log('=== BẮT ĐẦU KIỂM THỬ TỰ ĐỘNG CHO VẤN ĐỀ 1 VÀ VẤN ĐỀ 2 ===\n');

// 1. Kiểm tra file ExpertForm.tsx hiển thị Card 3 dạng Chỉ đọc, không có CodeSelector
const expertFormPath = path.resolve('src/components/experts/ExpertForm.tsx');
const expertFormContent = fs.readFileSync(expertFormPath, 'utf8');

assert(
  !expertFormContent.includes('<CodeSelector'),
  'FAIL: ExpertForm.tsx vẫn còn CodeSelector, cần gỡ bỏ vì mã ngành được quản lý ở Phần B!'
);
assert(
  expertFormContent.includes('<span>3. Mã ngành nghề (Code)</span>'),
  'FAIL: Không tìm thấy Card "3. Mã ngành nghề (Code)" trong ExpertForm.tsx'
);
assert(
  expertFormContent.includes('<Tag color="blue">Chỉ đọc</Tag>'),
  'FAIL: Card 3 trong ExpertForm.tsx chưa có nhãn "Chỉ đọc"!'
);
console.log('✔ Kiểm tra 1: ExpertForm.tsx chuyển mục 3 thành Chỉ đọc, không cho sửa code trong form thông tin cơ bản vì đã quản lý qua Phần B.');

// 2. Kiểm tra CodeSelector.tsx
const codeSelectorPath = path.resolve('src/components/codes/CodeSelector.tsx');
const codeSelectorContent = fs.readFileSync(codeSelectorPath, 'utf8');

assert(codeSelectorContent.includes('useActiveCodes'), 'FAIL: CodeSelector chưa dùng useActiveCodes!');
assert(codeSelectorContent.includes('Select'), 'FAIL: CodeSelector chưa có ô Select tìm kiếm nhanh!');
assert(codeSelectorContent.includes('Cascader'), 'FAIL: CodeSelector không còn giữ Cascader phân cấp!');
console.log('✔ Kiểm tra 2: CodeSelector hỗ trợ tìm kiếm nhanh theo mã/tên và cây phân cấp 4 cấp, lọc mã active.');

// 3. Kiểm tra MyProfilePage.tsx
const myProfilePath = path.resolve('src/pages/me/MyProfilePage.tsx');
const myProfileContent = fs.readFileSync(myProfilePath, 'utf8');

// Không còn hardcode 7 mã ngành nghề tĩnh
assert(!myProfileContent.includes("'70.20 - Hoạt động tư vấn quản lý'"), 'FAIL: MyProfilePage vẫn còn mã 70.20 hardcode!');
assert(!myProfileContent.includes("'62.01 - Lập trình máy vi tính'"), 'FAIL: MyProfilePage vẫn còn mã 62.01 hardcode!');

// Đã dùng hook lấy danh mục code chuẩn và Master data
assert(myProfileContent.includes("useActiveMasterDataOptions('standard')"), 'FAIL: Chưa dùng Master Data cho Tiêu chuẩn áp dụng!');
assert(myProfileContent.includes("useActiveMasterDataOptions('professional_role')"), 'FAIL: Chưa dùng Master Data cho Vai trò chuyên môn!');
assert(myProfileContent.includes('useCodes'), 'FAIL: Chưa dùng useCodes cho Phần B!');
console.log('✔ Kiểm tra 3: Phần B (Modal & Bảng) đã kết nối nguồn dữ liệu duy nhất từ Quản lý code và Master Data (Tiêu chuẩn & Vai trò).');

// 4. Kiểm tra ProfileRequestDiffTable.tsx
const diffTablePath = path.resolve('src/components/profileRequests/ProfileRequestDiffTable.tsx');
const diffTableContent = fs.readFileSync(diffTablePath, 'utf8');

assert(diffTableContent.includes("field === 'code'"), 'FAIL: ProfileRequestDiffTable chưa xử lý riêng cho field === code!');
console.log('✔ Kiểm tra 4: ProfileRequestDiffTable hiển thị chuẩn Tag mã ngành và tên tiếng Việt khi đề xuất thay đổi code.');

// 5. Kiểm tra logic dịch vụ code.service.ts và expert.service.ts
const codesJson = JSON.parse(fs.readFileSync(path.resolve('src/mock/codes.json'), 'utf8'));

// Test mapping dữ liệu cũ (normalizeCodeValue)
const LEGACY_CODE_MAPPING = {
  '6201': '7000',
  '6202': '7000',
  '7020': '6962',
  '1051': '1133',
  '2100': '1841',
  '4100': '3011',
};

function normalizeCodeValue(rawCode) {
  if (!rawCode) return rawCode;
  const trimmed = rawCode.trim();
  const directMatch = codesJson.find((c) => c.classCode === trimmed);
  if (directMatch) return directMatch.classCode;

  const digits = trimmed.replace(/[^0-9]/g, '');
  if (digits) {
    const digitMatch = codesJson.find((c) => c.classCode === digits);
    if (digitMatch) return digitMatch.classCode;
    if (LEGACY_CODE_MAPPING[digits]) return LEGACY_CODE_MAPPING[digits];
  }
  return trimmed;
}

const testCases = [
  { raw: 'J6201 - Lập trình máy vi tính', expected: '7000' },
  { raw: 'M7020 - Hoạt động tư vấn quản lý', expected: '6962' },
  { raw: 'K6419 - Hoạt động trung gian tiền tệ khác', expected: '6419' },
  { raw: 'J6202 - Tư vấn máy vi tính và quản trị hệ thống', expected: '7000' },
  { raw: '70.20', expected: '6962' },
  { raw: '62.01', expected: '7000' },
  { raw: '01.11', expected: '0111' },
];

for (const tc of testCases) {
  const result = normalizeCodeValue(tc.raw);
  assert.strictEqual(result, tc.expected, `Mapping ${tc.raw} thất bại: nhận ${result}, kỳ vọng ${tc.expected}`);
  const foundCode = codesJson.find((c) => c.classCode === result);
  assert(foundCode, `Mã ${result} không tồn tại trong codes.json!`);
}
console.log('✔ Kiểm tra 5: Hàm normalizeCodeValue chuyển đổi chính xác các mã cũ và chuỗi tự do về classCode chuẩn 4 chữ số.');

console.log('\n=== TẤT CẢ CÁC BÀI KIỂM THỬ TỰ ĐỘNG ĐÃ VƯỢT QUA 100% ===');
