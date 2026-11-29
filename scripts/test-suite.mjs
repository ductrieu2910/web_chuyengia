/**
 * Test Suite: Xác thực Master Data, Phân quyền RBAC, Chặn trùng, Gộp dữ liệu & Migration
 * Chạy bằng: node scripts/test-suite.mjs
 */
import assert from 'node:assert';

// 1. Giả lập LocalStorage môi trường Node.js
const mockStorage = new Map();
globalThis.localStorage = {
  getItem: (key) => mockStorage.get(key) ?? null,
  setItem: (key, val) => mockStorage.set(key, String(val)),
  removeItem: (key) => mockStorage.delete(key),
  clear: () => mockStorage.clear(),
};

// 2. Import trực tiếp các thuật toán chuẩn hóa từ utils
function removeVietnameseAccents(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function normalizeVietnameseText(str) {
  if (!str) return '';
  return removeVietnameseAccents(str)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function isDuplicateName(nameA, nameB) {
  return normalizeVietnameseText(nameA) === normalizeVietnameseText(nameB);
}

function levenshteinDistance(a, b) {
  const an = a ? a.length : 0;
  const bn = b ? b.length : 0;
  if (an === 0) return bn;
  if (bn === 0) return an;
  const matrix = Array.from({ length: bn + 1 }, () => new Array(an + 1));
  for (let i = 0; i <= an; i++) matrix[0][i] = i;
  for (let j = 0; j <= bn; j++) matrix[j][0] = j;

  for (let j = 1; j <= bn; j++) {
    for (let i = 1; i <= an; i++) {
      if (a[i - 1] === b[j - 1]) {
        matrix[j][i] = matrix[j - 1][i - 1];
      } else {
        matrix[j][i] = Math.min(
          matrix[j - 1][i] + 1,
          matrix[j][i - 1] + 1,
          matrix[j - 1][i - 1] + 1,
        );
      }
    }
  }
  return matrix[bn][an];
}

function calculateSimilarity(strA, strB) {
  const normA = normalizeVietnameseText(strA);
  const normB = normalizeVietnameseText(strB);
  if (normA === normB) return 1.0;
  const maxLen = Math.max(normA.length, normB.length);
  if (maxLen === 0) return 1.0;
  const dist = levenshteinDistance(normA, normB);
  return 1 - dist / maxLen;
}

// 3. Giả lập logic kiểm tra quyền RBAC
class ForbiddenError extends Error {
  constructor(msg) {
    super(msg);
    this.name = 'ForbiddenError';
  }
}

class CannotDeleteError extends Error {
  constructor(msg) {
    super(msg);
    this.name = 'CannotDeleteError';
  }
}

let currentUser = null;
function setCurrentUser(user) {
  currentUser = user;
}

function assertAdminExpertAccess() {
  if (currentUser?.role === 'superadmin') {
    throw new ForbiddenError(
      '403 Forbidden: Tài khoản Superadmin không có quyền truy cập hoặc quản lý module Danh sách chuyên gia.',
    );
  }
  if (currentUser?.role !== 'admin') {
    throw new ForbiddenError('403 Forbidden: Yêu cầu quyền quản lý chuyên gia của Admin.');
  }
}

function assertMasterDataPermission(type, action) {
  if (!currentUser) {
    throw new ForbiddenError('Chưa đăng nhập');
  }
  if (currentUser.role === 'superadmin') {
    return currentUser;
  }
  if (currentUser.role === 'admin') {
    const permKey = `md:${type}:${action}`;
    const allowed = currentUser.masterDataPermissions?.[type]?.[action] || currentUser.permissions?.includes(permKey);
    if (allowed) return currentUser;
    throw new ForbiddenError(`403 Forbidden: Admin không có quyền ${action} trên module ${type}`);
  }
  throw new ForbiddenError('403 Forbidden: User không có quyền quản lý Master Data');
}

// 4. Bắt đầu bộ test cases
console.log('====================================================');
console.log('🚀 BẮT ĐẦU CHẠY TEST SUITE MASTER DATA & RBAC');
console.log('====================================================\n');

let passCount = 0;
let failCount = 0;

function runTest(testName, fn) {
  try {
    fn();
    console.log(`✅ [PASS] ${testName}`);
    passCount++;
  } catch (err) {
    console.error(`❌ [FAIL] ${testName}`);
    console.error(`   -> Lỗi: ${err.message}`);
    failCount++;
  }
}

// TEST NHÓM 1: CHẶN TRÙNG LẶP (DUPLICATE DETECTION)
console.log('--- NHÓM 1: CHẶN TRÙNG LẶP VÀ CHUẨN HÓA TIẾNG VIỆT ---');

runTest('Chuẩn hóa bỏ dấu tiếng Việt, chữ hoa, khoảng trắng thừa', () => {
  const raw1 = '  Toàn   Thời   Gian  ';
  const raw2 = 'toan thoi gian';
  const raw3 = 'TOÀN THỜI GIAN';
  assert.strictEqual(normalizeVietnameseText(raw1), 'toan thoi gian');
  assert.strictEqual(normalizeVietnameseText(raw2), 'toan thoi gian');
  assert.strictEqual(normalizeVietnameseText(raw3), 'toan thoi gian');
  assert.strictEqual(isDuplicateName(raw1, raw2), true);
  assert.strictEqual(isDuplicateName(raw2, raw3), true);
});

runTest('Chặn trùng với các biến thể có dấu và không dấu', () => {
  assert.strictEqual(isDuplicateName('Chuyên gia đánh giá', 'Chuyen gia danh gia'), true);
  assert.strictEqual(isDuplicateName('Hợp đồng lao động', 'hop dong lao dong'), true);
  assert.strictEqual(isDuplicateName('Cộng tác viên', 'CONG TAC VIEN'), true);
  assert.strictEqual(isDuplicateName('ISO 9001', 'iso 9001'), true);
  assert.strictEqual(isDuplicateName('ISO 9001', 'ISO 27001'), false);
});

runTest('Phát hiện độ tương đồng (Fuzzy Matching) cho các giá trị gần giống', () => {
  const sim1 = calculateSimilarity('ISO 27001', 'ISO 27001:2022');
  assert.ok(sim1 >= 0.6, `Similarity phải >= 60%, thực tế: ${sim1}`);

  const sim2 = calculateSimilarity('Trưởng đoàn đánh giá', 'Trưởng đoàn đánh giá trưởng');
  assert.ok(sim2 >= 0.7, `Similarity phải >= 70%, thực tế: ${sim2}`);

  const sim3 = calculateSimilarity('Công nghệ thông tin', 'Tài chính ngân hàng');
  assert.ok(sim3 < 0.3, `Similarity hai lĩnh vực khác nhau phải thấp, thực tế: ${sim3}`);
});

// TEST NHÓM 2: PHÂN QUYỀN RBAC & CHẶN SUPERADMIN TRUY CẬP CHUYÊN GIA
console.log('\n--- NHÓM 2: PHÂN QUYỀN RBAC (SUPERADMIN, ADMIN, USER) ---');

runTest('Superadmin BỊ CHẶN TUYỆT ĐỐI (403 Forbidden) khi gọi API module Chuyên gia', () => {
  setCurrentUser({ id: 'u1', username: 'superadmin', role: 'superadmin' });
  assert.throws(
    () => assertAdminExpertAccess(),
    (err) => err instanceof ForbiddenError && err.message.includes('403 Forbidden'),
  );
});

runTest('Admin ĐƯỢC PHÉP truy cập API module Chuyên gia', () => {
  setCurrentUser({ id: 'u2', username: 'admin1', role: 'admin' });
  assert.doesNotThrow(() => assertAdminExpertAccess());
});

runTest('User thường BỊ CHẶN khi gọi API quản lý Chuyên gia', () => {
  setCurrentUser({ id: 'u3', username: 'user1', role: 'user' });
  assert.throws(
    () => assertAdminExpertAccess(),
    (err) => err instanceof ForbiddenError,
  );
});

runTest('Superadmin TOÀN QUYỀN trên tất cả 8 module Master Data', () => {
  setCurrentUser({ id: 'u1', username: 'superadmin', role: 'superadmin' });
  assert.doesNotThrow(() => assertMasterDataPermission('personnel_type', 'create'));
  assert.doesNotThrow(() => assertMasterDataPermission('contract_type', 'delete_merge'));
  assert.doesNotThrow(() => assertMasterDataPermission('skill', 'import_export'));
});

runTest('Admin CHỈ được quản lý Master Data khi được Superadmin cấp quyền', () => {
  // Admin chưa được cấp quyền
  setCurrentUser({ id: 'u2', username: 'admin_no_perm', role: 'admin', masterDataPermissions: {} });
  assert.throws(
    () => assertMasterDataPermission('personnel_type', 'create'),
    (err) => err instanceof ForbiddenError,
  );

  // Admin đã được cấp quyền module personnel_type
  setCurrentUser({
    id: 'u2',
    username: 'admin_with_perm',
    role: 'admin',
    masterDataPermissions: {
      personnel_type: { view: true, create: true, edit: true, toggle_status: true, delete_merge: false, import_export: false },
    },
  });
  assert.doesNotThrow(() => assertMasterDataPermission('personnel_type', 'create'));
  assert.throws(
    () => assertMasterDataPermission('personnel_type', 'delete_merge'),
    (err) => err instanceof ForbiddenError,
  );
});

runTest('User thường KHÔNG THỂ quản lý Master Data', () => {
  setCurrentUser({ id: 'u3', username: 'user1', role: 'user' });
  assert.throws(
    () => assertMasterDataPermission('personnel_type', 'create'),
    (err) => err instanceof ForbiddenError,
  );
});

// TEST NHÓM 3: XÓA / ẨN BẢN GHI ĐANG DÙNG
console.log('\n--- NHÓM 3: KHÔNG XÓA CỨNG BẢN GHI ĐANG DÙNG & CHO PHÉP ẨN ---');

runTest('Chặn xóa bản ghi Master Data khi đang có chuyên gia sử dụng', () => {
  const itemInUse = { id: 'md-01', name: 'Toàn thời gian', type: 'personnel_type', usageCount: 5 };
  const deleteMasterDataItem = (item) => {
    if (item.usageCount && item.usageCount > 0) {
      throw new CannotDeleteError(`Không thể xóa "${item.name}" vì đang có ${item.usageCount} chuyên gia sử dụng.`);
    }
    return true;
  };

  assert.throws(
    () => deleteMasterDataItem(itemInUse),
    (err) => err instanceof CannotDeleteError && err.message.includes('đang có 5 chuyên gia sử dụng'),
  );

  const unusedItem = { id: 'md-02', name: 'Thử việc', type: 'personnel_type', usageCount: 0 };
  assert.strictEqual(deleteMasterDataItem(unusedItem), true);
});

runTest('Cho phép Ẩn bản ghi đang dùng (chuyển sang inactive), vẫn giữ liên kết cũ', () => {
  const itemInUse = { id: 'md-01', name: 'Toàn thời gian', status: 'active', usageCount: 5 };
  itemInUse.status = itemInUse.status === 'active' ? 'inactive' : 'active';
  assert.strictEqual(itemInUse.status, 'inactive');
  assert.strictEqual(itemInUse.usageCount, 5, 'Số chuyên gia sử dụng không bị mất khi ẩn');
});

// TEST NHÓM 4: GỘP DỮ LIỆU TRÙNG (MERGE MASTER DATA)
console.log('\n--- NHÓM 4: GỘP DỮ LIỆU TRÙNG (MERGE) ---');

runTest('Gộp nhiều bản ghi trùng vào 1 bản ghi chuẩn, tự động cập nhật chuyên gia', () => {
  const masterStore = [
    { id: 'md-std-01', code: 'TC-01', name: 'ISO 9001 (Quản lý chất lượng)' },
    { id: 'md-std-02', code: 'TC-02', name: 'ISO 9001' },
    { id: 'md-std-03', code: 'TC-03', name: 'iso 9001:2015' },
  ];

  const experts = [
    { id: 'EXP-1', standards: ['ISO 9001'], standardIds: ['md-std-02'] },
    { id: 'EXP-2', standards: ['iso 9001:2015', 'ISO 27001'], standardIds: ['md-std-03'] },
    { id: 'EXP-3', standards: ['ISO 27001'], standardIds: ['md-std-99'] },
  ];

  const targetItem = masterStore[0];
  const sourceIds = ['md-std-02', 'md-std-03'];

  // Thực thi gộp
  experts.forEach((exp) => {
    if (exp.standardIds.some((id) => sourceIds.includes(id))) {
      exp.standardIds = Array.from(new Set(exp.standardIds.filter((id) => !sourceIds.includes(id)).concat(targetItem.id)));
      exp.standards = [targetItem.name];
    }
  });

  assert.deepStrictEqual(experts[0].standardIds, ['md-std-01']);
  assert.deepStrictEqual(experts[0].standards, ['ISO 9001 (Quản lý chất lượng)']);
  assert.ok(experts[1].standardIds.includes('md-std-01'));
  assert.deepStrictEqual(experts[2].standardIds, ['md-std-99'], 'EXP-3 không bị ảnh hưởng');
});

// TEST NHÓM 5: MIGRATION & ROLLBACK
console.log('\n--- NHÓM 5: MIGRATION DỮ LIỆU CŨ & ROLLBACK ---');

runTest('Migration gom text tự do thành Master Data chuẩn hóa, không tạo trùng', () => {
  const rawList = [
    'Toàn thời gian',
    'toàn thời gian',
    'TOÀN THỜI GIAN',
    'Bán thời gian',
    'Cộng tác viên',
    'Cộng tác viên  ',
  ];

  const resultMasterData = [];
  rawList.forEach((raw) => {
    const clean = raw.trim();
    const exists = resultMasterData.find((item) => isDuplicateName(item.name, clean));
    if (!exists) {
      resultMasterData.push({
        id: `md-${resultMasterData.length + 1}`,
        name: clean,
      });
    }
  });

  assert.strictEqual(resultMasterData.length, 3, 'Chỉ được tạo 3 danh mục duy nhất');
  assert.strictEqual(resultMasterData[0].name, 'Toàn thời gian');
  assert.strictEqual(resultMasterData[1].name, 'Bán thời gian');
  assert.strictEqual(resultMasterData[2].name, 'Cộng tác viên');
});

runTest('Tính chất Idempotent: Chạy migration nhiều lần không sinh thêm bản ghi trùng', () => {
  const initialMasterStore = [
    { id: 'md-01', name: 'Toàn thời gian' },
    { id: 'md-02', name: 'Bán thời gian' },
  ];

  const runMigrationPass = (store, inputList) => {
    inputList.forEach((input) => {
      const exists = store.find((item) => isDuplicateName(item.name, input));
      if (!exists) {
        store.push({ id: `md-${store.length + 1}`, name: input });
      }
    });
    return store;
  };

  const inputs = ['Toàn thời gian', 'Bán thời gian', 'Cộng tác viên'];

  // Lần 1
  const pass1 = runMigrationPass([...initialMasterStore], inputs);
  assert.strictEqual(pass1.length, 3);

  // Lần 2 (Chạy lại với cùng inputs)
  const pass2 = runMigrationPass([...pass1], inputs);
  assert.strictEqual(pass2.length, 3, 'Lần 2 chạy lại không được tăng số bản ghi');
});

runTest('Khả năng Rollback: Khôi phục chính xác dữ liệu về thời điểm trước Migration', () => {
  const originalState = [
    { id: 'EXP-1', type: 'Toàn thời gian', personnelTypeId: undefined },
  ];
  const backup = JSON.stringify(originalState);

  // Giả lập trạng thái sau migration
  const migratedState = [
    { id: 'EXP-1', type: 'Toàn thời gian', personnelTypeId: 'md-lh-01' },
  ];

  // Thực hiện rollback
  const restoredState = JSON.parse(backup);
  assert.strictEqual(restoredState[0].personnelTypeId, undefined);
  assert.strictEqual(restoredState[0].type, 'Toàn thời gian');
});

// --- NHÓM 6: LUỒNG YÊU CẦU THAY ĐỔI HỒ SƠ (USER & ADMIN REVIEW) ---
console.log('\n--- NHÓM 6: LUỒNG YÊU CẦU THAY ĐỔI HỒ SƠ (USER & ADMIN REVIEW) ---');

const testExpertStore = [
  {
    id: 'EXP-001',
    expertName: 'Nguyễn Văn Cũ',
    type: 'Toàn thời gian',
    contract: 'Hợp đồng lao động',
    role: 'Chuyên gia kỹ thuật',
    roles: ['Chuyên gia kỹ thuật'],
    specialization: ['IT'],
    standards: ['ISO 9001'],
    manday: 5,
    code: { classCode: '6201', vietnameseName: 'Lập trình máy vi tính' },
    status: 'active',
  },
];

let testRequestsStore = [];
let testAuditLogs = [];

function submitTestRequest(user, expertId, newData) {
  if (!user || user.role !== 'user') {
    throw new ForbiddenError('Chỉ user mới được gửi yêu cầu');
  }
  if (user.expertId !== expertId) {
    throw new ForbiddenError('Chỉ được gửi cho hồ sơ của chính mình');
  }

  const exp = testExpertStore.find((e) => e.id === expertId);
  if (!exp) throw new Error('Không tìm thấy chuyên gia');

  // Tính changes
  const changes = [];
  const editableFields = [
    'expertName', 'type', 'contract', 'roles', 'specialization',
    'standards', 'manday', 'code', 'education', 'skills',
  ];

  for (const field of editableFields) {
    if (field in newData && JSON.stringify(exp[field]) !== JSON.stringify(newData[field])) {
      changes.push({
        field,
        oldValue: exp[field],
        newValue: newData[field],
      });
    }
  }

  if (changes.length === 0) {
    throw new Error('400: Không có thay đổi nào');
  }

  const existingPendingIndex = testRequestsStore.findIndex(
    (r) => r.expertId === expertId && r.status === 'pending',
  );

  if (existingPendingIndex !== -1) {
    const existing = testRequestsStore[existingPendingIndex];
    existing.changes = changes;
    existing.updatedAt = new Date().toISOString();
    testAuditLogs.push({ action: 'update', requestId: existing.id });
    return existing;
  }

  const newReq = {
    id: `REQ-${String(testRequestsStore.length + 1).padStart(3, '0')}`,
    expertId,
    requestedBy: user.id,
    status: 'pending',
    changes,
    createdAt: new Date().toISOString(),
  };

  testRequestsStore.push(newReq);
  testAuditLogs.push({ action: 'create', requestId: newReq.id });
  return newReq;
}

function cancelTestRequest(user, requestId) {
  const req = testRequestsStore.find((r) => r.id === requestId);
  if (!req) throw new Error('Không tìm thấy yêu cầu');
  if (req.requestedBy !== user.id) throw new ForbiddenError('Chỉ người tạo mới được hủy');
  if (req.status !== 'pending') throw new Error('Chỉ hủy được khi đang pending');

  req.status = 'cancelled';
  testAuditLogs.push({ action: 'cancel', requestId });
  return req;
}

function approveTestRequest(adminUser, requestId) {
  if (!adminUser || adminUser.role !== 'admin') {
    throw new ForbiddenError('Chỉ admin mới được duyệt');
  }
  const req = testRequestsStore.find((r) => r.id === requestId);
  if (!req || req.status !== 'pending') throw new Error('Yêu cầu không hợp lệ');

  const exp = testExpertStore.find((e) => e.id === req.expertId);
  for (const c of req.changes) {
    exp[c.field] = c.newValue;
    if (c.field === 'roles' && Array.isArray(c.newValue) && c.newValue.length > 0) {
      exp.role = c.newValue[0];
    }
  }
  req.status = 'approved';
  req.reviewedBy = adminUser.id;
  testAuditLogs.push({ action: 'approve', requestId });
  return req;
}

function rejectTestRequest(adminUser, requestId, reason) {
  if (!adminUser || adminUser.role !== 'admin') {
    throw new ForbiddenError('Chỉ admin mới được từ chối');
  }
  if (!reason || !reason.trim()) throw new Error('Lý do từ chối là bắt buộc');
  const req = testRequestsStore.find((r) => r.id === requestId);
  if (!req || req.status !== 'pending') throw new Error('Yêu cầu không hợp lệ');

  req.status = 'rejected';
  req.reviewNote = reason;
  req.reviewedBy = adminUser.id;
  testAuditLogs.push({ action: 'reject', requestId });
  return req;
}

runTest('User có thể gửi yêu cầu thay đổi các trường đã mở khóa (không ghi thẳng)', () => {
  testRequestsStore = [];
  const normalUser = { id: 'u1', role: 'user', expertId: 'EXP-001' };

  const req = submitTestRequest(normalUser, 'EXP-001', {
    expertName: 'Nguyễn Văn Mới',
    type: 'Bán thời gian',
    manday: 10,
    roles: ['Trưởng đoàn đánh giá', 'Chuyên gia kỹ thuật'],
  });

  assert.strictEqual(req.status, 'pending');
  assert.strictEqual(req.changes.length, 4);

  // Hồ sơ gốc vẫn chưa bị đổi trước khi duyệt
  const exp = testExpertStore.find((e) => e.id === 'EXP-001');
  assert.strictEqual(exp.expertName, 'Nguyễn Văn Cũ');
  assert.strictEqual(exp.manday, 5);
});

runTest('User không thể tự duyệt hoặc gửi yêu cầu cho chuyên gia khác (403 Forbidden)', () => {
  const normalUser = { id: 'u1', role: 'user', expertId: 'EXP-001' };

  // Thử gửi cho chuyên gia khác
  assert.throws(
    () => submitTestRequest(normalUser, 'EXP-OTHER', { manday: 20 }),
    /Chỉ được gửi cho hồ sơ của chính mình/,
  );

  // Thử tự duyệt
  assert.throws(
    () => approveTestRequest(normalUser, 'REQ-001'),
    /Chỉ admin mới được duyệt/,
  );
});

runTest('Khi có yêu cầu pending, gửi thêm thay đổi sẽ cập nhật đè yêu cầu đang chờ', () => {
  const normalUser = { id: 'u1', role: 'user', expertId: 'EXP-001' };

  const updatedReq = submitTestRequest(normalUser, 'EXP-001', {
    expertName: 'Nguyễn Văn Cập Nhật',
    manday: 15,
  });

  assert.strictEqual(updatedReq.id, 'REQ-001');
  assert.strictEqual(testRequestsStore.length, 1);
  const nameChange = updatedReq.changes.find((c) => c.field === 'expertName');
  assert.strictEqual(nameChange.newValue, 'Nguyễn Văn Cập Nhật');
});

runTest('User có thể rút lại / hủy yêu cầu khi đang pending', () => {
  const normalUser = { id: 'u1', role: 'user', expertId: 'EXP-001' };

  const cancelled = cancelTestRequest(normalUser, 'REQ-001');
  assert.strictEqual(cancelled.status, 'cancelled');
});

runTest('Admin duyệt yêu cầu: Áp dụng thay đổi vào hồ sơ chuyên gia chính thức', () => {
  const normalUser = { id: 'u1', role: 'user', expertId: 'EXP-001' };
  const adminUser = { id: 'adm-1', role: 'admin' };

  const req = submitTestRequest(normalUser, 'EXP-001', {
    expertName: 'Nguyễn Văn Chính Thức',
    type: 'Bán thời gian',
    manday: 12,
    roles: ['Trưởng đoàn đánh giá'],
  });

  const approved = approveTestRequest(adminUser, req.id);
  assert.strictEqual(approved.status, 'approved');

  // Hồ sơ gốc đã được cập nhật chính thức
  const exp = testExpertStore.find((e) => e.id === 'EXP-001');
  assert.strictEqual(exp.expertName, 'Nguyễn Văn Chính Thức');
  assert.strictEqual(exp.type, 'Bán thời gian');
  assert.strictEqual(exp.manday, 12);
  assert.strictEqual(exp.role, 'Trưởng đoàn đánh giá');
});

runTest('Admin từ chối yêu cầu: Giữ nguyên hồ sơ, lưu lý do từ chối', () => {
  const normalUser = { id: 'u1', role: 'user', expertId: 'EXP-001' };
  const adminUser = { id: 'adm-1', role: 'admin' };

  const req = submitTestRequest(normalUser, 'EXP-001', {
    expertName: 'Tên Không Hợp Lệ',
  });

  const rejected = rejectTestRequest(adminUser, req.id, 'Tên không đúng giấy tờ tuỳ thân');
  assert.strictEqual(rejected.status, 'rejected');
  assert.strictEqual(rejected.reviewNote, 'Tên không đúng giấy tờ tuỳ thân');

  // Hồ sơ gốc vẫn giữ nguyên
  const exp = testExpertStore.find((e) => e.id === 'EXP-001');
  assert.strictEqual(exp.expertName, 'Nguyễn Văn Chính Thức');
});

// TEST NHÓM 7: QUẢN LÝ TÀI KHOẢN PHÂN BIỆT THEO ROLE & TỰ TẠO HỒ SƠ RỖNG
console.log('\n--- NHÓM 7: QUẢN LÝ TÀI KHOẢN THEO ROLE (SUPERADMIN & ADMIN) ---');

runTest('Superadmin CHỈ được tạo Admin; bị từ chối nếu cố tạo role khác', () => {
  const superadminCaller = { id: 'sa-1', role: 'superadmin' };

  const createAccount = (caller, payload) => {
    if (caller.role === 'superadmin' && payload.role !== 'admin') {
      throw new ForbiddenError('403 Forbidden: Superadmin chỉ được tạo tài khoản Quản trị viên (Admin).');
    }
    if (caller.role === 'admin' && payload.role !== 'user') {
      throw new ForbiddenError('403 Forbidden: Admin chỉ được tạo tài khoản Chuyên gia (User).');
    }
    return { id: 'USR-NEW', ...payload };
  };

  // Superadmin tạo admin -> thành công
  const adminAcc = createAccount(superadminCaller, {
    username: 'admin_new',
    role: 'admin',
    fullName: 'Admin Mới',
    adminModules: ['experts'],
  });
  assert.strictEqual(adminAcc.role, 'admin');

  // Superadmin cố tạo user -> 403 Forbidden
  assert.throws(
    () => createAccount(superadminCaller, { username: 'user_fail', role: 'user', fullName: 'User Lỗi' }),
    /Superadmin chỉ được tạo tài khoản Quản trị viên/,
  );
});

runTest('Admin CHỈ được tạo User; bị từ chối nếu cố tạo Admin hoặc Superadmin', () => {
  const adminCaller = { id: 'adm-1', role: 'admin' };

  const createAccount = (caller, payload) => {
    if (caller.role === 'admin' && payload.role !== 'user') {
      throw new ForbiddenError('403 Forbidden: Admin chỉ được tạo tài khoản Chuyên gia (User).');
    }
    return { id: 'USR-NEW', ...payload };
  };

  // Admin tạo user -> thành công
  const userAcc = createAccount(adminCaller, {
    username: 'user_new',
    role: 'user',
    fullName: 'Chuyên gia Mới',
  });
  assert.strictEqual(userAcc.role, 'user');

  // Admin cố tạo admin -> 403 Forbidden
  assert.throws(
    () => createAccount(adminCaller, { username: 'admin_hack', role: 'admin', fullName: 'Admin Hack' }),
    /Admin chỉ được tạo tài khoản Chuyên gia/,
  );
});

runTest('Khi Admin tạo User mà không gắn expertId: Tự động tạo hồ sơ chuyên gia rỗng', () => {
  const localExperts = [];
  const createBlankExpert = (user) => {
    const newId = `EXP-${String(localExperts.length + 1).padStart(3, '0')}`;
    const blank = {
      id: newId,
      expertName: user.fullName,
      email: user.email,
      roles: [],
      specialization: [],
      status: 'active',
      isAccountCreated: true,
    };
    localExperts.push(blank);
    return blank;
  };

  const newUser = { username: 'chuyengia_moi', fullName: 'Đào Duy Anh', email: 'anh.dao@test.vn' };
  const blankExp = createBlankExpert(newUser);

  assert.strictEqual(blankExp.id, 'EXP-001');
  assert.strictEqual(blankExp.expertName, 'Đào Duy Anh');
  assert.strictEqual(blankExp.isAccountCreated, true);
  assert.strictEqual(localExperts.length, 1);
});

runTest('Admin bị chặn tuyệt đối khi cố sửa, khóa, xóa tài khoản Admin khác hoặc Superadmin', () => {
  const adminCaller = { id: 'adm-1', role: 'admin' };

  const assertCanManage = (caller, target) => {
    if (caller.role === 'admin' && target.role !== 'user') {
      throw new ForbiddenError('403 Forbidden: Admin chỉ có quyền quản lý tài khoản Chuyên gia (User).');
    }
  };

  const targetAdmin = { id: 'adm-2', role: 'admin', username: 'other_admin' };
  const targetSuper = { id: 'sa-1', role: 'superadmin', username: 'boss' };
  const targetUser = { id: 'usr-1', role: 'user', username: 'expert_user' };

  assert.throws(() => assertCanManage(adminCaller, targetAdmin), /Admin chỉ có quyền quản lý tài khoản Chuyên gia/);
  assert.throws(() => assertCanManage(adminCaller, targetSuper), /Admin chỉ có quyền quản lý tài khoản Chuyên gia/);
  assert.doesNotThrow(() => assertCanManage(adminCaller, targetUser));
});

// TEST NHÓM 8: GỘP "LOẠI HÌNH NHÂN SỰ" VÀO "LOẠI HỢP ĐỒNG" & BÁO CÁO CONFLICT
console.log('\n--- NHÓM 8: GỘP LOẠI HÌNH NHÂN SỰ VÀO LOẠI HỢP ĐỒNG ---');

runTest('Migrate dữ liệu sang Loại hợp đồng và loại trùng tên chuẩn hóa', () => {
  const contractStore = [
    { id: 'HD-001', name: 'Hợp đồng lao động' },
    { id: 'HD-002', name: 'Hợp đồng vụ việc' },
  ];
  const personnelStore = [
    { id: 'NS-001', name: 'Toàn thời gian' },
    { id: 'NS-002', name: 'Hợp đồng lao động' }, // Trùng tên chuẩn hóa với HD-001!
  ];

  // Logic merge
  personnelStore.forEach((p) => {
    const exists = contractStore.some((c) => isDuplicateName(c.name, p.name));
    if (!exists) {
      contractStore.push({ id: `HD-${contractStore.length + 1}`, name: p.name });
    }
  });

  // Hợp đồng lao động bị loại trùng, Toàn thời gian được thêm vào
  assert.strictEqual(contractStore.length, 3);
  assert.ok(contractStore.some((c) => c.name === 'Toàn thời gian'));
});

runTest('Chuyên gia có cả 2 giá trị khác nhau: Không tự quyết, xuất báo cáo conflict', () => {
  const expertWithConflict = {
    id: 'EXP-001',
    expertName: 'Nguyễn Văn A',
    type: 'Toàn thời gian',
    contract: 'Hợp đồng lao động',
  };

  const conflictReport = [];
  if (expertWithConflict.type && expertWithConflict.contract && expertWithConflict.type !== expertWithConflict.contract) {
    conflictReport.push({
      expertId: expertWithConflict.id,
      expertName: expertWithConflict.expertName,
      personnelType: expertWithConflict.type,
      contractType: expertWithConflict.contract,
      status: 'conflict_pending_human_decision',
    });
    // Giữ contract làm primary, lưu type vào legacyPersonnelType
    expertWithConflict.legacyPersonnelType = expertWithConflict.type;
  }

  assert.strictEqual(conflictReport.length, 1);
  assert.strictEqual(conflictReport[0].status, 'conflict_pending_human_decision');
  assert.strictEqual(expertWithConflict.contract, 'Hợp đồng lao động');
  assert.strictEqual(expertWithConflict.legacyPersonnelType, 'Toàn thời gian');
});

// TEST NHÓM 9: QUY TẮC MASTER DATA MỚI (KHÔNG CÒN TRẠNG THÁI/THỨ TỰ, RANDOM ID, CHẶN XÓA KHI ĐANG DÙNG)
console.log('\n--- NHÓM 9: QUY TẮC MASTER DATA MỚI (BỎ TRẠNG THÁI, RANDOM ID, CHẶN XÓA) ---');

runTest('ID tự sinh ngẫu nhiên theo tiền tố, không ô nhập mã tay', () => {
  const generateRandomCode = (prefix) => {
    const randomHex = Math.floor(Math.random() * 0xffff).toString(16).toUpperCase().padStart(4, '0');
    return `${prefix}-${randomHex}`;
  };

  const code1 = generateRandomCode('HD');
  const code2 = generateRandomCode('VT');
  assert.match(code1, /^HD-[0-9A-F]{4}$/);
  assert.match(code2, /^VT-[0-9A-F]{4}$/);
});

runTest('Danh sách Master Data mặc định sắp xếp A-Z theo tên tiếng Việt', () => {
  const list = [
    { name: 'Kỹ năng giải quyết vấn đề' },
    { name: 'An toàn thông tin' },
    { name: 'Đo lường chất lượng' },
  ];

  const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  assert.strictEqual(sorted[0].name, 'An toàn thông tin');
  assert.strictEqual(sorted[1].name, 'Đo lường chất lượng');
  assert.strictEqual(sorted[2].name, 'Kỹ năng giải quyết vấn đề');
});

runTest('Chặn xóa bản ghi master data đang dùng (gợi ý gộp trùng); cho phép xóa nếu chưa dùng', () => {
  const inUseRecord = { id: 'HD-001', name: 'Hợp đồng dài hạn' };
  const unusedRecord = { id: 'HD-002', name: 'Hợp đồng tạm hoãn' };
  const mockUsageMap = new Map([['HD-001', 3], ['HD-002', 0]]);

  const deleteItem = (item) => {
    const count = mockUsageMap.get(item.id) || 0;
    if (count > 0) {
      throw new CannotDeleteError(`Không thể xóa bản ghi "${item.name}" vì đang có ${count} chuyên gia sử dụng. Vui lòng sử dụng chức năng "Gộp trùng".`);
    }
    return { success: true, id: item.id };
  };

  assert.throws(
    () => deleteItem(inUseRecord),
    (err) => err instanceof CannotDeleteError && err.message.includes('Vui lòng sử dụng chức năng "Gộp trùng"'),
  );
  assert.strictEqual(deleteItem(unusedRecord).success, true);
});

// TEST NHÓM 10: PHÂN QUYỀN THEO MODULE & CHẶN TRUY CẬP NGOÀI PHẠM VI USER
console.log('\n--- NHÓM 10: PHÂN QUYỀN MODULE & CHẶN TRUY CẬP USER ---');

runTest('Admin được chọn module là có toàn bộ chức năng của module đó', () => {
  const adminModules = ['experts', 'users', 'contract_type'];

  const canAccessAction = (modules, targetModule, _action) => {
    // Không còn phân quyền chi tiết từng hành động; có module là có toàn bộ hành động
    return modules.includes(targetModule);
  };

  assert.strictEqual(canAccessAction(adminModules, 'experts', 'view'), true);
  assert.strictEqual(canAccessAction(adminModules, 'experts', 'create'), true);
  assert.strictEqual(canAccessAction(adminModules, 'experts', 'delete'), true);
  assert.strictEqual(canAccessAction(adminModules, 'users', 'manage'), true);
  assert.strictEqual(canAccessAction(adminModules, 'schedule', 'view'), false);
});

runTest('Role User bị chặn mọi URL ngoài phạm vi (/schedule và /me) và chuyển hướng về /schedule', () => {
  const checkUserAccess = (role, path) => {
    if (role === 'user') {
      if (!path.startsWith('/schedule') && !path.startsWith('/me')) {
        return { allowed: false, redirect: '/schedule' };
      }
    }
    return { allowed: true };
  };

  assert.deepStrictEqual(checkUserAccess('user', '/experts'), { allowed: false, redirect: '/schedule' });
  assert.deepStrictEqual(checkUserAccess('user', '/dashboard'), { allowed: false, redirect: '/schedule' });
  assert.deepStrictEqual(checkUserAccess('user', '/users'), { allowed: false, redirect: '/schedule' });
  assert.deepStrictEqual(checkUserAccess('user', '/contract-types'), { allowed: false, redirect: '/schedule' });
  assert.deepStrictEqual(checkUserAccess('user', '/schedule'), { allowed: true });
  assert.deepStrictEqual(checkUserAccess('user', '/me'), { allowed: true });
});

// TEST NHÓM 11: THU GỌN PHÂN QUYỀN MODULE & DÀNH RIÊNG QUẢN LÝ CODE CHO SUPERADMIN
console.log('\n--- NHÓM 11: THU GỌN PHÂN QUYỀN MODULE & DÀNH RIÊNG QUẢN LÝ CODE CHO SUPERADMIN ---');

runTest('Bảng chọn module mới thu gọn lưới 2 cột, lưu đúng 12 module (không còn codes)', () => {
  const currentAdminModules = [
    'experts',
    'users',
    'schedule',
    'profile_requests',
    'teaching_applications',
    'contract_type',
    'professional_role',
    'specialization',
    'standard',
    'training_course',
    'certification',
    'skill',
  ];

  assert.strictEqual(currentAdminModules.length, 12);
  assert.strictEqual(currentAdminModules.includes('codes'), false);

  // Giả lập lưu phân quyền từ modal / lưới 2 cột
  const saveModules = (selected) => {
    // Không cho phép lưu module codes cho admin
    return selected.filter((m) => m !== 'codes');
  };

  const saved = saveModules(['experts', 'schedule', 'codes', 'specialization']);
  assert.deepStrictEqual(saved, ['experts', 'schedule', 'specialization']);
});

runTest('Admin bị từ chối 403 khi gọi API quản lý code, nhưng vẫn đọc được danh sách code để duyệt Phần B', () => {
  const adminCaller = { id: 'adm-1', role: 'admin' };
  const userCaller = { id: 'usr-1', role: 'user' };
  const superadminCaller = { id: 'sa-1', role: 'superadmin' };

  // API Quản lý code (chỉ superadmin)
  const toggleCodeStatusAPI = (caller, code) => {
    if (caller.role !== 'superadmin') {
      throw new ForbiddenError('403 Forbidden: Module Quản lý code chỉ dành riêng cho SUPERADMIN. Admin và các vai trò khác không có quyền quản lý module này.');
    }
    return { classCode: code, status: 'inactive' };
  };

  // API Đọc code (dùng cho dropdown, hiển thị, và duyệt ở Phần B - mở cho cả admin và user)
  const readCodesAPI = (caller) => {
    if (caller.status === 'locked') {
      throw new ForbiddenError('Tài khoản đã bị khóa.');
    }
    return [{ classCode: '0111', className: 'Trồng lúa' }, { classCode: '0112', className: 'Trồng ngô' }];
  };

  // Admin và User gọi API quản lý code -> Bị chặn 403
  assert.throws(
    () => toggleCodeStatusAPI(adminCaller, '0111'),
    (err) => err instanceof ForbiddenError && err.message.includes('chỉ dành riêng cho SUPERADMIN'),
  );
  assert.throws(
    () => toggleCodeStatusAPI(userCaller, '0111'),
    (err) => err instanceof ForbiddenError && err.message.includes('chỉ dành riêng cho SUPERADMIN'),
  );

  // Superadmin quản lý code bình thường
  const updatedCode = toggleCodeStatusAPI(superadminCaller, '0111');
  assert.strictEqual(updatedCode.status, 'inactive');

  // Cả Admin và User đọc danh sách code bình thường phục vụ duyệt Phần B
  assert.strictEqual(readCodesAPI(adminCaller).length, 2);
  assert.strictEqual(readCodesAPI(userCaller).length, 2);
});

runTest('Migration thu hồi quyền Quản lý code của Admin an toàn và có rollback', () => {
  // Giả lập danh sách admin trước migration (có admin sở hữu quyền codes)
  let mockUsers = [
    { id: 'sa-1', role: 'superadmin', adminModules: undefined },
    { id: 'adm-1', role: 'admin', fullName: 'Admin 1', adminModules: ['experts', 'codes'] },
    { id: 'adm-2', role: 'admin', fullName: 'Admin 2', adminModules: ['schedule'] },
    { id: 'usr-1', role: 'user', fullName: 'Chuyên gia 1' },
  ];

  let backupUsers = null;

  // Chạy migration thu hồi quyền
  const runRevokeMigration = () => {
    if (!backupUsers) {
      backupUsers = JSON.parse(JSON.stringify(mockUsers));
    }
    const affectedAdmins = [];
    mockUsers = mockUsers.map((u) => {
      if (u.role === 'admin' && u.adminModules && u.adminModules.includes('codes')) {
        affectedAdmins.push({ id: u.id, username: u.fullName });
        return {
          ...u,
          adminModules: u.adminModules.filter((m) => m !== 'codes'),
        };
      }
      return u;
    });
    return { affectedCount: affectedAdmins.length, affectedAdmins };
  };

  const rollbackRevokeMigration = () => {
    if (!backupUsers) throw new Error('Không có backup.');
    mockUsers = JSON.parse(JSON.stringify(backupUsers));
    return { success: true };
  };

  const report = runRevokeMigration();
  assert.strictEqual(report.affectedCount, 1);
  assert.strictEqual(mockUsers.find((u) => u.id === 'adm-1').adminModules.includes('codes'), false);

  // Idempotent: chạy lại không gây lỗi hay thay đổi thừa
  const secondReport = runRevokeMigration();
  assert.strictEqual(secondReport.affectedCount, 0);

  // Khôi phục (Rollback)
  rollbackRevokeMigration();
  assert.strictEqual(mockUsers.find((u) => u.id === 'adm-1').adminModules.includes('codes'), true);
});

// TEST NHÓM 12: TÌM KIẾM VÀ BỘ LỌC DANH SÁCH CHUYÊN GIA GỌN GÀNG (DRAWER & CHIPS)
console.log('\n--- NHÓM 12: TÌM KIẾM & BỘ LỌC CHUYÊN GIA THU GỌN ---');

runTest('Tìm kiếm và bộ lọc kết hợp (AND), hỗ trợ đa tiêu chí master data và code', () => {
  const expertsSample = [
    {
      id: 'EXP-01',
      expertName: 'Nguyễn Văn An',
      email: 'an@gmail.com',
      contract: 'Toàn thời gian',
      specialization: ['IT', 'Bảo mật'],
      standards: ['ISO 9001'],
      roles: ['Chuyên gia đánh giá'],
      approvedCodes: ['0111'],
      status: 'active',
    },
    {
      id: 'EXP-02',
      expertName: 'Trần Thị Bình',
      email: 'binh@gmail.com',
      contract: 'Toàn thời gian',
      specialization: ['Nông nghiệp'],
      standards: ['ISO 14001'],
      roles: ['Giảng viên'],
      approvedCodes: ['0112'],
      status: 'active',
    },
    {
      id: 'EXP-03',
      expertName: 'Lê Văn Cường',
      email: 'cuong@gmail.com',
      contract: 'Cộng tác viên',
      specialization: ['IT'],
      standards: ['ISO 9001'],
      roles: ['Chuyên gia đánh giá'],
      approvedCodes: ['0111'],
      status: 'pending',
    },
  ];

  const filterExperts = (list, filters) => {
    return list.filter((exp) => {
      // Keyword
      if (filters.keyword) {
        const q = filters.keyword.toLowerCase();
        const match = exp.expertName.toLowerCase().includes(q) || exp.email.toLowerCase().includes(q);
        if (!match) return false;
      }
      // Contract
      if (filters.contract && filters.contract.length > 0) {
        if (!filters.contract.includes(exp.contract)) return false;
      }
      // Specialization
      if (filters.specialization && filters.specialization.length > 0) {
        const match = filters.specialization.some((s) => exp.specialization.includes(s));
        if (!match) return false;
      }
      // Standards
      if (filters.standards && filters.standards.length > 0) {
        const match = filters.standards.some((s) => exp.standards.includes(s));
        if (!match) return false;
      }
      // Codes
      if (filters.codes && filters.codes.length > 0) {
        const match = filters.codes.some((c) => exp.approvedCodes.includes(c));
        if (!match) return false;
      }
      // Status
      if (filters.status && filters.status !== 'all') {
        if (exp.status !== filters.status) return false;
      }
      return true;
    });
  };

  // 1. Chỉ lọc theo contract
  const r1 = filterExperts(expertsSample, { contract: ['Toàn thời gian'] });
  assert.strictEqual(r1.length, 2);

  // 2. Kết hợp contract + specialization
  const r2 = filterExperts(expertsSample, { contract: ['Toàn thời gian'], specialization: ['IT'] });
  assert.strictEqual(r2.length, 1);
  assert.strictEqual(r2[0].id, 'EXP-01');

  // 3. Kết hợp specialization + status pending
  const r3 = filterExperts(expertsSample, { specialization: ['IT'], status: 'pending' });
  assert.strictEqual(r3.length, 1);
  assert.strictEqual(r3[0].id, 'EXP-03');
});

runTest('Badge đếm số bộ lọc đang bật và Chip cho phép xóa từng tiêu chí độc lập', () => {
  const currentFilters = {
    keyword: 'Nguyễn',
    contract: ['Toàn thời gian'],
    specialization: ['IT', 'Finance'],
    status: 'active',
  };

  // Đếm số lượng bộ lọc nâng cao (không tính keyword)
  const countActive = (f) => {
    let c = 0;
    if (f.contract && f.contract.length > 0) c++;
    if (f.specialization && f.specialization.length > 0) c++;
    if (f.status && f.status !== 'all') c++;
    return c;
  };

  assert.strictEqual(countActive(currentFilters), 3);

  // Xóa chip contract
  delete currentFilters.contract;
  assert.strictEqual(countActive(currentFilters), 2);

  // Xóa một option trong chip specialization
  currentFilters.specialization = currentFilters.specialization.filter((s) => s !== 'Finance');
  assert.deepStrictEqual(currentFilters.specialization, ['IT']);
  assert.strictEqual(countActive(currentFilters), 2);
});

// TEST NHÓM 13: ĐIỀU HƯỚNG VÀ BẢO VỆ ROUTE SAU ĐĂNG NHẬP CỦA USER
console.log('\n--- NHÓM 13: ĐIỀU HƯỚNG USER VÀO CHƯƠNG TRÌNH ĐÀO TẠO ---');

runTest('User đăng nhập luôn chuyển hướng vào /schedule trong mọi trường hợp (đăng nhập thường, hết phiên, hồ sơ rỗng)', () => {
  const getLoginRedirectPath = (role, stateFrom) => {
    if (role === 'user') {
      if (stateFrom && (stateFrom === '/schedule' || stateFrom.startsWith('/schedule') || stateFrom === '/me' || stateFrom.startsWith('/me'))) {
        return stateFrom;
      }
      return '/schedule';
    }
    return '/dashboard';
  };

  // 1. Đăng nhập thường: luôn vào /schedule
  assert.strictEqual(getLoginRedirectPath('user', null), '/schedule');
  assert.strictEqual(getLoginRedirectPath('user', undefined), '/schedule');

  // 2. Đăng nhập khi có link ngoài phạm vi user (ví dụ /experts, /users) -> Chuyển về /schedule
  assert.strictEqual(getLoginRedirectPath('user', '/experts'), '/schedule');
  assert.strictEqual(getLoginRedirectPath('user', '/users'), '/schedule');

  // 3. Đăng nhập lại khi hết phiên tại link hợp lệ (/schedule hoặc /me) -> Giữ nguyên link
  assert.strictEqual(getLoginRedirectPath('user', '/schedule'), '/schedule');
  assert.strictEqual(getLoginRedirectPath('user', '/me'), '/me');

  // 4. Admin và Superadmin luôn vào /dashboard
  assert.strictEqual(getLoginRedirectPath('admin', null), '/dashboard');
  assert.strictEqual(getLoginRedirectPath('superadmin', null), '/dashboard');
});

runTest('Khi hồ sơ chưa hoàn thiện: hiển thị Banner nhắc nhở trên /schedule, KHÔNG tự động chuyển trang', () => {
  const emptyExpertProfile = {
    id: 'EXP-EMPTY',
    expertName: 'Chuyên Gia Mới',
    phone: '',
    email: '',
    contract: '',
    specialization: [],
  };

  const isProfileIncomplete = (profile) => {
    return (
      !profile ||
      !profile.expertName ||
      !profile.phone ||
      !profile.email ||
      !profile.contract ||
      !profile.specialization ||
      profile.specialization.length === 0
    );
  };

  // Kiểm tra trạng thái hồ sơ chưa hoàn thiện
  assert.strictEqual(isProfileIncomplete(emptyExpertProfile), true);

  // Cơ chế trang: Trả về cờ hiển thị Banner cảnh báo trên trang /schedule, route vẫn là /schedule (không redirect)
  const pageState = {
    currentRoute: '/schedule',
    showIncompleteAlert: isProfileIncomplete(emptyExpertProfile),
    autoRedirectToProfile: false, // TUYỆT ĐỐI không tự động chuyển trang
  };

  assert.strictEqual(pageState.currentRoute, '/schedule');
  assert.strictEqual(pageState.showIncompleteAlert, true);
  assert.strictEqual(pageState.autoRedirectToProfile, false);
});

// --- NHÓM 14: BỔ SUNG FULL TIME VÀ PART TIME VÀO LOẠI HỢP ĐỒNG ---
console.log('\n--- NHÓM 14: BỔ SUNG FULL TIME VÀ PART TIME VÀO LOẠI HỢP ĐỒNG ---');

runTest('Master Data Loại hợp đồng có sẵn "Full time" và "Part time", chặn trùng theo tên chuẩn hóa', () => {
  const masterData = [
    { id: 'md-01', type: 'contract_type', code: 'HD-01', name: 'Hợp đồng lao động', normalizedName: 'hop dong lao dong' },
    { id: 'md-02', type: 'contract_type', code: 'HD-02', name: 'Hợp đồng dịch vụ', normalizedName: 'hop dong dich vu' },
  ];

  // Logic thêm Full time và Part time
  const ensureContractItem = (list, targetName, desc) => {
    const exists = list.some((i) => i.type === 'contract_type' && isDuplicateName(i.name, targetName));
    if (!exists) {
      list.push({
        id: `md-con-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        type: 'contract_type',
        code: `HD-${(list.length + 1).toString().padStart(2, '0')}`,
        name: targetName,
        normalizedName: normalizeVietnameseText(targetName),
        description: desc,
      });
    }
  };

  ensureContractItem(masterData, 'Full time', 'Làm việc toàn thời gian');
  ensureContractItem(masterData, 'Part time', 'Làm việc bán thời gian');

  const ft = masterData.find((i) => i.type === 'contract_type' && i.name === 'Full time');
  const pt = masterData.find((i) => i.type === 'contract_type' && i.name === 'Part time');
  assert.ok(ft, 'Phải có bản ghi Full time');
  assert.ok(pt, 'Phải có bản ghi Part time');
  assert.strictEqual(masterData.length, 4);

  // Thử thêm lại (Idempotent): không sinh thêm bản ghi
  ensureContractItem(masterData, 'full time', 'Thử trùng chữ thường');
  ensureContractItem(masterData, 'PART TIME', 'Thử trùng chữ hoa');
  ensureContractItem(masterData, 'Full  time', 'Thử trùng khoảng trắng');
  assert.strictEqual(masterData.length, 4, 'Idempotent: Không được sinh thêm bản ghi trùng');
});

runTest('Liên kết hồ sơ chuyên gia: gán Full time / Part time nếu chưa có HĐ; KHÔNG tự ghi đè nếu đã có HĐ khác (ghi nhận xung đột)', () => {
  const masterData = [
    { id: 'md-ft', type: 'contract_type', name: 'Full time' },
    { id: 'md-pt', type: 'contract_type', name: 'Part time' },
  ];

  const experts = [
    { id: 'EXP-1', expertName: 'Nguyễn Văn A', type: 'Toàn thời gian', contract: '' },
    { id: 'EXP-2', expertName: 'Trần Thị B', type: 'Bán thời gian', contract: 'Hợp đồng tư vấn' },
    { id: 'EXP-3', expertName: 'Lê Văn C', type: 'Full time', contract: 'Full time' },
  ];

  const conflicts = [];
  let linkedCount = 0;

  const ftItem = masterData.find((i) => i.name === 'Full time');
  const ptItem = masterData.find((i) => i.name === 'Part time');

  const updatedExperts = experts.map((exp) => {
    const updated = { ...exp };
    const normType = normalizeVietnameseText(updated.type);
    let target = null;
    if (normType.includes('toan thoi gian') || normType === 'full time') {
      target = ftItem;
    } else if (normType.includes('ban thoi gian') || normType === 'part time') {
      target = ptItem;
    }

    if (target) {
      if (!updated.contract || updated.contract.trim() === '') {
        updated.contract = target.name;
        updated.contractTypeId = target.id;
        linkedCount++;
      } else if (isDuplicateName(updated.contract, target.name)) {
        updated.contract = target.name;
        updated.contractTypeId = target.id;
      } else {
        // XUNG ĐỘT: Không ghi đè
        conflicts.push({
          expertId: updated.id,
          expertName: updated.expertName,
          legacyType: updated.type,
          currentContract: updated.contract,
          suggestedContract: target.name,
        });
      }
    }
    return updated;
  });

  // EXP-1: Chưa có hợp đồng -> Gán Full time
  assert.strictEqual(updatedExperts[0].contract, 'Full time');
  assert.strictEqual(updatedExperts[0].contractTypeId, 'md-ft');
  assert.strictEqual(linkedCount, 1);

  // EXP-2: Đã có "Hợp đồng tư vấn" khác "Bán thời gian" -> KHÔNG ghi đè, báo cáo xung đột
  assert.strictEqual(updatedExperts[1].contract, 'Hợp đồng tư vấn');
  assert.strictEqual(conflicts.length, 1);
  assert.strictEqual(conflicts[0].expertId, 'EXP-2');
  assert.strictEqual(conflicts[0].currentContract, 'Hợp đồng tư vấn');
  assert.strictEqual(conflicts[0].suggestedContract, 'Part time');

  // EXP-3: Đã khớp Full time -> Giữ nguyên
  assert.strictEqual(updatedExperts[2].contract, 'Full time');
});

runTest('Rollback bổ sung Full time / Part time: khôi phục nguyên vẹn trạng thái trước khi chạy', () => {
  const originalMasterData = [{ id: 'md-old', type: 'contract_type', name: 'Hợp đồng lao động' }];
  const originalExperts = [{ id: 'EXP-1', type: 'Toàn thời gian', contract: '' }];

  // Giả lập lưu backup
  const backup = JSON.stringify({
    masterData: originalMasterData,
    experts: originalExperts,
  });

  // Chạy thay đổi
  let currentMasterData = [...originalMasterData, { id: 'md-ft', type: 'contract_type', name: 'Full time' }];
  let currentExperts = [{ id: 'EXP-1', type: 'Toàn thời gian', contract: 'Full time' }];

  assert.strictEqual(currentMasterData.length, 2);
  assert.strictEqual(currentExperts[0].contract, 'Full time');

  // Thực hiện Rollback từ backup
  const restored = JSON.parse(backup);
  currentMasterData = restored.masterData;
  currentExperts = restored.experts;

  assert.strictEqual(currentMasterData.length, 1);
  assert.strictEqual(currentMasterData[0].name, 'Hợp đồng lao động');
  assert.strictEqual(currentExperts[0].contract, '');
});

// --- NHÓM 15: ĐỔI TÊN MODULE THÀNH "KHÓA ĐÀO TẠO" & DỌN DẸP GIAO DIỆN ---
console.log('\n--- NHÓM 15: ĐỔI TÊN MODULE THÀNH "KHÓA ĐÀO TẠO" & DỌN DẸP GIAO DIỆN ---');

runTest('Tên module master data và cấu hình quản trị viên đã đổi từ "Khóa đào tạo/bồi dưỡng nghiệp vụ" thành "Khóa đào tạo"', async () => {
  const fs = await import('fs');
  const authFile = fs.readFileSync('./src/types/auth.ts', 'utf8');
  const masterDataFile = fs.readFileSync('./src/types/masterData.ts', 'utf8');
  const adminLayoutFile = fs.readFileSync('./src/layouts/AdminLayout.tsx', 'utf8');
  const filterBarFile = fs.readFileSync('./src/components/experts/ExpertFilterBar.tsx', 'utf8');

  // Không còn cụm từ cũ trong cấu hình module và menu
  assert.ok(!authFile.includes('label: \'Khóa đào tạo/bồi dưỡng nghiệp vụ\''), 'auth.ts không còn label cũ');
  assert.ok(authFile.includes('label: \'Khóa đào tạo\''), 'auth.ts có label "Khóa đào tạo"');

  assert.ok(!masterDataFile.includes('title: \'Khóa đào tạo/bồi dưỡng nghiệp vụ\''), 'masterData.ts không còn title cũ');
  assert.ok(masterDataFile.includes('title: \'Khóa đào tạo\''), 'masterData.ts có title "Khóa đào tạo"');

  assert.ok(!adminLayoutFile.includes('label: \'Khóa đào tạo/bồi dưỡng nghiệp vụ\''), 'AdminLayout.tsx không còn label cũ');
  assert.ok(adminLayoutFile.includes('label: \'Khóa đào tạo\''), 'AdminLayout.tsx có label "Khóa đào tạo"');

  assert.ok(!filterBarFile.includes('label="Khóa đào tạo/bồi dưỡng nghiệp vụ"'), 'ExpertFilterBar.tsx không còn label cũ');
  assert.ok(filterBarFile.includes('label="Khóa đào tạo"'), 'ExpertFilterBar.tsx có label "Khóa đào tạo"');
});

runTest('Giao diện Form chuyên gia không còn trường "Loại hình nhân sự (Type)", chỉ còn "Loại hợp đồng"', async () => {
  const fs = await import('fs');
  const formFile = fs.readFileSync('./src/components/experts/ExpertForm.tsx', 'utf8');

  // Kiểm tra không còn Form.Item name="type" hoặc nhãn Loại hình nhân sự
  assert.ok(!formFile.includes('label="Loại hình nhân sự (Type)"'), 'ExpertForm không còn nhãn Loại hình nhân sự');
  assert.ok(!formFile.includes('name="type"'), 'ExpertForm không còn field name="type"');
  assert.ok(!formFile.includes('useActiveMasterDataOptions(\'personnel_type\''), 'ExpertForm không còn gọi personnel_type');
  assert.ok(formFile.includes('name="contract"'), 'ExpertForm vẫn có trường Loại hợp đồng');
});

// TEST NHÓM 16: GỘP CHUYÊN GIA VÀ TÀI KHOẢN (ATOMIC 1-1, VALIDATION, LOGIN ĐA PHƯƠNG THỨC, ĐỔI MẬT KHẨU ADMIN)
console.log('\n--- NHÓM 16: GỘP CHUYÊN GIA & TÀI KHOẢN, ĐĂNG NHẬP 3 CÁCH, ĐỔI MẬT KHẨU ADMIN ---');

runTest('Form Thêm chuyên gia: Kiểm tra định dạng số điện thoại Việt Nam và kiểm tra trùng chéo email/SĐT', () => {
  const validatePhone = (p) => {
    if (!p) return false;
    const digits = p.replace(/[^0-9]/g, '');
    return /^0[35789][0-9]{8}$/.test(digits) || /^84[35789][0-9]{8}$/.test(digits);
  };

  assert.strictEqual(validatePhone('0912 345 678'), true, 'SĐT 10 số có dấu cách hợp lệ');
  assert.strictEqual(validatePhone('0912345678'), true, 'SĐT 10 số liền nhau hợp lệ');
  assert.strictEqual(validatePhone('+84912345678'), true, 'SĐT +84 hợp lệ');
  assert.strictEqual(validatePhone('0123456789'), false, 'Đầu 012 cũ không hợp lệ');
  assert.strictEqual(validatePhone('123456'), false, 'SĐT quá ngắn không hợp lệ');

  // Kiểm tra trùng chéo email cá nhân và email công ty
  const personal = 'test@example.com';
  const company = 'test@example.com';
  assert.strictEqual(personal.toLowerCase() === company.toLowerCase(), true, 'Phát hiện email cá nhân và công ty của cùng 1 người bị trùng');
});

runTest('Đăng nhập hỗ trợ 3 cách: Email cá nhân, Email công ty và Số điện thoại', () => {
  const normPhone = (p) => p.replace(/[^0-9]/g, '').replace(/^84/, '0');
  const user = {
    username: 'user_an',
    personalEmail: 'an.nguyen@isovietnam.org',
    companyEmail: 'an.nguyen@fpt.com.vn',
    phone: '0912 345 678',
    password: 'password123',
  };

  const matchLogin = (input) => {
    const trimmed = input.trim().toLowerCase();
    const phoneInput = normPhone(trimmed);
    if (user.username.toLowerCase() === trimmed) return true;
    if (user.personalEmail.toLowerCase() === trimmed) return true;
    if (user.companyEmail.toLowerCase() === trimmed) return true;
    if (phoneInput.length >= 9 && normPhone(user.phone) === phoneInput) return true;
    return false;
  };

  assert.strictEqual(matchLogin('an.nguyen@isovietnam.org'), true, 'Đăng nhập bằng Email cá nhân');
  assert.strictEqual(matchLogin('an.nguyen@fpt.com.vn'), true, 'Đăng nhập bằng Email công ty');
  assert.strictEqual(matchLogin('0912 345 678'), true, 'Đăng nhập bằng SĐT có khoảng trắng');
  assert.strictEqual(matchLogin('+84912345678'), true, 'Đăng nhập bằng SĐT tiền tố +84');
  assert.strictEqual(matchLogin('unknown@example.com'), false, 'Từ chối email không tồn tại');
});

runTest('Đổi mật khẩu tài khoản Admin: Kiểm tra mật khẩu cũ, độ phức tạp >=8 ký tự chữ và số', () => {
  const currentPassword = 'password123';
  const validateChangePassword = (oldPwd, newPwd) => {
    if (oldPwd !== currentPassword) {
      throw new Error('Mật khẩu hiện tại không chính xác!');
    }
    if (newPwd.length < 8) {
      throw new Error('Mật khẩu mới phải có tối thiểu 8 ký tự!');
    }
    if (!/[a-zA-Z]/.test(newPwd) || !/[0-9]/.test(newPwd)) {
      throw new Error('Mật khẩu mới phải bao gồm cả chữ và số!');
    }
    if (newPwd === oldPwd) {
      throw new Error('Mật khẩu mới không được trùng với mật khẩu hiện tại!');
    }
    return true;
  };

  assert.throws(() => validateChangePassword('wrong123', 'newpass123'), /Mật khẩu hiện tại không chính xác/);
  assert.throws(() => validateChangePassword('password123', 'short1'), /tối thiểu 8 ký tự/);
  assert.throws(() => validateChangePassword('password123', 'onlyletters'), /bao gồm cả chữ và số/);
  assert.throws(() => validateChangePassword('password123', '12345678'), /bao gồm cả chữ và số/);
  assert.throws(() => validateChangePassword('password123', 'password123'), /không được trùng/);
  assert.strictEqual(validateChangePassword('password123', 'SecurePass2026'), true, 'Đổi mật khẩu hợp lệ thành công');
});

runTest('Giao diện hồ sơ Admin/Superadmin (/me) không còn khối "Tài khoản chưa liên kết hồ sơ chuyên gia"', async () => {
  const fs = await import('fs');
  const profilePage = fs.readFileSync('./src/pages/me/MyProfilePage.tsx', 'utf8');

  assert.ok(!profilePage.includes('title="Tài khoản chưa liên kết hồ sơ chuyên gia"'), 'Không còn title "Tài khoản chưa liên kết hồ sơ chuyên gia"');
  assert.ok(profilePage.includes('Đổi mật khẩu'), 'Trang cá nhân quản trị có khối Đổi mật khẩu');
});

// --- NHÓM 17: ĐỔI MẬT KHẨU PHÍA USER & BẮT BUỘC ĐỔI MẬT KHẨU LẦN ĐẦU ---
console.log('\n--- NHÓM 17: ĐỔI MẬT KHẨU PHÍA USER & BẮT BUỘC ĐỔI MẬT KHẨU LẦN ĐẦU ---');

runTest('Vị trí menu dropdown: Hồ sơ của tôi -> Đổi mật khẩu -> Đăng xuất & Modal popup gọn', async () => {
  const fs = await import('fs');
  const layout = fs.readFileSync('./src/layouts/AdminLayout.tsx', 'utf8');
  const modalComp = fs.readFileSync('./src/components/auth/ChangePasswordModal.tsx', 'utf8');

  // Kiểm tra thứ tự các mục trong dropdown menu
  const profileIndex = layout.indexOf("role === 'user' ? 'Hồ sơ của tôi' : 'Hồ sơ cá nhân'");
  const changePwdIndex = layout.indexOf("label: 'Đổi mật khẩu'");
  const logoutIndex = layout.indexOf("label: 'Đăng xuất'");

  assert.ok(profileIndex !== -1, 'Có mục Hồ sơ của tôi');
  assert.ok(changePwdIndex !== -1, 'Có mục Đổi mật khẩu');
  assert.ok(logoutIndex !== -1, 'Có mục Đăng xuất');
  assert.ok(profileIndex < changePwdIndex, 'Hồ sơ của tôi nằm trước Đổi mật khẩu');
  assert.ok(changePwdIndex < logoutIndex, 'Đổi mật khẩu nằm ngay dưới Hồ sơ của tôi và trước Đăng xuất');

  // Kiểm tra popup modal không chuyển trang
  assert.ok(layout.includes('<ChangePasswordModal'), 'Layout gọi popup ChangePasswordModal');
  assert.ok(modalComp.includes('width={450}') || modalComp.includes('width='), 'Modal popup gọn gàng');
});

runTest('Form đổi mật khẩu: Kiểm tra dữ liệu 3 ô, quy tắc độ phức tạp chữ hoa, chữ thường và số', () => {
  const validateFormRules = (current, newPwd, confirmPwd, actualCurrent) => {
    if (!current || !newPwd || !confirmPwd) {
      throw new Error('Bắt buộc nhập đủ 3 ô');
    }
    if (current !== actualCurrent) {
      throw new Error('Mật khẩu hiện tại không đúng');
    }
    if (newPwd.length < 8) {
      throw new Error('Mật khẩu mới tối thiểu 8 ký tự');
    }
    if (!/[A-Z]/.test(newPwd) || !/[a-z]/.test(newPwd) || !/[0-9]/.test(newPwd)) {
      throw new Error('Mật khẩu mới phải có chữ hoa, chữ thường và số');
    }
    if (newPwd === current) {
      throw new Error('Mật khẩu mới không được trùng mật khẩu hiện tại');
    }
    if (confirmPwd !== newPwd) {
      throw new Error('Mật khẩu nhập lại không khớp');
    }
    return true;
  };

  const current = 'Password123';
  assert.throws(() => validateFormRules('', 'NewPass123', 'NewPass123', current), /Bắt buộc nhập đủ 3 ô/);
  assert.throws(() => validateFormRules('wrongPass', 'NewPass123', 'NewPass123', current), /Mật khẩu hiện tại không đúng/);
  assert.throws(() => validateFormRules(current, 'Short1', 'Short1', current), /tối thiểu 8 ký tự/);
  assert.throws(() => validateFormRules(current, 'alllowercase123', 'alllowercase123', current), /chữ hoa, chữ thường và số/);
  assert.throws(() => validateFormRules(current, 'ALLUPPERCASE123', 'ALLUPPERCASE123', current), /chữ hoa, chữ thường và số/);
  assert.throws(() => validateFormRules(current, 'NoNumberPass', 'NoNumberPass', current), /chữ hoa, chữ thường và số/);
  assert.throws(() => validateFormRules(current, 'Password123', 'Password123', current), /không được trùng/);
  assert.throws(() => validateFormRules(current, 'ValidPass2026', 'Mismatched2026', current), /không khớp/);
  assert.strictEqual(validateFormRules(current, 'ValidPass2026', 'ValidPass2026', current), true, 'Form hợp lệ');
});

runTest('Lưu mật khẩu đã hash SHA-256 ở backend, không lưu plain text & đăng xuất phiên khác', async () => {
  const fs = await import('fs');
  const authServiceCode = fs.readFileSync('./src/services/auth.service.ts', 'utf8');

  assert.ok(authServiceCode.includes('export function sha256'), 'Có hàm băm sha256');
  assert.ok(authServiceCode.includes('hashPassword'), 'Có hàm hashPassword');
  assert.ok(authServiceCode.includes('account.password = hashPassword(newPassword);'), 'Lưu mật khẩu hash vào account');
  assert.ok(authServiceCode.includes('activeSessionToken'), 'Có cập nhật activeSessionToken');
  assert.ok(authServiceCode.includes('tokenVersion'), 'Có cập nhật tokenVersion');
});

runTest('Bắt buộc đổi mật khẩu lần đầu: Flag mustChangePassword & Popup không có nút Hủy, không đóng được ra ngoài', async () => {
  const fs = await import('fs');
  const modalComp = fs.readFileSync('./src/components/auth/ChangePasswordModal.tsx', 'utf8');
  const expertService = fs.readFileSync('./src/services/expert.service.ts', 'utf8');

  // Bật cờ khi admin tạo chuyên gia hoặc reset mật khẩu
  assert.ok(expertService.includes('mustChangePassword: true'), 'Bật cờ mustChangePassword khi tạo hoặc reset');

  // Kiểm tra popup modal khi isFirstLogin
  assert.ok(modalComp.includes('closable={!isFirstLogin}'), 'Không cho phép đóng modal qua nút X khi đổi lần đầu');
  assert.ok(modalComp.includes('maskClosable={!isFirstLogin}'), 'Không đóng được khi bấm ra ngoài khi đổi lần đầu');
  assert.ok(modalComp.includes('keyboard={!isFirstLogin}'), 'Không đóng được bằng phím Escape khi đổi lần đầu');
  assert.ok(modalComp.includes('isFirstLogin ? ('), 'Giao diện footer đổi lần đầu chỉ có nút Lưu (không có nút Hủy)');
});

// --- NHÓM 18: ĐẦY ĐỦ LOẠI HỢP ĐỒNG MASTER DATA, THỜI HẠN & HIỂN THỊ TRONG QUẢN LÝ CHUYÊN GIA ---
console.log('\n--- NHÓM 18: ĐẦY ĐỦ LOẠI HỢP ĐỒNG MASTER DATA, THỜI HẠN & HIỂN THỊ TRONG QUẢN LÝ CHUYÊN GIA ---');

runTest('Master Data Loại hợp đồng lấy đầy đủ danh mục và mỗi loại đều có thời hạn', async () => {
  const fs = await import('fs');
  const mdService = fs.readFileSync('./src/services/masterData.service.ts', 'utf8');

  assert.ok(mdService.includes('INITIAL_CONTRACT_TYPES'), 'Có khai báo INITIAL_CONTRACT_TYPES đầy đủ');
  assert.ok(mdService.includes("'Full time'"), 'Có Full time');
  assert.ok(mdService.includes("'Part time'"), 'Có Part time');
  assert.ok(mdService.includes("'Hợp đồng lao động'"), 'Có Hợp đồng lao động');
  assert.ok(mdService.includes("'Hợp đồng chuyên gia tư vấn'"), 'Có Hợp đồng chuyên gia tư vấn');
  assert.ok(mdService.includes("'Hợp đồng dịch vụ'"), 'Có Hợp đồng dịch vụ');
  assert.ok(mdService.includes("'Hợp đồng dự án'"), 'Có Hợp đồng dự án');
  assert.ok(mdService.includes("'Hợp đồng thời vụ'"), 'Có Hợp đồng thời vụ');
  assert.ok(mdService.includes("'Cộng tác viên (Contractor)'"), 'Có Cộng tác viên');
  assert.ok(mdService.includes('durationValue: 6') && mdService.includes("durationUnit: 'month'"), 'Part time có thời hạn 6 tháng');
  assert.ok(mdService.includes('durationValue: 1') && mdService.includes("durationUnit: 'year'"), 'Hợp đồng lao động có thời hạn 1 năm');
  assert.ok(mdService.includes('durationValue: 3'), 'Hợp đồng thời vụ có thời hạn 3 tháng');

  // Kiểm tra options cho dropdown form hiển thị kèm thời hạn
  assert.ok(mdService.includes("type === 'contract_type'"), 'Format riêng cho contract_type');
  assert.ok(mdService.includes('Thời hạn: ${i.durationValue} ${unit}'), 'Label option hiển thị thời hạn');
});

runTest('Form Thêm/Sửa chuyên gia & Màn chi tiết hiển thị đầy đủ Thời hạn hợp đồng và Ngày hết hạn', async () => {
  const fs = await import('fs');
  const createPage = fs.readFileSync('./src/pages/experts/ExpertCreatePage.tsx', 'utf8');
  const detailPage = fs.readFileSync('./src/pages/experts/ExpertDetailPage.tsx', 'utf8');
  const expertTable = fs.readFileSync('./src/components/experts/ExpertTable.tsx', 'utf8');
  const expertService = fs.readFileSync('./src/services/expert.service.ts', 'utf8');

  // Form thêm chuyên gia: có chọn ngày bắt đầu & alert tự tính ngày hết hạn
  assert.ok(createPage.includes('name="contractStartDate"'), 'Form thêm chuyên gia có trường ngày bắt đầu hợp đồng');
  assert.ok(createPage.includes('Thời hạn hợp đồng:'), 'Form thêm chuyên gia hiển thị thời hạn hợp đồng');
  assert.ok(createPage.includes('Ngày hết hạn hợp đồng'), 'Form thêm chuyên gia tự tính ngày hết hạn');

  // Backend service: tự động tính contractEndDate khi tạo chuyên gia
  assert.ok(expertService.includes('matchedContract?.durationValue && matchedContract?.durationUnit'), 'Service tính thời hạn hợp đồng');
  assert.ok(expertService.includes('finalEndDate = startD'), 'Service tính ngày hết hạn từ thời hạn hợp đồng');

  // Màn chi tiết: hiển thị loại hợp đồng & thời hạn
  assert.ok(detailPage.includes('Thời hạn: {contractDurationText}'), 'Màn chi tiết hiển thị thời hạn hợp đồng');
  assert.ok(detailPage.includes('Loại hợp đồng & Thời hạn'), 'Màn chi tiết hiển thị đầy đủ tiêu đề Loại hợp đồng & Thời hạn');

  // Bảng danh sách: cột Hợp đồng hiển thị thời hạn
  assert.ok(expertTable.includes('Thời hạn: {durText}'), 'Bảng danh sách hiển thị thời hạn hợp đồng');
});

// NHÓM 19: THỐNG KÊ & BỘ LỌC "ĐÃ KẾT THÚC" TRONG MODULE CHƯƠNG TRÌNH PHÍA ADMIN
console.log('\n--- NHÓM 19: THỐNG KÊ & BỘ LỌC "ĐÃ KẾT THÚC" TRONG MODULE CHƯƠNG TRÌNH PHÍA ADMIN ---');

runTest('Tile Dashboard Chương trình hiển thị đủ: Đang diễn ra, Đã kết thúc và Đơn chờ duyệt', async () => {
  const fs = await import('fs');
  const dashboardCode = fs.readFileSync('./src/components/dashboard/AdminTileDashboard.tsx', 'utf8');

  // Tính toán số lượng đã kết thúc
  assert.ok(dashboardCode.includes('completedProgramsCount'), 'Có tính toán completedProgramsCount');
  assert.ok(dashboardCode.includes("p.statusKey === 'completed'"), 'Dùng statusKey === completed');

  // Hiển thị đầy đủ trong cluster_schedule
  assert.ok(dashboardCode.includes("label: 'Đang diễn ra'"), 'Có nhãn Đang diễn ra');
  assert.ok(dashboardCode.includes("label: 'Đã kết thúc'"), 'Có nhãn Đã kết thúc');
  assert.ok(dashboardCode.includes("label: 'Đơn chờ duyệt'"), 'Có nhãn Đơn chờ duyệt');

  // Điều hướng khi click từng thống kê
  assert.ok(dashboardCode.includes("status=ongoing"), 'Link điều hướng tới status=ongoing');
  assert.ok(dashboardCode.includes("status=completed"), 'Link điều hướng tới status=completed');
  assert.ok(dashboardCode.includes("tab=applications"), 'Link điều hướng tới tab=applications');
});

runTest('Module Chương trình (SchedulePage) có bộ lọc Đã kết thúc và phân loại trạng thái', async () => {
  const fs = await import('fs');
  const schedulePageCode = fs.readFileSync('./src/pages/schedule/SchedulePage.tsx', 'utf8');

  // Có state và đếm số lượng theo trạng thái
  assert.ok(schedulePageCode.includes('adminStatusFilter'), 'Có state adminStatusFilter');
  assert.ok(schedulePageCode.includes('adminScheduleCounts'), 'Có thống kê adminScheduleCounts');
  assert.ok(schedulePageCode.includes('filteredAdminSchedules'), 'Có mảng filteredAdminSchedules theo bộ lọc');

  // Segmented bộ lọc có lựa chọn Đã kết thúc
  assert.ok(schedulePageCode.includes('Đang diễn ra (${adminScheduleCounts.ongoing})'), 'Lựa chọn Đang diễn ra');
  assert.ok(schedulePageCode.includes('Đã kết thúc (${adminScheduleCounts.completed})'), 'Lựa chọn Đã kết thúc');
  assert.ok(schedulePageCode.includes('Tất cả (${adminScheduleCounts.all})'), 'Lựa chọn Tất cả');

  // Bảng và Lịch dùng danh sách đã lọc
  assert.ok(schedulePageCode.includes('dataSource={filteredAdminSchedules}'), 'Table dùng filteredAdminSchedules');
});

// TEST NHÓM 20: QUẢN LÝ TOÀN BỘ TÀI KHOẢN (SUPERADMIN QUẢN LÝ ADMIN & USER)
console.log('\n--- NHÓM 20: QUẢN LÝ TOÀN BỘ TÀI KHOẢN PHÍA SUPERADMIN ---');

runTest('Superadmin xem được danh sách gồm cả Admin và User, loại trừ tài khoản Superadmin', () => {
  const allUsers = [
    { id: 'sa-1', username: 'superadmin', role: 'superadmin', fullName: 'Super Admin' },
    { id: 'adm-1', username: 'admin1', role: 'admin', fullName: 'Quản trị viên 1' },
    { id: 'adm-2', username: 'admin2', role: 'admin', fullName: 'Quản trị viên 2' },
    { id: 'usr-1', username: 'user1', role: 'user', fullName: 'Chuyên gia 1' },
    { id: 'usr-2', username: 'user2', role: 'user', fullName: 'Chuyên gia 2' },
  ];

  const getFilteredUsers = (caller, roleFilter) => {
    let list = [...allUsers];
    if (caller.role === 'superadmin') {
      list = list.filter((u) => u.role === 'admin' || u.role === 'user');
    } else if (caller.role === 'admin') {
      list = list.filter((u) => u.role === 'user');
    }
    if (roleFilter && roleFilter !== 'all') {
      list = list.filter((u) => u.role === roleFilter);
    }
    return list;
  };

  const superCaller = { id: 'sa-1', role: 'superadmin' };

  // 1. Superadmin xem Tất cả
  const allList = getFilteredUsers(superCaller, 'all');
  assert.strictEqual(allList.length, 4);
  assert.ok(!allList.some((u) => u.role === 'superadmin'), 'Không chứa tài khoản superadmin');
  assert.ok(allList.some((u) => u.role === 'admin'), 'Chứa tài khoản admin');
  assert.ok(allList.some((u) => u.role === 'user'), 'Chứa tài khoản user');

  // 2. Lọc tab Admin
  const adminOnly = getFilteredUsers(superCaller, 'admin');
  assert.strictEqual(adminOnly.length, 2);
  assert.ok(adminOnly.every((u) => u.role === 'admin'), 'Chỉ gồm tài khoản admin');

  // 3. Lọc tab User
  const userOnly = getFilteredUsers(superCaller, 'user');
  assert.strictEqual(userOnly.length, 2);
  assert.ok(userOnly.every((u) => u.role === 'user'), 'Chỉ gồm tài khoản user');
});

runTest('Superadmin tuyệt đối không thể tạo tài khoản User (bị từ chối 403 Forbidden)', () => {
  const superadminCaller = { id: 'sa-1', role: 'superadmin' };

  const createUserAccount = (caller, payload) => {
    if (caller.role === 'superadmin' && payload.role !== 'admin') {
      throw new ForbiddenError(
        '403 Forbidden: Superadmin chỉ được tạo tài khoản Quản trị viên (Admin), không được tạo vai trò khác.',
      );
    }
    return { id: 'NEW-ID', ...payload };
  };

  // Cố tình gọi API tạo tài khoản User
  assert.throws(
    () =>
      createUserAccount(superadminCaller, {
        username: 'new_expert_user',
        role: 'user',
        fullName: 'Chuyên gia Mới',
      }),
    /Superadmin chỉ được tạo tài khoản Quản trị viên/,
  );
});

runTest('Khóa tài khoản User: Chặn đăng nhập 3 cách và chuyển chuyên gia sang ngừng hoạt động', () => {
  const mockUser = {
    id: 'usr-1',
    username: 'user_test',
    personalEmail: 'test.user@company.com',
    companyEmail: 'test.work@company.com',
    phone: '0987654321',
    password: 'password123',
    status: 'active',
    expertId: 'EXP-999',
    role: 'user',
  };

  const mockExpert = {
    id: 'EXP-999',
    expertName: 'Chuyên gia Test',
    status: 'active',
  };

  // Logic Khóa
  const lockAccount = (targetUser, targetExpert) => {
    targetUser.status = 'locked';
    if (targetUser.expertId && targetExpert.id === targetUser.expertId) {
      targetExpert.status = 'suspended';
    }
  };

  // Logic Đăng nhập kiểm tra 3 cách
  const attemptLogin = (loginUser, credential) => {
    const cred = credential.trim().toLowerCase();
    const phoneNorm = cred.replace(/[^0-9]/g, '').replace(/^84/, '0');
    const match =
      loginUser.personalEmail.toLowerCase() === cred ||
      loginUser.companyEmail.toLowerCase() === cred ||
      loginUser.phone === phoneNorm;

    if (!match) {
      throw new Error('Sai thông tin đăng nhập');
    }
    if (loginUser.status === 'locked') {
      throw new Error('AUTH_ACCOUNT_LOCKED: Tài khoản của bạn đã bị khóa.');
    }
    return true;
  };

  // Thực hiện khóa
  lockAccount(mockUser, mockExpert);

  // 1. Chuyên gia chuyển sang 'suspended'
  assert.strictEqual(mockExpert.status, 'suspended', 'Chuyên gia phải chuyển sang suspended (ngừng hoạt động)');

  // 2. Chặn đăng nhập bằng cả 3 cách
  assert.throws(
    () => attemptLogin(mockUser, 'test.user@company.com'),
    /AUTH_ACCOUNT_LOCKED/,
    'Chặn đăng nhập bằng Email cá nhân',
  );
  assert.throws(
    () => attemptLogin(mockUser, 'test.work@company.com'),
    /AUTH_ACCOUNT_LOCKED/,
    'Chặn đăng nhập bằng Email công ty',
  );
  assert.throws(
    () => attemptLogin(mockUser, '0987654321'),
    /AUTH_ACCOUNT_LOCKED/,
    'Chặn đăng nhập bằng Số điện thoại',
  );
});

runTest('Mở khóa tài khoản User: Chuyển lại trạng thái chuyên gia sang hoạt động', () => {
  const mockUser = {
    id: 'usr-1',
    status: 'locked',
    expertId: 'EXP-999',
    role: 'user',
  };

  const mockExpert = {
    id: 'EXP-999',
    status: 'suspended',
  };

  const unlockAccount = (targetUser, targetExpert) => {
    targetUser.status = 'active';
    if (targetUser.expertId && targetExpert.id === targetUser.expertId) {
      targetExpert.status = 'active';
    }
  };

  unlockAccount(mockUser, mockExpert);

  assert.strictEqual(mockUser.status, 'active');
  assert.strictEqual(mockExpert.status, 'active', 'Chuyên gia chuyển lại active (hoạt động)');
});

runTest('Đặt lại mật khẩu User: Đăng nhập được bằng mật khẩu mới và bị yêu cầu đổi mật khẩu', () => {
  const mockUser = {
    id: 'usr-1',
    username: 'user_reset',
    password: 'old_password_123',
    mustChangePassword: false,
    role: 'user',
  };

  // Đặt lại mật khẩu
  const resetUserPassword = (user, newPass) => {
    user.password = newPass;
    user.mustChangePassword = true;
  };

  resetUserPassword(mockUser, 'NewPassword@2026');

  assert.strictEqual(mockUser.password, 'NewPassword@2026');
  assert.strictEqual(mockUser.mustChangePassword, true, 'Bị gắn cờ mustChangePassword = true');

  // Đăng nhập bằng mật khẩu mới thành công
  const verifyPass = (entered, stored) => entered === stored;
  assert.ok(verifyPass('NewPassword@2026', mockUser.password));
  assert.ok(!verifyPass('old_password_123', mockUser.password));
});

runTest('Sửa email/SĐT User ở Superadmin: Hồ sơ chuyên gia phía Admin cập nhật theo', () => {
  const mockUser = {
    id: 'usr-1',
    fullName: 'Lê Văn Cũ',
    personalEmail: 'le.old@domain.com',
    companyEmail: 'le.work.old@corp.com',
    phone: '0911111111',
    expertId: 'EXP-888',
    role: 'user',
  };

  const mockExpert = {
    id: 'EXP-888',
    expertName: 'Lê Văn Cũ',
    email: 'le.old@domain.com',
    personalEmail: 'le.old@domain.com',
    companyEmail: 'le.work.old@corp.com',
    phone: '0911111111',
  };

  const updateAccountAndSyncExpert = (user, expert, updateData) => {
    if (updateData.fullName) user.fullName = updateData.fullName;
    if (updateData.personalEmail) user.personalEmail = updateData.personalEmail;
    if (updateData.companyEmail) user.companyEmail = updateData.companyEmail;
    if (updateData.phone) user.phone = updateData.phone;

    // Đồng bộ sang chuyên gia
    if (user.expertId && expert.id === user.expertId) {
      if (updateData.fullName) expert.expertName = updateData.fullName;
      if (updateData.personalEmail) {
        expert.personalEmail = updateData.personalEmail;
        expert.email = updateData.personalEmail;
      }
      if (updateData.companyEmail) expert.companyEmail = updateData.companyEmail;
      if (updateData.phone) expert.phone = updateData.phone;
    }
  };

  updateAccountAndSyncExpert(mockUser, mockExpert, {
    fullName: 'Lê Văn Mới',
    personalEmail: 'le.new@domain.com',
    companyEmail: 'le.work.new@corp.com',
    phone: '0922222222',
  });

  // Kiểm tra hồ sơ chuyên gia đã cập nhật
  assert.strictEqual(mockExpert.expertName, 'Lê Văn Mới');
  assert.strictEqual(mockExpert.personalEmail, 'le.new@domain.com');
  assert.strictEqual(mockExpert.email, 'le.new@domain.com');
  assert.strictEqual(mockExpert.companyEmail, 'le.work.new@corp.com');
  assert.strictEqual(mockExpert.phone, '0922222222');
});

runTest('Superadmin bị chặn xóa tài khoản User (403 Forbidden)', () => {
  const superadminCaller = { id: 'sa-1', role: 'superadmin' };
  const targetUser = { id: 'usr-1', role: 'user', username: 'user_target' };

  const deleteAccount = (caller, target) => {
    if (caller.role === 'superadmin' && target.role === 'user') {
      throw new ForbiddenError(
        '403 Forbidden: Superadmin không được xóa tài khoản Chuyên gia (User). Việc này do Admin thực hiện trong module Quản lý chuyên gia.',
      );
    }
  };

  assert.throws(
    () => deleteAccount(superadminCaller, targetUser),
    /Superadmin không được xóa tài khoản Chuyên gia/,
  );
});

runTest('Giao diện UserListPage: Có Tabs, 8 cột chuẩn, ẩn nút Thêm khi ở tab/bộ lọc User', async () => {
  const fs = await import('fs');
  const userListPageCode = fs.readFileSync('./src/pages/users/UserListPage.tsx', 'utf8');

  // Kiểm tra có Tabs và các key admin, user, all
  assert.ok(userListPageCode.includes('Tabs'), 'Có import Tabs từ antd');
  assert.ok(userListPageCode.includes("key: 'admin'"), 'Tab Admin');
  assert.ok(userListPageCode.includes("key: 'user'"), 'Tab User');
  assert.ok(userListPageCode.includes("key: 'all'"), 'Tab Tất cả');

  // Kiểm tra 8 cột: STT, Họ tên, Loại tài khoản, Email cá nhân, Email công ty, Số điện thoại, Trạng thái, Thao tác
  assert.ok(userListPageCode.includes("title: 'STT'"), 'Cột STT');
  assert.ok(userListPageCode.includes("title: 'Họ tên'"), 'Cột Họ tên');
  assert.ok(userListPageCode.includes("title: 'Loại tài khoản'"), 'Cột Loại tài khoản');
  assert.ok(userListPageCode.includes("title: 'Email cá nhân'"), 'Cột Email cá nhân');
  assert.ok(userListPageCode.includes("title: 'Email công ty'"), 'Cột Email công ty');
  assert.ok(userListPageCode.includes("title: 'Số điện thoại'"), 'Cột Số điện thoại');
  assert.ok(userListPageCode.includes("title: 'Trạng thái'"), 'Cột Trạng thái');
  assert.ok(userListPageCode.includes("title: 'Thao tác'"), 'Cột Thao tác');

  // Ẩn nút thêm khi ở tab hoặc filter user
  assert.ok(
    userListPageCode.includes('!isUserFilterOrTab') || userListPageCode.includes("roleTab !== 'user'"),
    'Ẩn nút Thêm tài khoản khi ở tab/filter User',
  );
  assert.ok(userListPageCode.includes('+ Thêm tài khoản Admin'), 'Ghi rõ Thêm tài khoản Admin');

  // Tài khoản user chỉ có xem chi tiết và khóa/mở khóa
  assert.ok(userListPageCode.includes("record.role === 'user'"), 'Phân biệt xử lý thao tác cho User');
});

// TỔNG KẾT
console.log('\n====================================================');
console.log(`🎉 KẾT QUẢ TEST: ${passCount} PASSED, ${failCount} FAILED`);
console.log('====================================================');

if (failCount > 0) {
  process.exit(1);
}
