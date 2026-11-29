import {
  AuditOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  CloseOutlined,
  EyeOutlined,
  FileSearchOutlined,
  MoreOutlined,
  SearchOutlined,
  StopOutlined,
  UserOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Col,
  Dropdown,
  Empty,
  Input,
  Row,
  Segmented,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ProfileRequestDrawer } from '../../components/profileRequests';
import { useChangeRequests, usePendingRequestCount } from '../../hooks';
import { getExpertDirectly, getExpertsSnapshot } from '../../services/expert.service';
import type {
  ProfileChangeRequest,
  ProfileRequestStatus,
  RequestType,
} from '../../types/profileRequest';
import { formatDateTime } from '../../utils/format';
import { detectConflicts } from '../../utils/profileRequest';

const { Title, Text } = Typography;

export const ProfileRequestListPage: React.FC = () => {
  const { t, i18n } = useTranslation(['profile', 'common']);
  // State bộ lọc: Loại yêu cầu (Tất cả / Hồ sơ / Bảng code) và Trạng thái
  const [requestTypeFilter, setRequestTypeFilter] = useState<RequestType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ProfileRequestStatus | 'all'>('pending');
  const [keywordInput, setKeywordInput] = useState<string>('');
  const [appliedKeyword, setAppliedKeyword] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // State điều khiển Drawer xem chi tiết và hành động (Duyệt / Từ chối)
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [drawerAction, setDrawerAction] = useState<'approve' | 'reject' | undefined>(undefined);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);

  // Truy vấn số lượng yêu cầu pending cho Badge trên Tab
  const { data: pendingCount = 0 } = usePendingRequestCount();

  // Truy vấn danh sách yêu cầu qua TanStack Query
  const {
    data: response,
    isLoading,
    isError,
    error,
    refetch,
  } = useChangeRequests({
    status: statusFilter,
    type: requestTypeFilter !== 'all' ? requestTypeFilter : undefined,
    keyword: appliedKeyword,
    page,
    pageSize,
  });

  // Danh sách chuyên gia hiện tại trong bộ nhớ (dùng để phát hiện xung đột dữ liệu)
  const currentExperts = useMemo(() => getExpertsSnapshot(), []);

  // Xử lý tìm kiếm
  const handleSearch = () => {
    setAppliedKeyword(keywordInput.trim());
    setPage(1);
  };

  // Xử lý làm mới / đặt lại bộ lọc
  const handleReset = () => {
    setKeywordInput('');
    setAppliedKeyword('');
    setRequestTypeFilter('all');
    setStatusFilter('pending');
    setPage(1);
  };

  // Xử lý đổi Tab trạng thái
  const handleTabChange = (key: string) => {
    setStatusFilter(key as ProfileRequestStatus | 'all');
    setPage(1);
  };

  // Mở Drawer xem chi tiết
  const handleOpenDetail = (id: string) => {
    setSelectedRequestId(id);
    setDrawerAction(undefined);
    setIsDrawerOpen(true);
  };

  // Mở Drawer kèm thao tác phê duyệt
  const handleApprove = (id: string) => {
    setSelectedRequestId(id);
    setDrawerAction('approve');
    setIsDrawerOpen(true);
  };

  // Mở Drawer kèm thao tác từ chối
  const handleReject = (id: string) => {
    setSelectedRequestId(id);
    setDrawerAction('reject');
    setIsDrawerOpen(true);
  };

  // Đóng Drawer
  const handleCloseDrawer = () => {
    setIsDrawerOpen(false);
    setSelectedRequestId(null);
    setDrawerAction(undefined);
  };

  // Render Tag trạng thái
  const renderStatusTag = (status: ProfileRequestStatus) => {
    switch (status) {
      case 'pending':
        return (
          <Tag color="processing" icon={<ClockCircleOutlined />}>
            {t('common:pending')}
          </Tag>
        );
      case 'approved':
        return (
          <Tag color="success" icon={<CheckCircleOutlined />}>
            {t('common:approved')}
          </Tag>
        );
      case 'rejected':
        return (
          <Tag color="error" icon={<CloseCircleOutlined />}>
            {t('common:rejected')}
          </Tag>
        );
      case 'supplement_required':
        return (
          <Tag color="warning" icon={<WarningOutlined />}>
            {t('profile:status_supplement', { defaultValue: 'Yêu cầu bổ sung' })}
          </Tag>
        );
      case 'cancelled':
        return (
          <Tag color="default" icon={<StopOutlined />}>
            {t('profile:status_cancelled', { defaultValue: 'Đã rút / Hủy' })}
          </Tag>
        );
      default:
        return <Tag>{status}</Tag>;
    }
  };

  // Cấu hình các cột trong Table
  const columns: ColumnsType<ProfileChangeRequest> = [
    {
      title: t('common:stt'),
      key: 'stt',
      width: 60,
      align: 'center',
      render: (_val, _rec, idx) => (page - 1) * pageSize + idx + 1,
    },
    {
      title: t('profile:col_diff_id', { defaultValue: 'Mã yêu cầu' }),
      dataIndex: 'id',
      key: 'id',
      width: 110,
      render: (id: string) => (
        <Tag color="blue" style={{ fontWeight: 600 }}>
          {id}
        </Tag>
      ),
    },
    {
      title: t('common:experts'),
      dataIndex: 'expertName',
      key: 'expertName',
      render: (_, record) => (
        <Link to={`/experts/${record.expertId}`}>
          <Space direction="vertical" size={0}>
            <Text strong style={{ color: '#1677ff' }}>
              {record.expertName || record.expertId}
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              ID: {record.expertId}
            </Text>
          </Space>
        </Link>
      ),
    },
    {
      title: t('profile:col_request_type'),
      key: 'requestType',
      width: 170,
      render: (_, record) => {
        const isCode = record.requestType === 'code_approval';
        return (
          <Tag color={isCode ? 'purple' : 'blue'} style={{ fontWeight: 600 }}>
            {isCode ? t('profile:tab_codes') : t('profile:tab_profile')}
          </Tag>
        );
      },
    },
    {
      title: t('profile:col_requester'),
      dataIndex: 'requestedByUsername',
      key: 'requestedByUsername',
      width: 140,
      render: (_, record) => (
        <Space size={6}>
          <Avatar size="small" icon={<UserOutlined />} style={{ backgroundColor: '#1677ff' }} />
          <Text>{record.requestedByUsername || record.requestedBy}</Text>
        </Space>
      ),
    },
    {
      title: t('profile:col_submitted_at'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 150,
      render: (date: string) => (
        <Text style={{ fontSize: 13 }}>{date ? formatDateTime(date, i18n.language) : '—'}</Text>
      ),
    },
    {
      title: t('profile:col_diff'),
      key: 'changesCount',
      width: 150,
      align: 'center',
      render: (_, record) => {
        if (record.requestType === 'code_approval') {
          return (
            <Tag color="purple" style={{ fontWeight: 600 }}>
              {record.codeRows?.length || 0} {i18n.language === 'en' ? 'codes' : 'dòng code'}
            </Tag>
          );
        }
        return (
          <Tag color="cyan" style={{ fontWeight: 600 }}>
            {record.changes?.length || 0} {i18n.language === 'en' ? 'fields' : 'trường'}
          </Tag>
        );
      },
    },
    {
      title: t('profile:col_status'),
      dataIndex: 'status',
      key: 'status',
      width: 140,
      render: (status: ProfileRequestStatus) => renderStatusTag(status),
    },
    {
      title: t('profile:col_conflicts', { defaultValue: 'Cảnh báo xung đột' }),
      key: 'conflicts',
      width: 150,
      align: 'center',
      render: (_, record) => {
        if (record.status !== 'pending' || record.requestType === 'code_approval') {
          return <Text type="secondary">—</Text>;
        }
        const expert =
          getExpertDirectly(record.expertId) ||
          currentExperts.find((e) => e.id === record.expertId);
        if (!expert) {
          return <Text type="secondary">—</Text>;
        }
        const conflicts = detectConflicts(record, expert);

        if (conflicts.length > 0) {
          const conflictNames = conflicts.map((c) => c.label).join(', ');
          return (
            <Tooltip
              title={
                <span>
                  {i18n.language === 'en'
                    ? `Detected ${conflicts.length} conflicting fields: ${conflictNames}`
                    : `Phát hiện ${conflicts.length} trường thông tin bị xung đột: ${conflictNames}`}
                </span>
              }
            >
              <Tag color="warning" icon={<WarningOutlined />} style={{ cursor: 'pointer' }}>
                {i18n.language === 'en'
                  ? `Conflict (${conflicts.length})`
                  : `Xung đột (${conflicts.length})`}
              </Tag>
            </Tooltip>
          );
        }

        return (
          <Tag color="default" style={{ color: '#8c8c8c' }}>
            {i18n.language === 'en' ? 'None' : 'Không'}
          </Tag>
        );
      },
    },
    {
      title: t('common:actions'),
      key: 'actions',
      width: 120,
      align: 'center',
      render: (_, record) => {
        const isPending = record.status === 'pending';

        return (
          <Space size={4}>
            <Button
              type="link"
              size="small"
              icon={<EyeOutlined style={{ color: '#0c0f0b' }} />}
              onClick={() => handleOpenDetail(record.id)}
            ></Button>

            {isPending && (
              <Dropdown
                menu={{
                  items: [
                    {
                      key: 'approve',
                      icon: <CheckOutlined style={{ color: '#52c41a' }} />,
                      label: t('profile:btn_approve_request'),
                      onClick: () => handleApprove(record.id),
                    },
                    {
                      key: 'reject',
                      icon: <CloseOutlined style={{ color: '#ff4d4f' }} />,
                      label: t('profile:btn_reject_request'),
                      danger: true,
                      onClick: () => handleReject(record.id),
                    },
                  ],
                }}
                placement="bottomRight"
                trigger={['click']}
              >
                <Button type="text" size="small" icon={<MoreOutlined />} />
              </Dropdown>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Tiêu đề trang */}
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
            {t('profile:requests_list_title')}
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {t('profile:requests_list_subtitle')}
          </Text>
        </div>
      </div>

      {/* Bộ lọc phân loại theo Loại yêu cầu (Hồ sơ vs Bảng Code) */}
      <Card
        bordered={false}
        size="small"
        style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <Space size={8} align="center">
            <Text strong>{t('profile:col_request_type')}:</Text>
            <Segmented
              value={requestTypeFilter}
              onChange={(val) => {
                setRequestTypeFilter(val as RequestType | 'all');
                setPage(1);
              }}
              options={[
                {
                  label: t('profile:tab_all', { defaultValue: 'Tất cả yêu cầu' }),
                  value: 'all',
                  icon: <FileSearchOutlined />,
                },
                {
                  label: t('profile:tab_profile', { defaultValue: 'Phê duyệt hồ sơ chuyên gia' }),
                  value: 'profile_update',
                  icon: <UserOutlined />,
                },
                {
                  label: t('profile:tab_codes', { defaultValue: 'Phê duyệt bảng code' }),
                  value: 'code_approval',
                  icon: <AuditOutlined />,
                },
              ]}
            />
          </Space>
        </div>
      </Card>

      {/* Card Danh sách & Bộ lọc */}
      <Card
        bordered={false}
        style={{
          borderRadius: 8,
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
        }}
      >
        {/* Tabs lọc theo trạng thái */}
        <Tabs
          activeKey={statusFilter}
          onChange={handleTabChange}
          items={[
            {
              key: 'pending',
              label: (
                <Badge count={pendingCount} offset={[10, 0]} size="small">
                  <span>{t('common:pending')}</span>
                </Badge>
              ),
            },
            {
              key: 'supplement_required',
              label: t('profile:status_supplement', { defaultValue: 'Yêu cầu bổ sung' }),
            },
            {
              key: 'approved',
              label: t('common:approved'),
            },
            {
              key: 'rejected',
              label: t('common:rejected'),
            },
            {
              key: 'cancelled',
              label: t('profile:status_cancelled', { defaultValue: 'Đã rút / Hủy' }),
            },
            {
              key: 'all',
              label: t('common:all', { defaultValue: 'Tất cả' }),
            },
          ]}
        />

        {/* Thanh tìm kiếm */}
        <div style={{ margin: '16px 0 20px' }}>
          <Row gutter={[12, 12]} align="middle">
            <Col xs={24} sm={16} md={12}>
              <Input
                placeholder={t('common:search')}
                prefix={<SearchOutlined style={{ color: '#8c8c8c' }} />}
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                onPressEnter={handleSearch}
                allowClear
              />
            </Col>
            <Col xs={24} sm={8} md={12}>
              <Space>
                <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>
                  {t('common:search')}
                </Button>
                <Button onClick={handleReset}>
                  {t('common:reset', { defaultValue: 'Đặt lại' })}
                </Button>
              </Space>
            </Col>
          </Row>
        </div>

        {/* Thông báo lỗi nếu API bị lỗi */}
        {isError && (
          <Alert
            type="error"
            showIcon
            message={t('common:error')}
            description={error instanceof Error ? error.message : t('common:error_occurred')}
            action={
              <Button onClick={() => refetch()}>
                {t('common:retry', { defaultValue: 'Thử lại' })}
              </Button>
            }
            style={{ marginBottom: 16, borderRadius: 8 }}
          />
        )}

        {/* Bảng Table Ant Design */}
        <Table<ProfileChangeRequest>
          rowKey="id"
          columns={columns}
          dataSource={response?.data || []}
          loading={isLoading}
          onChange={(pagination) => {
            if (pagination.current && pagination.current !== page) {
              setPage(pagination.current);
            }
            if (pagination.pageSize && pagination.pageSize !== pageSize) {
              setPageSize(pagination.pageSize);
              setPage(1);
            }
          }}
          pagination={{
            current: page,
            pageSize: pageSize,
            total: response?.total || 0,
            pageSizeOptions: ['10', '20', '50'],
            showSizeChanger: true,
            showTotal: (total, range) =>
              t('common:pagination_total', { range0: range[0], range1: range[1], total }),
          }}
          locale={{
            emptyText: (
              <Empty
                description={
                  appliedKeyword
                    ? `${t('common:no_data')} ("${appliedKeyword}")`
                    : t('common:no_data')
                }
                style={{ padding: '40px 0' }}
              />
            ),
          }}
        />
      </Card>

      {/* Drawer xem chi tiết và phê duyệt/từ chối */}
      <ProfileRequestDrawer
        open={isDrawerOpen}
        requestId={selectedRequestId}
        initialAction={drawerAction}
        onClose={handleCloseDrawer}
        onApproveSuccess={() => {
          refetch();
          handleCloseDrawer();
        }}
        onRejectSuccess={() => {
          refetch();
          handleCloseDrawer();
        }}
      />
    </div>
  );
};

export default ProfileRequestListPage;
