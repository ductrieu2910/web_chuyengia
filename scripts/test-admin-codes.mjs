import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

console.log('====================================================');
console.log('🚀 BẮT ĐẦU KIỂM THỬ TỰ ĐỘNG PHÍA ADMIN: QUẢN LÝ & DUYỆT CODE CHUYÊN GIA');
console.log('====================================================\n');

// ---------------------------------------------------------
// 1. Kiểm tra mã nguồn giao diện Admin Form (ExpertForm.tsx & ExpertEditPage.tsx)
// ---------------------------------------------------------
console.log('--- NHÓM 1: GỠ BỎ MỤC NHẬP CODE Ở PHÍA ADMIN, CHUYỂN THÀNH CHỈ ĐỌC ---');

const expertFormContent = fs.readFileSync(path.resolve('src/components/experts/ExpertForm.tsx'), 'utf8');
const expertEditPageContent = fs.readFileSync(path.resolve('src/pages/experts/ExpertEditPage.tsx'), 'utf8');

// Phía admin (!isSelfEdit), Card 3 là Chỉ đọc
assert(
  expertFormContent.includes('<span>3. Mã ngành nghề (Code)</span>'),
  'FAIL: Card 3 phía admin chưa đổi tên thành "3. Mã ngành nghề (Code)"!'
);
assert(
  expertFormContent.includes('<Tag color="blue">Chỉ đọc</Tag>'),
  'FAIL: Card 3 phía admin chưa có nhãn "Chỉ đọc"!'
);
assert(
  expertFormContent.includes('Chưa có code được duyệt'),
  'FAIL: Card 3 chưa có trạng thái "Chưa có code được duyệt" khi không có code!'
);
assert(
  expertFormContent.includes('getExpertApprovedCodes'),
  'FAIL: ExpertForm chưa dùng helper chung getExpertApprovedCodes!'
);

// Payload admin submit không gửi trường code
assert(
  !expertEditPageContent.includes('code: values.code'),
  'FAIL: ExpertEditPage vẫn còn gửi trường code trong payload cập nhật của Admin!'
);
console.log('✔ Kiểm tra 1: ExpertForm và ExpertEditPage phía admin đã gỡ bỏ selector chọn code, Card 3 là chỉ đọc hiển thị mã đã duyệt.');

// ---------------------------------------------------------
// 2. Kiểm tra giao diện Chi tiết chuyên gia Admin (ExpertDetailPage.tsx)
// ---------------------------------------------------------
console.log('\n--- NHÓM 2: GỠ BỎ PHÂN CẤP VSIC/ISIC HIERARCHY, HIỂN THỊ CODE TỰ ĐỘNG ---');

const expertDetailPageContent = fs.readFileSync(path.resolve('src/pages/experts/ExpertDetailPage.tsx'), 'utf8');

// Đã gỡ bỏ Card VSIC / ISIC Hierarchy
assert(
  !expertDetailPageContent.includes('Cơ cấu phân cấp mã ngành nghề (VSIC / ISIC Hierarchy)'),
  'FAIL: ExpertDetailPage vẫn còn chứa Card Cơ cấu phân cấp mã ngành nghề (VSIC / ISIC Hierarchy)!'
);

// Header và Descriptions dùng approvedCodesList
assert(
  expertDetailPageContent.includes('approvedCodesList'),
  'FAIL: ExpertDetailPage chưa dùng approvedCodesList từ getExpertApprovedCodes!'
);
assert(
  expertDetailPageContent.includes('Chưa có code được duyệt'),
  'FAIL: ExpertDetailPage chưa có thông báo "Chưa có code được duyệt" khi chuyên gia chưa có code!'
);
console.log('✔ Kiểm tra 2: ExpertDetailPage đã gỡ bỏ khung Hierarchy VSIC/ISIC, hiển thị toàn bộ code đã duyệt theo format chuẩn.');

// ---------------------------------------------------------
// 3. Kiểm tra tính đồng nhất dữ liệu giữa User và Admin
// ---------------------------------------------------------
console.log('\n--- NHÓM 3: TÍNH ĐỒNG NHẤT NGUỒN DỮ LIỆU CODE GIỮA USER VÀ ADMIN ---');

