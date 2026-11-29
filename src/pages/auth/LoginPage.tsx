import {
  IdcardOutlined,
  KeyOutlined,
  LockOutlined,
  LoginOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Divider,
  Form,
  Input,
  message,
  Space,
  Tag,
  theme,
  Typography,
} from 'antd';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import LanguageSwitcher from '../../components/common/LanguageSwitcher';
import { useAuth } from '../../contexts/AuthContext';
import type { LoginCredentials, Role } from '../../types/auth';
import { getErrorMessage } from '../../utils/errors';

const { Title, Paragraph, Text } = Typography;

interface DemoAccountItem {
  username: string;
  password: string;
  fullName: string;
  role: Role;
  roleLabelKey: string;
  color: string;
  descKey: string;
}

const DEMO_ACCOUNTS_DATA: DemoAccountItem[] = [
  {
    username: 'superadmin',
    password: 'password123',
    fullName: 'Nguyễn Quản Trị (Superadmin)',
    role: 'superadmin',
    roleLabelKey: 'auth:role_superadmin',
    color: 'red',
    descKey: 'auth:role_superadmin_desc',
  },
  {
    username: 'admin1',
    password: 'password123',
    fullName: 'Trần Admin 1',
    role: 'admin',
    roleLabelKey: 'auth:role_admin',
    color: 'blue',
    descKey: 'auth:role_admin_experts_desc',
  },
  {
    username: 'admin2',
    password: 'password123',
    fullName: 'Lê Admin 2',
    role: 'admin',
    roleLabelKey: 'auth:role_admin',
    color: 'cyan',
    descKey: 'auth:role_admin_schedule_desc',
  },
  {
    username: 'admin3',
    password: 'password123',
    fullName: 'Phạm Admin 3',
    role: 'admin',
    roleLabelKey: 'auth:role_admin',
    color: 'geekblue',
    descKey: 'auth:role_admin_schedule_apps_desc',
  },
  {
    username: 'user1',
    password: 'password123',
    fullName: 'Nguyễn Văn An (EXP-001)',
    role: 'user',
    roleLabelKey: 'auth:role_user',
    color: 'green',
    descKey: 'auth:role_user_desc',
  },
];

