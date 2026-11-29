import type { ProfileChangeRequest } from '../types/profileRequest';

/**
 * Danh sách yêu cầu thay đổi hồ sơ & phê duyệt bảng code khởi tạo mẫu (mock prototype):
 * - REQ-001: Profile update pending (EXP-001 / user1)
 * - REQ-002: Profile update approved (EXP-002 / user_ngoc)
 * - REQ-003: Profile update rejected (EXP-003 / user_long)
 * - REQ-004: Profile update cancelled (EXP-001 / user1)
 * - REQ-005: Code approval pending (EXP-002 / user_ngoc)
 * - REQ-006: Code approval supplement_required (EXP-004 / user_duc)
 */
export const initialMockProfileRequests: ProfileChangeRequest[] = [
  {
    id: 'REQ-001',
    requestType: 'profile_update',
    expertId: 'EXP-001',
    requestedBy: 'USR-005', // Tài khoản user1
    status: 'pending',
    changes: [
      {
        field: 'phone',
        label: 'Số điện thoại',
        oldValue: '0901234567',
        newValue: '0912345678',
      },
      {
        field: 'address',
        label: 'Địa chỉ',
        oldValue: 'Hà Nội',
        newValue: 'Tòa nhà Keangnam, Mễ Trì, Nam Từ Liêm, Hà Nội',
      },
    ],
    note: 'Cập nhật số điện thoại hotline mới và địa chỉ văn phòng đại diện tại Hà Nội',
    createdAt: '2026-10-03T09:00:00.000Z',
  },
  {
    id: 'REQ-002',
    requestType: 'profile_update',
    expertId: 'EXP-002',
    requestedBy: 'USR-006', // Tài khoản user_ngoc
    status: 'approved',
    changes: [
      {
        field: 'certifications',
        label: 'Chứng chỉ hành nghề',
        oldValue: ['CPA Vietnam'],
        newValue: ['CPA Vietnam', 'ACCA Certified 2026'],
      },
    ],
    note: 'Bổ sung chứng chỉ kiểm toán quốc tế ACCA vừa được cấp',
    reviewedBy: 'USR-001', // Super Admin duyệt
    reviewedAt: '2026-10-02T14:30:00.000Z',
    reviewNote: 'Hồ sơ chứng chỉ ACCA hợp lệ, đã đối chiếu bản scan gốc.',
    createdAt: '2026-10-01T10:15:00.000Z',
    updatedAt: '2026-10-02T14:30:00.000Z',
  },
  {
    id: 'REQ-003',
    requestType: 'profile_update',
    expertId: 'EXP-003',
    requestedBy: 'USR-007', // Tài khoản user_long
    status: 'rejected',
    changes: [
      {
        field: 'skills',
        label: 'Kỹ năng chuyên môn',
        oldValue: ['Tư vấn quản trị'],
        newValue: ['Tư vấn quản trị', 'Kiểm toán hệ thống AI'],
      },
    ],
    note: 'Thêm kỹ năng kiểm toán trí tuệ nhân tạo',
    reviewedBy: 'USR-002', // Admin 1 từ chối
    reviewedAt: '2026-09-30T16:00:00.000Z',
    reviewNote: 'Chưa có chứng chỉ hoặc dự án minh chứng cụ thể cho kỹ năng kiểm toán AI.',
    createdAt: '2026-09-29T08:30:00.000Z',
    updatedAt: '2026-09-30T16:00:00.000Z',
  },
  {
    id: 'REQ-004',
    requestType: 'profile_update',
    expertId: 'EXP-001',
    requestedBy: 'USR-005', // Tài khoản user1
    status: 'cancelled',
    changes: [
      {
        field: 'city',
        label: 'Tỉnh / Thành phố',
        oldValue: 'Hà Nội',
        newValue: 'Đà Nẵng',
      },
    ],
    note: 'Dự kiến chuyển công tác sang văn phòng Đà Nẵng (đã hủy do thay đổi kế hoạch)',
    createdAt: '2026-09-20T11:00:00.000Z',
    updatedAt: '2026-09-20T11:45:00.000Z',
  },
  {
    id: 'REQ-005',
    requestType: 'code_approval',
    expertId: 'EXP-002',
    requestedBy: 'USR-006',
    status: 'pending',
    changes: [],
    codeRows: [
      {
        id: 'cr-003',
        standard: 'ISO 9001',
        role: 'Chuyên gia tư vấn cấp cao',
        code: 'K6419 - Hoạt động trung gian tiền tệ khác',
        evaluationMethod: 'Thẩm định hồ sơ chứng chỉ CPA và kiểm toán nội bộ',
        interpretation: '12 năm kiểm toán báo cáo tài chính và rủi ro SOX',
        time: '2024 - 2027',
        documentName: 'Chung_Chi_CPA_Vietnam.pdf',
        documentUrl: 'https://storage.example.com/docs/cpa_002.pdf',
        status: 'pending',
      },
    ],
    note: 'Đề xuất phê duyệt mã ngành tài chính ngân hàng kèm minh chứng CPA',
    createdAt: '2026-10-04T11:20:00.000Z',
  },
  {
    id: 'REQ-006',
    requestType: 'code_approval',
    expertId: 'EXP-004',
    requestedBy: 'USR-005',
    status: 'supplement_required',
    changes: [],
    codeRows: [
      {
        id: 'cr-004',
        standard: 'ISO 27001',
        role: 'Chuyên gia kỹ thuật',
        code: 'J6202 - Tư vấn máy vi tính và quản trị hệ thống',
        evaluationMethod: 'Phỏng vấn kỹ thuật và chứng chỉ CEH',
        interpretation: 'Chuyên gia kiểm thử bảo mật ngân hàng và NCSC',
        time: '2024 - 2027',
        documentName: 'Chung_Chi_CEH_v12.pdf',
        status: 'supplement_required',
      },
    ],
    note: 'Đề xuất phê duyệt mã tư vấn máy vi tính ISO 27001',
    reviewedBy: 'USR-002',
    reviewedAt: '2026-10-04T15:00:00.000Z',
    supplementNote: 'Vui lòng bổ sung thêm báo cáo nghiệm thu 2 cuộc đánh giá thực tế gần nhất.',
    createdAt: '2026-10-04T08:00:00.000Z',
    updatedAt: '2026-10-04T15:00:00.000Z',
  },
];
