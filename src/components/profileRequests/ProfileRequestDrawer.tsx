import {
  AuditOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  FileTextOutlined,
  HistoryOutlined,
  StopOutlined,
  UserOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Avatar,
  Button,
  Card,
  Descriptions,
  Drawer,
  Input,
  Modal,
  Skeleton,
  Space,
  Table,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ADMIN_CHANGE_REQUESTS_KEY,
  CHANGE_REQUEST_DETAIL_KEY,
  PENDING_REQUESTS_COUNT_KEY,
  useApproveChangeRequest,
  useChangeRequest,
  useCodes,
  useRequestSupplement,
} from '../../hooks';
import { normalizeCodeValue } from '../../services/expert.service';
import type { ExpertCodeItem } from '../../types/expert';
import type {
  ProfileChangeRequest,
  ProfileRequestConflict,
  ProfileRequestStatus,
} from '../../types/profileRequest';
import { ProfileRequestDiffTable } from './ProfileRequestDiffTable';
import { RejectRequestModal } from './RejectRequestModal';

const { Text, Paragraph } = Typography;

export interface ProfileRequestDrawerProps {
  open: boolean;
  requestId: string | null;
  onClose: () => void;
  onApproveSuccess?: (request: ProfileChangeRequest) => void;
  onRejectSuccess?: (request: ProfileChangeRequest) => void;
  initialAction?: 'approve' | 'reject';
}

/**
 * Component Drawer chi tiết yêu cầu thay đổi hồ sơ chuyên gia:
 * - Hiển thị thông tin người gửi, chuyên gia liên kết, ngày gửi, ghi chú
 * - Cảnh báo xung đột dữ liệu (conflicts) với bảng 3 cột chi tiết
 * - Bảng so sánh khác biệt (ProfileRequestDiffTable) với icon cảnh báo trên dòng xung đột
 * - Thao tác Duyệt (kèm cảnh báo ghi đè nếu có conflict) và Từ chối (Modal bắt buộc nhập lý do)
 * - Tách độc lập, tái sử dụng được ở trang Danh sách yêu cầu và Chi tiết chuyên gia
 */
