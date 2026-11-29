import { ArrowLeftOutlined } from '@ant-design/icons';
import { Button, message, Space, Typography } from 'antd';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { UserForm } from '../../components/users';
import { useAuth } from '../../contexts/AuthContext';
import { useUserMutations } from '../../hooks';
import type { CreateUserDTO, UpdateUserDTO } from '../../types/auth';

const { Title, Text } = Typography;

export const UserCreatePage: React.FC = () => {
  const { t } = useTranslation(['account', 'common']);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const presetExpertId = searchParams.get('expertId');
  const { createUser, isCreating } = useUserMutations();

  const handleCreate = async (values: CreateUserDTO | UpdateUserDTO) => {
    await createUser(values as CreateUserDTO);
    message.success(t('account:create_success'));
    navigate('/users');
  };

  const { user } = useAuth();
  const isSuperadmin = user?.role === 'superadmin';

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
              {isSuperadmin ? t('account:create_account') : t('account:create_account')}
            </Title>
            <Text type="secondary" style={{ fontSize: 13 }}>
              {t('account:list_subtitle')}
            </Text>
          </div>
        </Space>
      </div>

      {/* Form tạo mới tài khoản dùng chung */}
      <UserForm
        isEdit={false}
        initialValues={
          presetExpertId
            ? {
                role: 'user',
                expertId: presetExpertId,
              }
            : undefined
        }
        onSubmit={handleCreate}
        isLoading={isCreating}
        onCancel={() => navigate('/users')}
      />
    </div>
  );
};

export default UserCreatePage;
