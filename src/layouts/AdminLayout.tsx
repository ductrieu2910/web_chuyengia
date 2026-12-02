import {
  ApartmentOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BellOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  DashboardOutlined,
  FileTextOutlined,
  HomeOutlined,
  IdcardOutlined,
  LockOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  ReadOutlined,
  SafetyCertificateOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
  UserOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import {
  Avatar,
  Badge,
  Breadcrumb,
  Button,
  Dropdown,
  Grid,
  Layout,
  Menu,
  message,
  Modal,
  Popover,
  Space,
  Tag,
  theme,
  Typography,
} from 'antd';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import ChangePasswordModal from '../components/auth/ChangePasswordModal';
import LanguageSwitcher from '../components/common/LanguageSwitcher';
import { useAuth } from '../contexts/AuthContext';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadNotificationCount,
} from '../hooks';
import type { MasterDataType } from '../types/masterData';
import { formatDateTime } from '../utils/format';

const { Header, Sider, Content } = Layout;
const { Text } = Typography;

interface MdMenuMeta {
  path: string;
  type: MasterDataType;
  labelKey: string;
  icon: React.ReactNode;
}

const MD_MENU_CONFIG: MdMenuMeta[] = [
  {
    path: '/contract-types',
    type: 'contract_type',
    labelKey: 'masterData:module_contract_type',
    icon: <FileTextOutlined />,
  },
  {
    path: '/professional-roles',
    type: 'professional_role',
    labelKey: 'masterData:module_professional_role',
    icon: <AuditOutlined />,
  },
  {
    path: '/specializations',
    type: 'specialization',
    labelKey: 'masterData:module_specialization',
    icon: <AppstoreOutlined />,
  },
  {
    path: '/standards',
    type: 'standard',
    labelKey: 'masterData:module_standard',
    icon: <SafetyCertificateOutlined />,
  },
  {
    path: '/training-courses',
    type: 'training_course',
    labelKey: 'masterData:module_training_course' /* label: 'Khóa đào tạo' */,
    icon: <ReadOutlined />,
  },
  {
    path: '/certifications',
    type: 'certification',
    labelKey: 'masterData:module_certification',
    icon: <TrophyOutlined />,
  },
  {
    path: '/skills',
    type: 'skill',
    labelKey: 'masterData:module_skill',
    icon: <ThunderboltOutlined />,
  },
  {
    path: '/certification-standards',
    type: 'certification_standard',
    labelKey: 'masterData:module_certification_standard',
    icon: <CheckCircleOutlined />,
  },
];

