import { ArrowLeftOutlined } from '@ant-design/icons';
import { Alert, Button, Card, message, Skeleton, Space, Typography } from 'antd';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { UserForm } from '../../components/users';
import { useAuth } from '../../contexts/AuthContext';
import { useUser, useUserMutations } from '../../hooks';
import type { UpdateUserDTO } from '../../types/auth';

const { Title, Text } = Typography;

export const UserEditPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user: currentLoggedUser } = useAuth();
  const { t } = useTranslation(['account', 'common']);

  const { data: user, isLoading, isError, error } = useUser(id);
  const { updateUser, isUpdating } = useUserMutations();

  const handleUpdate = async (values: UpdateUserDTO) => {
    if (!id) return;
    await updateUser({ id, dto: values });
    message.success(t('account:update_success'));
    navigate('/users');
  };

  if (isLoading) {
    return (
      <Card bordered={false} style={{ borderRadius: 12 }}>
        <Skeleton active paragraph={{ rows: 8 }} />
      </Card>
    );
  }

  if (isError || !user) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/users')} style={{ width: 'fit-content' }}>
          {t('common:back')}
        </Button>
        <Alert
          type="error"
          message={t('common:error')}
          description={error instanceof Error ? error.message : t('common:not_found')}
          showIcon
        />
      </div>
    );
  }

  // Với tài khoản User, superadmin chỉ được xem chi tiết, không chỉnh sửa
  if (currentLoggedUser?.role === 'superadmin' && user.role === 'user') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/users')} style={{ width: 'fit-content' }}>
          {t('common:back')}
        </Button>
        <Alert
          type="warning"
          message={t('common:warning')}
          description={t('common:forbidden_desc')}
          showIcon
        />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <Space size={12}>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/users')}>
            {t('common:back')}
          </Button>
          <div>
            <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
              {t('account:edit_account')}: @{user.username}
            </Title>
            <Text type="secondary" style={{ fontSize: 13 }}>
              {t('account:list_subtitle')}
            </Text>
          </div>
        </Space>
      </div>

      {/* Form chỉnh sửa dùng chung */}
      <UserForm
        isEdit={true}
        initialValues={user}
        onSubmit={handleUpdate}
        isLoading={isUpdating}
        onCancel={() => navigate('/users')}
      />
    </div>
  );
};

export default UserEditPage;