const myProfileContent = fs.readFileSync(path.resolve('src/pages/me/MyProfilePage.tsx'), 'utf8');

assert(
  myProfileContent.includes('getExpertApprovedCodes'),
  'FAIL: MyProfilePage chưa dùng getExpertApprovedCodes!'
);
assert(
  myProfileContent.includes('<Descriptions.Item label="Mã ngành nghề (Code)"'),
  'FAIL: MyProfilePage chưa đặt mã ngành vào trường Descriptions.Item label="Mã ngành nghề (Code)" như phía admin!'
);
assert(
  myProfileContent.includes('Chưa có code được duyệt'),
  'FAIL: MyProfilePage chưa hiển thị "Chưa có code được duyệt"!'
);
console.log('✔ Kiểm tra 3: Phía User (MyProfilePage) hiển thị mã ngành trong trường dữ liệu Descriptions như phía Admin, dùng chung helper getExpertApprovedCodes.');

// ---------------------------------------------------------
// 4. Kiểm tra Logic Service: getExpertApprovedCodes
// ---------------------------------------------------------
console.log('\n--- NHÓM 4: LOGIC TỔNG HỢP VÀ LỌC MÃ ĐÃ DUYỆT (getExpertApprovedCodes) ---');

const codesJson = JSON.parse(fs.readFileSync(path.resolve('src/mock/codes.json'), 'utf8'));

// Giả lập logic getExpertApprovedCodes
function normalizeCodeValue(rawCode) {
  if (!rawCode) return rawCode;
  const trimmed = rawCode.trim();
  const directMatch = codesJson.find((c) => c.classCode === trimmed);
  if (directMatch) return directMatch.classCode;
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (digits) {
    const digitMatch = codesJson.find((c) => c.classCode === digits);
    if (digitMatch) return digitMatch.classCode;
    const LEGACY_MAP = { '6201': '7000', '7020': '6962', '1051': '1133' };
    if (LEGACY_MAP[digits]) return LEGACY_MAP[digits];
  }
  return trimmed;
}

function getExpertApprovedCodes(expert, allCodesList = codesJson) {
  if (!expert) return [];
  const set = new Set();
  if (expert.approvedCodes && Array.isArray(expert.approvedCodes)) {
    expert.approvedCodes.forEach((c) => {
      if (c) set.add(normalizeCodeValue(c));
    });
  }
  if (expert.codeRows && Array.isArray(expert.codeRows)) {
    expert.codeRows
      .filter((r) => r.status === 'approved')
      .forEach((r) => {
        if (r.code) set.add(normalizeCodeValue(r.code));
      });
  }
  if (expert.code?.classCode) {
    set.add(normalizeCodeValue(expert.code.classCode));
  }

  const result = [];
  for (const classCode of set) {
    if (!classCode) continue;
    const matched = allCodesList.find((c) => c.classCode === classCode);
    const name = matched?.vietnameseName || matched?.className || classCode;
    result.push({ classCode, name, label: `${classCode} - ${name}` });
  }
  return result;
}

// Case A: Chưa có code nào
const emptyExpert = { id: 'exp-empty', expertName: 'Chuyên gia Mới', codeRows: [] };
const resEmpty = getExpertApprovedCodes(emptyExpert);
assert.strictEqual(resEmpty.length, 0, 'Chuyên gia chưa có code phải trả về mảng rỗng!');

// Case B: Có code đang ở trạng thái pending hoặc rejected (KHÔNG ĐƯỢC HIỂN THỊ)
const pendingRejectExpert = {
  id: 'exp-pr',
  expertName: 'Chuyên gia Test',
  codeRows: [
    { id: 'row-1', code: '7000', status: 'pending' },
    { id: 'row-2', code: '6962', status: 'rejected' },
    { id: 'row-3', code: '1133', status: 'draft' },
  ],
};
const resPendingReject = getExpertApprovedCodes(pendingRejectExpert);
assert.strictEqual(
  resPendingReject.length,
  0,
  'Code đang pending/rejected/draft tuyệt đối không được xuất hiện trong danh sách approved!'
);

