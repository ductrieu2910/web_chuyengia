import {
  ArrowLeftOutlined,
  AuditOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  CopyOutlined,
  DownloadOutlined,
  EditOutlined,
  EyeOutlined,
  FileOutlined,
  FilePdfOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  FileWordOutlined,
  HistoryOutlined,
  InfoCircleOutlined,
  KeyOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  StopOutlined,
  UploadOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Avatar,
  Button,
  Card,
  Col,
  Descriptions,
  Divider,
  Empty,
  Modal,
  Result,
  Row,
  Skeleton,
  Space,
  Table,
  Tabs,
  Tag,
  Timeline,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Can } from '../../components/auth';
import { ExpertActionMenu, ExpertStatusTag } from '../../components/experts';
import { ProfileRequestDrawer } from '../../components/profileRequests';
import { useAuth } from '../../contexts/AuthContext';
import {
  useActiveMasterDataOptions,
  useCodes,
  useExpert,
  useExpertActions,
  useExpertChangeRequests,
  usePendingRequestByExpert,
  useUserByExpert,
} from '../../hooks';
import {
  getExpertApprovedCodes,
  normalizeCodeValue,
  resetExpertPassword,
} from '../../services/expert.service';
import { type ExpertCodeItem, type ExpertDocument, SPEC_COLOR_MAP } from '../../types/expert';
import type { ProfileChangeRequest, ProfileRequestStatus } from '../../types/profileRequest';
import { formatDate, formatDateTime } from '../../utils/format';

const { Title, Text, Paragraph } = Typography;

// Helper tính đuôi tệp và icon tương ứng
function getFileExtension(filename: string): string {
  const parts = filename.split('.');
  const ext = parts.length > 1 ? parts[parts.length - 1] : undefined;
  return ext ? ext.toUpperCase() : 'FILE';
}

function getFileIcon(extension: string) {
  switch (extension) {
    case 'PDF':
      return <FilePdfOutlined style={{ color: '#ff4d4f', fontSize: 18 }} />;
    case 'DOC':
    case 'DOCX':
      return <FileWordOutlined style={{ color: '#1677ff', fontSize: 18 }} />;
    default:
      return <FileOutlined style={{ color: '#faad14', fontSize: 18 }} />;
  }
}