export const LoginPage: React.FC = () => {
  const { t } = useTranslation(['auth', 'common', 'validation']);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { token } = theme.useToken();

  const [form] = Form.useForm<LoginCredentials>();
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRedirectByRole = (role: Role) => {
    const from = (location.state as { from?: { pathname: string } })?.from?.pathname;

    if (role === 'user') {
      if (from && (from === '/schedule' || from.startsWith('/schedule') || from === '/me' || from.startsWith('/me'))) {
        navigate(from, { replace: true });
      } else {
        navigate('/schedule', { replace: true });
      }
    } else {
      if (from && from !== '/login' && from !== '/403') {
        navigate(from, { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    }
  };

  const onFinish = async (values: LoginCredentials) => {
    try {
      setLoading(true);
      setErrorMessage(null);
      const user = await login(values);
      message.success(t('auth:login_success', { name: user.fullName }));
      handleRedirectByRole(user.role);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, t);
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleFillDemo = (account: DemoAccountItem) => {
    form.setFieldsValue({
      username: account.username,
      password: account.password,
    });
    setErrorMessage(null);
    message.info(
      t('auth:autofill_success', {
        username: account.username,
        role: t(account.roleLabelKey),
      }),
    );
  };

  return (
    <div
      style={{
        position: 'relative',
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #f0f5ff 0%, #e6f4ff 50%, #f6ffed 100%)',
        padding: '24px 16px',
      }}
    >
      {/* Nút chuyển ngôn ngữ ở góc trên bên phải màn hình đăng nhập */}
      <div style={{ position: 'absolute', top: 20, right: 24, zIndex: 10 }}>
        <LanguageSwitcher bordered style={{ background: '#fff', boxShadow: '0 2px 6px rgba(0,0,0,0.06)' }} />
      </div>

      <Card
        bordered={false}
        style={{
          width: '100%',
          maxWidth: 460,
          borderRadius: 16,
          boxShadow: '0 10px 30px rgba(0, 0, 0, 0.08)',
          background: '#ffffff',
        }}
      >
        {/* Tiêu đề & Logo hệ thống */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 14,
              background: token.colorPrimary,
              color: '#fff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 26,
              marginBottom: 12,
              boxShadow: '0 4px 12px rgba(22, 119, 255, 0.3)',
            }}
          >
            <SafetyCertificateOutlined />
          </div>
          <Title level={3} style={{ margin: 0, fontWeight: 700 }}>
            {t('auth:login_title')}
          </Title>
          <Paragraph type="secondary" style={{ margin: '4px 0 0', fontSize: 13 }}>
            {t('auth:login_subtitle')}
          </Paragraph>
        </div>

        {/* Hiển thị lỗi bằng Alert */}
        {errorMessage && (
          <Alert
            type="error"
            message={errorMessage}
            showIcon
            closable
            onClose={() => setErrorMessage(null)}
            style={{ marginBottom: 20 }}
          />
        )}

        {/* Form đăng nhập username/password */}
        <Form
          form={form}
          layout="vertical"
          onFinish={onFinish}
          initialValues={{ username: 'superadmin', password: 'password123' }}
        >
          <Form.Item
            label={t('auth:username_label')}
            name="username"
            rules={[{ required: true, message: t('validation:required') }]}
          >
            <Input
              prefix={<UserOutlined style={{ color: token.colorTextTertiary }} />}
              placeholder={t('auth:username_placeholder')}
              size="large"
            />
          </Form.Item>

          <Form.Item
            label={t('auth:password_label')}
            name="password"
            rules={[{ required: true, message: t('validation:required') }]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: token.colorTextTertiary }} />}
              placeholder={t('auth:password_placeholder')}
              size="large"
            />
          </Form.Item>

          <Button
            type="primary"
            htmlType="submit"
            size="large"
            block
            loading={loading}
            icon={<LoginOutlined />}
            style={{ marginTop: 8, height: 44, fontWeight: 600 }}
          >
            {t('auth:login_button')}
          </Button>
        </Form>

        {/* Danh sách tài khoản demo */}
        <Divider style={{ margin: '24px 0 16px' }}>
          <Space size={4}>
            <KeyOutlined style={{ color: token.colorPrimary }} />
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 500 }}>
              {t('auth:demo_accounts_title')}
            </Text>
          </Space>
        </Divider>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {DEMO_ACCOUNTS_DATA.map((account) => (
            <div
              key={account.username}
              onClick={() => handleFillDemo(account)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: 8,
                border: '1px solid #f0f0f0',
                background: '#fafafa',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = token.colorPrimary;
                e.currentTarget.style.background = '#f6ffed';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = '#f0f0f0';
                e.currentTarget.style.background = '#fafafa';
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Avatar
                  size="small"
                  style={{
                    backgroundColor:
                      account.role === 'superadmin'
                        ? '#ff4d4f'
                        : account.role === 'admin'
                          ? '#1677ff'
                          : '#52c41a',
                  }}
                  icon={account.role === 'user' ? <IdcardOutlined /> : <UserOutlined />}
                />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Text strong style={{ fontSize: 13 }}>
                      {account.username}
                    </Text>
                    <Tag color={account.color} style={{ fontSize: 11, margin: 0, padding: '0 4px' }}>
                      {t(account.roleLabelKey)}
                    </Tag>
                  </div>
                  <div style={{ fontSize: 11, color: '#8c8c8c' }}>
                    {t(account.descKey)}
                  </div>
                </div>
              </div>
              <Button size="small" type="link" style={{ padding: '0 4px', fontSize: 12 }}>
                {t('auth:autofill_button')}
              </Button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

export default LoginPage;
