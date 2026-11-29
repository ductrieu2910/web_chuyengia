import { CheckCircleOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
import { App, Form, Input, Modal } from 'antd';
import { useState } from 'react';
import type { Expert } from '../types/expert';
import { useExpertMutations } from './useExpertMutations';

export interface UseExpertActionsOptions {
  onSuccess?: () => void;
  onDeleteSuccess?: () => void;
}

export function useExpertActions(options?: UseExpertActionsOptions) {
  const { notification, modal } = App.useApp();
  const mutations = useExpertMutations();

  // State cho Modal từ chối (Single)
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectTargetExpert, setRejectTargetExpert] = useState<Expert | null>(null);
  const [rejectForm] = Form.useForm();

  // State cho Modal tạm đình chỉ (Single hoặc Bulk)
  const [suspendModalOpen, setSuspendModalOpen] = useState(false);
  const [suspendTargetExpert, setSuspendTargetExpert] = useState<Expert | null>(null);
  const [suspendBulkIds, setSuspendBulkIds] = useState<string[]>([]);
  const [suspendOnDone, setSuspendOnDone] = useState<(() => void) | undefined>(undefined);
  const [suspendForm] = Form.useForm();

  // 1. Phê duyệt chuyên gia (Single)
  const handleApprove = (expert: Expert) => {
    modal.confirm({
      title: 'Phê duyệt chuyên gia (Approve Expert)',
      icon: <CheckCircleOutlined style={{ color: '#52c41a' }} />,
      content: `Bạn có chắc chắn muốn duyệt chuyên gia "${expert.expertName}"? Trạng thái sẽ được chuyển sang Hoạt động (Active).`,
      okText: 'Xác nhận duyệt',
      cancelText: 'Hủy',
      okButtonProps: { type: 'primary' },
      onOk: async () => {
        try {
          await mutations.approveExpert.mutateAsync(expert.id);
          notification.success({
            message: 'Phê duyệt thành công',
            description: `Hồ sơ chuyên gia "${expert.expertName}" đã được kích hoạt thành công.`,
          });
          options?.onSuccess?.();
        } catch (err) {
          notification.error({
            message: 'Phê duyệt thất bại',
            description:
              err instanceof Error ? err.message : 'Có lỗi xảy ra trong quá trình phê duyệt.',
          });
        }
      },
    });
  };

  // 2. Mở form Từ chối hồ sơ (Single)
  const handleReject = (expert: Expert) => {
    setRejectTargetExpert(expert);
    rejectForm.resetFields();
    setRejectModalOpen(true);
  };

  // Submit form Từ chối
  const submitReject = async () => {
    try {
      const values = await rejectForm.validateFields();
      if (!rejectTargetExpert) return;

      await mutations.rejectExpert.mutateAsync({
        id: rejectTargetExpert.id,
        reason: values.reason,
      });

      notification.success({
        message: 'Từ chối hồ sơ thành công',
        description: `Đã cập nhật trạng thái Từ chối cho chuyên gia "${rejectTargetExpert.expertName}".`,
      });

      setRejectModalOpen(false);
      setRejectTargetExpert(null);
      rejectForm.resetFields();
      options?.onSuccess?.();
    } catch (err) {
      if (err instanceof Error) {
        notification.error({
          message: 'Thao tác thất bại',
          description: err.message,
        });
      }
    }
  };

  // 3. Mở form Tạm đình chỉ (Single)
  const handleSuspend = (expert: Expert) => {
    setSuspendTargetExpert(expert);
    setSuspendBulkIds([]);
    setSuspendOnDone(undefined);
    suspendForm.resetFields();
    setSuspendModalOpen(true);
  };

  // Submit form Tạm đình chỉ (áp dụng cho cả Single và Bulk)
  const submitSuspend = async () => {
    try {
      const values = await suspendForm.validateFields();

      if (suspendBulkIds.length > 0) {
        // Tạm đình chỉ hàng loạt
        await mutations.bulkSuspend.mutateAsync({
          ids: suspendBulkIds,
          reason: values.reason,
        });

        notification.success({
          message: 'Tạm đình chỉ hàng loạt thành công',
          description: `Đã tạm đình chỉ ${suspendBulkIds.length} chuyên gia đã chọn.`,
        });

        suspendOnDone?.();
      } else if (suspendTargetExpert) {
        // Tạm đình chỉ chuyên gia đơn lẻ
        await mutations.suspendExpert.mutateAsync({
          id: suspendTargetExpert.id,
          reason: values.reason,
        });

        notification.success({
          message: 'Tạm đình chỉ thành công',
          description: `Chuyên gia "${suspendTargetExpert.expertName}" đã được chuyển sang trạng thái Tạm đình chỉ.`,
        });
      }

      setSuspendModalOpen(false);
      setSuspendTargetExpert(null);
      setSuspendBulkIds([]);
      setSuspendOnDone(undefined);
      suspendForm.resetFields();
      options?.onSuccess?.();
    } catch (err) {
      if (err instanceof Error) {
        notification.error({
          message: 'Thao tác thất bại',
          description: err.message,
        });
      }
    }
  };

  // 4. Xóa chuyên gia (Single - được gọi sau Popconfirm)
  const handleDelete = async (expert: Expert) => {
    try {
      const res = await mutations.deleteExpert.mutateAsync(expert.id);
      notification.success({
        message: 'Xóa hồ sơ thành công',
        description: (res as { lockedUser?: string })?.lockedUser
          ? `Hồ sơ chuyên gia "${expert.expertName}" đã được xóa. Tài khoản liên kết "${(res as { lockedUser?: string }).lockedUser}" đã bị khóa.`
          : `Hồ sơ chuyên gia "${expert.expertName}" đã được xóa khỏi hệ thống.`,
      });
      if (options?.onDeleteSuccess) {
        options.onDeleteSuccess();
      } else {
        options?.onSuccess?.();
      }
    } catch (err) {
      notification.error({
        message: 'Xóa thất bại',
        description: err instanceof Error ? err.message : 'Có lỗi xảy ra khi xóa hồ sơ.',
      });
    }
  };

  // 5. Phê duyệt hàng loạt (Bulk Approve)
  const handleBulkApprove = (selectedIds: string[], onDone?: () => void) => {
    if (selectedIds.length === 0) return;

    modal.confirm({
      title: 'Phê duyệt hàng loạt chuyên gia',
      icon: <CheckCircleOutlined style={{ color: '#52c41a' }} />,
      content: `Bạn có chắc chắn muốn phê duyệt ${selectedIds.length} chuyên gia đã chọn? Tất cả sẽ được chuyển sang trạng thái Hoạt động.`,
      okText: 'Xác nhận duyệt tất cả',
      cancelText: 'Hủy',
      okButtonProps: { type: 'primary' },
      onOk: async () => {
        try {
          await mutations.bulkApprove.mutateAsync(selectedIds);
          notification.success({
            message: 'Phê duyệt hàng loạt thành công',
            description: `Đã kích hoạt trạng thái Hoạt động cho ${selectedIds.length} chuyên gia.`,
          });
          onDone?.();
          options?.onSuccess?.();
        } catch (err) {
          notification.error({
            message: 'Thao tác thất bại',
            description: err instanceof Error ? err.message : 'Lỗi phê duyệt hàng loạt.',
          });
        }
      },
    });
  };

  // 6. Tạm đình chỉ hàng loạt (Bulk Suspend)
  const handleBulkSuspend = (selectedIds: string[], onDone?: () => void) => {
    if (selectedIds.length === 0) return;
    setSuspendBulkIds(selectedIds);
    setSuspendTargetExpert(null);
    setSuspendOnDone(() => onDone);
    suspendForm.resetFields();
    setSuspendModalOpen(true);
  };

  // 7. Xóa hàng loạt (Bulk Delete)
  const handleBulkDelete = (selectedIds: string[], onDone?: () => void) => {
    if (selectedIds.length === 0) return;

    modal.confirm({
      title: 'Xóa hàng loạt chuyên gia',
      icon: <ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />,
      content: `Bạn có chắc chắn muốn xóa ${selectedIds.length} chuyên gia đã chọn khỏi hệ thống? Hành động này không thể hoàn tác.`,
      okText: 'Xác nhận xóa tất cả',
      okButtonProps: { danger: true },
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await mutations.bulkDelete.mutateAsync(selectedIds);
          notification.success({
            message: 'Xóa hàng loạt thành công',
            description: `Đã xóa thành công ${selectedIds.length} chuyên gia.`,
          });
          onDone?.();
          options?.onSuccess?.();
        } catch (err) {
          notification.error({
            message: 'Thao tác thất bại',
            description: err instanceof Error ? err.message : 'Lỗi xóa hàng loạt.',
          });
        }
      },
    });
  };

  const isSubmitting =
    mutations.approveExpert.isPending ||
    mutations.rejectExpert.isPending ||
    mutations.suspendExpert.isPending ||
    mutations.deleteExpert.isPending ||
    mutations.bulkApprove.isPending ||
    mutations.bulkSuspend.isPending ||
    mutations.bulkDelete.isPending;

  // Render các Modals dùng chung
  const actionModals = (
    <>
      {/* Modal Từ chối hồ sơ (Single) */}
      <Modal
        title={`Từ chối hồ sơ chuyên gia: ${rejectTargetExpert?.expertName || ''}`}
        open={rejectModalOpen}
        onOk={submitReject}
        onCancel={() => {
          setRejectModalOpen(false);
          setRejectTargetExpert(null);
          rejectForm.resetFields();
        }}
        confirmLoading={mutations.rejectExpert.isPending}
        okText="Xác nhận từ chối"
        okButtonProps={{ danger: true }}
        cancelText="Hủy"
        destroyOnClose
      >
        <Form form={rejectForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="reason"
            label="Lý do từ chối (Rejection reason)"
            rules={[
              { required: true, message: 'Vui lòng nhập lý do từ chối hồ sơ chuyên gia' },
              { min: 10, message: 'Lý do từ chối phải có ít nhất 10 ký tự' },
            ]}
          >
            <Input.TextArea
              rows={4}
              placeholder="Nhập chi tiết lý do từ chối (ví dụ: Thiếu chứng chỉ chuyên ngành, chưa đủ số năm kinh nghiệm tối thiểu...)"
              maxLength={500}
              showCount
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal Tạm đình chỉ (Single hoặc Bulk) */}
      <Modal
        title={
          suspendBulkIds.length > 0
            ? `Tạm đình chỉ ${suspendBulkIds.length} chuyên gia đã chọn`
            : `Tạm đình chỉ chuyên gia: ${suspendTargetExpert?.expertName || ''}`
        }
        open={suspendModalOpen}
        onOk={submitSuspend}
        onCancel={() => {
          setSuspendModalOpen(false);
          setSuspendTargetExpert(null);
          setSuspendBulkIds([]);
          setSuspendOnDone(undefined);
          suspendForm.resetFields();
        }}
        confirmLoading={mutations.suspendExpert.isPending || mutations.bulkSuspend.isPending}
        okText="Xác nhận đình chỉ"
        okButtonProps={{ danger: true }}
        cancelText="Hủy"
        destroyOnClose
      >
        <Form form={suspendForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="reason"
            label="Lý do tạm đình chỉ (Suspension reason)"
            rules={[
              { required: true, message: 'Vui lòng nhập lý do tạm đình chỉ hoạt động' },
              { min: 10, message: 'Lý do tạm đình chỉ phải có ít nhất 10 ký tự' },
            ]}
          >
            <Input.TextArea
              rows={4}
              placeholder="Nhập chi tiết lý do tạm đình chỉ (ví dụ: Chưa hoàn thành báo cáo định kỳ, phát hiện xung đột lợi ích, xin nghỉ dài hạn...)"
              maxLength={500}
              showCount
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );

  return {
    handleApprove,
    handleReject,
    handleSuspend,
    handleDelete,
    handleBulkApprove,
    handleBulkSuspend,
    handleBulkDelete,
    actionModals,
    isSubmitting,
    mutations,
  };
}

export default useExpertActions;