export const ProfileRequestDrawer: React.FC<ProfileRequestDrawerProps> = ({
  open,
  requestId,
  onClose,
  onApproveSuccess,
  onRejectSuccess,
  initialAction,
}) => {
  const { token } = theme.useToken();
  const { notification } = App.useApp();
  const queryClient = useQueryClient();

  // Truy vấn chi tiết yêu cầu kèm expert và conflicts
  const {
    data: detail,
    isLoading,
    isError,
    error,
    refetch,
  } = useChangeRequest(open && requestId ? requestId : undefined);

  const { data: allCodes = [] } = useCodes();

  // State điều khiển Modal Phê duyệt, Từ chối & Bổ sung
  const [isApproveModalOpen, setIsApproveModalOpen] = useState<boolean>(false);
  const [approveNote, setApproveNote] = useState<string>('');
  const [isRejectModalOpen, setIsRejectModalOpen] = useState<boolean>(false);
  const [isSupplementModalOpen, setIsSupplementModalOpen] = useState<boolean>(false);
  const [supplementNote, setSupplementNote] = useState<string>('');

  // Mutation
  const approveMutation = useApproveChangeRequest();
  const supplementMutation = useRequestSupplement();

  // Tự động mở modal phê duyệt hoặc từ chối nếu có initialAction
  useEffect(() => {
    if (open && detail?.status === 'pending') {
      if (initialAction === 'approve') {
        setIsApproveModalOpen(true);
      } else if (initialAction === 'reject') {
        setIsRejectModalOpen(true);
      }
    } else if (!open) {
      setIsApproveModalOpen(false);
      setIsRejectModalOpen(false);
      setIsSupplementModalOpen(false);
      setApproveNote('');
      setSupplementNote('');
    }
  }, [open, initialAction, detail?.status]);

  const isPending = detail?.status === 'pending';
  const conflicts = detail?.conflicts || [];
  const hasConflicts = conflicts.length > 0;
  const conflictFieldNames = conflicts.map((c) => c.field);

  // Xử lý Phê duyệt yêu cầu
  const handleConfirmApprove = async () => {
    if (!detail) return;

    try {
      const updated = await approveMutation.mutateAsync({
        requestId: detail.id,
        reviewNote: approveNote.trim() || undefined,
      });

      notification.success({
        message: 'Phê duyệt thành công',
        description: `Yêu cầu ${detail.id} đã được chấp thuận và áp dụng vào hồ sơ chuyên gia ${detail.expertName || ''}.`,
      });

      setIsApproveModalOpen(false);
      setApproveNote('');
      onApproveSuccess?.(updated);
      onClose();
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Đã có lỗi xảy ra.';
      notification.error({
        message: 'Phê duyệt thất bại',
        description: errMsg,
      });

      // Tự động làm mới dữ liệu để cập nhật trạng thái mới nhất từ server
      queryClient.invalidateQueries({ queryKey: ADMIN_CHANGE_REQUESTS_KEY });
      queryClient.invalidateQueries({ queryKey: PENDING_REQUESTS_COUNT_KEY });
      queryClient.invalidateQueries({ queryKey: [...CHANGE_REQUEST_DETAIL_KEY, detail.id] });
      refetch();
    }
  };

  // Xử lý Yêu cầu bổ sung thông tin
  const handleConfirmSupplement = async () => {
    if (!detail) return;
    if (!supplementNote.trim()) {
      notification.error({
        message: 'Lỗi kiểm tra',
        description: 'Vui lòng nhập nội dung yêu cầu bổ sung thông tin!',
      });
      return;
    }

    try {
      await supplementMutation.mutateAsync({
        requestId: detail.id,
        supplementNote: supplementNote.trim(),
      });

      notification.success({
        message: 'Đã gửi yêu cầu bổ sung',
        description: `Yêu cầu ${detail.id} đã chuyển trạng thái thành "Yêu cầu bổ sung".`,
      });

      setIsSupplementModalOpen(false);
      setSupplementNote('');
      onClose();
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Đã có lỗi xảy ra.';
      notification.error({
        message: 'Thao tác thất bại',
        description: errMsg,
      });
    }
  };

  // Helper render Tag trạng thái
  const renderStatusTag = (status?: ProfileRequestStatus) => {
    switch (status) {
      case 'pending':
        return (
          <Tag color="processing" icon={<ClockCircleOutlined />}>
            Chờ duyệt
          </Tag>
        );
      case 'approved':
        return (
          <Tag color="success" icon={<CheckCircleOutlined />}>
            Đã duyệt
          </Tag>
        );
      case 'rejected':
        return (
          <Tag color="error" icon={<CloseCircleOutlined />}>
            Từ chối
          </Tag>
        );
      case 'supplement_required':
        return (
          <Tag color="warning" icon={<WarningOutlined />}>
            Yêu cầu bổ sung
          </Tag>
        );
      case 'cancelled':
        return (
          <Tag color="default" icon={<StopOutlined />}>
            Đã rút / Hủy
          </Tag>
        );
      default:
        return <Tag>{status || '—'}</Tag>;
    }
  };

  // Cấu hình bảng hiển thị chi tiết các trường xung đột
  const conflictColumns: ColumnsType<ProfileRequestConflict> = [
    {
      title: 'Trường thông tin',
      key: 'field',
      width: 170,
      render: (_, r) => (
        <div>
          <Text strong>{r.label}</Text>
          <div>
            <Text type="secondary" style={{ fontSize: 11 }}>
              ({r.field})
            </Text>
          </div>
        </div>
      ),
    },
    {
      title: 'Giá trị lúc user gửi',
      key: 'oldValue',
      render: (_, r) => (
        <div style={{ color: '#8c8c8c' }}>
          {typeof r.oldValue === 'object' ? JSON.stringify(r.oldValue) : String(r.oldValue ?? '(Trống)')}
        </div>
      ),
    },
    {
      title: 'Giá trị hiện tại của chuyên gia',
      key: 'currentValue',
      render: (_, r) => (
        <div style={{ color: token.colorWarningText, fontWeight: 600 }}>
          {typeof r.currentValue === 'object'
            ? JSON.stringify(r.currentValue)
            : String(r.currentValue ?? '(Trống)')}
        </div>
      ),
    },
    {
      title: 'Giá trị user đề xuất',
      key: 'newValue',
      render: (_, r) => (
        <div style={{ color: token.colorPrimary, fontWeight: 600 }}>
          {typeof r.newValue === 'object' ? JSON.stringify(r.newValue) : String(r.newValue ?? '(Trống)')}
        </div>
      ),
    },
  ];

  return (
    <>
      <Drawer
        title={
          <Space>
            <AuditOutlined style={{ color: token.colorPrimary }} />
            <span>
              Chi tiết yêu cầu cập nhật hồ sơ {detail ? `(${detail.id})` : requestId ? `(${requestId})` : ''}
            </span>
            {detail && renderStatusTag(detail.status)}
          </Space>
        }
        open={open}
        onClose={onClose}
        width={840}
        destroyOnClose
        extra={
          <Space>
            {isPending && (
              <>
                <Button danger onClick={() => setIsRejectModalOpen(true)}>
                  Từ chối
                </Button>
                <Button
                  style={{ color: '#d46b08', borderColor: '#ffd591', backgroundColor: '#fffbe6' }}
                  onClick={() => setIsSupplementModalOpen(true)}
                >
                  Yêu cầu bổ sung
                </Button>
                <Button type="primary" onClick={() => setIsApproveModalOpen(true)}>
                  Phê duyệt
                </Button>
              </>
            )}
          </Space>
        }
      >
        {/* 1. Trạng thái Loading */}
        {isLoading && (
          <div style={{ padding: '16px 0' }}>
            <Skeleton active avatar paragraph={{ rows: 10 }} />
          </div>
        )}

        {/* 2. Trạng thái Error */}
        {isError && (
          <Alert
            type="error"
            showIcon
            message="Không thể tải chi tiết yêu cầu"
            description={error instanceof Error ? error.message : 'Đã có lỗi xảy ra.'}
            action={<Button onClick={() => refetch()}>Thử lại</Button>}
            style={{ marginBottom: 16, borderRadius: 8 }}
          />
        )}

        {/* 3. Nội dung chi tiết */}
        {!isLoading && !isError && detail && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Card thông tin định danh & Người gửi */}
            <Card bordered={false} size="small" style={{ backgroundColor: '#fafafa', borderRadius: 8 }}>
              <Descriptions size="small" column={{ xs: 1, sm: 2, md: 3 }}>
                <Descriptions.Item label="Chuyên gia liên kết">
                  <Link to={`/experts/${detail.expertId}`}>
                    <Text strong style={{ color: token.colorPrimary }}>
                      {detail.expertName || detail.expertId}
                    </Text>
                    <div>
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        Mã: {detail.expertId}
                      </Text>
                    </div>
                  </Link>
                </Descriptions.Item>

                <Descriptions.Item label="Người đề xuất">
                  <Space size={6}>
                    <Avatar size="small" icon={<UserOutlined />} style={{ backgroundColor: '#1677ff' }} />
                    <Text strong>{detail.requestedByUsername || detail.requestedBy}</Text>
                  </Space>
                </Descriptions.Item>

                <Descriptions.Item label="Ngày gửi yêu cầu">
                  <Text>{dayjs(detail.createdAt).format('DD/MM/YYYY HH:mm')}</Text>
                </Descriptions.Item>

                <Descriptions.Item label="Loại yêu cầu">
                  <Tag
                    color={detail.requestType === 'code_approval' ? 'purple' : 'blue'}
                    style={{ fontWeight: 600 }}
                  >
                    {detail.requestType === 'code_approval'
                      ? 'Phê duyệt bảng code'
                      : 'Phê duyệt hồ sơ chuyên gia'}
                  </Tag>
                </Descriptions.Item>

                <Descriptions.Item label="Số mục điều chỉnh">
                  <Tag color="purple" style={{ fontWeight: 600 }}>
                    {detail.requestType === 'code_approval'
                      ? `${detail.codeRows?.length || 0} dòng code`
                      : `${detail.changes?.length || 0} trường`}
                  </Tag>
                </Descriptions.Item>

                <Descriptions.Item label="Trạng thái hiện tại" span={2}>
                  {renderStatusTag(detail.status)}
                </Descriptions.Item>
              </Descriptions>

              {/* Ghi chú của người dùng khi gửi */}
              {detail.note && (
                <div
                  style={{
                    marginTop: 10,
                    padding: '8px 12px',
                    borderRadius: 6,
                    backgroundColor: '#fff',
                    border: '1px dashed #d9d9d9',
                  }}
                >
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Ghi chú từ chuyên gia:
                  </Text>
                  <div style={{ fontStyle: 'italic', marginTop: 2 }}>
                    &ldquo;{detail.note}&rdquo;
                  </div>
                </div>
              )}
            </Card>

            {/* Thông báo nếu có yêu cầu bổ sung */}
            {detail.status === 'supplement_required' && detail.supplementNote && (
              <Alert
                type="warning"
                showIcon
                icon={<WarningOutlined style={{ fontSize: 20 }} />}
                message="Yêu cầu bổ sung thông tin từ Quản trị viên"
                description={
                  <div style={{ marginTop: 4 }}>
                    <strong>Nội dung cần bổ sung:</strong>
                    <div style={{ marginTop: 2, fontStyle: 'italic', color: '#595959' }}>
                      &ldquo;{detail.supplementNote}&rdquo;
                    </div>
                  </div>
                }
                style={{ borderRadius: 8 }}
              />
            )}

            {/* Cảnh báo xung đột (chỉ khi có conflict và request đang pending) */}
            {hasConflicts && isPending && (
              <Alert
                type="warning"
                showIcon
                icon={<WarningOutlined style={{ fontSize: 20 }} />}
                message={
                  <Text strong style={{ fontSize: 14 }}>
                    Hồ sơ chuyên gia đã được chỉnh sửa sau khi yêu cầu này được gửi
                  </Text>
                }
                description={
                  <div style={{ marginTop: 8 }}>
                    <div style={{ marginBottom: 10 }}>
                      Phát hiện <strong>{conflicts.length} trường thông tin</strong> có giá trị hiện
                      tại của chuyên gia khác với giá trị lúc người dùng tạo yêu cầu. Nếu phê duyệt,
                      các giá trị hiện tại ở những trường này sẽ bị ghi đè.
                    </div>

                    <Table<ProfileRequestConflict>
                      rowKey="field"
                      columns={conflictColumns}
                      dataSource={conflicts}
                      pagination={false}
                      size="small"
                      bordered
                    />
                  </div>
                }
                style={{ borderRadius: 8 }}
              />
            )}

            {/* Bảng so sánh chi tiết các thay đổi (Diff Table) HOẶC Bảng duyệt code */}
            {detail.requestType === 'code_approval' && detail.codeRows && detail.codeRows.length > 0 ? (
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 8,
                  }}
                >
                  <Text strong style={{ fontSize: 15 }}>
                    Bảng Vai trò & Mã ngành nghề (Code) đề xuất ({detail.codeRows.length} dòng)
                  </Text>
                </div>

                <Table<ExpertCodeItem>
                  rowKey="id"
                  columns={[
                    {
                      title: 'STT',
                      key: 'stt',
                      width: 60,
                      align: 'center',
                      render: (_, __, i) => i + 1,
                    },
                    {
                      title: 'Tiêu chuẩn',
                      dataIndex: 'standard',
                      key: 'standard',
                      render: (s) => <Tag color="geekblue">{s}</Tag>,
                    },
                    {
                      title: 'Vai trò',
                      dataIndex: 'role',
                      key: 'role',
                      render: (r) => <Tag color="purple">{r}</Tag>,
                    },
                    {
                      title: 'Code',
                      dataIndex: 'code',
                      key: 'code',
                      render: (c) => {
                        const norm = normalizeCodeValue(c);
                        const matched = allCodes.find((item) => item.classCode === norm);
                        const name = matched?.vietnameseName || matched?.className;
                        return (
                          <Space>
                            <Tag color="gold" style={{ fontWeight: 600 }}>
                              {norm}
                            </Tag>
                            {name && (
                              <Text ellipsis style={{ fontSize: 13, maxWidth: 160 }} title={name}>
                                {name}
                              </Text>
                            )}
                          </Space>
                        );
                      },
                    },
                    {
                      title: 'Phương pháp đánh giá',
                      dataIndex: 'evaluationMethod',
                      key: 'evaluationMethod',
                    },
                    {
                      title: 'Diễn giải',
                      dataIndex: 'description',
                      key: 'description',
                      ellipsis: true,
                    },
                    {
                      title: 'Hồ sơ',
                      key: 'doc',
                      render: (_, r) =>
                        r.documentName ? (
                          <a href={r.documentUrl || '#'} target="_blank" rel="noreferrer">
                            <Space size={4}>
                              <FileTextOutlined style={{ color: '#1677ff' }} />
                              <Text ellipsis style={{ maxWidth: 120 }}>
                                {r.documentName}
                              </Text>
                            </Space>
                          </a>
                        ) : (
                          <Text type="secondary">—</Text>
                        ),
                    },
                  ]}
                  dataSource={detail.codeRows}
                  pagination={false}
                  size="small"
                  bordered
                />
              </div>
            ) : (
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 8,
                  }}
                >
                  <Text strong style={{ fontSize: 15 }}>
                    Bảng chi tiết các trường thông tin thay đổi
                  </Text>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Tô màu xanh: giá trị mới đề xuất; Tô màu vàng: phát hiện xung đột dữ liệu
                  </Text>
                </div>

                <ProfileRequestDiffTable
                  changes={detail.changes || []}
                  currentExpert={detail.expert}
                  conflictedFields={conflictFieldNames}
                  size="middle"
                />
              </div>
            )}

            {/* Lịch sử xử lý phê duyệt / từ chối (nếu không còn ở trạng thái pending) */}
            {detail.status !== 'pending' && (
              <Card
                bordered={false}
                size="small"
                title={
                  <Space>
                    <HistoryOutlined style={{ color: token.colorPrimary }} />
                    <span>Lịch sử xử lý yêu cầu</span>
                  </Space>
                }
                style={{ backgroundColor: '#fafafa', borderRadius: 8 }}
              >
                <Descriptions size="small" column={{ xs: 1, sm: 2 }}>
                  <Descriptions.Item label="Người xử lý">
                    <Text strong>{detail.reviewedBy || 'Quản trị viên'}</Text>
                  </Descriptions.Item>
                  <Descriptions.Item label="Thời gian xử lý">
                    {detail.reviewedAt ? dayjs(detail.reviewedAt).format('DD/MM/YYYY HH:mm') : '—'}
                  </Descriptions.Item>
                  <Descriptions.Item
                    label={detail.status === 'rejected' ? 'Lý do từ chối' : 'Ghi chú phản hồi'}
                    span={2}
                  >
                    <Text
                      type={detail.status === 'rejected' ? 'danger' : undefined}
                      style={{ fontWeight: detail.status === 'rejected' ? 600 : 400 }}
                    >
                      {detail.reviewNote || '(Không có ghi chú thêm)'}
                    </Text>
                  </Descriptions.Item>
                </Descriptions>
              </Card>
            )}
          </div>
        )}
      </Drawer>

      {/* Modal xác nhận phê duyệt (có cảnh báo ghi đè khi xung đột) */}
      <Modal
        title={
          <Space>
            <CheckCircleOutlined style={{ color: '#52c41a' }} />
            <span>Phê duyệt yêu cầu {detail ? `(${detail.id})` : ''}</span>
          </Space>
        }
        open={isApproveModalOpen}
        onCancel={() => {
          setIsApproveModalOpen(false);
          setApproveNote('');
        }}
        onOk={handleConfirmApprove}
        confirmLoading={approveMutation.isPending}
        okText="Xác nhận phê duyệt"
        cancelText="Hủy bỏ"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 8 }}>
          {hasConflicts ? (
            <Alert
              type="warning"
              showIcon
              icon={<WarningOutlined style={{ color: '#faad14' }} />}
              message="Cảnh báo ghi đè dữ liệu xung đột"
              description={
                <div>
                  Yêu cầu này có <strong>{conflicts.length} trường thông tin bị xung đột</strong>.
                  Duyệt sẽ ghi đè các giá trị hiện tại ở những trường xung đột bằng giá trị đề xuất
                  của chuyên gia. Bạn có chắc chắn muốn tiếp tục?
                </div>
              }
            />
          ) : (
            <Alert
              type="info"
              showIcon
              message="Áp dụng trực tiếp vào hồ sơ chuyên gia"
              description={`Toàn bộ ${detail?.changes?.length || 0} trường thay đổi sẽ được cập nhật vào hồ sơ chuyên gia và một bản ghi Activity sẽ được tự động lưu lại.`}
            />
          )}

          <div>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              Ghi chú phản hồi cho chuyên gia (tùy chọn):
            </Text>
            <Input.TextArea
              rows={3}
              placeholder="Nhập ghi chú phản hồi..."
              value={approveNote}
              onChange={(e) => setApproveNote(e.target.value)}
              disabled={approveMutation.isPending}
            />
          </div>
        </div>
      </Modal>

      {/* Modal từ chối yêu cầu (bắt buộc lý do 10-500 ký tự) */}
      <RejectRequestModal
        open={isRejectModalOpen}
        requestId={detail?.id || null}
        expertName={detail?.expertName}
        onCancel={() => setIsRejectModalOpen(false)}
        onSuccess={() => {
          setIsRejectModalOpen(false);
          if (detail) {
            onRejectSuccess?.({ ...detail, status: 'rejected' });
          }
          onClose();
        }}
      />

      {/* Modal yêu cầu bổ sung thông tin (bắt buộc nhập ghi chú) */}
      <Modal
        title={
          <Space>
            <WarningOutlined style={{ color: '#faad14' }} />
            <span>Yêu cầu chuyên gia bổ sung thông tin</span>
          </Space>
        }
        open={isSupplementModalOpen}
        onCancel={() => {
          setIsSupplementModalOpen(false);
          setSupplementNote('');
        }}
        onOk={handleConfirmSupplement}
        confirmLoading={supplementMutation.isPending}
        okText="Gửi yêu cầu bổ sung"
        cancelText="Hủy bỏ"
      >
        <div style={{ marginTop: 12 }}>
          <Paragraph type="secondary" style={{ fontSize: 13 }}>
            Vui lòng ghi rõ những tài liệu, chứng chỉ hoặc nội dung mà chuyên gia cần bổ sung thêm
            trước khi được phê duyệt chính thức.
          </Paragraph>
          <Input.TextArea
            rows={4}
            placeholder="Ví dụ: Bổ sung chứng chỉ đánh giá viên trưởng ISO 9001 và hợp đồng lao động..."
            value={supplementNote}
            onChange={(e) => setSupplementNote(e.target.value)}
            maxLength={500}
            showCount
          />
        </div>
      </Modal>
    </>
  );
};

export default ProfileRequestDrawer;
