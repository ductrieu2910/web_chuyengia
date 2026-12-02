import {
  LockOutlined,
  MailOutlined,
  PhoneOutlined,
  SaveOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Divider,
  Form,
  Input,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { getErrorMessage } from '../../utils/errors';
import { getLocalUsersStore } from '../../services/auth.service';
import { getExpertsSnapshot } from '../../services/expert.service';
import { ModulePermissionModal } from './ModulePermissionModal';
import {
  ADMIN_PERMISSION_CLUSTERS,
  normalizeAdminModules,
  type AdminModule,
  type AdminModulePermissionCluster,
  type CreateUserDTO,
  type UpdateUserDTO,
  type UserAccount,
  type UserRole,
} from '../../types/auth';

const { Text } = Typography;

export interface UserFormProps {
  initialValues?: Partial<UserAccount>;
  isEdit?: boolean;
  onSubmit: (values: CreateUserDTO | UpdateUserDTO) => Promise<void>;
  isLoading?: boolean;
  onCancel?: () => void;
}

export const UserForm: React.FC<UserFormProps> = ({
  initialValues,
  isEdit = false,
  onSubmit,
  isLoading = false,
  onCancel,
}) => {
  const { t } = useTranslation(['account', 'common', 'masterData', 'validation']);
  const [form] = Form.useForm();
  const { user: currentUser } = useAuth();
  const isSuperadminCaller = currentUser?.role === 'superadmin';

  // Role mặc định theo người gọi: Superadmin quản lý Admin, Admin quản lý User
  const targetDefaultRole: UserRole = isSuperadminCaller ? 'admin' : 'user';
  const [selectedRole, setSelectedRole] = useState<UserRole>(
    initialValues?.role || targetDefaultRole,
  );

  // Danh sách các module admin được cấp quyền
  const [selectedModules, setSelectedModules] = useState<AdminModule[]>(() =>
    initialValues?.adminModules
      ? normalizeAdminModules(initialValues.adminModules)
      : ['experts', 'users', 'profile_requests'],
  );

  const [permModalOpen, setPermModalOpen] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Lấy toàn bộ danh sách chuyên gia
  const allExperts = useMemo(() => getExpertsSnapshot(), []);

  // Lấy danh sách các expertId đã có tài khoản (trừ tài khoản hiện tại nếu đang edit)
  const linkedExpertIds = useMemo(() => {
    const users = getLocalUsersStore();
    const currentId = initialValues?.id;
    return new Set(
      users
        .filter((u) => u.role === 'user' && u.expertId && (!isEdit || u.id !== currentId))
        .map((u) => u.expertId!),
    );
  }, [initialValues?.id, isEdit]);

  // Danh sách chuyên gia chưa có tài khoản
  const availableExperts = useMemo(() => {
    return allExperts.filter((expert) => !linkedExpertIds.has(expert.id));
  }, [allExperts, linkedExpertIds]);

  // Cập nhật giá trị ban đầu vào form khi nhận được initialValues
  useEffect(() => {
    if (initialValues) {
      const role = initialValues.role || targetDefaultRole;
      setSelectedRole(role);
      setSelectedModules(
        initialValues.adminModules
          ? normalizeAdminModules(initialValues.adminModules)
          : ['experts', 'users', 'profile_requests'],
      );

      const matched = initialValues.expertId
        ? allExperts.find((e) => e.id === initialValues.expertId)
        : null;

      form.setFieldsValue({
        username: initialValues.username,
        fullName: initialValues.fullName || matched?.expertName,
        personalEmail: initialValues.personalEmail || initialValues.email || matched?.email,
        companyEmail: initialValues.companyEmail || '',
        phone: initialValues.phone || matched?.phone || '',
        role: role,
        expertId: initialValues.expertId,
        status: initialValues.status || 'active',
      });
    } else {
      setSelectedRole(targetDefaultRole);
      setSelectedModules(['experts', 'users', 'profile_requests']);
      form.setFieldsValue({
        role: targetDefaultRole,
        personalEmail: '',
        companyEmail: '',
        status: 'active',
        phone: '',
      });
    }
  }, [initialValues, form, allExperts, targetDefaultRole]);

  // Thao tác chọn / bỏ chọn tất cả module
  const handleSelectAllModules = () => {
    setSelectedModules(Array.from(new Set(ADMIN_PERMISSION_CLUSTERS.flatMap((c) => c.modules))));
  };

  const handleDeselectAllModules = () => {
    setSelectedModules([]);
  };

  const handleToggleCluster = (cluster: AdminModulePermissionCluster, checked: boolean) => {
    if (checked) {
      setSelectedModules((prev) => Array.from(new Set([...prev, ...cluster.modules])));
    } else {
      const toRemove = new Set(cluster.modules);
      setSelectedModules((prev) => prev.filter((k) => !toRemove.has(k)));
    }
  };

  const getClusterLabel = (clusterKey: string, fallback: string) => {
    if (clusterKey === 'cluster_experts') return t('account:cluster_experts');
    if (clusterKey === 'cluster_schedule') return t('account:cluster_schedule');
    if (clusterKey === 'contract_type') return t('masterData:module_contract_type');
    if (clusterKey === 'professional_role') return t('masterData:module_professional_role');
    if (clusterKey === 'specialization') return t('masterData:module_specialization');
    if (clusterKey === 'standard') return t('masterData:module_standard');
    if (clusterKey === 'training_course') return t('masterData:module_training_course');
    if (clusterKey === 'certification') return t('masterData:module_certification');
    if (clusterKey === 'skill') return t('masterData:module_skill');
    if (clusterKey === 'certification_standard')
      return t('masterData:module_certification_standard_full');
    return fallback;
  };

  const getClusterSubText = (clusterKey: string, fallback?: string) => {
    if (clusterKey === 'cluster_experts') return t('account:cluster_experts_sub');
    if (clusterKey === 'cluster_schedule') return t('account:cluster_schedule_sub');
    return fallback;
  };

  const handleFinish = async (values: Record<string, unknown>) => {
    try {
      setFormError(null);
      const role = isSuperadminCaller && !isEdit ? 'admin' : ((values.role as UserRole) || targetDefaultRole);

      if (role === 'admin' && selectedModules.length === 0) {
        throw new Error(t('validation:errors.ADMIN_MODULE_REQUIRED'));
      }

      const personalEmail = ((values.personalEmail as string) || (values.email as string) || '').trim();
      const companyEmail = ((values.companyEmail as string) || '').trim();

      const payload: Record<string, unknown> = {
        ...values,
        username: isEdit ? initialValues?.username : (values.username as string)?.trim(),
        fullName: (values.fullName as string)?.trim(),
        personalEmail,
        companyEmail: companyEmail || undefined,
        email: personalEmail,
        phone: (values.phone as string)?.trim() || '',
        role,
        status: values.status as 'active' | 'locked',
        expertId: role === 'user' ? (values.expertId as string)?.trim() : undefined,
        adminModules: role === 'admin' ? normalizeAdminModules(selectedModules) : undefined,
      };

      if (!isEdit && values.password) {
        (payload as Record<string, unknown>).password = (values.password as string).trim();
      }

      await onSubmit(payload as unknown as CreateUserDTO | UpdateUserDTO);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, t);
      setFormError(msg);
    }
  };

  return (
    <Card bordered={false} style={{ borderRadius: 12, boxShadow: '0 2px 10px rgba(0, 0, 0, 0.04)' }}>
      {formError && (
        <Alert
          type="error"
          message={t('common:error_occurred')}
          description={formError}
          showIcon
          closable
          onClose={() => setFormError(null)}
          style={{ marginBottom: 20 }}
        />
      )}

      <Form
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        initialValues={{
          role: targetDefaultRole,
          status: 'active',
        }}
      >
        <Row gutter={24}>
          {/* Cột 1: Thông tin cơ bản & Định danh */}
          <Col xs={24} md={12}>
            {/* Tên đăng nhập */}
            <Form.Item
              label={`${t('account:form_username')} (Username)`}
              name="username"
              rules={[
                { required: true, message: t('validation:required') },
                { min: 3, message: 'Tối thiểu 3 ký tự' },
                { max: 30, message: 'Tối đa 30 ký tự' },
                {
                  pattern: /^[a-zA-Z0-9_]+$/,
                  message: 'Chỉ gồm chữ cái, số và dấu gạch dưới (_)',
                },
                {
                  validator(_, value) {
                    if (!isEdit && value) {
                      const users = getLocalUsersStore();
                      const trimmed = value.trim().toLowerCase();
                      const exists = users.some((u) => u.username.toLowerCase() === trimmed);
                      if (exists) {
                        return Promise.reject(new Error(t('validation:errors.USERNAME_EXISTS', { username: value })));
                      }
                    }
                    return Promise.resolve();
                  },
                },
              ]}
              extra={isEdit ? t('account:username_edit_disabled_hint') : undefined}
            >
              <Input
                prefix={<UserOutlined style={{ color: '#8c8c8c' }} />}
                placeholder="Ví dụ: admin2, user_nguyenan..."
                disabled={isEdit}
                size="large"
              />
            </Form.Item>

            {/* Họ và tên */}
            <Form.Item
              label={t('account:form_fullname')}
              name="fullName"
              rules={[{ required: true, message: t('validation:required') }]}
            >
              <Input placeholder="Ví dụ: Nguyễn Văn An, Hoàng Minh Tuấn..." size="large" />
            </Form.Item>

            {/* Email cá nhân */}
            <Form.Item
              label={t('account:form_personal_email')}
              name="personalEmail"
              rules={[
                { required: true, message: t('validation:errors.EMAIL_PERSONAL_REQUIRED') },
                { type: 'email', message: t('validation:errors.EMAIL_PERSONAL_INVALID') },
                {
                  validator(_, value) {
                    if (value) {
                      const users = getLocalUsersStore();
                      const trimmed = value.trim().toLowerCase();
                      const exists = users.some(
                        (u) =>
                          (!isEdit || u.id !== initialValues?.id) &&
                          ((u.personalEmail && u.personalEmail.toLowerCase() === trimmed) ||
                            (u.companyEmail && u.companyEmail.toLowerCase() === trimmed) ||
                            (u.email && u.email.toLowerCase() === trimmed)),
                      );
                      if (exists) {
                        return Promise.reject(new Error(t('validation:errors.EMAIL_PERSONAL_EXISTS', { email: value })));
                      }
                    }
                    return Promise.resolve();
                  },
                },
              ]}
              extra={t('account:personal_email_hint')}
            >
              <Input
                prefix={<MailOutlined style={{ color: '#8c8c8c' }} />}
                placeholder="canhan@example.vn"
                size="large"
              />
            </Form.Item>

            {/* Email công ty */}
            <Form.Item
              label={t('account:form_company_email')}
              name="companyEmail"
              rules={[
                { type: 'email', message: t('validation:errors.EMAIL_COMPANY_INVALID') },
                {
                  validator(_, value) {
                    if (value) {
                      const trimmed = value.trim().toLowerCase();
                      const personalVal = form.getFieldValue('personalEmail');
                      if (personalVal && personalVal.trim().toLowerCase() === trimmed) {
                        return Promise.reject(new Error(t('validation:errors.EMAIL_SAME_CONFLICT')));
                      }
                      const users = getLocalUsersStore();
                      const exists = users.some(
                        (u) =>
                          (!isEdit || u.id !== initialValues?.id) &&
                          ((u.personalEmail && u.personalEmail.toLowerCase() === trimmed) ||
                            (u.companyEmail && u.companyEmail.toLowerCase() === trimmed) ||
                            (u.email && u.email.toLowerCase() === trimmed)),
                      );
                      if (exists) {
                        return Promise.reject(new Error(t('validation:errors.EMAIL_COMPANY_EXISTS', { email: value })));
                      }
                    }
                    return Promise.resolve();
                  },
                },
              ]}
              extra={t('account:company_email_hint')}
            >
              <Input
                prefix={<MailOutlined style={{ color: '#8c8c8c' }} />}
                placeholder="congty@domain.vn"
                size="large"
              />
            </Form.Item>

            {/* Số điện thoại */}
            <Form.Item
              label={t('account:form_phone')}
              name="phone"
              rules={[
                {
                  pattern: /^[0-9+() -]*$/,
                  message: t('validation:invalid_phone'),
                },
              ]}
              extra={t('account:phone_hint')}
            >
              <Input
                prefix={<PhoneOutlined style={{ color: '#8c8c8c' }} />}
                placeholder="Ví dụ: 0912345678"
                size="large"
              />
            </Form.Item>

            {/* Mật khẩu: Chỉ hiển thị khi Tạo mới */}
            {!isEdit && (
              <Form.Item
                label={t('account:password_init')}
                name="password"
                rules={[
                  { required: true, message: t('validation:required') },
                  { min: 6, message: t('validation:errors.AUTH_PASSWORD_TOO_SHORT') },
                ]}
                extra={t('account:password_init_hint')}
              >
                <Input.Password
                  prefix={<LockOutlined style={{ color: '#8c8c8c' }} />}
                  placeholder="Nhập mật khẩu..."
                  size="large"
                />
              </Form.Item>
            )}
          </Col>

          {/* Cột 2: Vai trò, Liên kết & Trạng thái */}
          <Col xs={24} md={12}>
            {/* Vai trò (Role) */}
            {isSuperadminCaller ? (
              <Form.Item
                label={t('account:form_role')}
                extra={t('account:superadmin_role_note')}
              >
                <div
                  style={{
                    height: 40,
                    display: 'flex',
                    alignItems: 'center',
                    padding: '0 12px',
                    background: '#fafafa',
                    borderRadius: 8,
                    border: '1px solid #d9d9d9',
                  }}
                >
                  <Tag color="blue" style={{ fontSize: 13, margin: 0, padding: '2px 8px', fontWeight: 600 }}>
                    {t('common:administrators')}
                  </Tag>
                </div>
              </Form.Item>
            ) : (
              <Form.Item
                label={t('account:form_role')}
                name="role"
                rules={[{ required: true, message: t('validation:required') }]}
                extra={t('account:admin_role_note')}
              >
                <Select
                  size="large"
                  disabled={isEdit}
                  onChange={(val) => {
                    setSelectedRole(val);
                    if (val !== 'user') {
                      form.setFieldsValue({ expertId: undefined });
                    }
                  }}
                  options={[
                    {
                      label: t('account:user_role_option'),
                      value: 'user',
                    },
                  ]}
                />
              </Form.Item>
            )}

            {/* Chuyên gia liên kết: Chỉ hiển thị khi chọn Role = User */}
            {selectedRole === 'user' && (
              <Form.Item
                label={
                  <Space size={4}>
                    <span>{t('account:expert_link_optional')}</span>
                  </Space>
                }
                name="expertId"
                extra={
                  availableExperts.length === 0
                    ? t('account:expert_link_empty_hint')
                    : t('account:expert_link_avail_hint')
                }
              >
                <Select
                  size="large"
                  showSearch
                  allowClear
                  placeholder={t('account:expert_link_placeholder')}
                  optionFilterProp="label"
                  onChange={(val) => {
                    const expert = allExperts.find((e) => e.id === val);
                    if (expert) {
                      form.setFieldsValue({
                        fullName: expert.expertName,
                        email: expert.email,
                        phone: expert.phone || '',
                      });
                    }
                  }}
                  options={availableExperts.map((expert) => ({
                    label: `[${expert.id}] ${expert.expertName} - ${expert.email || 'N/A'} (${expert.specialization?.join(', ') || expert.role || t('common:experts')})`,
                    value: expert.id,
                  }))}
                />
              </Form.Item>
            )}

            {/* Trạng thái tài khoản */}
            <Form.Item
              label={t('account:col_status')}
              name="status"
              rules={[{ required: true, message: t('validation:required') }]}
            >
              <Select
                size="large"
                options={[
                  { label: t('account:status_active'), value: 'active' },
                  { label: t('account:status_locked'), value: 'locked' },
                ]}
              />
            </Form.Item>

            {/* Khối mô tả quyền hạn trực quan */}
            <div
              style={{
                marginTop: 16,
                padding: '14px 18px',
                borderRadius: 8,
                background: selectedRole === 'user' ? '#f6ffed' : '#f0f5ff',
                border: `1px solid ${selectedRole === 'user' ? '#b7eb8f' : '#adc6ff'}`,
              }}
            >
              <Text strong style={{ fontSize: 13 }}>
                {t('account:role_scope_title')}{' '}
                <Tag color={selectedRole === 'user' ? 'green' : 'blue'}>
                  {selectedRole === 'user' ? `${t('common:experts')} (User)` : t('common:administrators')}
                </Tag>
              </Text>
              <ul style={{ margin: '8px 0 0 16px', padding: 0, fontSize: 12, color: '#595959', lineHeight: 1.6 }}>
                {selectedRole === 'user' ? (
                  <>
                    <li>{t('account:role_scope_user_1')}</li>
                    <li>{t('account:role_scope_user_2')}</li>
                    <li>{t('account:role_scope_user_3')}</li>
                  </>
                ) : (
                  <>
                    <li>{t('account:role_scope_admin_1')}</li>
                    <li>{t('account:role_scope_admin_2')}</li>
                  </>
                )}
              </ul>
            </div>
          </Col>
        </Row>

        {/* Khối phân quyền module cho Admin: Thu gọn dạng lưới 2 cột, không cuộn dài, có modal chi tiết */}
        {selectedRole === 'admin' && (
          <div style={{ marginTop: 24 }}>
            <Divider style={{ margin: '16px 0 20px' }}>
              <Space size={8}>
                <SafetyCertificateOutlined style={{ color: '#1677ff', fontSize: 18 }} />
                <span style={{ fontWeight: 600, fontSize: 16 }}>{t('account:form_modules_title')}</span>
              </Space>
            </Divider>

            <Card
              size="small"
              style={{
                borderRadius: 8,
                background: '#fafafa',
                border: '1px solid #e8e8e8',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 14,
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div>
                  <Space size={8}>
                    <Text strong style={{ fontSize: 14 }}>
                      {t('account:col_modules')}:
                    </Text>
                    <Tag color={selectedModules.length > 0 ? 'blue' : 'error'}>
                      {t('account:modules_assigned_count', {
                        selected: ADMIN_PERMISSION_CLUSTERS.filter((c) => c.modules.every((m) => selectedModules.includes(m))).length,
                        total: ADMIN_PERMISSION_CLUSTERS.length,
                      })}
                    </Tag>
                  </Space>
                  <div style={{ fontSize: 12, color: '#8c8c8c' }}>
                    {t('account:modules_cluster_note')}
                  </div>
                </div>

                <Space size={8}>
                  <Button size="small" type="primary" ghost onClick={handleSelectAllModules}>
                    {t('account:form_modules_select_all')}
                  </Button>
                  <Button size="small" onClick={handleDeselectAllModules}>
                    {t('account:form_modules_clear')}
                  </Button>
                  <Button
                    size="small"
                    icon={<SafetyCertificateOutlined />}
                    onClick={() => setPermModalOpen(true)}
                  >
                    {t('account:open_perm_modal')}
                  </Button>
                </Space>
              </div>

              {/* Lưới 2 cột checkbox chọn cụm module (1 cột trên mobile) */}
              <Row gutter={[10, 10]}>
                {ADMIN_PERMISSION_CLUSTERS.map((cluster) => {
                  const isChecked = cluster.modules.every((m) => selectedModules.includes(m));
                  return (
                    <Col xs={24} sm={12} key={cluster.key}>
                      <div
                        onClick={() => handleToggleCluster(cluster, !isChecked)}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          padding: '9px 12px',
                          borderRadius: 6,
                          background: isChecked ? '#e6f4ff' : '#ffffff',
                          border: `1px solid ${isChecked ? '#91caff' : '#e8e8e8'}`,
                          cursor: 'pointer',
                          userSelect: 'none',
                          transition: 'all 0.2s',
                          minHeight: 56,
                        }}
                      >
                        <Checkbox
                          checked={isChecked}
                          onChange={(e) => {
                            e.stopPropagation();
                            handleToggleCluster(cluster, e.target.checked);
                          }}
                          style={{ marginRight: 8, marginTop: 2 }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <Text
                            strong={isChecked}
                            style={{
                              fontSize: 13,
                              color: isChecked ? '#1677ff' : '#262626',
                            }}
                          >
                            {getClusterLabel(cluster.key, cluster.label)}
                          </Text>
                          {cluster.subText && (
                            <div
                              style={{
                                fontSize: 11,
                                color: isChecked ? '#0958d9' : '#8c8c8c',
                                marginTop: 2,
                                lineHeight: 1.3,
                              }}
                            >
                              {getClusterSubText(cluster.key, cluster.subText)}
                            </div>
                          )}
                        </div>
                      </div>
                    </Col>
                  );
                })}
              </Row>
            </Card>

            {/* Hộp thoại phân quyền module nhỏ gọn */}
            <ModulePermissionModal
              open={permModalOpen}
              adminName={form.getFieldValue('fullName') || 'Admin'}
              initialModules={selectedModules}
              onSave={(mods) => {
                setSelectedModules(mods);
                setPermModalOpen(false);
              }}
              onCancel={() => setPermModalOpen(false)}
            />
          </div>
        )}

        <Divider style={{ margin: '24px 0 20px' }} />

        {/* Nút hành động */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
          {onCancel && (
            <Button size="large" onClick={onCancel} disabled={isLoading}>
              {t('common:cancel')}
            </Button>
          )}

          <Button
            type="primary"
            htmlType="submit"
            size="large"
            icon={<SaveOutlined />}
            loading={isLoading}
            style={{ fontWeight: 600, minWidth: 140 }}
          >
            {isEdit ? t('common:save') : t('account:create_account')}
          </Button>
        </div>
      </Form>
    </Card>
  );
};

export default UserForm;

