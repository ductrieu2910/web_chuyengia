import {
  HomeOutlined,
  LogoutOutlined,
  SwapOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Button, Card, Result, Space, Tag, Typography } from 'antd';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const { Text, Paragraph } = Typography;

export const ForbiddenPage: React.FC = () => {
  const { t } = useTranslation(['common', 'auth', 'header']);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, role, logout } = useAuth();

  const deniedPermission = (location.state as { deniedPermission?: string | string[] })
    ?.deniedPermission;

  const handleGoHome = () => {
    if (role === 'user') {
      navigate('/schedule', { replace: true });
    } else {
      navigate('/dashboard', { replace: true });
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const roleLabel =
    role === 'superadmin'
      ? t('auth:role_superadmin')
      : role === 'admin'
        ? t('auth:role_admin')
        : t('auth:role_user');
  const roleColor = role === 'superadmin' ? 'red' : role === 'admin' ? 'blue' : 'green';

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: '75vh',
        padding: '24px 16px',
      }}
    >
      <Card
        bordered={false}
        style={{
          maxWidth: 600,
          width: '100%',
          borderRadius: 12,
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.08)',
          textAlign: 'center',
        }}
      >
        <Result
          status="403"
          title={t('common:forbidden_title')}
          subTitle={
            <div style={{ marginTop: 8 }}>
              <Paragraph style={{ fontSize: 14, color: '#595959', marginBottom: 16 }}>
                {t('common:forbidden_desc')}
              </Paragraph>

              {user && (
                <div
                  style={{
                    background: '#fafafa',
                    padding: '12px 16px',
                    borderRadius: 8,
                    border: '1px solid #f0f0f0',
                    display: 'inline-block',
                    textAlign: 'left',
                    margin: '0 auto',
                    maxWidth: 480,
                    width: '100%',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <UserOutlined style={{ color: '#8c8c8c' }} />
                    <Text type="secondary">{t('common:role')}: </Text>
                    <Text strong>{user.fullName}</Text>
                    <Text type="secondary">(@{user.username})</Text>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <Text type="secondary">{t('common:status')}: </Text>
                    <Tag color={roleColor} style={{ fontWeight: 600, margin: 0 }}>
                      {roleLabel}
                    </Tag>
                  </div>

                  {deniedPermission && (
                    <div style={{ fontSize: 12, color: '#ff4d4f', marginTop: 6 }}>
                      [{Array.isArray(deniedPermission) ? deniedPermission.join(', ') : deniedPermission}]
                    </div>
                  )}
                </div>
              )}
            </div>
          }
          extra={
            <Space size={12} wrap style={{ justifyContent: 'center', marginTop: 12 }}>
              <Button type="primary" icon={<HomeOutlined />} onClick={handleGoHome}>
                {role === 'user' ? t('common:programs') : t('header:dashboard')}
              </Button>
              <Button icon={<SwapOutlined />} onClick={() => navigate('/login')}>
                {t('common:sign_in')}
              </Button>
              <Button danger icon={<LogoutOutlined />} onClick={handleLogout}>
                {t('common:sign_out')}
              </Button>
            </Space>
          }
        />
      </Card>
    </div>
  );
};

export default ForbiddenPage;