// Helper ước lượng dung lượng tệp theo độ dài tên
function estimateFileSize(name: string): string {
  const baseBytes = name.length * 37 * 1024 + 450 * 1024;
  if (baseBytes > 1024 * 1024) {
    return `${(baseBytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.round(baseBytes / 1024)} KB`;
}

export const ExpertDetailPage: React.FC = () => {
  const { t, i18n } = useTranslation([
    'expert',
    'common',
    'account',
    'profile',
    'masterData',
    'validation',
  ]);
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notification, message } = App.useApp();
  const { user: currentAuthUser } = useAuth();
  const isSuperadmin = currentAuthUser?.role === 'superadmin';
  const isAdminOrSuperadmin = isSuperadmin || currentAuthUser?.role === 'admin';

  // Truy vấn thông tin chuyên gia
  const { data: expert, isLoading, isError, error, refetch } = useExpert(id);

  // Truy vấn danh mục Loại hợp đồng để lấy đầy đủ thời hạn
  const { data: contractTypeOptions = [] } = useActiveMasterDataOptions('contract_type');
  const matchedContractType = contractTypeOptions.find(
    (o) => o.value === expert?.contractTypeId || o.name === expert?.contract,
  );
  const hasContractDuration = Boolean(
    matchedContractType?.durationValue && matchedContractType?.durationUnit,
  );
  const contractDurationText = hasContractDuration
    ? `${matchedContractType!.durationValue} ${matchedContractType!.durationUnit === 'day' ? t('masterData:unit_day') : matchedContractType!.durationUnit === 'month' ? t('masterData:unit_month') : t('masterData:unit_year')}`
    : t('expert:contract_no_limit');

  const contractStartDate = expert?.contractStartDate || expert?.createdAt;
  let contractEndDate = expert?.contractEndDate;
  if (!contractEndDate && hasContractDuration && contractStartDate) {
    const s = dayjs(contractStartDate);
    if (s.isValid()) {
      contractEndDate = s
        .add(matchedContractType!.durationValue!, matchedContractType!.durationUnit!)
        .format('YYYY-MM-DD');
    }
  }
  const isContractExpired = contractEndDate
    ? dayjs().isAfter(dayjs(contractEndDate), 'day')
    : false;

  // Truy vấn yêu cầu pending và toàn bộ lịch sử yêu cầu của chuyên gia
  const { data: pendingRequest, refetch: refetchPending } = usePendingRequestByExpert(id);
  const {
    data: expertRequests,
    isLoading: isLoadingRequests,
    refetch: refetchRequests,
  } = useExpertChangeRequests(id);

  // State điều khiển ProfileRequestDrawer
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [isRequestDrawerOpen, setIsRequestDrawerOpen] = useState<boolean>(false);
  const [selectedCodeRowDetail, setSelectedCodeRowDetail] = useState<ExpertCodeItem | null>(null);

  // Truy vấn tài khoản người dùng liên kết (cả Admin và Superadmin)
  const {
    data: linkedUser,
    isLoading: isLoadingLinkedUser,
    refetch: refetchLinkedUser,
  } = useUserByExpert(id);

  // Modal đặt lại mật khẩu cho chuyên gia
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetPasswordResult, setResetPasswordResult] = useState<{
    newPassword: string;
    username: string;
    expertName: string;
  } | null>(null);
  const [isResetting, setIsResetting] = useState(false);

  const handleResetPassword = async () => {
    if (!expert) return;
    try {
      setIsResetting(true);
      const res = await resetExpertPassword(expert.id);
      setResetPasswordResult({
        newPassword: res.newPassword,
        username: res.username,
        expertName: res.expertName,
      });
      setResetModalOpen(true);
      refetchLinkedUser();
    } catch (err) {
      notification.error({
        message: 'Đặt lại mật khẩu thất bại',
        description: err instanceof Error ? err.message : 'Không thể đặt lại mật khẩu.',
      });
    } finally {
      setIsResetting(false);
    }
  };

  // Hook xử lý các thao tác Approve, Reject, Suspend, Delete
  const { handleApprove, handleReject, handleSuspend, handleDelete, actionModals } =
    useExpertActions({
      onSuccess: () => {
        refetch();
        refetchPending();
        refetchRequests();
        if (isSuperadmin) {
          refetchLinkedUser();
        }
      },
      onDeleteSuccess: () => {
        navigate('/experts');
      },
    });

  // State phục vụ modal xem trước tài liệu
  const [previewDoc, setPreviewDoc] = useState<ExpertDocument | null>(null);

  // State phục vụ modal tải lên tài liệu giả lập
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [simulatedDocs, setSimulatedDocs] = useState<ExpertDocument[]>([]);

  // Danh sách dòng duyệt mã ngành / vai trò đã được duyệt (Phần B)
  const approvedCodeRows: ExpertCodeItem[] = React.useMemo(() => {
    return (expert?.codeRows || []).filter((r) => r.status === 'approved');
  }, [expert?.codeRows]);

  // Toàn bộ danh mục code chuẩn và danh sách mã ngành đã được phê duyệt của chuyên gia
  const { data: allCodes = [] } = useCodes();
  const approvedCodesList = React.useMemo(() => {
    return getExpertApprovedCodes(expert, allCodes);
  }, [expert, allCodes]);

  // 1. Trạng thái Loading
  if (isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Card bordered={false} style={{ borderRadius: 8 }}>
          <Skeleton active avatar={{ size: 64, shape: 'circle' }} paragraph={{ rows: 3 }} />
        </Card>
        <Card bordered={false} style={{ borderRadius: 8 }}>
          <Skeleton active paragraph={{ rows: 8 }} />
        </Card>
      </div>
    );
  }

  // 2. Trạng thái Không tìm thấy hồ sơ (404)
  const isNotFound =
    !expert ||
    (error instanceof Error &&
      (error.message.includes('Không tìm thấy') || error.message.includes('404')));

  if (isNotFound) {
    return (
      <Card bordered={false} style={{ borderRadius: 8, padding: '40px 0' }}>
        <Result
          status="404"
          title="404"
          subTitle={`Không tìm thấy hồ sơ chuyên gia với mã ID "${id}" hoặc chuyên gia này đã bị xóa khỏi hệ thống.`}
          extra={
            <Button type="primary" onClick={() => navigate('/experts')}>
              Quay lại danh sách chuyên gia
            </Button>
          }
        />
      </Card>
    );
  }

  // 3. Trạng thái Lỗi hệ thống khác
  if (isError) {
    return (
      <Card bordered={false} style={{ borderRadius: 8 }}>
        <Alert
          message="Không thể nạp thông tin chuyên gia"
          description={
            error instanceof Error
              ? error.message
              : 'Đã xảy ra sự cố trong quá trình truy vấn dữ liệu chi tiết.'
          }
          type="error"
          showIcon
          action={
            <Space>
              <Button type="primary" danger onClick={() => refetch()}>
                Thử lại
              </Button>
              <Button onClick={() => navigate('/experts')}>Quay lại</Button>
            </Space>
          }
        />
      </Card>
    );
  }

  // Danh sách tài liệu gộp chung với các tệp vừa giả lập tải lên
  const allDocuments: ExpertDocument[] = [...(expert.documents || []), ...simulatedDocs];

  // Cột bảng tài liệu
  const documentColumns: ColumnsType<ExpertDocument> = [
    {
      title: t('common:file'),
      dataIndex: 'name',
      key: 'name',
      render: (name: string, record: ExpertDocument) => {
        const ext = getFileExtension(name);
        return (
          <Space>
            {getFileIcon(ext)}
            <Text
              strong
              style={{ color: '#1677ff', cursor: 'pointer' }}
              onClick={() => setPreviewDoc(record)}
            >
              {name}
            </Text>
          </Space>
        );
      },
    },
    {
      title: 'Định dạng',
      dataIndex: 'name',
      key: 'extension',
      width: 120,
      render: (name: string) => {
        const ext = getFileExtension(name);
        return (
          <Tag color={ext === 'PDF' ? 'volcano' : ext.includes('DOC') ? 'blue' : 'default'}>
            {ext}
          </Tag>
        );
      },
    },
    {
      title: 'Dung lượng',
      key: 'size',
      width: 130,
      render: (_: unknown, record: ExpertDocument) => (
        <Text type="secondary">{estimateFileSize(record.name)}</Text>
      ),
    },
    {
      title: t('common:created_at'),
      dataIndex: 'uploadedAt',
      key: 'uploadedAt',
      width: 170,
      render: (date: string) => (
        <Text style={{ fontSize: 13 }}>{date ? formatDateTime(date, i18n.language) : '-'}</Text>
      ),
    },
    {
      title: t('common:status'),
      key: 'status',
      width: 140,
      render: () => <Tag color="success">{t('common:approved')}</Tag>,
    },
    {
      title: t('common:actions'),
      key: 'actions',
      width: 190,
      align: 'center',
      render: (_: unknown, record: ExpertDocument) => (
        <Space size={8}>
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => setPreviewDoc(record)}
          >
            {t('common:view_details')}
          </Button>
          <Button
            type="link"
            size="small"
            icon={<DownloadOutlined />}
            onClick={() => {
              message.success(`Downloading: ${record.name}`);
            }}
          >
            {t('common:download')}
          </Button>
        </Space>
      ),
    },
  ];

  // Helper render Tag trạng thái cho yêu cầu cập nhật hồ sơ
  const renderRequestStatusTag = (status: ProfileRequestStatus) => {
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
      case 'cancelled':
        return (
          <Tag color="default" icon={<StopOutlined />}>
            {t('common:cancel')}
          </Tag>
        );
      default:
        return <Tag>{status}</Tag>;
    }
  };

  // Cấu hình bảng hiển thị lịch sử yêu cầu cập nhật hồ sơ
  const requestColumns: ColumnsType<ProfileChangeRequest> = [
    {
      title: t('common:id'),
      dataIndex: 'id',
      key: 'id',
      width: 120,
      render: (reqId: string) => (
        <Tag color="blue" style={{ fontWeight: 600 }}>
          {reqId}
        </Tag>
      ),
    },
    {
      title: t('profile:col_requester'),
      dataIndex: 'requestedByUsername',
      key: 'requestedByUsername',
      width: 160,
      render: (_, r) => (
        <Space size={6}>
          <Avatar size="small" icon={<UserOutlined />} style={{ backgroundColor: '#1677ff' }} />
          <Text>{r.requestedByUsername || r.requestedBy}</Text>
        </Space>
      ),
    },
    {
      title: t('profile:col_submitted_at'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 160,
      render: (d: string) => (d ? formatDateTime(d, i18n.language) : '—'),
    },
    {
      title: t('profile:col_diff'),
      key: 'changesCount',
      width: 140,
      align: 'center',
      render: (_, r) => (
        <Tag color="purple" style={{ fontWeight: 600 }}>
          {r.changes?.length || 0} fields
        </Tag>
      ),
    },
    {
      title: t('common:status'),
      dataIndex: 'status',
      key: 'status',
      width: 130,
      render: (status: ProfileRequestStatus) => renderRequestStatusTag(status),
    },
    {
      title: t('profile:col_status'),
      key: 'reviewed',
      render: (_, r) => {
        if (!r.reviewedBy && !r.reviewedAt) {
          return <Text type="secondary">—</Text>;
        }
        return (
          <div>
            <Text strong>{r.reviewedBy || 'Admin'}</Text>
            {r.reviewedAt && (
              <div>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {formatDateTime(r.reviewedAt, i18n.language)}
                </Text>
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: t('common:actions'),
      key: 'action',
      width: 120,
      align: 'center',
      render: (_, r) => (
        <Button
          type="link"
          size="small"
          icon={<EyeOutlined />}
          onClick={() => {
            setSelectedRequestId(r.id);
            setIsRequestDrawerOpen(true);
          }}
        >
          {t('common:view_details')}
        </Button>
      ),
    },
  ];

  // Cấu hình 8 cột theo đúng đặc tả:
  // STT | Tiêu chuẩn | Vai trò | Code | Phương pháp đánh giá năng lực | Diễn giải | Thời gian | Hồ sơ
  const codeRowColumns: ColumnsType<ExpertCodeItem> = [
    {
      title: t('common:stt'),
      key: 'stt',
      width: 60,
      align: 'center',
      render: (_val, _rec, idx) => idx + 1,
    },
    {
      title: t('common:standards'),
      dataIndex: 'standard',
      key: 'standard',
      render: (std: string) => (
        <Tag color="geekblue" style={{ fontWeight: 600 }}>
          {std}
        </Tag>
      ),
    },
    {
      title: t('common:role'),
      dataIndex: 'role',
      key: 'role',
      render: (role: string) => <Tag color="purple">{role}</Tag>,
    },
    {
      title: t('common:code'),
      dataIndex: 'code',
      key: 'code',
      render: (code: string) => {
        const norm = normalizeCodeValue(code);
        const codeObj = allCodes.find((c) => c.classCode === norm);
        const name = codeObj?.vietnameseName || codeObj?.className;
        return (
          <Space>
            <Tag color="gold" style={{ fontWeight: 600 }}>
              {norm}
            </Tag>
            {name && (
              <Text ellipsis style={{ fontSize: 13, maxWidth: 160 }} title={name}>
                {name}
              </Text>
            )}
          </Space>
        );
      },
    },
    {
      title: 'Phương pháp đánh giá năng lực',
      dataIndex: 'evaluationMethod',
      key: 'evaluationMethod',
      render: (method: string) => <Text style={{ fontSize: 13 }}>{method || '—'}</Text>,
    },
    {
      title: t('common:description'),
      dataIndex: 'description',
      key: 'description',
      render: (desc: string) => (
        <Text ellipsis style={{ maxWidth: 220 }} title={desc}>
          {desc || '—'}
        </Text>
      ),
    },
    {
      title: t('common:created_at'),
      dataIndex: 'approvedAt',
      key: 'approvedAt',
      render: (date?: string, rec?: ExpertCodeItem) => (
        <Text style={{ fontSize: 12 }}>
          {date
            ? formatDate(date, i18n.language)
            : rec?.createdAt
              ? formatDate(rec.createdAt, i18n.language)
              : '—'}
        </Text>
      ),
    },
    {
      title: t('common:file'),
      key: 'document',
      render: (_, rec) =>
        rec.documentName ? (
          <a href={rec.documentUrl || '#'} target="_blank" rel="noopener noreferrer">
            <Space size={4}>
              <FileTextOutlined style={{ color: '#1677ff' }} />
              <Text ellipsis style={{ maxWidth: 120 }}>
                {rec.documentName}
              </Text>
            </Space>
          </a>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: t('common:actions'),
      key: 'action',
      width: 90,
      align: 'center',
      render: (_, rec) => (
        <Button
          type="link"
          size="small"
          icon={<EyeOutlined style={{ color: '#0c0f0b' }} />}
          onClick={() => setSelectedCodeRowDetail(rec)}
        ></Button>
      ),
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 1. Nếu expert có request 'pending': hiện Alert info ở đầu trang */}
      {pendingRequest && (
        <Alert
          type="info"
          showIcon
          icon={<InfoCircleOutlined style={{ fontSize: 18 }} />}
          message={
            <span style={{ fontWeight: 600 }}>
              Chuyên gia này có yêu cầu cập nhật đang chờ duyệt
            </span>
          }
          description={
            <div style={{ marginTop: 2 }}>
              Yêu cầu mã <strong>{pendingRequest.id}</strong> (gửi lúc{' '}
              {dayjs(pendingRequest.createdAt).format('DD/MM/YYYY HH:mm')}) gồm{' '}
              <strong>{pendingRequest.changes?.length || 0} mục thay đổi</strong> đang chờ duyệt.
              {pendingRequest.note && (
                <div style={{ marginTop: 4, fontStyle: 'italic', color: '#595959' }}>
                  Ghi chú: &ldquo;{pendingRequest.note}&rdquo;
                </div>
              )}
            </div>
          }
          action={
            <Button
              type="primary"
              size="small"
              icon={<EyeOutlined />}
              onClick={() => {
                setSelectedRequestId(pendingRequest.id);
                setIsRequestDrawerOpen(true);
              }}
            >
              {t('expert:view_request')}
            </Button>
          }
          style={{ borderRadius: 8 }}
        />
      )}

      {/* 1. Header Card: Tổng quan thông tin & Các action */}
      <Card
        bordered={false}
        style={{
          borderRadius: 8,
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Nút Quay lại và Khối Tiêu đề + Thao tác */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <Space size={12} align="center">
              <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/experts')}>
                {t('common:back')}
              </Button>
              <Avatar size={52} icon={<UserOutlined />} style={{ backgroundColor: '#1677ff' }} />
              <div>
                <Space size={8} align="center" wrap>
                  <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
                    {expert.expertName}
                  </Title>
                  <Tag color="geekblue" style={{ fontWeight: 600 }}>
                    {expert.id}
                  </Tag>
                  <ExpertStatusTag status={expert.status} />
                </Space>
                <div style={{ marginTop: 2 }}>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    {expert.role} • {expert.email} • {expert.phone}
                  </Text>
                </div>
              </div>
            </Space>

            {/* Các action Edit / Approve / Reject / Suspend / Delete nằm trong Dropdown MoreOutlined */}
            <Space size={8}>
              <Can permission="expert:manage">
                <Button
                  type="primary"
                  icon={<EditOutlined />}
                  onClick={() => navigate(`/experts/${expert.id}/edit`)}
                >
                  {t('common:edit')}
                </Button>
              </Can>

              <ExpertActionMenu
                expert={expert}
                hideView
                onApprove={handleApprove}
                onReject={handleReject}
                onSuspend={handleSuspend}
                onDelete={handleDelete}
                buttonType="default"
                buttonText={t('common:actions')}
              />
            </Space>
          </div>

          <Divider style={{ margin: '8px 0' }} />

          {/* Các field chính: Type, Contract, Specialization, Experience, Training, Standards, Role, Code, Manday */}
          <Row gutter={[16, 12]}>
            <Col xs={24} sm={12} md={8} lg={6}>
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                {t('common:contracts')}
              </Text>
              <div style={{ marginTop: 4 }}>
                <Text strong style={{ fontSize: 13, marginRight: 6 }}>
                  {expert.contract}
                </Text>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                  {/* Loại hợp đồng & Thời hạn */}
                  <Tag color="cyan" style={{ fontSize: 11, margin: 0 }}>
                    {/* Thời hạn: {contractDurationText} */}
                    {t('expert:contract_duration', { duration: contractDurationText })}
                  </Tag>
                  {contractEndDate ? (
                    <Tag
                      color={isContractExpired ? 'error' : 'blue'}
                      style={{ fontSize: 11, margin: 0 }}
                    >
                      {isContractExpired
                        ? t('expert:contract_expired', {
                            date: formatDate(contractEndDate, i18n.language),
                          })
                        : t('expert:contract_due', {
                            date: formatDate(contractEndDate, i18n.language),
                          })}
                    </Tag>
                  ) : (
                    <Tag color="default" style={{ fontSize: 11, margin: 0 }}>
                      {t('expert:contract_no_limit')}
                    </Tag>
                  )}
                </div>
              </div>
            </Col>

            <Col xs={24} sm={12} md={8} lg={6}>
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                {t('common:expertise')}
              </Text>
              <Space size={[4, 4]} wrap style={{ marginTop: 4 }}>
                {expert.specialization.map((spec) => (
                  <Tag key={spec} color={SPEC_COLOR_MAP[spec] || 'default'}>
                    {spec}
                  </Tag>
                ))}
              </Space>
            </Col>

            <Col xs={24} sm={12} md={8} lg={6}>
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                {t('expert:tab_experience')}
              </Text>
              <Tag color="cyan" style={{ marginTop: 4 }}>
                {expert.experience} {t('masterData:unit_year')}
              </Tag>
            </Col>

            <Col xs={24} sm={12} md={8} lg={6}>
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                {t('common:training_courses')} / {t('common:certificates')}
              </Text>
              <Tooltip title={(expert.training || []).join(', ')}>
                <Tag color="volcano" style={{ marginTop: 4, cursor: 'pointer' }}>
                  {(expert.training || []).length} {t('common:training_courses')}
                </Tag>
              </Tooltip>
            </Col>

            <Col xs={24} sm={12} md={8} lg={6}>
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                {t('common:standards')}
              </Text>
              <Space size={[4, 4]} wrap style={{ marginTop: 4 }}>
                {expert.standards.map((std) => (
                  <Tag key={std} color="geekblue">
                    {std}
                  </Tag>
                ))}
              </Space>
            </Col>

            <Col xs={24} sm={12} md={8} lg={6}>
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                {t('common:roles')}
              </Text>
              <Space size={[4, 4]} wrap style={{ marginTop: 4 }}>
                {expert.roles && expert.roles.length > 0 ? (
                  expert.roles.map((r) => (
                    <Tag key={r} color="purple">
                      {r}
                    </Tag>
                  ))
                ) : (
                  <Tag color="purple">{expert.role}</Tag>
                )}
              </Space>
            </Col>

            <Col xs={24} sm={12} md={8} lg={6}>
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                {t('common:codes')} & Manday
              </Text>
              <Space size={6} wrap style={{ marginTop: 4 }}>
                {approvedCodesList.length > 0 ? (
                  approvedCodesList.map((c) => (
                    <Tooltip key={c.classCode} title={c.label}>
                      <Tag color="purple" style={{ cursor: 'pointer' }}>
                        {c.classCode}
                      </Tag>
                    </Tooltip>
                  ))
                ) : (
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    —
                  </Text>
                )}
                <Tag color="gold">{expert.manday} manday</Tag>
              </Space>
            </Col>
          </Row>

          {/* Cảnh báo lý do Từ chối hoặc Tạm đình chỉ (nếu có) */}
          {expert.status === 'rejected' && expert.rejectionReason && (
            <Alert
              type="error"
              showIcon
              message={t('common:rejected')}
              description={expert.rejectionReason}
              style={{ borderRadius: 6 }}
            />
          )}

          {expert.status === 'suspended' && expert.suspensionReason && (
            <Alert
              type="warning"
              showIcon
              message={t('common:suspended')}
              description={expert.suspensionReason}
              style={{ borderRadius: 6 }}
            />
          )}
        </div>
      </Card>

      {/* 1.5. Khối Thông tin tài khoản đăng nhập (Hiển thị cho cả Admin và Superadmin) */}
      <Card
        bordered={false}
        style={{
          borderRadius: 8,
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
        }}
        title={
          <Space>
            <KeyOutlined style={{ color: '#1677ff' }} />
            <span style={{ fontWeight: 600 }}>{t('expert:account_title')}</span>
          </Space>
        }
        extra={
          <Space>
            <Button
              type="primary"
              icon={<KeyOutlined />}
              loading={isResetting}
              onClick={handleResetPassword}
            >
              {t('expert:reset_password')}
            </Button>
            {isSuperadmin && (
              <Button type="link" size="small" onClick={() => navigate('/users')}>
                {t('expert:manage_in_users')}
              </Button>
            )}
          </Space>
        }
      >
        {isLoadingLinkedUser ? (
          <Skeleton active paragraph={{ rows: 2 }} />
        ) : linkedUser ? (
          <Descriptions
            bordered
            size="middle"
            column={{ xxl: 4, xl: 4, lg: 2, md: 2, sm: 1, xs: 1 }}
          >
            <Descriptions.Item label={t('expert:username')}>
              <Text strong style={{ color: '#1677ff', fontSize: 14 }}>
                {linkedUser.username}
              </Text>
            </Descriptions.Item>
            <Descriptions.Item label={t('common:personal_email')}>
              {linkedUser.personalEmail || linkedUser.email}
            </Descriptions.Item>
            <Descriptions.Item label={t('common:company_email')}>
              {linkedUser.companyEmail || '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('common:phone_number')}>
              {linkedUser.phone || expert.phone || '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('expert:system_role')}>
              <Tag color="green">{t('common:experts')}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label={t('expert:account_status')}>
              {linkedUser.status === 'active' ? (
                <Tag color="success" icon={<CheckCircleOutlined />}>
                  {t('common:active')}
                </Tag>
              ) : (
                <Tag color="error" icon={<LockOutlined />}>
                  {t('common:locked')}
                </Tag>
              )}
            </Descriptions.Item>
            <Descriptions.Item label={t('expert:account_created_at')}>
              {formatDateTime(linkedUser.createdAt, i18n.language)}
            </Descriptions.Item>
            <Descriptions.Item label={t('expert:last_login')}>
              {linkedUser.lastLoginAt
                ? formatDateTime(linkedUser.lastLoginAt, i18n.language)
                : t('expert:never_logged_in')}
            </Descriptions.Item>
          </Descriptions>
        ) : (
          <Empty description={t('expert:no_account_found')} />
        )}
      </Card>

      {/* 2. Chi tiết 5 Tabs theo yêu cầu */}
      <Card
        bordered={false}
        style={{
          borderRadius: 8,
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
        }}
      >
        <Tabs
          defaultActiveKey="basic"
          type="card"
          items={[
            // Tab 1: Basic Information
            {
              key: 'basic',
              label: (
                <span>
                  <UserOutlined /> {t('expert:tab_basic')}
                </span>
              ),
              children: (
                <div style={{ padding: '8px 0' }}>
                  <Descriptions
                    bordered
                    size="middle"
                    column={{ xxl: 3, xl: 3, lg: 2, md: 2, sm: 1, xs: 1 }}
                  >
                    <Descriptions.Item label={t('expert:field_fullname')}>
                      <Text strong>{expert.expertName}</Text>
                    </Descriptions.Item>
                    <Descriptions.Item label={t('common:id')}>
                      <Text copyable>{expert.id}</Text>
                    </Descriptions.Item>
                    <Descriptions.Item label={t('common:status')}>
                      <ExpertStatusTag status={expert.status} />
                    </Descriptions.Item>

                    <Descriptions.Item label={t('expert:field_contract_type')}>
                      <Tag color="blue">{expert.contract}</Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label={t('common:contract_end_date')}>
                      <Tag color="cyan">{contractDurationText}</Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label={t('common:time_range', 'Thời gian')}>
                      {contractStartDate ? formatDate(contractStartDate, i18n.language) : '—'}
                      {' → '}
                      {contractEndDate ? (
                        <Tag color={isContractExpired ? 'error' : 'blue'} style={{ marginLeft: 6 }}>
                          {formatDate(contractEndDate, i18n.language)}
                        </Tag>
                      ) : (
                        t('expert:contract_no_limit')
                      )}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('common:role')}>
                      <Tag color="purple">{expert.role}</Tag>
                    </Descriptions.Item>

                    <Descriptions.Item label={t('common:codes')} span={2}>
                      {approvedCodesList.length > 0 ? (
                        <Space direction="vertical" size={4} style={{ width: '100%' }}>
                          {approvedCodesList.map((c) => (
                            <Space key={c.classCode}>
                              <Tag color="purple">{c.classCode}</Tag>
                              <Text strong>{c.name}</Text>
                            </Space>
                          ))}
                        </Space>
                      ) : (
                        <Text type="secondary">—</Text>
                      )}
                    </Descriptions.Item>
                    <Descriptions.Item label="Manday">
                      <Tag color="gold">{expert.manday} manday</Tag>
                    </Descriptions.Item>

                    <Descriptions.Item label={t('common:personal_email')}>
                      <a href={`mailto:${expert.email}`}>{expert.email}</a>
                    </Descriptions.Item>
                    <Descriptions.Item label={t('common:phone_number')}>
                      <a href={`tel:${expert.phone}`}>{expert.phone}</a>
                    </Descriptions.Item>
                    <Descriptions.Item label={t('expert:field_gender')}>
                      {expert.gender || '—'}
                    </Descriptions.Item>

                    <Descriptions.Item label={t('expert:field_dob')}>
                      {expert.dateOfBirth ? formatDate(expert.dateOfBirth, i18n.language) : '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('expert:field_address')}>
                      {expert.address || '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('expert:field_current_address')}>
                      {expert.city || '—'}
                    </Descriptions.Item>

                    <Descriptions.Item label={t('common:note')}>
                      {expert.country || 'Việt Nam'}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('common:created_at')}>
                      {formatDateTime(expert.createdAt, i18n.language)}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('common:updated_at')}>
                      {formatDateTime(expert.updatedAt, i18n.language)}
                    </Descriptions.Item>
                  </Descriptions>
                </div>
              ),
            },

            // Tab 2: Phần B: Bảng Vai trò & Code (Đã duyệt)
            {
              key: 'code-table',
              label: (
                <span>
                  <AuditOutlined /> {t('expert:tab_part_b')} ({approvedCodeRows.length})
                </span>
              ),
              children: (
                <div style={{ padding: '8px 0' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 12,
                      marginBottom: 16,
                    }}
                  >
                    <div>
                      <Text strong style={{ fontSize: 15 }}>
                        {t('expert:tab_part_b')}
                      </Text>
                      <Paragraph type="secondary" style={{ margin: '2px 0 0', fontSize: 13 }}>
                        {t('common:codes')} & {t('common:roles')}
                      </Paragraph>
                    </div>
                    <Tag color="success" style={{ fontWeight: 600 }}>
                      {approvedCodeRows.length} {t('common:approved')}
                    </Tag>
                  </div>

                  <Table<ExpertCodeItem>
                    rowKey="id"
                    columns={codeRowColumns}
                    dataSource={approvedCodeRows}
                    pagination={false}
                    locale={{
                      emptyText: (
                        <Empty description={t('common:no_data')} style={{ padding: '30px 0' }} />
                      ),
                    }}
                  />
                </div>
              ),
            },

            // Tab 3: Professional Information
            {
              key: 'professional',
              label: (
                <span>
                  <AuditOutlined /> {t('expert:tab_professional')}
                </span>
              ),
              children: (
                <div
                  style={{ display: 'flex', flexDirection: 'column', gap: 20, padding: '8px 0' }}
                >
                  {/* Chi tiết năng lực chuyên môn */}
                  <Descriptions bordered size="middle" column={{ xs: 1, sm: 1, md: 2 }}>
                    <Descriptions.Item label={t('common:expertise')}>
                      <Space size={[4, 4]} wrap>
                        {expert.specialization.map((spec) => (
                          <Tag key={spec} color={SPEC_COLOR_MAP[spec] || 'default'}>
                            {spec}
                          </Tag>
                        ))}
                      </Space>
                    </Descriptions.Item>

                    <Descriptions.Item label={t('expert:tab_experience')}>
                      <Text strong style={{ color: '#1677ff', fontSize: 15 }}>
                        {expert.experience} {t('masterData:unit_year')}
                      </Text>
                    </Descriptions.Item>

                    <Descriptions.Item label={t('common:standards')}>
                      <Space size={[4, 4]} wrap>
                        {expert.standards.map((std) => (
                          <Tag key={std} color="geekblue">
                            {std}
                          </Tag>
                        ))}
                      </Space>
                    </Descriptions.Item>

                    <Descriptions.Item label={t('common:role')}>
                      <Tag color="purple">{expert.role}</Tag>
                    </Descriptions.Item>

                    <Descriptions.Item label={t('expert:field_education')} span={2}>
                      <Text>{expert.education || '—'}</Text>
                    </Descriptions.Item>

                    <Descriptions.Item label={t('common:training_courses')} span={2}>
                      <Space direction="vertical" size={6} style={{ width: '100%' }}>
                        {(expert.training || []).map((train, idx) => (
                          <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <CheckCircleOutlined style={{ color: '#52c41a' }} />
                            <span>{train}</span>
                          </div>
                        ))}
                      </Space>
                    </Descriptions.Item>

                    <Descriptions.Item label={t('common:certificates')} span={2}>
                      {expert.certifications && expert.certifications.length > 0 ? (
                        <Space size={[8, 8]} wrap>
                          {expert.certifications.map((cert, idx) => (
                            <Tag key={idx} icon={<SafetyCertificateOutlined />} color="gold">
                              {cert}
                            </Tag>
                          ))}
                        </Space>
                      ) : (
                        <Text type="secondary">—</Text>
                      )}
                    </Descriptions.Item>

                    <Descriptions.Item label={t('common:skills')} span={2}>
                      {expert.skills && expert.skills.length > 0 ? (
                        <Space size={[6, 6]} wrap>
                          {expert.skills.map((skill, idx) => (
                            <Tag key={idx} color="cyan">
                              {skill}
                            </Tag>
                          ))}
                        </Space>
                      ) : (
                        <Text type="secondary">—</Text>
                      )}
                    </Descriptions.Item>

                    <Descriptions.Item label={t('expert:field_note')} span={2}>
                      <Paragraph style={{ margin: 0, lineHeight: 1.7 }}>
                        {expert.expertName} • {expert.experience} {t('masterData:unit_year')} •{' '}
                        {expert.specialization.join(', ')} • {expert.standards.join(', ')} •{' '}
                        {expert.role}.
                      </Paragraph>
                    </Descriptions.Item>
                  </Descriptions>
                </div>
              ),
            },

            // Tab 3: Experience (Kinh nghiệm làm việc)
            {
              key: 'experience',
              label: (
                <span>
                  <HistoryOutlined /> {t('expert:tab_experience')} (
                  {expert.experiences?.length || 0})
                </span>
              ),
              children: (
                <div style={{ padding: '16px 8px' }}>
                  {expert.experiences && expert.experiences.length > 0 ? (
                    <Timeline
                      items={expert.experiences.map((exp) => ({
                        color: 'blue',
                        children: (
                          <div style={{ marginBottom: 16 }}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                gap: 8,
                              }}
                            >
                              <Space size={8}>
                                <Text strong style={{ fontSize: 15, color: '#1677ff' }}>
                                  {exp.organization}
                                </Text>
                                <Tag color="blue">{exp.position}</Tag>
                              </Space>
                              <Text type="secondary" style={{ fontSize: 13 }}>
                                <ClockCircleOutlined style={{ marginRight: 4 }} />
                                {exp.startDate} - {exp.endDate || '—'}
                              </Text>
                            </div>
                            {exp.description && (
                              <Paragraph
                                style={{
                                  marginTop: 8,
                                  marginBottom: 0,
                                  color: '#595959',
                                  lineHeight: 1.6,
                                }}
                              >
                                {exp.description}
                              </Paragraph>
                            )}
                          </div>
                        ),
                      }))}
                    />
                  ) : (
                    <Empty description={t('common:no_data')} style={{ padding: '30px 0' }} />
                  )}
                </div>
              ),
            },

            // Tab 4: Documents (Tài liệu đính kèm)
            {
              key: 'documents',
              label: (
                <span>
                  <FileTextOutlined /> {t('expert:tab_documents')} ({allDocuments.length})
                </span>
              ),
              children: (
                <div
                  style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '8px 0' }}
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
                    <Text type="secondary">{t('common:file')}</Text>
                    <Button
                      type="primary"
                      icon={<UploadOutlined />}
                      onClick={() => setUploadModalOpen(true)}
                    >
                      {t('expert:upload_new_doc')}
                    </Button>
                  </div>

                  <Table<ExpertDocument>
                    rowKey="id"
                    columns={documentColumns}
                    dataSource={allDocuments}
                    pagination={false}
                    locale={{
                      emptyText: (
                        <Empty description={t('common:no_data')} style={{ padding: '30px 0' }}>
                          <Button
                            type="primary"
                            icon={<UploadOutlined />}
                            onClick={() => setUploadModalOpen(true)}
                          >
                            {t('expert:upload_new_doc')}
                          </Button>
                        </Empty>
                      ),
                    }}
                  />
                </div>
              ),
            },

            // Tab 5: Activity (Lịch sử hoạt động)
            {
              key: 'activity',
              label: (
                <span>
                  <ClockCircleOutlined /> {t('expert:tab_activity')} (
                  {expert.activities?.length || 0})
                </span>
              ),
              children: (
                <div style={{ padding: '16px 8px' }}>
                  {expert.activities && expert.activities.length > 0 ? (
                    <Timeline
                      items={expert.activities.map((act) => {
                        const titleLower = act.title.toLowerCase();
                        let dotColor = 'blue';
                        if (titleLower.includes('duyệt') || titleLower.includes('kích hoạt')) {
                          dotColor = 'green';
                        } else if (titleLower.includes('từ chối')) {
                          dotColor = 'red';
                        } else if (titleLower.includes('đình chỉ')) {
                          dotColor = 'orange';
                        }

                        return {
                          color: dotColor,
                          children: (
                            <div style={{ marginBottom: 14 }}>
                              <Space size={8} align="baseline" wrap>
                                <Text strong style={{ fontSize: 14 }}>
                                  {act.title}
                                </Text>
                                <Text type="secondary" style={{ fontSize: 12 }}>
                                  {formatDateTime(act.date, i18n.language)}
                                </Text>
                              </Space>
                              {act.description && (
                                <div style={{ marginTop: 4, color: '#595959', fontSize: 13 }}>
                                  {act.description}
                                </div>
                              )}
                            </div>
                          ),
                        };
                      })}
                    />
                  ) : (
                    <Empty description={t('common:no_data')} style={{ padding: '30px 0' }} />
                  )}
                </div>
              ),
            },

            // Tab 5: Yêu cầu cập nhật hồ sơ (Chỉ Superadmin / Admin)
            ...(isAdminOrSuperadmin
              ? [
                  {
                    key: 'profile-requests',
                    label: (
                      <span>
                        <FileSearchOutlined /> {t('expert:tab_requests')}
                        {expertRequests && expertRequests.length > 0 && (
                          <Tag
                            color={pendingRequest ? 'error' : 'default'}
                            style={{ marginLeft: 6, fontSize: 11 }}
                          >
                            {expertRequests.length}
                          </Tag>
                        )}
                      </span>
                    ),
                    children: (
                      <div style={{ padding: '8px 0' }}>
                        <Table<ProfileChangeRequest>
                          rowKey="id"
                          columns={requestColumns}
                          dataSource={expertRequests || []}
                          loading={isLoadingRequests}
                          locale={{
                            emptyText: <Empty description={t('common:no_data')} />,
                          }}
                          pagination={{
                            pageSize: 10,
                            showTotal: (total) => `Total: ${total}`,
                          }}
                        />
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Card>

      {/* Modal Xem trước tài liệu (Preview) */}
      <Modal
        title={`${t('expert:preview_document')}: ${previewDoc?.name || ''}`}
        open={Boolean(previewDoc)}
        onCancel={() => setPreviewDoc(null)}
        footer={[
          <Button key="close" onClick={() => setPreviewDoc(null)}>
            {t('common:close')}
          </Button>,
          <Button
            key="download"
            type="primary"
            icon={<DownloadOutlined />}
            onClick={() => {
              if (previewDoc) {
                message.success(`Downloading: ${previewDoc.name}`);
              }
            }}
          >
            {t('common:download')}
          </Button>,
        ]}
      >
        {previewDoc && (
          <div style={{ padding: '16px 0' }}>
            <Descriptions bordered size="small" column={1}>
              <Descriptions.Item label={t('common:file')}>{previewDoc.name}</Descriptions.Item>
              <Descriptions.Item label="Format">
                {getFileExtension(previewDoc.name)}
              </Descriptions.Item>
              <Descriptions.Item label="Size">
                {estimateFileSize(previewDoc.name)}
              </Descriptions.Item>
              <Descriptions.Item label={t('common:created_at')}>
                {previewDoc.uploadedAt ? formatDateTime(previewDoc.uploadedAt, i18n.language) : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="URL">
                <Text ellipsis copyable style={{ maxWidth: 320 }}>
                  {previewDoc.url}
                </Text>
              </Descriptions.Item>
            </Descriptions>

            <div
              style={{
                marginTop: 20,
                padding: 24,
                textAlign: 'center',
                backgroundColor: '#f5f5f5',
                borderRadius: 6,
                border: '1px dashed #d9d9d9',
              }}
            >
              <div style={{ fontSize: 36, marginBottom: 8 }}>
                {getFileIcon(getFileExtension(previewDoc.name))}
              </div>
              <Text strong>{previewDoc.name}</Text>
              <div style={{ marginTop: 12 }}>
                <a href={previewDoc.url} target="_blank" rel="noopener noreferrer">
                  <Button type="default" size="small" icon={<EyeOutlined />}>
                    {t('common:view_details')}
                  </Button>
                </a>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Tải lên tài liệu giả lập */}
      <Modal
        title={t('expert:upload_new_doc')}
        open={uploadModalOpen}
        onCancel={() => setUploadModalOpen(false)}
        onOk={() => {
          const newDoc: ExpertDocument = {
            id: `doc-${Date.now()}`,
            name: `Ho_So_Chung_Chi_Bo_Sung_${Date.now().toString().slice(-4)}.pdf`,
            url: `https://storage.example.com/docs/extra_${Date.now()}.pdf`,
            uploadedAt: new Date().toISOString(),
          };
          setSimulatedDocs((prev) => [newDoc, ...prev]);
          message.success('Uploaded successfully!');
          setUploadModalOpen(false);
        }}
        okText={t('common:confirm')}
        cancelText={t('common:cancel')}
      >
        <div style={{ padding: '16px 0', textAlign: 'center' }}>
          <div
            style={{
              padding: '30px 20px',
              border: '2px dashed #1677ff',
              backgroundColor: '#f0f5ff',
              borderRadius: 8,
              cursor: 'pointer',
            }}
          >
            <UploadOutlined style={{ fontSize: 36, color: '#1677ff' }} />
            <div style={{ marginTop: 8 }}>
              <Text strong>{t('common:upload')}</Text>
            </div>
            <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
              PDF, DOC, DOCX, JPG, PNG (max 25MB)
            </Text>
          </div>
        </div>
      </Modal>

      {/* Các Modals dùng chung: Từ chối hồ sơ, Tạm đình chỉ */}
      {actionModals}

      {/* Modal Đặt lại mật khẩu cho chuyên gia */}
      <Modal
        title={
          <Space>
            <CheckCircleOutlined style={{ color: '#52c41a' }} />
            <span style={{ fontWeight: 600 }}>{t('expert:reset_password')}</span>
          </Space>
        }
        open={resetModalOpen}
        onCancel={() => setResetModalOpen(false)}
        footer={[
          <Button key="close" onClick={() => setResetModalOpen(false)}>
            {t('common:close')}
          </Button>,
          <Button
            key="copy"
            type="primary"
            icon={<CopyOutlined />}
            onClick={() => {
              if (resetPasswordResult?.newPassword) {
                navigator.clipboard.writeText(resetPasswordResult.newPassword);
                message.success('Copied!');
              }
            }}
          >
            Copy
          </Button>,
        ]}
      >
        <div style={{ padding: '8px 0' }}>
          <p>
            {resetPasswordResult?.username} ({resetPasswordResult?.expertName}):
          </p>
          <div style={{ textAlign: 'center', padding: '16px 0' }}>
            <Tag
              color="blue"
              style={{ fontSize: 18, padding: '6px 16px', letterSpacing: 1, fontWeight: 700 }}
            >
              {resetPasswordResult?.newPassword}
            </Tag>
          </div>
        </div>
      </Modal>

      {/* Modal xem chi tiết dòng Vai trò & Code (Phần B) */}
      <Modal
        title={
          <Space>
            <AuditOutlined style={{ color: '#1677ff' }} />
            <span>
              {t('common:role')} & {t('common:codes')}
            </span>
          </Space>
        }
        open={!!selectedCodeRowDetail}
        onCancel={() => setSelectedCodeRowDetail(null)}
        footer={[
          <Button key="close" type="primary" onClick={() => setSelectedCodeRowDetail(null)}>
            {t('common:close')}
          </Button>,
        ]}
        width={680}
      >
        {selectedCodeRowDetail && (
          <Descriptions bordered size="middle" column={1} style={{ marginTop: 12 }}>
            <Descriptions.Item label={t('common:standards')}>
              <Tag color="geekblue" style={{ fontWeight: 600 }}>
                {selectedCodeRowDetail.standard}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label={t('common:role')}>
              <Tag color="purple">{selectedCodeRowDetail.role}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label={t('common:code')}>
              <Space>
                <Tag color="gold" style={{ fontWeight: 600, fontSize: 13 }}>
                  {normalizeCodeValue(selectedCodeRowDetail.code)}
                </Tag>
                {(() => {
                  const norm = normalizeCodeValue(selectedCodeRowDetail.code);
                  const cObj = allCodes.find((c) => c.classCode === norm);
                  const name = cObj?.vietnameseName || cObj?.className;
                  return name ? <Text strong>{name}</Text> : null;
                })()}
              </Space>
            </Descriptions.Item>
            <Descriptions.Item label="Phương pháp đánh giá năng lực">
              {selectedCodeRowDetail.evaluationMethod || '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('common:description')}>
              {selectedCodeRowDetail.description || '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('common:created_at')}>
              {selectedCodeRowDetail.approvedAt
                ? formatDateTime(selectedCodeRowDetail.approvedAt, i18n.language)
                : '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('common:file')}>
              {selectedCodeRowDetail.documentName ? (
                <a
                  href={selectedCodeRowDetail.documentUrl || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <FileTextOutlined style={{ color: '#1677ff' }} />
                  <span>{selectedCodeRowDetail.documentName}</span>
                  <DownloadOutlined />
                </a>
              ) : (
                <Text type="secondary">—</Text>
              )}
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>

      {/* Drawer xem chi tiết và phê duyệt/từ chối yêu cầu cập nhật */}
      <ProfileRequestDrawer
        open={isRequestDrawerOpen}
        requestId={selectedRequestId}
        onClose={() => {
          setIsRequestDrawerOpen(false);
          setSelectedRequestId(null);
        }}
        onApproveSuccess={() => {
          refetch();
          refetchPending();
          refetchRequests();
        }}
        onRejectSuccess={() => {
          refetchPending();
          refetchRequests();
        }}
      />
    </div>
  );
};

export default ExpertDetailPage;
