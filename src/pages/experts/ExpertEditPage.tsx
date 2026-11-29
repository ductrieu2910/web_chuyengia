import { Alert, App, Button, Card, Result, Skeleton, Space } from 'antd';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { ExpertForm } from '../../components/experts';
import { useExpert, useExpertMutations, usePendingRequestByExpert } from '../../hooks';
import type { Expert, UpdateExpertDTO } from '../../types/expert';

export const ExpertEditPage: React.FC = () => {
  const { t } = useTranslation(['expert', 'common']);
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notification } = App.useApp();

  const { data: expert, isLoading, isError, error, refetch } = useExpert(id);
  const { data: pendingRequest } = usePendingRequestByExpert(id);
  const { updateExpert } = useExpertMutations();

  // 1. Trạng thái Loading
  if (isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Card bordered={false} style={{ borderRadius: 8 }}>
          <Skeleton active avatar paragraph={{ rows: 2 }} />
        </Card>
        <Card bordered={false} style={{ borderRadius: 8 }}>
          <Skeleton active paragraph={{ rows: 10 }} />
        </Card>
      </div>
    );
  }

  // 2. Trạng thái 404
  const isNotFound =
    !expert ||
    (error instanceof Error &&
      (error.message.includes('Không tìm thấy') || error.message.includes('404') || error.message.includes('not found')));

  if (isNotFound) {
    return (
      <Card bordered={false} style={{ borderRadius: 8, padding: '40px 0' }}>
        <Result
          status="404"
          title="404"
          subTitle={t('expert:not_found_desc', { id, defaultValue: `Không tìm thấy hồ sơ chuyên gia với mã ID "${id}" để chỉnh sửa.` })}
          extra={
            <Button type="primary" onClick={() => navigate('/experts')}>
              {t('common:back')}
            </Button>
          }
        />
      </Card>
    );
  }

  // 3. Trạng thái lỗi khác
  if (isError) {
    return (
      <Card bordered={false} style={{ borderRadius: 8 }}>
        <Alert
          message={t('common:error')}
          description={
            error instanceof Error
              ? error.message
              : t('common:error_occurred')
          }
          type="error"
          showIcon
          action={
            <Space>
              <Button type="primary" danger onClick={() => refetch()}>
                {t('common:retry', { defaultValue: 'Thử lại' })}
              </Button>
              <Button onClick={() => navigate('/experts')}>{t('common:back')}</Button>
            </Space>
          }
        />
      </Card>
    );
  }

  const handleUpdate = async (values: Partial<Expert>) => {
    if (!id) return;

    try {
      const payload: UpdateExpertDTO = {
        expertName: values.expertName,
        email: values.email,
        phone: values.phone,
        type: values.type,
        contract: values.contract,
        specialization: values.specialization,
        experience: values.experience,
        training: values.training,
        standards: values.standards,
        role: values.role,
        manday: values.manday,
        documents: values.documents,
        experiences: values.experiences,
        gender: values.gender,
        dateOfBirth: values.dateOfBirth,
        address: values.address,
        city: values.city,
        country: values.country,
        skills: values.skills,
        certifications: values.certifications,
        education: values.education,
      };

      const result = await updateExpert.mutateAsync({ id, data: payload });

      notification.success({
        message: t('expert:toast_update_success'),
        description: `Thông tin chuyên gia "${result.expertName}" đã được lưu thay đổi.`,
      });

      // Điều hướng về trang chi tiết chuyên gia
      navigate(`/experts/${id}`);
    } catch (err) {
      notification.error({
        message: t('common:error'),
        description:
          err instanceof Error
            ? err.message
            : t('common:error_occurred'),
      });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {pendingRequest && (
        <Alert
          type="warning"
          showIcon
          message={t('common:warning')}
          description={t('expert:pending_conflict_warning', { defaultValue: 'Đang có yêu cầu cập nhật chờ duyệt, nếu bạn sửa trực tiếp, yêu cầu có thể bị xung đột.' })}
          style={{ borderRadius: 8 }}
        />
      )}
      <ExpertForm
        initialValues={expert}
        isEdit={true}
        isSubmitting={updateExpert.isPending}
        onSubmit={handleUpdate}
        onCancel={() => navigate(`/experts/${id}`)}
      />
    </div>
  );
};

export default ExpertEditPage;
