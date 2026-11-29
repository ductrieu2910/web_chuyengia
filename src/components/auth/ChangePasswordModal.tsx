import { LockOutlined } from '@ant-design/icons';
import { Alert, Button, Form, Input, Modal, Space, Typography, message } from 'antd';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { changePassword } from '../../services/auth.service';
import { getErrorMessage } from '../../utils/errors';

const { Text } = Typography;

export interface ChangePasswordModalProps {
  open: boolean;
  onCancel?: () => void;
  onSuccess?: () => void;
  isFirstLogin?: boolean;
}

interface FormValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  open,
  onCancel,
  onSuccess,
  isFirstLogin = false,
}) => {
  const { t } = useTranslation(['auth', 'common', 'validation']);
  const [form] = Form.useForm<FormValues>();
  const [loading, setLoading] = useState(false);
  const { user, refreshUser } = useAuth();

  const handleFinish = async (values: FormValues) => {
    if (!user) {
      message.error(t('auth:account_not_found', { defaultValue: 'User account not found' }));
      return;
    }

    try {
      setLoading(true);
      await changePassword(user.id, values.currentPassword, values.newPassword);
      message.success(t('auth:change_password_success'));
      form.resetFields();
      refreshUser();
      onSuccess?.();
    } catch (err: unknown) {
      const errMsg = getErrorMessage(err, t);
      form.setFields([
        {
          name: 'currentPassword',
          errors: [errMsg],
        },
      ]);
      message.error(errMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (isFirstLogin) return;
    form.resetFields();
    onCancel?.();
  };

  return (
    <Modal
      open={open}
      title={
        <Space align="center" size={10}>
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background: isFirstLogin ? '#fff7e6' : '#e6f4ff',
              color: isFirstLogin ? '#fa8c16' : '#1677ff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 16,
            }}
          >
            <LockOutlined />
          </div>
          <span style={{ fontSize: 16, fontWeight: 600 }}>
            {t('auth:change_password_title')}
          </span>
        </Space>
      }
      onCancel={handleClose}
      closable={!isFirstLogin}
      maskClosable={!isFirstLogin}
      keyboard={!isFirstLogin}
      destroyOnClose
      width={450}
      centered
      footer={
        isFirstLogin ? (
          <Button
            type="primary"
            block
            size="large"
            loading={loading}
            icon={<LockOutlined />}
            onClick={() => form.submit()}
            style={{ fontWeight: 600, height: 40 }}
          >
            {t('common:save')}
          </Button>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={handleClose} disabled={loading}>
              {t('common:cancel')}
            </Button>
            <Button
              type="primary"
              loading={loading}
              icon={<LockOutlined />}
              onClick={() => form.submit()}
              style={{ minWidth: 90, fontWeight: 600 }}
            >
              {t('common:save')}
            </Button>
          </div>
        )
      }
    >
      <div style={{ marginTop: 12 }}>
        {isFirstLogin && (
          <Alert
            type="warning"
            showIcon
            message={t('common:warning')}
            description={t('auth:must_change_password_notice')}
            style={{ marginBottom: 20, borderRadius: 8 }}
          />
        )}

        <Form
          form={form}
          layout="vertical"
          onFinish={handleFinish}
          requiredMark={false}
          autoComplete="off"
        >
          {/* 1. Mật khẩu hiện tại */}
          <Form.Item
            name="currentPassword"
            label={<Text strong>{t('auth:old_password_label')}</Text>}
            rules={[{ required: true, message: t('validation:required') }]}
          >
            <Input.Password
              placeholder={t('auth:old_password_placeholder')}
              size="large"
              autoComplete="current-password"
            />
          </Form.Item>

          {/* 2. Mật khẩu mới */}
          <Form.Item
            name="newPassword"
            label={<Text strong>{t('auth:new_password_label')}</Text>}
            dependencies={['currentPassword']}
            rules={[
              { required: true, message: t('validation:required') },
              { min: 8, message: t('validation:password_min_8') },
              {
                validator(_, value) {
                  if (!value) return Promise.resolve();
                  const hasUpper = /[A-Z]/.test(value);
                  const hasLower = /[a-z]/.test(value);
                  const hasNum = /[0-9]/.test(value);
                  if (!hasUpper || !hasLower || !hasNum) {
                    return Promise.reject(new Error(t('validation:password_complexity')));
                  }
                  return Promise.resolve();
                },
              },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('currentPassword') !== value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error(t('validation:errors.AUTH_PASSWORD_SAME_AS_CURRENT')));
                },
              }),
            ]}
            extra={
              <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 4 }}>
                {t('validation:password_complexity')}
              </div>
            }
          >
            <Input.Password
              placeholder={t('auth:new_password_placeholder')}
              size="large"
              autoComplete="new-password"
            />
          </Form.Item>

          {/* 3. Nhập lại mật khẩu mới */}
          <Form.Item
            name="confirmPassword"
            label={<Text strong>{t('auth:confirm_password_label')}</Text>}
            dependencies={['newPassword']}
            rules={[
              { required: true, message: t('validation:required') },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('newPassword') === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error(t('auth:confirm_password_mismatch')));
                },
              }),
            ]}
          >
            <Input.Password
              placeholder={t('auth:confirm_password_placeholder')}
              size="large"
              autoComplete="new-password"
            />
          </Form.Item>
        </Form>
      </div>
    </Modal>
  );
};

export default ChangePasswordModal;
