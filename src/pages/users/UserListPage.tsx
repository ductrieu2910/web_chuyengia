import {
  DeleteOutlined,
  EditOutlined,
  ExclamationCircleOutlined,
  EyeOutlined,
  IdcardOutlined,
  KeyOutlined,
  LockOutlined,
  MoreOutlined,
  PhoneOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  UnlockOutlined,
  UserOutlined,
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Col,
  Descriptions,
  Drawer,
  Dropdown,
  Empty,
  Form,
  Input,
  message,
  Modal,
  Row,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useUserMutations, useUsers } from '../../hooks';
import { getLocalUsersStore } from '../../services/auth.service';
import { getExpertsSnapshot } from '../../services/expert.service';
import {
  ADMIN_PERMISSION_CLUSTERS,
  type AdminModule,
  type AuthUser,
} from '../../types/auth';
import { ModulePermissionModal } from '../../components/users/ModulePermissionModal';

const { Title, Text, Paragraph } = Typography;

export const UserListPage: React.FC = () => {
  const navigate = useNavigate();
  const { user: currentLoggedUser } = useAuth();
  const isSuperadmin = currentLoggedUser?.role === 'superadmin';

  // State các bộ lọc
  const [keywordInput, setKeywordInput] = useState<string>('');
  const [appliedKeyword, setAppliedKeyword] = useState<string>('');
  const [roleTab, setRoleTab] = useState<'admin' | 'user' | 'all'>('admin');
  const [roleFilter, setRoleFilter] = useState<'admin' | 'user' | 'all'>('admin');
  const [statusFilter, setStatusFilter] = useState<'active' | 'locked' | 'all'>('all');

  // Phân trang: 10 / 20 / 50
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Modal đặt lại mật khẩu
  const [resetModalOpen, setResetModalOpen] = useState<boolean>(false);
  const [targetResetUser, setTargetResetUser] = useState<AuthUser | null>(null);
  const [resetPasswordForm] = Form.useForm<{ newPassword: string }>();

  // Drawer xem chi tiết tài khoản
  const [detailDrawerOpen, setDetailDrawerOpen] = useState<boolean>(false);
  const [selectedUserDetail, setSelectedUserDetail] = useState<AuthUser | null>(null);

  // Modal phân quyền module (Superadmin cấp cho Admin)
  const [permModalUser, setPermModalUser] = useState<AuthUser | null>(null);
  const [isSavingPerm, setIsSavingPerm] = useState<boolean>(false);

  // Map tên chuyên gia để hiển thị
  const expertsMap = useMemo(() => {
    const list = getExpertsSnapshot();
    const map = new Map<
      string,
      { name: string; email?: string; phone?: string; spec?: string[] }
    >();
    list.forEach((exp) => {
      map.set(exp.id, {
        name: exp.expertName,
        email: exp.email,
        phone: exp.phone,
        spec: exp.specialization,
      });
    });
    return map;
  }, []);

  // Map người dùng để tra cứu người tạo
  const usersMap = useMemo(() => {
    const list = getLocalUsersStore();
    const map = new Map<string, { fullName: string; username: string }>();
    list.forEach((u) => {
      map.set(u.id, { fullName: u.fullName, username: u.username });
      map.set(u.username, { fullName: u.fullName, username: u.username });
    });
    return map;
  }, []);

  // TanStack Query: Lấy danh sách users
  const { data, isLoading, isError, error, refetch } = useUsers({
    keyword: appliedKeyword,
    role: isSuperadmin ? roleFilter : 'user',
    status: statusFilter,
    page,
    pageSize,
  });

  // TanStack Query Mutations
  const {
    updateUser,
    deleteUser,
    lockUser,
    unlockUser,
    resetPassword,
    isDeleting,
    isLocking,
    isUnlocking,
    isResettingPassword,
  } = useUserMutations();

  // Xử lý tìm kiếm
  const handleSearch = () => {
    setPage(1);
    setAppliedKeyword(keywordInput.trim());
  };

  // Xử lý chuyển tab vai trò
  const handleTabChange = (key: string) => {
    const nextRole = key as 'admin' | 'user' | 'all';
    setRoleTab(nextRole);
    setRoleFilter(nextRole);
    setPage(1);
  };

  // Xử lý thay đổi bộ lọc loại tài khoản
  const handleRoleFilterChange = (val: 'admin' | 'user' | 'all') => {
    setRoleFilter(val);
    setRoleTab(val);
    setPage(1);
  };

  // Xử lý đặt lại bộ lọc
  const handleResetFilter = () => {
    setKeywordInput('');
    setAppliedKeyword('');
    setRoleTab('admin');
    setRoleFilter('admin');
    setStatusFilter('all');
    setPage(1);
  };

  // Mở Drawer xem chi tiết
  const handleOpenDetail = (record: AuthUser) => {
    setSelectedUserDetail(record);
    setDetailDrawerOpen(true);
  };

  // Mở Modal phân quyền module
  const handleOpenPermModal = (record: AuthUser) => {
    setPermModalUser(record);
  };

  // Lưu phân quyền module cho Admin
  const handleSavePermissions = async (modules: AdminModule[]) => {
    if (!permModalUser) return;
    try {
      setIsSavingPerm(true);
      await updateUser({
        id: permModalUser.id,
        dto: { adminModules: modules },
      });
      message.success(
        `Đã cập nhật phân quyền cho tài khoản "${permModalUser.fullName}" thành công.`,
      );
      setPermModalUser(null);
      refetch();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi khi lưu phân quyền.';
      message.error(msg);
    } finally {
      setIsSavingPerm(false);
    }
  };

  // Xử lý mở Modal đặt lại mật khẩu (cho Admin)
  const handleOpenResetModal = (record: AuthUser) => {
    setTargetResetUser(record);
    resetPasswordForm.setFieldsValue({ newPassword: 'password123' });
    setResetModalOpen(true);
  };

  // Xử lý xác nhận đặt lại mật khẩu
  const handleConfirmResetPassword = async () => {
    if (!targetResetUser) return;
    try {
      const values = await resetPasswordForm.validateFields();
      const res = await resetPassword({
        id: targetResetUser.id,
        newPassword: values.newPassword,
      });
      message.success(res.message);
      setResetModalOpen(false);
      refetch();
    } catch (err: unknown) {
      if (err instanceof Error) {
        message.error(err.message);
      }
    }
  };

  // Xử lý Khóa / Mở khóa tài khoản (Modal.confirm)
  const handleToggleLock = (record: AuthUser) => {
    const isLockingAction = record.status === 'active';
    const isUserRole = record.role === 'user';

    const contentText = isUserRole
      ? isLockingAction
        ? `Bạn có chắc chắn muốn khóa tài khoản "${record.fullName}" (@${record.username})? Sau khi khóa, người dùng sẽ không thể đăng nhập bằng cả Email cá nhân, Email công ty và SĐT; đồng thời hồ sơ chuyên gia tương ứng sẽ chuyển sang trạng thái ngừng hoạt động.`
        : `Bạn có chắc chắn muốn mở khóa tài khoản "${record.fullName}" (@${record.username})? Sau khi mở khóa, người dùng có thể đăng nhập bình thường; đồng thời hồ sơ chuyên gia tương ứng sẽ chuyển sang trạng thái hoạt động.`
      : isLockingAction
        ? `Bạn có chắc chắn muốn khóa tài khoản "${record.fullName}" (@${record.username})? Sau khi khóa, người dùng này sẽ không thể đăng nhập vào hệ thống.`
        : `Bạn có chắc chắn muốn mở khóa tài khoản "${record.fullName}" (@${record.username})? Người dùng này sẽ có thể đăng nhập bình thường.`;

    Modal.confirm({
      title: isLockingAction ? 'Xác nhận khóa tài khoản' : 'Xác nhận mở khóa tài khoản',
      icon: (
        <ExclamationCircleOutlined style={{ color: isLockingAction ? '#ff4d4f' : '#52c41a' }} />
      ),
      content: contentText,
      okText: isLockingAction ? 'Khóa tài khoản' : 'Mở khóa',
      cancelText: 'Hủy',
      okButtonProps: { danger: isLockingAction },
      onOk: async () => {
        try {
          if (isLockingAction) {
            await lockUser(record.id);
            message.success(
              isUserRole
                ? `Đã khóa tài khoản "@${record.username}" và chuyển chuyên gia tương ứng sang ngừng hoạt động.`
                : `Đã khóa tài khoản "@${record.username}" thành công.`,
            );
          } else {
            await unlockUser(record.id);
            message.success(
              isUserRole
                ? `Đã mở khóa tài khoản "@${record.username}" và chuyển chuyên gia tương ứng sang hoạt động.`
                : `Đã mở khóa tài khoản "@${record.username}" thành công.`,
            );
          }
          refetch();
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Thao tác khóa/mở khóa thất bại.';
          message.error(msg);
        }
      },
    });
  };

  // Xử lý Xóa tài khoản (Modal.confirm - chỉ dành cho tài khoản Admin)
  const handleDeleteUser = (record: AuthUser) => {
    Modal.confirm({
      title: 'Xác nhận xóa tài khoản vĩnh viễn',
      icon: <ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />,
      content: (
        <div>
          <Paragraph style={{ margin: 0 }}>
            Bạn có chắc chắn muốn xóa tài khoản <strong>"{record.fullName}"</strong> (@
            {record.username})?
          </Paragraph>
          <Text type="danger" style={{ fontSize: 12 }}>
            Lưu ý: Hành động này không thể hoàn tác và toàn bộ quyền truy cập của người dùng này sẽ
            bị hủy.
          </Text>
        </div>
      ),
      okText: 'Xóa vĩnh viễn',
      cancelText: 'Hủy',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await deleteUser(record.id);
          message.success(`Đã xóa vĩnh viễn tài khoản "@${record.username}" thành công.`);
          refetch();
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Xóa tài khoản thất bại.';
          message.error(msg);
        }
      },
    });
  };

  // Các cột của bảng: STT, Họ tên, Loại tài khoản, Email cá nhân, Email công ty, Số điện thoại, Trạng thái, Thao tác
  const columns: ColumnsType<AuthUser> = [
    // 1. STT
    {
      title: 'STT',
      key: 'stt',
      width: 65,
      align: 'center',
      render: (_, __, index) => (
        <span style={{ color: '#8c8c8c', fontSize: 13 }}>{(page - 1) * pageSize + index + 1}</span>
      ),
    },

    // 2. Họ tên (bấm vào tên mở xem chi tiết)
    {
      title: 'Họ tên',
      dataIndex: 'fullName',
      key: 'fullName',
      render: (fullName: string, record) => (
        <Space size={6} style={{ whiteSpace: 'nowrap' }}>
          <a
            onClick={() => handleOpenDetail(record)}
            style={{ fontWeight: 600, color: '#1677ff', fontSize: 13 }}
          >
            {fullName}
          </a>
          {record.id === currentLoggedUser?.id && (
            <Tag color="cyan" style={{ fontSize: 11, margin: 0, padding: '0 4px' }}>
              Bạn
            </Tag>
          )}
          {record.expertId && (
            <Tag color="green" style={{ fontSize: 10, margin: 0, padding: '0 4px' }}>
              {record.expertId}
            </Tag>
          )}
        </Space>
      ),
    },

    // 3. Loại tài khoản (nhãn Admin / User)
    // {
    //   title: 'Loại tài khoản',
    //   dataIndex: 'role',
    //   key: 'role',
    //   width: 130,
    //   render: (role: Role) => (
    //     <Tag
    //       color={role === 'admin' ? 'blue' : 'green'}
    //       style={{ fontWeight: 600, fontSize: 12, padding: '1px 8px' }}
    //     >
    //       {role === 'admin' ? 'Admin' : 'User'}
    //     </Tag>
    //   ),
    // },

    // 4. Email cá nhân
    {
      title: 'Email cá nhân',
      dataIndex: 'personalEmail',
      key: 'personalEmail',
      render: (personalEmail: string, record) => (
        <span style={{ fontSize: 13, whiteSpace: 'nowrap' }}>
          {personalEmail || record.email || '—'}
        </span>
      ),
    },

    // 5. Email công ty
    // {
    //   title: 'Email công ty',
    //   dataIndex: 'companyEmail',
    //   key: 'companyEmail',
    //   render: (companyEmail?: string) => (
    //     <span style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{companyEmail || '—'}</span>
    //   ),
    // },

    // 6. Số điện thoại (kèm icon bấm để gọi)
    {
      title: 'Số điện thoại',
      dataIndex: 'phone',
      key: 'phone',
      width: 170,
      render: (phone?: string) => {
        if (!phone || !phone.trim()) {
          return (
            <Text type="secondary" style={{ whiteSpace: 'nowrap' }}>
              —
            </Text>
          );
        }
        const cleanPhone = phone.trim();
        return (
          <Space size={8} style={{ whiteSpace: 'nowrap' }}>
            <span style={{ fontSize: 13 }}>{cleanPhone}</span>
            <Tooltip title={`Gọi tới số ${cleanPhone}`}>
              <a
                href={`tel:${cleanPhone}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: '#e6f4ff',
                  color: '#1677ff',
                }}
              >
                <PhoneOutlined style={{ fontSize: 12 }} />
              </a>
            </Tooltip>
          </Space>
        );
      },
    },

    // 7. Trạng thái
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 130,
      render: (status: 'active' | 'locked') => (
        <Badge
          status={status === 'active' ? 'success' : 'error'}
          text={
            <span
              style={{
                fontWeight: 500,
                color: status === 'active' ? '#52c41a' : '#ff4d4f',
                whiteSpace: 'nowrap',
              }}
            >
              {status === 'active' ? 'Hoạt động' : 'Đã khóa'}
            </span>
          }
        />
      ),
    },

    // 8. Thao tác
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'center',
      width: 140,
      render: (_, record) => {
        const isSelf = record.id === currentLoggedUser?.id;

        // Với tài khoản User: Superadmin CHỈ ĐƯỢC Xem chi tiết và Khóa/Mở khóa.
        // Tuyệt đối không hiển thị các nút: Tạo, Sửa, Đặt lại mật khẩu, Xóa.
        if (record.role === 'user') {
          return (
            <Space size={6} style={{ whiteSpace: 'nowrap' }}>
              <Tooltip title="Xem chi tiết">
                <Button
                  type="text"
                  size="small"
                  icon={<EyeOutlined style={{ color: '#000000' }} />}
                  onClick={() => handleOpenDetail(record)}
                />
              </Tooltip>
              <Tooltip title={record.status === 'locked' ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}>
                <Button
                  type="text"
                  size="small"
                  disabled={isSelf}
                  icon={
                    record.status === 'locked' ? (
                      <UnlockOutlined style={{ color: '#52c41a' }} />
                    ) : (
                      <LockOutlined style={{ color: '#fa8c16' }} />
                    )
                  }
                  onClick={() => handleToggleLock(record)}
                />
              </Tooltip>
            </Space>
          );
        }

        // Với tài khoản Admin: Giữ nguyên các thao tác hiện tại
        const actionMenuItems: MenuProps['items'] = [
          // Xem chi tiết
          {
            key: 'view-detail',
            icon: <EyeOutlined style={{ color: '#000000' }} />,
            label: 'Xem chi tiết',
            onClick: () => handleOpenDetail(record),
          },

          // Sửa
          {
            key: 'edit',
            icon: <EditOutlined style={{ color: '#000000' }} />,
            label: 'Sửa tài khoản',
            onClick: () => navigate(`/users/${record.id}/edit`),
          },

          // Phân quyền module (chỉ dành cho Superadmin quản lý Admin)
          ...(isSuperadmin && record.role === 'admin'
            ? [
                {
                  key: 'permissions',
                  icon: <SafetyCertificateOutlined style={{ color: '#1677ff' }} />,
                  label: 'Phân quyền module',
                  onClick: () => handleOpenPermModal(record),
                },
              ]
            : []),

          // Đặt lại mật khẩu
          {
            key: 'reset-password',
            icon: <KeyOutlined />,
            label: 'Đặt lại mật khẩu',
            onClick: () => handleOpenResetModal(record),
          },

          { type: 'divider' },

          // Khóa / Mở khóa
          {
            key: 'toggle-lock',
            icon: record.status === 'locked' ? <UnlockOutlined /> : <LockOutlined />,
            disabled: isSelf,
            label: isSelf ? (
              <span style={{ color: '#bfbfbf' }}>Khóa tài khoản</span>
            ) : record.status === 'locked' ? (
              <span style={{ color: '#52c41a' }}>Mở khóa tài khoản</span>
            ) : (
              <span style={{ color: '#fa8c16' }}>Khóa tài khoản</span>
            ),
            onClick: () => {
              if (!isSelf) handleToggleLock(record);
            },
          },

          // Xóa
          {
            key: 'delete',
            icon: <DeleteOutlined />,
            danger: true,
            disabled: isSelf,
            label: isSelf ? (
              <span style={{ color: '#bfbfbf' }}>Xóa tài khoản</span>
            ) : (
              'Xóa tài khoản'
            ),
            onClick: () => {
              if (!isSelf) handleDeleteUser(record);
            },
          },
        ];

        return (
          <Space size={6} style={{ whiteSpace: 'nowrap' }}>
            {/* <Tooltip title="Xem chi tiết">
              <Button
                type="text"
                size="small"
                icon={<EyeOutlined style={{ color: '#000000' }} />}
                onClick={() => handleOpenDetail(record)}
              />
            </Tooltip>
            <Tooltip title="Sửa tài khoản & phân quyền">
              <Button
                type="text"
                size="small"
                icon={<EditOutlined style={{ color: '#000000' }} />}
                onClick={() => navigate(`/users/${record.id}/edit`)}
              />
            </Tooltip> */}
            <Dropdown menu={{ items: actionMenuItems }} trigger={['click']} placement="bottomRight">
              <Button
                type="text"
                size="small"
                icon={<MoreOutlined style={{ fontSize: 16 }} />}
                title="Tùy chọn thao tác"
              />
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  const isUserFilterOrTab = roleTab === 'user' || roleFilter === 'user';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 1. Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
            {isSuperadmin ? 'Quản lý tài khoản hệ thống' : 'Quản lý tài khoản Chuyên gia'}
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {isSuperadmin
              ? 'Superadmin quản lý toàn bộ tài khoản Admin và User trong hệ thống (tạo mới tài khoản Admin).'
              : 'Admin quản lý danh sách toàn bộ tài khoản chuyên gia trong hệ thống.'}
          </Text>
        </div>

        <Space wrap>
          {/* Nút Thêm tài khoản: Ẩn khi đang ở tab/bộ lọc User; Chỉ tạo Admin */}
          {(!isSuperadmin || !isUserFilterOrTab) && (
            <Button
              type="primary"
              onClick={() => navigate('/users/create')}
              style={{ fontWeight: 500 }}
            >
              {isSuperadmin ? '+ Thêm tài khoản' : '+ Thêm Chuyên gia'}
            </Button>
          )}
        </Space>
      </div>

      {/* 2. Tabs phân loại theo Loại tài khoản (Dành cho Superadmin) */}
      {isSuperadmin && (
        <Tabs
          activeKey={roleTab}
          onChange={handleTabChange}
          style={{ marginBottom: -8 }}
          items={[
            {
              key: 'admin',
              label: <span>Quản trị viên</span>,
            },
            {
              key: 'user',
              label: <span>Chuyên gia</span>,
            },
            {
              key: 'all',
              label: 'Tất cả tài khoản',
            },
          ]}
        />
      )}

      {/* 3. Filter: Search theo tên, email, SĐT & Lọc theo Loại tài khoản / Trạng thái */}
      <Card
        bordered={false}
        style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)' }}
      >
        <Row gutter={[16, 16]} align="middle">
          {/* Ô tìm kiếm từ khóa */}
          <Col xs={24} md={isSuperadmin ? 10 : 12}>
            <Input
              placeholder="Tìm theo họ tên, username, email, số điện thoại..."
              prefix={<SearchOutlined style={{ color: '#8c8c8c' }} />}
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              onPressEnter={handleSearch}
              allowClear
              size="middle"
            />
          </Col>

          {/* Lọc theo Loại tài khoản (Chỉ hiển thị cho Superadmin) */}
          {isSuperadmin && (
            <Col xs={12} sm={6} md={5}>
              <Select
                style={{ width: '100%' }}
                value={roleFilter}
                onChange={handleRoleFilterChange}
                options={[
                  { label: 'Tất cả loại tài khoản', value: 'all' },
                  { label: 'Admin (Quản trị viên)', value: 'admin' },
                  { label: 'User (Chuyên gia)', value: 'user' },
                ]}
              />
            </Col>
          )}
          {/* Lọc theo Trạng thái */}
          <Col xs={12} sm={6} md={isSuperadmin ? 4 : 6}>
            <Select
              style={{ width: '100%' }}
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={[
                { label: 'Tất cả trạng thái', value: 'all' },
                { label: 'Hoạt động (Active)', value: 'active' },
                { label: 'Đã khóa (Locked)', value: 'locked' },
              ]}
            />
          </Col>

          {/* Nút Tìm kiếm & Đặt lại */}
          <Col xs={24} sm={12} md={isSuperadmin ? 5 : 6}>
            <Space wrap>
              <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>
                Tìm kiếm
              </Button>
              <Button icon={<ReloadOutlined />} onClick={handleResetFilter}>
                Đặt lại
              </Button>
            </Space>
          </Col>
        </Row>
      </Card>

      {/* Hiển thị lỗi nếu có */}
      {isError && (
        <Alert
          type="error"
          message="Không thể tải danh sách tài khoản"
          description={
            error instanceof Error
              ? error.message
              : 'Đã có lỗi xảy ra trong quá trình truy vấn dữ liệu.'
          }
          showIcon
          action={
            <Button size="small" danger onClick={() => refetch()}>
              Thử lại
            </Button>
          }
        />
      )}

      {/* 4. Bảng danh sách tài khoản */}
      <Card
        bordered={false}
        style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)' }}
      >
        <Table<AuthUser>
          columns={columns}
          dataSource={data?.data || []}
          rowKey="id"
          loading={isLoading || isDeleting || isLocking || isUnlocking || isResettingPassword}
          locale={{
            emptyText: (
              <Empty
                description="Không tìm thấy tài khoản người dùng phù hợp với bộ lọc"
                style={{ padding: '32px 0' }}
              >
                <Button onClick={handleResetFilter}>Đặt lại bộ lọc</Button>
              </Empty>
            ),
          }}
          pagination={{
            current: page,
            pageSize: pageSize,
            total: data?.total || 0,
            pageSizeOptions: ['10', '20', '50'],
            showSizeChanger: true,
            showTotal: (total) => `Tổng cộng ${total} tài khoản`,
            onChange: (newPage, newPageSize) => {
              setPage(newPage);
              setPageSize(newPageSize);
            },
          }}
          scroll={{ x: 'max-content' }}
        />
      </Card>

      {/* 5. Drawer Xem chi tiết tài khoản */}
      <Drawer
        title={
          <Space>
            <UserOutlined style={{ color: '#1677ff' }} />
            <span>Chi tiết tài khoản: {selectedUserDetail?.fullName}</span>
          </Space>
        }
        placement="right"
        width={560}
        open={detailDrawerOpen}
        onClose={() => setDetailDrawerOpen(false)}
        extra={
          selectedUserDetail?.role === 'admin' ? (
            <Button
              type="primary"
              icon={<EditOutlined />}
              onClick={() => {
                setDetailDrawerOpen(false);
                navigate(`/users/${selectedUserDetail.id}/edit`);
              }}
            >
              Sửa
            </Button>
          ) : null
        }
        footer={
          selectedUserDetail && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setDetailDrawerOpen(false)}>Đóng</Button>
              {selectedUserDetail.role === 'admin' && (
                <Button
                  type="primary"
                  icon={<EditOutlined />}
                  onClick={() => {
                    setDetailDrawerOpen(false);
                    navigate(`/users/${selectedUserDetail.id}/edit`);
                  }}
                >
                  Sửa thông tin & Phân quyền
                </Button>
              )}
            </div>
          )
        }
      >
        {selectedUserDetail && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Header thông tin người dùng */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                padding: '16px',
                background: '#f9f9f9',
                borderRadius: 8,
              }}
            >
              <Avatar
                size={56}
                style={{
                  backgroundColor: selectedUserDetail.role === 'admin' ? '#1677ff' : '#52c41a',
                }}
                icon={selectedUserDetail.role === 'admin' ? <UserOutlined /> : <IdcardOutlined />}
              />
              <div>
                <Title level={5} style={{ margin: 0 }}>
                  {selectedUserDetail.fullName}
                </Title>
                <Text type="secondary">@{selectedUserDetail.username}</Text>
                <div style={{ marginTop: 4 }}>
                  <Tag color={selectedUserDetail.role === 'admin' ? 'blue' : 'green'}>
                    {selectedUserDetail.role === 'admin'
                      ? 'Quản trị viên (Admin)'
                      : 'Người dùng (User)'}
                  </Tag>
                  <Badge
                    status={selectedUserDetail.status === 'active' ? 'success' : 'error'}
                    text={selectedUserDetail.status === 'active' ? 'Hoạt động' : 'Đã khóa'}
                  />
                </div>
              </div>
            </div>

            {/* Bảng thuộc tính chi tiết: Họ tên, email cá nhân, email công ty, SĐT, trạng thái, ngày tạo, lần đăng nhập cuối... */}
            <Descriptions bordered column={1} size="small">
              <Descriptions.Item label="Họ tên">
                <strong>{selectedUserDetail.fullName}</strong> (@{selectedUserDetail.username})
              </Descriptions.Item>
              <Descriptions.Item label="Loại tài khoản">
                <Tag
                  color={selectedUserDetail.role === 'admin' ? 'blue' : 'green'}
                  style={{ fontWeight: 600 }}
                >
                  {selectedUserDetail.role === 'admin'
                    ? 'Quản trị viên (Admin)'
                    : 'Người dùng (User)'}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Email cá nhân">
                <Text copyable>
                  {selectedUserDetail.personalEmail || selectedUserDetail.email || 'Chưa cập nhật'}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="Email công ty">
                {selectedUserDetail.companyEmail ? (
                  <Text copyable>{selectedUserDetail.companyEmail}</Text>
                ) : (
                  <Text type="secondary">Chưa cập nhật</Text>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Số điện thoại">
                {selectedUserDetail.phone ? (
                  <Space>
                    <Text>{selectedUserDetail.phone}</Text>
                    <a href={`tel:${selectedUserDetail.phone}`}>
                      <Button size="small" type="primary" ghost icon={<PhoneOutlined />}>
                        Gọi điện
                      </Button>
                    </a>
                  </Space>
                ) : (
                  <Text type="secondary">Chưa cập nhật</Text>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Trạng thái">
                <Badge
                  status={selectedUserDetail.status === 'active' ? 'success' : 'error'}
                  text={
                    <span
                      style={{
                        fontWeight: 600,
                        color: selectedUserDetail.status === 'active' ? '#52c41a' : '#ff4d4f',
                      }}
                    >
                      {selectedUserDetail.status === 'active' ? 'Hoạt động' : 'Đã khóa'}
                    </span>
                  }
                />
              </Descriptions.Item>
              <Descriptions.Item label="Ngày tạo tài khoản">
                {selectedUserDetail.createdAt
                  ? dayjs(selectedUserDetail.createdAt).format('DD/MM/YYYY HH:mm')
                  : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Lần đăng nhập cuối">
                {selectedUserDetail.lastLoginAt
                  ? dayjs(selectedUserDetail.lastLoginAt).format('DD/MM/YYYY HH:mm:ss')
                  : 'Chưa từng đăng nhập'}
              </Descriptions.Item>

              {/* Thông tin dành riêng cho User: Người tạo & Chuyên gia tương ứng */}
              {selectedUserDetail.role === 'user' && (
                <>
                  <Descriptions.Item label="Người tạo">
                    {(() => {
                      const creator = selectedUserDetail.createdBy
                        ? usersMap.get(selectedUserDetail.createdBy)
                        : null;
                      return creator ? (
                        <span>
                          <strong>{creator.fullName}</strong> (@{creator.username})
                        </span>
                      ) : (
                        <span>{selectedUserDetail.createdBy || 'Hệ thống'}</span>
                      );
                    })()}
                  </Descriptions.Item>
                  <Descriptions.Item label="Chuyên gia tương ứng">
                    {(() => {
                      const exp = selectedUserDetail.expertId
                        ? expertsMap.get(selectedUserDetail.expertId)
                        : null;
                      return exp ? (
                        <span>
                          <strong>{exp.name}</strong> ({selectedUserDetail.expertId})
                        </span>
                      ) : (
                        <span>{selectedUserDetail.expertId || 'Chưa liên kết'}</span>
                      );
                    })()}
                  </Descriptions.Item>
                </>
              )}
            </Descriptions>

            {/* Chi tiết cho role Admin: Phân quyền module dạng nhãn/tag */}
            {selectedUserDetail.role === 'admin' && (
              <Card
                title={
                  <Space>
                    <SafetyCertificateOutlined style={{ color: '#1677ff' }} />
                    <span>Phân quyền module</span>
                  </Space>
                }
                size="small"
                extra={
                  <Button
                    type="link"
                    size="small"
                    onClick={() => {
                      setPermModalUser(selectedUserDetail);
                    }}
                  >
                    Phân quyền nhanh
                  </Button>
                }
              >
                {(() => {
                  const mods = selectedUserDetail.adminModules || [];
                  const grantedClusters = ADMIN_PERMISSION_CLUSTERS.filter((c) =>
                    c.modules.some((m) => mods.includes(m)),
                  );

                  if (grantedClusters.length === 0) {
                    return (
                      <Empty
                        description="Chưa được cấp quyền module nào"
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                      />
                    );
                  }

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <Paragraph type="secondary" style={{ margin: 0, fontSize: 12 }}>
                        Admin này được cấp quyền truy cập <strong>{grantedClusters.length}</strong>{' '}
                        cụm / module chức năng:
                      </Paragraph>
                      <Space wrap size={[8, 8]}>
                        {grantedClusters.map((cluster) => {
                          let tagColor = 'cyan';
                          if (cluster.key === 'cluster_experts') tagColor = 'blue';
                          if (cluster.key === 'cluster_schedule') tagColor = 'purple';

                          return (
                            <Tooltip
                              key={cluster.key}
                              title={
                                cluster.subText
                                  ? `${cluster.label}: ${cluster.subText}`
                                  : cluster.label
                              }
                            >
                              <Tag
                                color={tagColor}
                                style={{
                                  fontSize: 13,
                                  padding: '4px 10px',
                                  borderRadius: 6,
                                  fontWeight: 500,
                                  margin: 0,
                                }}
                              >
                                {cluster.label}
                              </Tag>
                            </Tooltip>
                          );
                        })}
                      </Space>
                    </div>
                  );
                })()}
              </Card>
            )}

            {/* Chi tiết cho role User: Hồ sơ chuyên gia liên kết (CHỈ XEM, KHÔNG CÓ Ô SỬA) */}
            {selectedUserDetail.role === 'user' && (
              <Card
                title={
                  <Space>
                    <IdcardOutlined style={{ color: '#52c41a' }} />
                    <span>Hồ sơ chuyên gia liên kết (Chỉ xem)</span>
                  </Space>
                }
                size="small"
              >
                {selectedUserDetail.expertId ? (
                  (() => {
                    const exp = expertsMap.get(selectedUserDetail.expertId);
                    return (
                      <Descriptions column={1} size="small">
                        <Descriptions.Item label="Mã chuyên gia">
                          <Link to={`/experts/${selectedUserDetail.expertId}`}>
                            <Tag color="green" style={{ cursor: 'pointer' }}>
                              {selectedUserDetail.expertId}
                            </Tag>
                          </Link>
                        </Descriptions.Item>
                        <Descriptions.Item label="Tên chuyên gia">
                          <strong>{exp?.name || selectedUserDetail.fullName}</strong>
                        </Descriptions.Item>
                        {exp?.spec && exp.spec.length > 0 && (
                          <Descriptions.Item label="Chuyên môn">
                            {exp.spec.join(', ')}
                          </Descriptions.Item>
                        )}
                      </Descriptions>
                    );
                  })()
                ) : (
                  <Empty
                    description="Tài khoản chưa liên kết hồ sơ chuyên gia"
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                  />
                )}
              </Card>
            )}
          </div>
        )}
      </Drawer>

      {/* 6. Modal Đặt lại mật khẩu (Dành cho tài khoản Admin) */}
      <Modal
        title={
          <Space>
            <KeyOutlined style={{ color: '#1677ff' }} />
            <span>Đặt lại mật khẩu cho tài khoản @{targetResetUser?.username}</span>
          </Space>
        }
        open={resetModalOpen}
        onOk={handleConfirmResetPassword}
        onCancel={() => setResetModalOpen(false)}
        okText="Xác nhận đặt lại"
        cancelText="Hủy"
        confirmLoading={isResettingPassword}
      >
        <div style={{ margin: '16px 0 20px' }}>
          <Text type="secondary">
            Nhập mật khẩu mới cho tài khoản của <strong>{targetResetUser?.fullName}</strong> (@
            {targetResetUser?.username}).
          </Text>
        </div>

        <Form form={resetPasswordForm} layout="vertical">
          <Form.Item
            label="Mật khẩu mới"
            name="newPassword"
            rules={[
              { required: true, message: 'Vui lòng nhập mật khẩu mới!' },
              { min: 6, message: 'Mật khẩu phải có tối thiểu 6 ký tự!' },
            ]}
          >
            <Input.Password
              size="large"
              placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)..."
              autoFocus
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* 7. Modal Phân quyền Module cho Admin (Gọn nhẹ, lưới 2 cột) */}
      <ModulePermissionModal
        open={Boolean(permModalUser)}
        adminName={permModalUser?.fullName || permModalUser?.username}
        initialModules={permModalUser?.adminModules || []}
        isLoading={isSavingPerm}
        onSave={handleSavePermissions}
        onCancel={() => setPermModalUser(null)}
      />
    </div>
  );
};

export default UserListPage;