const AdminLayout: React.FC = () => {
  const { t, i18n } = useTranslation([
    'header',
    'common',
    'auth',
    'account',
    'expert',
    'program',
    'profile',
    'masterData',
    'notification',
  ]);
  const [collapsed, setCollapsed] = useState(false);
  const [isChangePasswordModalOpen, setIsChangePasswordModalOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { token } = theme.useToken();

  const { user, role, logout } = useAuth();

  const { data: notifications = [] } = useNotifications();
  const { data: unreadNotifCount = 0 } = useUnreadNotificationCount();
  const { mutate: markRead } = useMarkNotificationRead();
  const { mutate: markAllRead } = useMarkAllNotificationsRead();

  const currentPath = location.pathname;

  // Chỉ Superadmin mới có menu dọc (Sider). Admin dùng Dashboard dạng ô, User không có menu.
  const showSider = role === 'superadmin';

  // Xác định menu được active theo pathname hiện tại (dành cho Superadmin)
  const activeMenuKey = useMemo(() => {
    if (currentPath.startsWith('/users')) return '/users';
    if (currentPath.startsWith('/codes')) return '/codes';
    if (currentPath.startsWith('/dashboard')) return '/dashboard';

    for (const m of MD_MENU_CONFIG) {
      if (currentPath.startsWith(m.path)) return m.path;
    }

    return '/dashboard';
  }, [currentPath]);

  // Cấu hình menu sidebar cho Superadmin (Dashboard + Quản lý tài khoản Admin + Quản lý code + 7 module master data)
  const menuItems = useMemo<MenuProps['items']>(() => {
    if (role !== 'superadmin') return [];

    return [
      {
        key: '/dashboard',
        icon: <DashboardOutlined />,
        label: t('header:dashboard'),
      },
      {
        key: '/users',
        icon: <UserSwitchOutlined />,
        label: t('account:list_title'),
      },
      {
        key: '/codes',
        icon: <ApartmentOutlined />,
        label: t('common:codes'),
      },
      ...MD_MENU_CONFIG.map((m) => ({
        key: m.path,
        icon: m.icon,
        label: t(m.labelKey),
      })),
    ];
  }, [role, t]);

  const screens = Grid.useBreakpoint();

  // Xử lý tạo Breadcrumb tự động theo pathname
  const breadcrumbItems = useMemo(() => {
    const items: Array<{ title: React.ReactNode }> = [
      {
        title: (
          <Link to={role === 'user' ? '/schedule' : '/dashboard'}>
            <Space size={4}>
              <HomeOutlined />
              <span>{role === 'admin' ? t('header:dashboard') : t('header:home')}</span>
            </Space>
          </Link>
        ),
      },
    ];

    if (currentPath === '/dashboard') {
      items.push({ title: t('header:overview') });
    } else if (currentPath === '/me') {
      items.push({ title: t('header:my_profile') });
    } else if (currentPath.startsWith('/users')) {
      items.push({
        title: <Link to="/users">{t('account:list_title')}</Link>,
      });
      if (currentPath === '/users') {
        items.push({ title: t('account:list_title') });
      } else if (currentPath === '/users/create') {
        items.push({ title: t('account:create_account') });
      } else if (currentPath.endsWith('/edit')) {
        const parts = currentPath.split('/');
        items.push({ title: `${t('common:edit')} (${parts[2]})` });
      }
    } else if (currentPath.startsWith('/experts')) {
      items.push({
        title: <Link to="/experts">{t('common:expert_management')}</Link>,
      });
      if (currentPath === '/experts') {
        items.push({ title: t('expert:list_title') });
      } else if (currentPath === '/experts/create') {
        items.push({ title: t('expert:add_expert') });
      } else if (currentPath.endsWith('/edit')) {
        const parts = currentPath.split('/');
        items.push({ title: `${t('common:edit')} (${parts[2]})` });
      } else {
        const parts = currentPath.split('/');
        items.push({ title: `${t('common:detail')} (${parts[2]})` });
      }
    } else if (currentPath.startsWith('/profile-requests')) {
      items.push({
        title: <Link to="/profile-requests">{t('common:approval_requests')}</Link>,
      });
      items.push({ title: t('profile:requests_list_title') });
    } else if (currentPath.startsWith('/teaching-applications')) {
      items.push({
        title: <Link to="/teaching-applications">{t('program:tab_applications')}</Link>,
      });
      items.push({ title: t('program:tab_applications') });
    } else if (currentPath.startsWith('/codes')) {
      items.push({
        title: <Link to="/codes">{t('common:codes')}</Link>,
      });
      if (currentPath === '/codes') {
        items.push({ title: t('common:codes') });
      } else {
        const codeParam = currentPath.split('/')[2];
        items.push({ title: `${t('common:detail')} (${codeParam})` });
      }
    } else if (
      currentPath.startsWith('/schedule') ||
      currentPath.startsWith('/program-management')
    ) {
      items.push({ title: t('common:programs') });
    } else if (currentPath === '/403') {
      items.push({ title: t('common:forbidden_title') });
    } else {
      let matchedMd = false;
      for (const m of MD_MENU_CONFIG) {
        if (currentPath.startsWith(m.path)) {
          items.push({
            title: <Link to={m.path}>{t(m.labelKey)}</Link>,
          });
          matchedMd = true;
          break;
        }
      }
      if (!matchedMd) {
        items.push({ title: t('header:home') });
      }
    }

    return items;
  }, [currentPath, role, t]);

  const roleLabel = useMemo(() => {
    if (role === 'superadmin') return t('auth:role_superadmin');
    if (role === 'admin') return t('auth:role_admin');
    return t('auth:role_user');
  }, [role, t]);

  const roleColor = useMemo(() => {
    if (role === 'superadmin') return 'red';
    if (role === 'admin') return 'blue';
    return 'green';
  }, [role]);

  const isManagementRole = role === 'superadmin' || role === 'admin';

  // Menu Dropdown avatar ở Header: "Hồ sơ" dẫn tới /me, Đăng xuất
  const userMenuItems: MenuProps['items'] = [
    {
      key: 'user-header',
      disabled: true,
      label: (
        <div style={{ padding: '4px 0', color: token.colorText }}>
          <div style={{ fontWeight: 600 }}>{user?.fullName}</div>
          <div style={{ fontSize: 12, color: token.colorTextSecondary }}>
            {role === 'user' ? `ID: ${user?.expertId}` : `@${user?.username}`} ({roleLabel})
          </div>
        </div>
      ),
    },
    { type: 'divider' },
    {
      key: 'profile',
      icon: <UserOutlined />,
      label:
        role === 'user'
          ? t('header:my_profile')
          : t('header:personal_profile') /* role === 'user' ? 'Hồ sơ của tôi' : 'Hồ sơ cá nhân' */,
      onClick: () => navigate('/me'),
    },
    {
      key: 'change-password',
      icon: <LockOutlined />,
      label: t('header:change_password') /* label: 'Đổi mật khẩu' */,
      onClick: () => setIsChangePasswordModalOpen(true),
    },
    { type: 'divider' },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      danger: true,
      label: t('common:sign_out') /* label: 'Đăng xuất' */,
      onClick: () => {
        Modal.confirm({
          title: t('auth:logout_confirm_title'),
          content: t('auth:logout_confirm_desc'),
          okText: t('common:sign_out'),
          cancelText: t('common:cancel'),
          onOk: async () => {
            await logout();
            message.success(t('auth:logout_success'));
            navigate('/login', { replace: true });
          },
        });
      },
    },
  ];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {/* Sider: CHỈ HIỂN THỊ VỚI SUPERADMIN */}
      {showSider && (
        <Sider
          collapsible
          collapsed={collapsed}
          onCollapse={(val) => setCollapsed(val)}
          breakpoint="lg"
          collapsedWidth="80"
          theme="light"
          trigger={null}
          style={{
            borderRight: `1px solid ${token.colorBorderSecondary}`,
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)',
            zIndex: 10,
          }}
        >
          {/* Logo và tên hệ thống */}
          <div
            style={{
              height: 64,
              display: 'flex',
              alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'flex-start',
              padding: collapsed ? '0' : '0 16px',
              borderBottom: `1px solid ${token.colorBorderSecondary}`,
              gap: 12,
              overflow: 'hidden',
              cursor: 'pointer',
            }}
            onClick={() => navigate('/dashboard')}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: token.colorPrimary,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontSize: 20,
                flexShrink: 0,
              }}
            >
              <SafetyCertificateOutlined />
            </div>
            {!collapsed && (
              <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.2 }}>
                <Text strong style={{ fontSize: 16, color: token.colorPrimary }}>
                  {t('header:superadmin_title')}
                </Text>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {t('header:superadmin_sub')}
                </Text>
              </div>
            )}
          </div>

          {/* Menu điều hướng */}
          <Menu
            mode="inline"
            selectedKeys={[activeMenuKey]}
            items={menuItems}
            onClick={({ key }) => {
              if (key.startsWith('/')) {
                navigate(key);
              }
            }}
            style={{ borderRight: 0, marginTop: 8 }}
          />
        </Sider>
      )}

      <Layout>
        {/* Header hệ thống */}
        <Header
          style={{
            padding: '0 24px 0 16px',
            background: token.colorBgContainer,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
            position: 'sticky',
            top: 0,
            zIndex: 9,
            height: 64,
          }}
        >
          {/* Khu vực bên trái Header */}
          <Space direction="horizontal" align="center" size={16}>
            {/* Superadmin: nút toggle collapse Sider */}
            {showSider && (
              <Button
                type="text"
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={() => setCollapsed(!collapsed)}
                style={{ fontSize: 16, width: 40, height: 40 }}
              />
            )}

            {/* Admin: Logo + Title link to Dashboard & Breadcrumbs */}
            {role === 'admin' && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  cursor: 'pointer',
                  marginRight: 8,
                }}
                onClick={() => navigate('/dashboard')}
              >
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    background: token.colorPrimary,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    fontSize: 18,
                  }}
                >
                  <SafetyCertificateOutlined />
                </div>
                <div style={{ display: screens.xs ? 'none' : 'block', lineHeight: 1.2 }}>
                  <Text strong style={{ fontSize: 15, color: token.colorPrimary }}>
                    {t('header:admin_title')}
                  </Text>
                </div>
              </div>
            )}

            {/* User: Logo link to Schedule */}
            {role === 'user' && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  cursor: 'pointer',
                }}
                onClick={() => navigate('/schedule')}
              >
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    background: '#52c41a',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    fontSize: 18,
                  }}
                >
                  <CalendarOutlined />
                </div>
                <Text strong style={{ fontSize: 15, color: '#389e0d' }}>
                  {t('header:user_title')}
                </Text>
              </div>
            )}

            {/* Breadcrumb cho Superadmin và Admin */}
            {isManagementRole && <Breadcrumb items={breadcrumbItems} />}
          </Space>

          {/* Ô search nhanh, Language Switcher, Badge thông báo và Avatar User */}
          <Space size={screens.xs ? 8 : 16} align="center">
            {/* Nút chuyển ngôn ngữ nằm NGAY CẠNH (bên trái) icon chuông thông báo */}
            <LanguageSwitcher />

            {/* Chuông thông báo dùng chung cho cả Admin và User */}
            <Popover
              trigger="click"
              placement="bottomRight"
              content={
                <div
                  style={{ width: 340, maxHeight: 420, display: 'flex', flexDirection: 'column' }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 12px',
                      borderBottom: '1px solid #f0f0f0',
                    }}
                  >
                    <Text strong>{t('header:notifications_title')}</Text>
                    {unreadNotifCount > 0 && (
                      <Button
                        type="link"
                        size="small"
                        onClick={() => markAllRead()}
                        style={{ padding: 0 }}
                      >
                        {t('header:mark_all_read')}
                      </Button>
                    )}
                  </div>
                  <div style={{ overflowY: 'auto', maxHeight: 340 }}>
                    {notifications.length === 0 ? (
                      <div style={{ padding: '24px 0', textAlign: 'center', color: '#999' }}>
                        {t('header:no_notifications')}
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => {
                            markRead(n.id);
                            if (n.link) navigate(n.link);
                          }}
                          style={{
                            padding: '10px 12px',
                            borderBottom: '1px solid #f5f5f5',
                            cursor: 'pointer',
                            background: n.read ? '#fff' : '#e6f7ff',
                            transition: 'background 0.2s',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'flex-start',
                            }}
                          >
                            <Text
                              strong
                              style={{ fontSize: 13, color: n.read ? undefined : '#1677ff' }}
                            >
                              {t(`notification:title_${n.type}`, { defaultValue: n.title })}
                            </Text>
                            {!n.read && <Badge status="processing" />}
                          </div>
                          <div style={{ fontSize: 12, color: '#555', marginTop: 4 }}>
                            {n.message}
                          </div>
                          <div style={{ fontSize: 11, color: '#999', marginTop: 4 }}>
                            {formatDateTime(n.createdAt, i18n.language)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              }
            >
              <Badge count={unreadNotifCount} size="small" offset={[-2, 6]}>
                <Button
                  type="text"
                  shape="circle"
                  icon={<BellOutlined style={{ fontSize: 18 }} />}
                />
              </Badge>
            </Popover>

            {/* Avatar & User Dropdown */}
            <Dropdown menu={{ items: userMenuItems }} placement="bottomRight" trigger={['click']}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  cursor: 'pointer',
                  padding: '4px 8px',
                  borderRadius: 6,
                  border: '1px solid #f0f0f0',
                  transition: 'background 0.2s',
                  background: '#fafafa',
                }}
              >
                <Avatar
                  style={{
                    backgroundColor:
                      role === 'superadmin' ? '#ff4d4f' : role === 'admin' ? '#1677ff' : '#52c41a',
                  }}
                  icon={role === 'user' ? <IdcardOutlined /> : <UserOutlined />}
                />
                <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.2 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text strong style={{ fontSize: 13 }}>
                      {user?.fullName || 'User'}
                    </Text>
                    <Tag
                      color={roleColor}
                      style={{ fontSize: 10, lineHeight: '16px', margin: 0, padding: '0 4px' }}
                    >
                      {roleLabel}
                    </Tag>
                  </div>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {role === 'user' ? `ID: ${user?.expertId}` : `@${user?.username}`}
                  </Text>
                </div>
              </div>
            </Dropdown>
          </Space>
        </Header>

        {/* Khu vực Content chứa các trang con */}
        <Content
          style={{
            margin: screens.xs ? '12px 12px 0' : '24px 24px 0',
            paddingBottom: 24,
            minHeight: 'calc(100vh - 112px)',
          }}
        >
          <Outlet />
        </Content>
      </Layout>

      {/* Modal Đổi mật khẩu: hỗ trợ đổi mật khẩu tự nguyện hoặc bắt buộc ở lần đầu */}
      <ChangePasswordModal
        open={Boolean((role === 'user' && user?.mustChangePassword) || isChangePasswordModalOpen)}
        isFirstLogin={Boolean(role === 'user' && user?.mustChangePassword)}
        onCancel={() => setIsChangePasswordModalOpen(false)}
        onSuccess={() => setIsChangePasswordModalOpen(false)}
      />
    </Layout>
  );
};

export default AdminLayout;