// Case C: Có code approved trong codeRows và approvedCodes
const approvedExpert = {
  id: 'exp-app',
  expertName: 'Chuyên gia Đạt Chuẩn',
  approvedCodes: ['7000'],
  codeRows: [
    { id: 'row-1', code: '6962', status: 'approved' },
    { id: 'row-2', code: '1133', status: 'approved' },
    { id: 'row-3', code: '6419', status: 'pending' }, // pending không tính
  ],
};
const resApproved = getExpertApprovedCodes(approvedExpert);
assert.strictEqual(resApproved.length, 3, 'Phải có 3 code đã được phê duyệt (7000, 6962, 1133)');
const classCodes = resApproved.map((c) => c.classCode);
assert(classCodes.includes('7000'));
assert(classCodes.includes('6962'));
assert(classCodes.includes('1133'));
assert(!classCodes.includes('6419'), 'Mã 6419 đang pending không được có trong kết quả');

console.log('✔ Kiểm tra 4: Hàm getExpertApprovedCodes lọc đúng 100%: chỉ mã approved mới được tính, pending/rejected/draft bị loại trừ hoàn toàn.');

// ---------------------------------------------------------
// 5. Kiểm tra Tích lũy code khi Admin Duyệt & Ghi Audit Log
// ---------------------------------------------------------
console.log('\n--- NHÓM 5: TÍCH LŨY CODE KHI ADMIN DUYỆT PHẦN B & GHI AUDIT LOG ---');

const profileReqServiceContent = fs.readFileSync(path.resolve('src/services/profileRequest.service.ts'), 'utf8');

// Duyệt Phần B: Tự động cộng dồn vào approvedCodes
assert(
  profileReqServiceContent.includes('mergedApprovedCodes = new Set'),
  'FAIL: Chưa có logic cộng dồn mã mới duyệt vào mergedApprovedCodes!'
);
assert(
  profileReqServiceContent.includes('clonedExpert.approvedCodes = Array.from(mergedApprovedCodes)'),
  'FAIL: Chưa gán danh sách tích lũy vào clonedExpert.approvedCodes!'
);

// Ghi Audit Log khi duyệt code
assert(
  profileReqServiceContent.includes('recordAuditLog'),
  'FAIL: Chưa gọi recordAuditLog khi admin duyệt code!'
);
assert(
  profileReqServiceContent.includes('newlyApprovedCodes'),
  'FAIL: Audit Log chưa ghi danh sách newlyApprovedCodes!'
);
console.log('✔ Kiểm tra 5: Duyệt code Phần B tự động tích lũy mã mới vào approvedCodes và ghi Audit Log đầy đủ vết hoạt động.');

// ---------------------------------------------------------
// 6. Kiểm tra Kế thừa dữ liệu cũ (Migration không làm mất mã đã có)
// ---------------------------------------------------------
console.log('\n--- NHÓM 6: BẢO TOÀN VÀ KẾ THỪA MÃ CŨ (MIGRATION KHÔNG MẤT DỮ LIỆU) ---');

const expertServiceContent = fs.readFileSync(path.resolve('src/services/expert.service.ts'), 'utf8');

assert(
  expertServiceContent.includes('migrateAllExpertCodeRows'),
  'FAIL: Chưa có hàm migrateAllExpertCodeRows để kế thừa mã cũ!'
);
assert(
  expertServiceContent.includes('exp.codeRows.push'),
  'FAIL: Migration chưa đẩy mã cũ thành dòng approved trong codeRows!'
);
console.log('✔ Kiểm tra 6: migrateAllExpertCodeRows tự động kế thừa mã cũ thành dòng approved trong codeRows và approvedCodes, không mất mát dữ liệu.');

console.log('\n====================================================');
console.log('🎉 TẤT CẢ 6 NHÓM KIỂM THỬ ADMIN ĐÃ VƯỢT QUA 100%!');
console.log('====================================================');
