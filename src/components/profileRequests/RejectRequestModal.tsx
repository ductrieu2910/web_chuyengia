import { ExclamationCircleOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Form, Input, Modal, Space, Typography } from 'antd';
import React, { useState } from 'react';
import {
  ADMIN_CHANGE_REQUESTS_KEY,
  CHANGE_REQUEST_DETAIL_KEY,
  PENDING_REQUESTS_COUNT_KEY,
  useRejectChangeRequest,
} from '../../hooks';

const { Text } = Typography;

export interface RejectRequestModalProps {
  open: boolean;
  requestId: string | null;
  expertName?: string;
  onCancel: () => void;
  onSuccess?: () => void;
}

/**
 * Modal từ chối yêu cầu cập nhật hồ sơ chuyên gia:
 * - Lý do từ chối là bắt buộc (required, trim, tối thiểu 10 ký tự, tối đa 500 ký tự, có đếm ký tự)
 * - Nút "Từ chối" bị disabled cho đến khi lý do thỏa mãn điều kiện
 * - Bắt và xử lý lỗi service (ví dụ lỗi 400 nếu request đã được admin khác xử lý trước đó)
 */
export const RejectRequestModal: React.FC<RejectRequestModalProps> = ({
  open,
  requestId,
  expertName,
  onCancel,
  onSuccess,
}) => {
  const { notification } = App.useApp();
  const queryClient = useQueryClient();
  const [reason, setReason] = useState<string>('');

  const rejectMutation = useRejectChangeRequest();

  const trimmed = reason.trim();
  const isValid = trimmed.length >= 10 && trimmed.length <= 500;

  const handleClose = () => {
    setReason('');
    onCancel();
  };

  const handleReject = async () => {
    if (!requestId || !isValid) return;

    try {
      await rejectMutation.mutateAsync({
        requestId,
        reason: trimmed,
      });

      notification.success({
        message: 'Đã từ chối yêu cầu',
        description: `Yêu cầu ${requestId} của chuyên gia ${expertName || ''} đã chuyển sang trạng thái Từ chối.`,
      });

      setReason('');
      onSuccess?.();
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Đã có lỗi xảy ra.';
      notification.error({
        message: 'Từ chối yêu cầu thất bại',
        description: errMsg,
      });

      // Tự động làm mới dữ liệu để đồng bộ trạng thái mới nhất từ server
      queryClient.invalidateQueries({ queryKey: ADMIN_CHANGE_REQUESTS_KEY });
      queryClient.invalidateQueries({ queryKey: PENDING_REQUESTS_COUNT_KEY });
      queryClient.invalidateQueries({ queryKey: [...CHANGE_REQUEST_DETAIL_KEY, requestId] });
    }
  };

  return (
    <Modal
      title={
        <Space>
          <ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />
          <span>Từ chối yêu cầu cập nhật hồ sơ {requestId ? `(${requestId})` : ''}</span>
        </Space>
      }
      open={open}
      onCancel={handleClose}
      footer={[
        <Button key="cancel" onClick={handleClose} disabled={rejectMutation.isPending}>
          Hủy bỏ
        </Button>,
        <Button
          key="submit"
          type="primary"
          danger
          disabled={!isValid}
          loading={rejectMutation.isPending}
          onClick={handleReject}
        >
          Xác nhận từ chối
        </Button>,
      ]}
      destroyOnClose
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 8 }}>
        <Alert
          type="warning"
          showIcon
          message="Hồ sơ chuyên gia sẽ giữ nguyên dữ liệu hiện tại"
          description={
            <div>
              Bạn đang từ chối yêu cầu của chuyên gia{' '}
              <strong>{expertName ? `${expertName} (${requestId})` : requestId}</strong>.
              Lý do từ chối sẽ được phản hồi trực tiếp để chuyên gia nắm rõ và điều chỉnh lại.
            </div>
          }
        />

        <Form layout="vertical">
          <Form.Item
            label={<Text strong>Lý do từ chối (bắt buộc)</Text>}
            required
            extra={
              <div style={{ marginTop: 4, fontSize: 12, color: '#8c8c8c' }}>
                {trimmed.length < 10 ? (
                  <Text type="danger">
                    Cần nhập tối thiểu 10 ký tự (hiện tại: {trimmed.length} ký tự).
                  </Text>
                ) : (
                  <span>Nêu cụ thể lý do từ chối (bằng cấp chưa chứng thực, sai thông tin...).</span>
                )}
              </div>
            }
          >
            <Input.TextArea
              rows={4}
              placeholder="Nhập lý do từ chối yêu cầu (tối thiểu 10 ký tự, tối đa 500 ký tự)..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              showCount
              disabled={rejectMutation.isPending}
            />
          </Form.Item>
        </Form>
      </div>
    </Modal>
  );
};

export default RejectRequestModal;
