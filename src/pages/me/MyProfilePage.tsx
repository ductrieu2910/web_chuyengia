import {
  AuditOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  EnvironmentOutlined,
  EyeOutlined,
  FilePdfOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  HistoryOutlined,
  InfoCircleOutlined,
  MailOutlined,
  PhoneOutlined,
  PlusOutlined,
  SafetyCertificateOutlined,
  SendOutlined,
  StopOutlined,
  UserOutlined,
  WarningOutlined,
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
  Drawer,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Skeleton,
  Space,
  Table,
  Tabs,
  Tag,
  Timeline,
  Tooltip,
  Typography,
  theme,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExpertForm, ExpertStatusTag } from '../../components/experts';
import { ProfileRequestDiffTable } from '../../components/profileRequests';
import { useAuth } from '../../contexts/AuthContext';
import {
  useActiveMasterDataOptions,
  useCancelChangeRequest,
  useCodes,
  useMyChangeRequests,
  useMyProfile,
  useSubmitChangeRequest,
  useSubmitCodeApprovalRequest,
} from '../../hooks';
import { getExpertApprovedCodes, updateExpertCodeRows } from '../../services/expert.service';
import { calculateProfileChanges } from '../../services/profileRequest.service';
import type { Expert, ExpertCodeItem, ExpertDocument } from '../../types/expert';
import { SPEC_COLOR_MAP } from '../../types/expert';
import type { ProfileChangeRequest, ProfileFieldChange } from '../../types/profileRequest';
import { formatDate, formatDateTime } from '../../utils/format';

const { Title, Text, Paragraph } = Typography;

export const MyProfilePage: React.FC = () => {
  const { t, i18n } = useTranslation([
    'profile',
    'expert',
    'common',
    'account',
    'masterData',
    'validation',
  ]);
  const { user } = useAuth();
  const { token } = theme.useToken();
  const { notification, message } = App.useApp();

  // expertId liên kết với user hiện tại (chỉ có với role = 'user')
  const expertId = user?.expertId;

  // Hook truy vấn thông tin chuyên gia & yêu cầu pending qua TanStack Query
  const { expert, isLoading, isError, error, refetch, pendingRequest, hasPendingRequest } =
    useMyProfile();

  // Hook truy vấn lịch sử yêu cầu thay đổi hồ sơ
  const { data: myRequests, isLoading: isLoadingRequests } = useMyChangeRequests();

  // Yêu cầu gần đây nhất
  const latestRequest = myRequests?.[0];
  const hasRejectedLatest = !hasPendingRequest && latestRequest?.status === 'rejected';
  const hasSupplementLatest = !hasPendingRequest && latestRequest?.status === 'supplement_required';

  // Chuyên gia có trạng thái bị tạm dừng (Suspended)
  const isSuspended = expert?.status === 'suspended';

  // Mutations
  const submitChangeMutation = useSubmitChangeRequest();
  const cancelChangeMutation = useCancelChangeRequest();
  const submitCodeApprovalMutation = useSubmitCodeApprovalRequest();

  // State điều khiển chế độ chỉnh sửa & modal review
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState<boolean>(false);
  const [pendingValues, setPendingValues] = useState<Partial<Expert> | null>(null);
  const [reviewChanges, setReviewChanges] = useState<ProfileFieldChange[]>([]);
  const [reviewNote, setReviewNote] = useState<string>('');

  // Map các trường đang chờ duyệt trong pendingRequest để hiển thị nhãn và giá trị đề xuất
  const pendingChangesMap = useMemo(() => {
    const map: Record<string, ProfileFieldChange> = {};
    if (hasPendingRequest && pendingRequest?.changes) {
      for (const change of pendingRequest.changes) {
        map[change.field] = change;
      }
    }
    return map;
  }, [hasPendingRequest, pendingRequest]);

  // Helper render nhãn Đang chờ duyệt kèm giá trị mới
  const renderPendingBadge = (field: string) => {
    const change = pendingChangesMap[field];
    if (!change) return null;

    let displayNewVal = '';
    if (Array.isArray(change.newValue)) {
      displayNewVal = (change.newValue as string[]).join(', ');
    } else if (typeof change.newValue === 'object' && change.newValue !== null) {
      const obj = change.newValue as Record<string, unknown>;
      displayNewVal = (obj.vietnameseName || obj.name || JSON.stringify(change.newValue)) as string;
    } else {
      displayNewVal = String(change.newValue ?? '');
    }

    return (
      <Tag
        color="warning"
        icon={<ClockCircleOutlined />}
        style={{ marginLeft: 6, fontSize: 12, fontWeight: 500 }}
      >
        Đang chờ duyệt: <strong>{displayNewVal || '(Trống)'}</strong>
      </Tag>
    );
  };

  // Nạp sẵn giá trị đề xuất nếu đang có yêu cầu chờ duyệt khi user bấm sửa tiếp
  const formInitialValues = useMemo(() => {
    if (!expert) return expert;
    if (!hasPendingRequest || !pendingRequest?.changes) return expert;
    const merged: Expert = { ...expert };
    for (const change of pendingRequest.changes) {
      (merged as unknown as Record<string, unknown>)[change.field] = change.newValue;
    }
    return merged;
  }, [expert, hasPendingRequest, pendingRequest]);

  // State quản lý Bảng duyệt Code (Phần B)
  const [codeRows, setCodeRows] = useState<ExpertCodeItem[]>([]);
  const [isCodeModalOpen, setIsCodeModalOpen] = useState(false);
  const [editingCodeRow, setEditingCodeRow] = useState<ExpertCodeItem | null>(null);
  const [codeForm] = Form.useForm();
  const [isSubmitCodeModalOpen, setIsSubmitCodeModalOpen] = useState(false);
  const [codeSubmitNote, setCodeSubmitNote] = useState('');

  // Master Data Tiêu chuẩn & Vai trò cho Phần B
  const { data: standardOptions = [] } = useActiveMasterDataOptions('standard');
  const { data: roleOptions = [] } = useActiveMasterDataOptions('professional_role');

  // Danh mục mã ngành nghề chuẩn từ Quản lý code (nguồn duy nhất)
  const { data: allCodes = [], isLoading: isLoadingCodes } = useCodes();

  // Map tra cứu nhanh toàn bộ mã ngành nghề: classCode -> ExpertCode
  const allCodesMap = useMemo(() => {
    const map = new Map<string, (typeof allCodes)[0]>();
    allCodes.forEach((c) => map.set(c.classCode, c));
    return map;
  }, [allCodes]);

  // Danh sách mã ngành nghề đã được phê duyệt của chuyên gia (dùng chung helper với Admin)
  const userApprovedCodes = useMemo(() => {
    return getExpertApprovedCodes(expert, allCodes);
  }, [expert, allCodes]);

  // Options cho ô chọn mã ngành ở Modal Phần B
  const codeSelectOptions = useMemo(() => {
    const editingClassCode = editingCodeRow?.code;
    const eligible = allCodes.filter(
      (c) => c.status !== 'inactive' || c.classCode === editingClassCode,
    );
    return eligible.map((c) => {
      const isInactive = c.status === 'inactive';
      return {
        label: (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span>
              <strong>{c.classCode}</strong> – {c.vietnameseName || c.className}
            </span>
            {isInactive && (
              <Tag color="error" style={{ fontSize: 11, margin: 0 }}>
                Đã tạm ngưng
              </Tag>
            )}
          </div>
        ),
        value: c.classCode,
        filterText: `${c.classCode} ${c.vietnameseName || ''} ${c.className}`.toLowerCase(),
      };
    });
  }, [allCodes, editingCodeRow]);

  // Đồng bộ codeRows từ expert data
  useEffect(() => {
    if (expert?.codeRows) {
      setCodeRows(expert.codeRows);
    }
  }, [expert?.codeRows]);

  const pendingOrDraftCount = codeRows.filter(
    (r) => r.status === 'draft' || r.status === 'rejected' || r.status === 'supplement_required',
  ).length;

  const handleOpenAddCodeModal = () => {
    setEditingCodeRow(null);
    codeForm.resetFields();
    codeForm.setFieldsValue({
      standard: standardOptions[0]?.name || 'ISO 9001:2015',
      role: roleOptions[0]?.name || 'Chuyên gia đánh giá chính',
      evaluationMethod: 'Xem xét hồ sơ và phỏng vấn trực tiếp',
    });
    setIsCodeModalOpen(true);
  };

  const handleOpenEditCodeModal = (row: ExpertCodeItem) => {
    setEditingCodeRow(row);
    const matchedClassCode =
      allCodesMap.get(row.code)?.classCode ||
      allCodes.find((c) => row.code && row.code.includes(c.classCode))?.classCode ||
      row.code;

    codeForm.setFieldsValue({
      standard: row.standard,
      role: row.role,
      code: matchedClassCode,
      evaluationMethod: row.evaluationMethod,
      description: row.description,
      documentName: row.documentName,
    });
    setIsCodeModalOpen(true);
  };

  const handleSaveCodeRow = async (values: Record<string, unknown>) => {
    if (!expert) return;
    let updatedRows: ExpertCodeItem[];
    if (editingCodeRow) {
      updatedRows = codeRows.map((r) =>
        r.id === editingCodeRow.id
          ? {
              ...r,
              standard: values.standard as string,
              role: values.role as string,
              code: values.code as string,
              evaluationMethod: values.evaluationMethod as string,
              description: (values.description as string) || '',
              documentName:
                (values.documentName as string) || r.documentName || 'Chung_chi_dinh_kem.pdf',
              documentUrl: r.documentUrl || 'https://storage.example.com/docs/code_cert.pdf',
              status: 'draft' as const,
            }
          : r,
      );
    } else {
      const newRow: ExpertCodeItem = {
        id: `row-${Date.now()}`,
        standard: values.standard as string,
        role: values.role as string,
        code: values.code as string,
        evaluationMethod: values.evaluationMethod as string,
        description: (values.description as string) || '',
        documentName: (values.documentName as string) || 'Ho_so_nang_luc_dinh_kem.pdf',
        documentUrl: 'https://storage.example.com/docs/code_cert.pdf',
        status: 'draft',
        createdAt: new Date().toISOString(),
      };
      updatedRows = [...codeRows, newRow];
    }

    setCodeRows(updatedRows);
    await updateExpertCodeRows(expert.id, updatedRows);
    message.success(
      editingCodeRow
        ? 'Đã cập nhật dòng mã ngành (Bản nháp)'
        : 'Đã thêm dòng mã ngành mới (Bản nháp)',
    );
    setIsCodeModalOpen(false);
  };

  const handleDeleteCodeRow = async (rowId: string) => {
    if (!expert) return;
    const updatedRows = codeRows.filter((r) => r.id !== rowId);
    setCodeRows(updatedRows);
    await updateExpertCodeRows(expert.id, updatedRows);
    message.success('Đã xóa dòng nháp thành công');
  };

  const handleConfirmSubmitCodeApproval = async () => {
    if (!expert) return;
    try {
      const updatedRows = codeRows.map((r) =>
        r.status === 'draft' || r.status === 'rejected' || r.status === 'supplement_required'
          ? { ...r, status: 'pending' as const }
          : r,
      );
      setCodeRows(updatedRows);
      await updateExpertCodeRows(expert.id, updatedRows);
      await submitCodeApprovalMutation.mutateAsync({
        expertId: expert.id,
        codeRows: updatedRows,
        note: codeSubmitNote.trim() || undefined,
      });

      notification.success({
        message: 'Gửi duyệt bảng code thành công',
        description: 'Yêu cầu phê duyệt bảng mã ngành/code đã được gửi lên Ban Quản Trị.',
      });
      setIsSubmitCodeModalOpen(false);
      setCodeSubmitNote('');
      refetch();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gửi duyệt thất bại.';
      notification.error({ message: 'Lỗi', description: msg });
    }
  };

  // Cấu hình 8 cột theo đúng đặc tả cho Phần B
  const codeTableColumns: ColumnsType<ExpertCodeItem> = [
    {
      title: 'STT',
      key: 'stt',
      width: 60,
      align: 'center',
      render: (_val: unknown, _rec: ExpertCodeItem, idx: number) => idx + 1,
    },
    {
      title: 'Tiêu chuẩn',
      dataIndex: 'standard',
      key: 'standard',
      render: (std: string) => (
        <Tag color="geekblue" style={{ fontWeight: 600 }}>
          {std}
        </Tag>
      ),
    },
    {
      title: 'Vai trò',
      dataIndex: 'role',
      key: 'role',
      render: (role: string) => <Tag color="purple">{role}</Tag>,
    },
    {
      title: 'Code',
      dataIndex: 'code',
      key: 'code',
      render: (code: string) => {
        const matched = allCodesMap.get(code);
        if (matched) {
          return (
            <Tooltip
              title={`${matched.classCode} - ${matched.vietnameseName || matched.className}`}
            >
              <Space size={6} wrap>
                <Tag color="gold" style={{ fontWeight: 600 }}>
                  {matched.classCode}
                </Tag>
                <Text style={{ fontSize: 13, maxWidth: 180 }} ellipsis>
                  {matched.vietnameseName || matched.className}
                </Text>
              </Space>
            </Tooltip>
          );
        }
        return (
          <Tag color="gold" style={{ fontWeight: 600 }}>
            {code}
          </Tag>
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
      title: 'Diễn giải',
      dataIndex: 'description',
      key: 'description',
      render: (desc: string) => (
        <Text ellipsis style={{ maxWidth: 200 }} title={desc}>
          {desc || '—'}
        </Text>
      ),
    },
    {
      title: 'Thời gian',
      dataIndex: 'approvedAt',
      key: 'approvedAt',
      render: (date?: string, rec?: ExpertCodeItem) => (
        <Text style={{ fontSize: 12 }}>
          {date
            ? dayjs(date).format('DD/MM/YYYY')
            : rec?.createdAt
              ? dayjs(rec.createdAt).format('DD/MM/YYYY')
              : '—'}
        </Text>
      ),
    },
    {
      title: 'Hồ sơ',
      key: 'document',
      render: (_: unknown, rec: ExpertCodeItem) =>
        rec.documentName ? (
          <a href={rec.documentUrl || '#'} target="_blank" rel="noopener noreferrer">
            <Space size={4}>
              <FileTextOutlined style={{ color: '#1677ff' }} />
              <Text ellipsis style={{ maxWidth: 110 }}>
                {rec.documentName}
              </Text>
            </Space>
          </a>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 140,
      render: (_: unknown, r: ExpertCodeItem) => {
        switch (r.status) {
          case 'approved':
            return (
              <Tag color="success" icon={<CheckCircleOutlined />}>
                Đã duyệt
              </Tag>
            );
          case 'pending':
            return (
              <Tag color="processing" icon={<ClockCircleOutlined />}>
                Chờ duyệt
              </Tag>
            );
          case 'rejected':
            return (
              <Tooltip title={r.rejectionReason || 'Ban Quản Trị từ chối'}>
                <Tag color="error" icon={<CloseCircleOutlined />} style={{ cursor: 'pointer' }}>
                  Từ chối
                </Tag>
              </Tooltip>
            );
          case 'supplement_required':
            return (
              <Tooltip title={r.supplementNote || 'Cần bổ sung thêm hồ sơ'}>
                <Tag color="warning" icon={<WarningOutlined />} style={{ cursor: 'pointer' }}>
                  Yêu cầu bổ sung
                </Tag>
              </Tooltip>
            );
          case 'draft':
          default:
            return <Tag color="default">Nháp</Tag>;
        }
      },
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 110,
      align: 'center',
      render: (_: unknown, r: ExpertCodeItem) => {
        const canEdit =
          r.status === 'draft' || r.status === 'rejected' || r.status === 'supplement_required';
        const canDelete = r.status === 'draft';

        return (
          <Space size={6}>
            <Tooltip
              title={
                canEdit
                  ? 'Chỉnh sửa dòng này'
                  : 'Không thể sửa dòng đã gửi duyệt hoặc đã được phê duyệt'
              }
            >
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                disabled={!canEdit}
                onClick={() => handleOpenEditCodeModal(r)}
              />
            </Tooltip>

            {canDelete ? (
              <Popconfirm
                title="Xóa dòng nháp này?"
                description="Bạn có chắc chắn muốn xóa dòng mã ngành nháp này?"
                okText="Xóa"
                cancelText="Hủy"
                onConfirm={() => handleDeleteCodeRow(r.id)}
              >
                <Button type="text" danger size="small" icon={<DeleteOutlined />} />
              </Popconfirm>
            ) : (
              <Tooltip title="Chỉ được xóa dòng ở trạng thái Nháp">
                <Button type="text" disabled size="small" icon={<DeleteOutlined />} />
              </Tooltip>
            )}
          </Space>
        );
      },
    },
  ];

  // State điều khiển Drawer xem bảng diff chi tiết yêu cầu
  const [drawerRequest, setDrawerRequest] = useState<ProfileChangeRequest | null>(null);

  // Helper render Tag trạng thái yêu cầu
  const renderStatusTag = (status: string) => {
    switch (status) {
      case 'pending':
        return (
          <Tag color="processing" icon={<ClockCircleOutlined />}>
            Chờ duyệt
          </Tag>
        );
      case 'approved':
        return (
          <Tag color="success" icon={<CheckCircleOutlined />}>
            Đã duyệt
          </Tag>
        );
      case 'rejected':
        return (
          <Tag color="error" icon={<CloseCircleOutlined />}>
            Bị từ chối
          </Tag>
        );
      case 'cancelled':
        return (
          <Tag color="default" icon={<StopOutlined />}>
            Đã rút lại
          </Tag>
        );
      default:
        return <Tag>{status}</Tag>;
    }
  };

  // 1. Đối với tài khoản quản trị (Superadmin hoặc Admin): Hiển thị hồ sơ quản trị & chức năng Đổi mật khẩu
  if (user && user.role !== 'user') {
    return (
      <div
        style={{
          maxWidth: 840,
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        }}
      >
        {/* Thông tin tài khoản quản trị */}
        <Card bordered={false} style={{ borderRadius: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 24 }}>
            <Avatar
              size={72}
              style={{
                backgroundColor: user.role === 'superadmin' ? '#ff4d4f' : '#1677ff',
                fontSize: 28,
              }}
              icon={<UserOutlined />}
            />
            <div>
              <Title level={4} style={{ margin: 0 }}>
                {user.fullName}
              </Title>
              <Space style={{ marginTop: 6 }}>
                <Tag color={user.role === 'superadmin' ? 'red' : 'blue'}>
                  {user.role === 'superadmin' ? 'Super Admin' : 'Quản trị viên (Admin)'}
                </Tag>
                <Tag color={user.status === 'active' ? 'green' : 'default'}>
                  {user.status === 'active' ? 'Đang hoạt động' : 'Đã khóa'}
                </Tag>
              </Space>
            </div>
          </div>

          <Descriptions bordered column={{ xs: 1, sm: 2 }} size="middle">
            <Descriptions.Item label="Tên đăng nhập">
              <strong>@{user.username}</strong>
            </Descriptions.Item>
            <Descriptions.Item label="Email cá nhân">
              {user.personalEmail || user.email || '—'}
            </Descriptions.Item>
            <Descriptions.Item label="Email công ty">{user.companyEmail || '—'}</Descriptions.Item>
            <Descriptions.Item label="Số điện thoại">{user.phone || '—'}</Descriptions.Item>
            <Descriptions.Item label="Vai trò hệ thống" span={2}>
              {user.role === 'superadmin'
                ? 'Super Admin - Toàn quyền quản trị hệ thống, quản lý tài khoản & danh mục Master Data'
                : 'Admin - Quản trị viên phụ trách các module được phân quyền'}
            </Descriptions.Item>
            {user.role === 'admin' && user.adminModules && (
              <Descriptions.Item label="Module được cấp quyền" span={2}>
                <Space wrap>
                  {user.adminModules.map((m) => (
                    <Tag key={m} color="blue">
                      {m}
                    </Tag>
                  ))}
                </Space>
              </Descriptions.Item>
            )}
            <Descriptions.Item label="Ngày tạo tài khoản">
              {dayjs(user.createdAt).format('DD/MM/YYYY HH:mm')}
            </Descriptions.Item>
            <Descriptions.Item label="Đăng nhập gần nhất">
              {user.lastLoginAt
                ? dayjs(user.lastLoginAt).format('DD/MM/YYYY HH:mm')
                : 'Chưa ghi nhận'}
            </Descriptions.Item>
          </Descriptions>
        </Card>
      </div>
    );
  }

  // 2. Trường hợp tài khoản user chưa gắn với mã chuyên gia cụ thể
  if (!expertId) {
    return (
      <Card bordered={false} style={{ borderRadius: 12, maxWidth: 800, margin: '0 auto' }}>
        <Empty description="Hồ sơ tài khoản chưa được liên kết với thông tin chuyên gia. Vui lòng liên hệ ban quản trị để được hỗ trợ." />
      </Card>
    );
  }

  // 3. Trạng thái Loading
  if (isLoading) {
    return (
      <Card bordered={false} style={{ borderRadius: 8 }}>
        <Skeleton active avatar paragraph={{ rows: 10 }} />
      </Card>
    );
  }

  // 3. Trạng thái Error
  if (isError || !expert) {
    return (
      <Card bordered={false} style={{ borderRadius: 8 }}>
        <Alert
          type="error"
          message="Không thể tải thông tin hồ sơ chuyên gia"
          description={error instanceof Error ? error.message : 'Hồ sơ không tồn tại.'}
          showIcon
          action={<Button onClick={() => refetch()}>Tải lại</Button>}
        />
      </Card>
    );
  }

  // 4. Xử lý khi bấm nút "Gửi yêu cầu" trong ExpertForm
  const handleStartReviewRequest = (newData: Partial<Expert>) => {
    const changes = calculateProfileChanges(expert, newData);

    if (changes.length === 0) {
      message.warning('Không phát hiện thay đổi nào so với dữ liệu hồ sơ hiện tại.');
      return;
    }

    setPendingValues(newData);
    setReviewChanges(changes);
    setIsReviewModalOpen(true);
  };

  // 5. Xác nhận gửi yêu cầu từ Modal Review
  const handleConfirmSubmitRequest = async () => {
    if (!pendingValues) return;

    try {
      await submitChangeMutation.mutateAsync({
        expertId: expert.id,
        newData: pendingValues,
        note: reviewNote.trim() || undefined,
      });

      notification.success({
        message: 'Yêu cầu đã được gửi, chờ admin duyệt',
        description: `Yêu cầu cập nhật hồ sơ chuyên gia ${expert.expertName} (${reviewChanges.length} thay đổi) đã được gửi lên Ban Quản Trị.`,
        duration: 5,
      });

      setIsReviewModalOpen(false);
      setIsEditing(false);
      setReviewNote('');
      setPendingValues(null);
    } catch (err: unknown) {
      notification.error({
        message: 'Gửi yêu cầu thất bại',
        description:
          err instanceof Error ? err.message : 'Đã có lỗi xảy ra khi gửi yêu cầu cập nhật.',
      });
    }
  };

  // 6. Xử lý rút lại / hủy yêu cầu
  const handleCancelPendingRequest = async (requestId?: string) => {
    const idToCancel = requestId || pendingRequest?.id;
    if (!idToCancel) return;

    try {
      await cancelChangeMutation.mutateAsync(idToCancel);
      notification.success({
        message: 'Đã rút lại yêu cầu',
        description: `Yêu cầu cập nhật ${idToCancel} đã được rút lại thành công.`,
      });
      if (drawerRequest && drawerRequest.id === idToCancel) {
        setDrawerRequest(null);
      }
    } catch (err: unknown) {
      notification.error({
        message: 'Rút lại yêu cầu thất bại',
        description: err instanceof Error ? err.message : 'Đã có lỗi xảy ra.',
      });
    }
  };

  // 7. Chế độ Form tự cập nhật (mode='self-edit')
  if (isEditing) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Alert
          message="Chế độ Cập nhật Hồ sơ Cá nhân"
          description="Bạn có thể chủ động đề xuất cập nhật các thông tin hồ sơ của mình. Mọi thông tin thay đổi sẽ được tạo thành yêu cầu và chuyển đến Ban Quản Trị xét duyệt trước khi áp dụng chính thức."
          type="info"
          showIcon
          icon={<InfoCircleOutlined />}
          style={{ borderRadius: 8 }}
        />

        <ExpertForm
          mode="self-edit"
          initialValues={formInitialValues}
          isSubmitting={submitChangeMutation.isPending}
          onSubmit={handleStartReviewRequest}
          onCancel={() => setIsEditing(false)}
          submitButtonText={hasPendingRequest ? 'Cập nhật yêu cầu' : 'Gửi yêu cầu'}
        />

        {/* Modal xem lại danh sách thay đổi (Trường | Giá trị cũ | Giá trị mới) + ô ghi chú */}
        <Modal
          title={
            <Space>
              <SendOutlined style={{ color: token.colorPrimary }} />
              <span>
                {hasPendingRequest
                  ? 'Xác nhận cập nhật yêu cầu đang chờ duyệt'
                  : 'Xác nhận gửi yêu cầu cập nhật hồ sơ'}
              </span>
            </Space>
          }
          open={isReviewModalOpen}
          width={760}
          onCancel={() => setIsReviewModalOpen(false)}
          footer={[
            <Button key="back" onClick={() => setIsReviewModalOpen(false)}>
              Quay lại chỉnh sửa
            </Button>,
            <Button
              key="submit"
              type="primary"
              icon={<SendOutlined />}
              loading={submitChangeMutation.isPending}
              onClick={handleConfirmSubmitRequest}
            >
              Xác nhận gửi yêu cầu
            </Button>,
          ]}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 12 }}>
            <Alert
              type="warning"
              showIcon
              message="Vui lòng kiểm tra kỹ danh sách các thông tin điều chỉnh dưới đây"
              description="Sau khi gửi, yêu cầu sẽ được chuyển đến người quản trị xét duyệt. Hồ sơ của bạn sẽ vẫn giữ nguyên dữ liệu hiện tại cho đến khi được duyệt."
            />

            <ProfileRequestDiffTable changes={reviewChanges} currentExpert={expert} size="small" />

            <div>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>
                Ghi chú / Lý do điều chỉnh (tùy chọn):
              </Text>
              <Input.TextArea
                rows={3}
                placeholder="Nhập lý do điều chỉnh hoặc thông tin bổ sung cho Ban Quản Trị (ví dụ: Chuyển địa chỉ công tác, bổ sung chứng chỉ kiểm toán mới...)"
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                maxLength={500}
                showCount
              />
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // 8. Chế độ xem hồ sơ (View Mode)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Thông tin tài khoản cho superadmin/admin nếu đang truy cập /me */}
      {(user?.role === 'superadmin' || user?.role === 'admin') && (
        <Card
          bordered={false}
          size="small"
          title={
            <Space>
              <UserOutlined style={{ color: token.colorPrimary }} />
              <span>
                {t('account:col_account')} ({user?.role?.toUpperCase()})
              </span>
            </Space>
          }
          style={{ borderRadius: 8 }}
        >
          <Descriptions size="small" column={{ xs: 1, sm: 2, md: 4 }}>
            <Descriptions.Item label={t('account:field_username')}>
              <strong>{user?.username}</strong>
            </Descriptions.Item>
            <Descriptions.Item label={t('account:field_fullname')}>
              {user?.fullName || '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('common:personal_email')}>
              {user?.email || '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('expert:last_login')}>
              {user?.lastLoginAt ? formatDateTime(user.lastLoginAt, i18n.language) : '—'}
            </Descriptions.Item>
          </Descriptions>
        </Card>
      )}

      {/* 1. Khi có request 'pending': Alert info đầu trang */}
      {hasPendingRequest && pendingRequest ? (
        <Alert
          message={
            <Space>
              <InfoCircleOutlined style={{ color: token.colorPrimary }} />
              <span style={{ fontWeight: 600 }}>{t('profile:pending_request_banner')}</span>
            </Space>
          }
          description={
            <div style={{ marginTop: 4 }}>
              <div>
                {t('common:id')}: <strong>{pendingRequest.id}</strong> (
                {formatDateTime(pendingRequest.createdAt, i18n.language)}) -{' '}
                <strong>{pendingRequest.changes?.length || 0} fields</strong>
              </div>
              {pendingRequest.note && (
                <div style={{ marginTop: 4, fontStyle: 'italic', color: '#595959' }}>
                  {t('common:note')}: &ldquo;{pendingRequest.note}&rdquo;
                </div>
              )}
            </div>
          }
          type="info"
          showIcon
          style={{ borderRadius: 8 }}
          action={
            <Space size={8}>
              <Button
                size="small"
                icon={<EyeOutlined />}
                onClick={() => setDrawerRequest(pendingRequest)}
              >
                {t('common:view_details')}
              </Button>
              <Popconfirm
                title={t('common:cancel') + '?'}
                description={t('common:cancel')}
                okText={t('common:confirm')}
                cancelText={t('common:close')}
                okButtonProps={{ danger: true, loading: cancelChangeMutation.isPending }}
                onConfirm={() => handleCancelPendingRequest(pendingRequest.id)}
              >
                <Button danger size="small" icon={<StopOutlined />}>
                  {t('common:cancel')}
                </Button>
              </Popconfirm>
            </Space>
          }
        />
      ) : hasRejectedLatest && latestRequest ? (
        /* 2. Khi request gần nhất bị 'rejected': Alert warning kèm lý do từ chối */
        <Alert
          message={
            <Space>
              <WarningOutlined style={{ color: '#faad14' }} />
              <span style={{ fontWeight: 600 }}>Yêu cầu cập nhật gần nhất đã bị từ chối</span>
            </Space>
          }
          description={
            <div style={{ marginTop: 4 }}>
              <div>
                Yêu cầu <strong>{latestRequest.id}</strong> (gửi lúc{' '}
                <strong>{dayjs(latestRequest.createdAt).format('DD/MM/YYYY HH:mm')}</strong>) đã bị
                từ chối phê duyệt.
              </div>
              <div style={{ marginTop: 4 }}>
                <Text strong type="danger">
                  Lý do từ chối:{' '}
                </Text>
                <span>
                  {latestRequest.reviewNote || 'Ban Quản Trị không để lại ghi chú chi tiết.'}
                </span>
              </div>
            </div>
          }
          type="warning"
          showIcon
          style={{ borderRadius: 8 }}
          action={
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => setDrawerRequest(latestRequest)}
            >
              Xem chi tiết
            </Button>
          }
        />
      ) : hasSupplementLatest && latestRequest ? (
        /* Yêu cầu bổ sung thông tin từ Quản trị viên */
        <Alert
          message={
            <Space>
              <WarningOutlined style={{ color: '#faad14' }} />
              <span style={{ fontWeight: 600 }}>Quản trị viên yêu cầu bổ sung thông tin hồ sơ</span>
            </Space>
          }
          description={
            <div style={{ marginTop: 4 }}>
              <div>
                Yêu cầu mã <strong>{latestRequest.id}</strong> cần được bổ sung thêm thông tin trước
                khi được phê duyệt chính thức.
              </div>
              <div style={{ marginTop: 4 }}>
                <Text strong type="warning">
                  Ghi chú từ Quản trị viên:{' '}
                </Text>
                <span>{latestRequest.supplementNote || 'Vui lòng bổ sung hồ sơ và gửi lại.'}</span>
              </div>
            </div>
          }
          type="warning"
          showIcon
          style={{ borderRadius: 8 }}
          action={
            <Space size={8}>
              <Button
                size="small"
                icon={<EyeOutlined />}
                onClick={() => setDrawerRequest(latestRequest)}
              >
                Xem chi tiết
              </Button>
              <Button
                type="primary"
                size="small"
                icon={<EditOutlined />}
                onClick={() => setIsEditing(true)}
              >
                Bổ sung & Gửi lại
              </Button>
            </Space>
          }
        />
      ) : isSuspended ? (
        /* 3. Khi chuyên gia đang bị Suspended: Alert warning/error */
        <Alert
          message={
            <Space>
              <StopOutlined style={{ color: '#ff4d4f' }} />
              <span style={{ fontWeight: 600 }}>
                Hồ sơ chuyên gia đang ở trạng thái Tạm dừng (Suspended)
              </span>
            </Space>
          }
          description="Hồ sơ của bạn hiện đang ở trạng thái tạm dừng hoạt động. Bạn vẫn có thể xem chi tiết hồ sơ nhưng không thể gửi yêu cầu cập nhật thông tin mới. Vui lòng liên hệ Quản trị viên để được hỗ trợ."
          type="error"
          showIcon
          style={{ borderRadius: 8 }}
        />
      ) : (
        <Alert
          message="Hồ sơ Chuyên gia Cá nhân"
          description={
            user?.role === 'user'
              ? "Bạn đang xem hồ sơ của mình. Nhấn nút 'Cập nhật thông tin' để gửi yêu cầu chỉnh sửa các trường thông tin được phép. Các thay đổi sẽ có hiệu lực sau khi Ban Quản Trị phê duyệt."
              : 'Bạn đang xem hồ sơ chuyên gia liên kết với tài khoản quản trị.'
          }
          type="info"
          showIcon
          icon={<InfoCircleOutlined />}
          style={{ borderRadius: 8 }}
        />
      )}

      {/* Header Profile Card */}
      <Card bordered={false} style={{ borderRadius: 8 }}>
        <Row gutter={[24, 24]} align="middle">
          <Col xs={24} sm={6} md={4} style={{ textAlign: 'center' }}>
            <Avatar
              size={96}
              style={{
                backgroundColor: token.colorPrimary,
                fontSize: 36,
                boxShadow: '0 4px 12px rgba(22, 119, 255, 0.25)',
              }}
              icon={<UserOutlined />}
            >
              {expert.expertName.slice(0, 1)}
            </Avatar>
            <div style={{ marginTop: 8 }}>
              <Tag color="blue" style={{ fontWeight: 600 }}>
                {expert.id}
              </Tag>
            </div>
          </Col>

          <Col xs={24} sm={18} md={20}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div>
                <Space size={12} align="center" wrap>
                  <Title level={3} style={{ margin: 0 }}>
                    {expert.expertName}
                  </Title>
                  <ExpertStatusTag status={expert.status} />
                  {renderPendingBadge('expertName')}
                </Space>
                <div
                  style={{
                    marginTop: 4,
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 6,
                  }}
                >
                  <Text strong style={{ fontSize: 14, color: token.colorPrimary }}>
                    {expert.role}
                  </Text>
                  {renderPendingBadge('roles') || renderPendingBadge('role')}
                  <Divider type="vertical" />
                  <Text type="secondary">{expert.contract}</Text>
                  {renderPendingBadge('contract')}
                </div>
              </div>

              {/* Action Buttons & Badges */}
              <Space size={12} wrap>
                {/* Nút Cập nhật thông tin cho role 'user' */}
                {user?.role === 'user' && (
                  <Tooltip title={isSuspended ? 'Suspended' : undefined}>
                    <Button
                      type="primary"
                      icon={<EditOutlined />}
                      disabled={isSuspended}
                      onClick={() => setIsEditing(true)}
                    >
                      {t('profile:btn_request_update')}
                    </Button>
                  </Tooltip>
                )}
              </Space>
            </div>

            <Divider style={{ margin: '14px 0' }} />

            {/* Thông tin liên hệ nhanh */}
            <Row gutter={[16, 8]}>
              <Col xs={24} sm={8}>
                <Space size={6} wrap>
                  <MailOutlined style={{ color: token.colorTextTertiary }} />
                  <Text>{expert.email}</Text>
                  {renderPendingBadge('email')}
                </Space>
              </Col>
              <Col xs={24} sm={8}>
                <Space size={6} wrap>
                  <PhoneOutlined style={{ color: token.colorTextTertiary }} />
                  <Text>{expert.phone}</Text>
                  {renderPendingBadge('phone')}
                </Space>
              </Col>
              <Col xs={24} sm={8}>
                <Space size={6} wrap>
                  <EnvironmentOutlined style={{ color: token.colorTextTertiary }} />
                  <Text>
                    {[expert.city, expert.country].filter(Boolean).join(', ') || 'Việt Nam'}
                  </Text>
                  {renderPendingBadge('address')}
                </Space>
              </Col>
            </Row>
          </Col>
        </Row>
      </Card>

      {/* Khối Tabs chi tiết nội dung (ExpertProfileTabs readOnly + Tab Yêu cầu cập nhật) */}
      <Card bordered={false} style={{ borderRadius: 8 }}>
        <Tabs
          defaultActiveKey="overview"
          items={[
            {
              key: 'overview',
              label: (
                <span>
                  <SafetyCertificateOutlined />
                  {t('expert:tab_professional')}
                </span>
              ),
              children: (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  <Descriptions
                    bordered
                    size="small"
                    column={{ xs: 1, sm: 2, md: 3 }}
                    style={{ marginTop: 8 }}
                  >
                    <Descriptions.Item label={t('common:id')}>
                      <strong>{expert.id}</strong>
                    </Descriptions.Item>
                    <Descriptions.Item label={t('expert:field_fullname')}>
                      {expert.expertName}
                      {renderPendingBadge('expertName')}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('expert:field_gender')}>
                      {expert.gender || '—'}
                      {renderPendingBadge('gender')}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('expert:field_dob')}>
                      {expert.dateOfBirth ? formatDate(expert.dateOfBirth, i18n.language) : '—'}
                      {renderPendingBadge('dateOfBirth')}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('expert:tab_experience')}>
                      <strong>
                        {expert.experience} {t('masterData:unit_year')}
                      </strong>
                      {renderPendingBadge('experience')}
                    </Descriptions.Item>
                    <Descriptions.Item label="Manday">
                      <strong>{expert.manday}</strong>
                      {renderPendingBadge('manday')}
                    </Descriptions.Item>
                    <Descriptions.Item label="Mã ngành nghề (Code)" span={3}>
                      {userApprovedCodes.length > 0 ? (
                        <Space direction="vertical" size={4} style={{ width: '100%' }}>
                          {userApprovedCodes.map((c) => (
                            <Space key={c.classCode}>
                              <Tag color="purple">{c.classCode}</Tag>
                              <Text strong>{c.name}</Text>
                            </Space>
                          ))}
                        </Space>
                      ) : (
                        <Text type="secondary">Chưa có code được duyệt</Text>
                      )}
                    </Descriptions.Item>
                    <Descriptions.Item label="Học vấn" span={3}>
                      {expert.education || '—'}
                      {renderPendingBadge('education')}
                    </Descriptions.Item>
                    <Descriptions.Item label="Địa chỉ" span={3}>
                      {expert.address
                        ? `${expert.address}, ${expert.city || ''}, ${expert.country || ''}`
                        : '—'}
                      {renderPendingBadge('address')}
                    </Descriptions.Item>
                  </Descriptions>

                  <Row gutter={[16, 16]}>
                    <Col xs={24} md={12}>
                      <Card
                        size="small"
                        title={
                          <Space wrap>
                            <span>Chuyên môn (Specialization)</span>
                            {renderPendingBadge('specialization')}
                          </Space>
                        }
                        style={{ background: '#fafafa', borderRadius: 8 }}
                      >
                        <Space wrap size={[6, 8]}>
                          {expert.specialization.map((spec) => (
                            <Tag
                              key={spec}
                              color={SPEC_COLOR_MAP[spec] || 'default'}
                              style={{ padding: '2px 8px', fontSize: 13 }}
                            >
                              {spec}
                            </Tag>
                          ))}
                        </Space>
                      </Card>
                    </Col>

                    <Col xs={24} md={12}>
                      <Card
                        size="small"
                        title={
                          <Space wrap>
                            <span>{t('common:standards')}</span>
                            {renderPendingBadge('standards')}
                          </Space>
                        }
                        style={{ background: '#fafafa', borderRadius: 8 }}
                      >
                        <Space wrap size={[6, 8]}>
                          {expert.standards.map((std) => (
                            <Tag
                              key={std}
                              color="blue"
                              icon={<CheckCircleOutlined />}
                              style={{ padding: '2px 8px', fontSize: 13 }}
                            >
                              {std}
                            </Tag>
                          ))}
                        </Space>
                      </Card>
                    </Col>
                  </Row>

                  <Card
                    size="small"
                    title={
                      <Space wrap>
                        <span>{t('common:training_courses')}</span>
                        {renderPendingBadge('training')}
                      </Space>
                    }
                    style={{ background: '#fafafa', borderRadius: 8 }}
                  >
                    {expert.training && expert.training.length > 0 ? (
                      <ul style={{ margin: 0, paddingLeft: 20 }}>
                        {expert.training.map((trItem, idx) => (
                          <li key={idx} style={{ marginBottom: 4 }}>
                            <Text>{trItem}</Text>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <Text type="secondary">—</Text>
                    )}
                  </Card>

                  {expert.certifications && expert.certifications.length > 0 && (
                    <Card
                      size="small"
                      title={
                        <Space wrap>
                          <span>{t('common:certificates')}</span>
                          {renderPendingBadge('certifications')}
                        </Space>
                      }
                      style={{ background: '#fafafa', borderRadius: 8 }}
                    >
                      <Space wrap size={[6, 8]}>
                        {expert.certifications.map((cert, idx) => (
                          <Tag key={idx} color="gold" style={{ padding: '3px 10px', fontSize: 13 }}>
                            ★ {cert}
                          </Tag>
                        ))}
                      </Space>
                    </Card>
                  )}

                  <Card
                    size="small"
                    title={
                      <Space wrap>
                        <span>{t('common:skills')}</span>
                        {renderPendingBadge('skills')}
                      </Space>
                    }
                    style={{ background: '#fafafa', borderRadius: 8 }}
                  >
                    {expert.skills && expert.skills.length > 0 ? (
                      <Space wrap size={[6, 8]}>
                        {expert.skills.map((skill, idx) => (
                          <Tag key={idx} color="cyan" style={{ padding: '3px 10px', fontSize: 13 }}>
                            ⚡ {skill}
                          </Tag>
                        ))}
                      </Space>
                    ) : (
                      <Text type="secondary">—</Text>
                    )}
                  </Card>
                </div>
              ),
            },
            {
              key: 'experience',
              label: (
                <span>
                  <AuditOutlined />
                  {t('expert:tab_experience')} ({expert.experiences?.length || 0})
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
                            <Text strong style={{ fontSize: 15 }}>
                              {exp.position}
                            </Text>
                            <div>
                              <Text type="secondary" style={{ fontSize: 13 }}>
                                {exp.organization}
                              </Text>
                              <Divider type="vertical" />
                              <Tag color="cyan">
                                {exp.startDate} - {exp.endDate || '—'}
                              </Tag>
                            </div>
                            {exp.description && (
                              <Paragraph style={{ marginTop: 6, fontSize: 13, color: '#595959' }}>
                                {exp.description}
                              </Paragraph>
                            )}
                          </div>
                        ),
                      }))}
                    />
                  ) : (
                    <Empty description={t('common:no_data')} />
                  )}
                </div>
              ),
            },
            {
              key: 'activities',
              label: (
                <span>
                  <ClockCircleOutlined />
                  {t('expert:tab_activity')} ({expert.activities?.length || 0})
                </span>
              ),
              children: (
                <div style={{ padding: '16px 8px' }}>
                  {expert.activities && expert.activities.length > 0 ? (
                    <Timeline
                      items={expert.activities.map((act) => ({
                        color: 'green',
                        children: (
                          <div style={{ marginBottom: 12 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <Text strong style={{ fontSize: 14 }}>
                                {act.title}
                              </Text>
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                {formatDateTime(act.date, i18n.language)}
                              </Text>
                            </div>
                            {act.description && (
                              <Text type="secondary" style={{ fontSize: 13 }}>
                                {act.description}
                              </Text>
                            )}
                          </div>
                        ),
                      }))}
                    />
                  ) : (
                    <Empty description={t('common:no_data')} />
                  )}
                </div>
              ),
            },
            {
              key: 'documents',
              label: (
                <span>
                  <FileTextOutlined />
                  {t('expert:tab_documents')} ({expert.documents?.length || 0})
                </span>
              ),
              children: (
                <div>
                  {expert.documents && expert.documents.length > 0 ? (
                    <Table
                      rowKey="id"
                      pagination={false}
                      dataSource={expert.documents}
                      columns={[
                        {
                          title: t('common:file'),
                          dataIndex: 'name',
                          key: 'name',
                          render: (name: string) => (
                            <Space>
                              <FilePdfOutlined style={{ color: '#ff4d4f', fontSize: 18 }} />
                              <Text strong>{name}</Text>
                            </Space>
                          ),
                        },
                        {
                          title: t('common:created_at'),
                          dataIndex: 'uploadedAt',
                          key: 'uploadedAt',
                          render: (d: string) => formatDateTime(d, i18n.language),
                        },
                        {
                          title: t('common:actions'),
                          key: 'action',
                          align: 'right',
                          render: (_, doc: ExpertDocument) => (
                            <Button
                              type="link"
                              size="small"
                              icon={<DownloadOutlined />}
                              onClick={() => {
                                window.open(doc.url, '_blank');
                              }}
                            >
                              {t('common:download')}
                            </Button>
                          ),
                        },
                      ]}
                    />
                  ) : (
                    <Empty description={t('common:no_data')} />
                  )}
                </div>
              ),
            },
            /* 3. Tab "Yêu cầu cập nhật": Table lịch sử */
            {
              key: 'change-requests',
              label: (
                <span>
                  <HistoryOutlined />
                  {t('expert:tab_requests')} ({myRequests?.length || 0})
                </span>
              ),
              children: (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <Text type="secondary">{t('profile:requests_list_subtitle')}</Text>
                    {hasPendingRequest && (
                      <Tag color="processing" icon={<ClockCircleOutlined />}>
                        {t('common:pending')} ({pendingRequest?.id})
                      </Tag>
                    )}
                  </div>

                  <Table
                    rowKey="id"
                    loading={isLoadingRequests}
                    dataSource={myRequests || []}
                    onRow={(record) => ({
                      onClick: () => setDrawerRequest(record),
                      style: { cursor: 'pointer' },
                    })}
                    columns={[
                      {
                        title: t('profile:col_submitted_at'),
                        dataIndex: 'createdAt',
                        key: 'createdAt',
                        width: 170,
                        render: (d: string, r) => (
                          <div>
                            <Text strong>{formatDateTime(d, i18n.language)}</Text>
                            <div>
                              <Text type="secondary" style={{ fontSize: 11 }}>
                                {r.id}
                              </Text>
                            </div>
                          </div>
                        ),
                      },
                      {
                        title: t('common:status'),
                        dataIndex: 'status',
                        key: 'status',
                        width: 140,
                        render: (status: string) => renderStatusTag(status),
                      },
                      {
                        title: t('profile:col_diff'),
                        key: 'changesCount',
                        width: 150,
                        render: (_, r) => <Tag color="blue">{r.changes?.length || 0} fields</Tag>,
                      },
                      {
                        title: t('profile:col_handler'),
                        dataIndex: 'reviewedBy',
                        key: 'reviewedBy',
                        width: 140,
                        render: (val?: string) => val || <Text type="secondary">—</Text>,
                      },
                      {
                        title: t('common:description'),
                        key: 'reason',
                        ellipsis: true,
                        render: (_, r) => {
                          if (r.status === 'rejected') {
                            return (
                              <Text type="danger" ellipsis={{ tooltip: r.reviewNote }}>
                                {r.reviewNote || 'Bị từ chối'}
                              </Text>
                            );
                          }
                          if (r.reviewNote) {
                            return <Text ellipsis={{ tooltip: r.reviewNote }}>{r.reviewNote}</Text>;
                          }
                          if (r.note) {
                            return (
                              <Text type="secondary" ellipsis={{ tooltip: r.note }}>
                                {r.note}
                              </Text>
                            );
                          }
                          return <Text type="secondary">—</Text>;
                        },
                      },
                      {
                        title: 'Thao tác',
                        key: 'action',
                        align: 'right',
                        width: 150,
                        render: (_, r) => (
                          <Space size={8} onClick={(e) => e.stopPropagation()}>
                            <Button
                              type="link"
                              size="small"
                              icon={<EyeOutlined />}
                              onClick={() => setDrawerRequest(r)}
                            >
                              Xem
                            </Button>
                            {r.status === 'pending' && (
                              <Popconfirm
                                title="Rút lại yêu cầu này?"
                                description="Bạn có chắc chắn muốn rút lại yêu cầu cập nhật này?"
                                okText="Rút lại"
                                cancelText="Không"
                                okButtonProps={{
                                  danger: true,
                                  loading: cancelChangeMutation.isPending,
                                }}
                                onConfirm={() => handleCancelPendingRequest(r.id)}
                              >
                                <Button type="link" danger size="small" icon={<StopOutlined />}>
                                  Rút lại
                                </Button>
                              </Popconfirm>
                            )}
                          </Space>
                        ),
                      },
                    ]}
                    locale={{
                      emptyText: <Empty description="Chưa có yêu cầu cập nhật hồ sơ nào" />,
                    }}
                  />
                </div>
              ),
            },
          ]}
        />
      </Card>

      {/* ================= PHẦN B: BẢNG DUYỆT CODE ================= */}
      <Card
        bordered={false}
        style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
      >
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
            <Space size={8} align="center">
              <AuditOutlined style={{ fontSize: 20, color: token.colorPrimary }} />
              <Title level={4} style={{ margin: 0 }}>
                Phần B: Bảng duyệt Vai trò & Mã ngành nghề (Code)
              </Title>
            </Space>
            <Paragraph type="secondary" style={{ margin: '4px 0 0', fontSize: 13 }}>
              Bảng độc lập 8 cột quản lý năng lực chuyên môn và mã ngành nghề. Thêm hoặc cập nhật
              dòng mới rồi bấm &ldquo;Gửi duyệt&rdquo; để gửi Ban Quản Trị thẩm định.
            </Paragraph>
          </div>

          <Space size={10}>
            <Button icon={<PlusOutlined />} onClick={handleOpenAddCodeModal}></Button>

            <Tooltip
              title={
                pendingOrDraftCount === 0
                  ? 'Hiện không có dòng code nào ở trạng thái Nháp, Từ chối hoặc Yêu cầu bổ sung cần gửi duyệt'
                  : `Có ${pendingOrDraftCount} dòng mã ngành sẵn sàng gửi duyệt`
              }
            >
              <Button
                type="primary"
                icon={<SendOutlined />}
                disabled={pendingOrDraftCount === 0}
                onClick={() => setIsSubmitCodeModalOpen(true)}
              >
                Gửi duyệt ({pendingOrDraftCount})
              </Button>
            </Tooltip>
          </Space>
        </div>

        <Table<ExpertCodeItem>
          rowKey="id"
          columns={codeTableColumns}
          dataSource={codeRows}
          pagination={false}
          locale={{
            emptyText: (
              <Empty
                description="Bạn chưa có dòng mã ngành nghề nào. Nhấn 'Thêm dòng mới' để tạo năng lực chuyên môn."
                style={{ padding: '30px 0' }}
              >
                <Button type="primary" icon={<PlusOutlined />} onClick={handleOpenAddCodeModal}>
                  Thêm dòng đầu tiên
                </Button>
              </Empty>
            ),
          }}
        />
      </Card>

      {/* Drawer hiển thị bảng diff chi tiết (Trường | Giá trị cũ | Giá trị mới) */}
      <Drawer
        title={
          <Space>
            <FileSearchOutlined style={{ color: token.colorPrimary }} />
            <span>
              Chi tiết yêu cầu cập nhật: <strong>{drawerRequest?.id}</strong>
            </span>
          </Space>
        }
        open={Boolean(drawerRequest)}
        onClose={() => setDrawerRequest(null)}
        width={720}
        extra={
          drawerRequest?.status === 'pending' ? (
            <Popconfirm
              title="Rút lại yêu cầu cập nhật?"
              description="Bạn có chắc chắn muốn rút lại yêu cầu này?"
              okText="Rút lại"
              cancelText="Không"
              okButtonProps={{ danger: true, loading: cancelChangeMutation.isPending }}
              onConfirm={() => handleCancelPendingRequest(drawerRequest.id)}
            >
              <Button danger icon={<StopOutlined />}>
                Rút lại yêu cầu
              </Button>
            </Popconfirm>
          ) : undefined
        }
      >
        {drawerRequest && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Thông tin chung của yêu cầu */}
            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
              <Descriptions.Item label="Mã yêu cầu">
                <strong>{drawerRequest.id}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="Trạng thái">
                {renderStatusTag(drawerRequest.status)}
              </Descriptions.Item>
              <Descriptions.Item label="Ngày gửi">
                {dayjs(drawerRequest.createdAt).format('DD/MM/YYYY HH:mm:ss')}
              </Descriptions.Item>
              <Descriptions.Item label="Người duyệt">
                {drawerRequest.reviewedBy || '—'}
              </Descriptions.Item>
              {drawerRequest.reviewedAt && (
                <Descriptions.Item label="Ngày duyệt" span={2}>
                  {dayjs(drawerRequest.reviewedAt).format('DD/MM/YYYY HH:mm:ss')}
                </Descriptions.Item>
              )}
            </Descriptions>

            {/* Ghi chú từ người gửi */}
            {drawerRequest.note && (
              <Alert
                type="info"
                showIcon
                message="Ghi chú từ chuyên gia:"
                description={drawerRequest.note}
              />
            )}

            {/* Lý do từ chối (nếu status = rejected) */}
            {drawerRequest.status === 'rejected' && (
              <Alert
                type="error"
                showIcon
                icon={<CloseCircleOutlined />}
                message="Lý do từ chối từ Ban Quản Trị:"
                description={
                  drawerRequest.reviewNote || 'Ban Quản Trị không để lại ghi chú chi tiết.'
                }
              />
            )}

            {/* Ghi chú duyệt (nếu status = approved) */}
            {drawerRequest.status === 'approved' && drawerRequest.reviewNote && (
              <Alert
                type="success"
                showIcon
                icon={<CheckCircleOutlined />}
                message="Ghi chú của Ban Quản Trị khi phê duyệt:"
                description={drawerRequest.reviewNote}
              />
            )}

            <Divider style={{ margin: '8px 0' }} />

            {/* Bảng diff (Trường | Giá trị cũ | Giá trị mới) */}
            <div>
              <Title level={5} style={{ marginBottom: 12 }}>
                Danh sách các trường thay đổi ({drawerRequest.changes?.length || 0} trường)
              </Title>
              <ProfileRequestDiffTable changes={drawerRequest.changes || []} size="small" />
            </div>
          </div>
        )}
      </Drawer>

      {/* Modal Thêm / Chỉnh sửa dòng Vai trò & Mã ngành nghề (Code) */}
      <Modal
        title={
          <Space>
            <AuditOutlined style={{ color: token.colorPrimary }} />
            <span>
              {editingCodeRow
                ? 'Chỉnh sửa dòng Vai trò & Mã ngành nghề'
                : 'Thêm mới dòng Vai trò & Mã ngành nghề'}
            </span>
          </Space>
        }
        open={isCodeModalOpen}
        onCancel={() => setIsCodeModalOpen(false)}
        footer={null}
        width={680}
        destroyOnClose
      >
        <Form
          form={codeForm}
          layout="vertical"
          onFinish={handleSaveCodeRow}
          style={{ marginTop: 16 }}
        >
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                label="Tiêu chuẩn áp dụng"
                name="standard"
                rules={[{ required: true, message: 'Vui lòng chọn tiêu chuẩn áp dụng!' }]}
              >
                <Select
                  showSearch
                  placeholder="Chọn tiêu chuẩn từ Master Data..."
                  options={standardOptions.map((opt) => ({
                    label: opt.name,
                    value: opt.name,
                  }))}
                  filterOption={(input, option) =>
                    Boolean(option?.label?.toLowerCase().includes(input.toLowerCase().trim()))
                  }
                />
              </Form.Item>
            </Col>

            <Col xs={24} md={12}>
              <Form.Item
                label="Vai trò"
                name="role"
                rules={[{ required: true, message: 'Vui lòng chọn vai trò năng lực!' }]}
              >
                <Select
                  showSearch
                  placeholder="Chọn vai trò từ Master Data..."
                  options={roleOptions.map((opt) => ({
                    label: opt.name,
                    value: opt.name,
                  }))}
                  filterOption={(input, option) =>
                    Boolean(option?.label?.toLowerCase().includes(input.toLowerCase().trim()))
                  }
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                label="Mã ngành nghề (Code)"
                name="code"
                rules={[{ required: true, message: 'Vui lòng chọn mã ngành nghề!' }]}
                extra="Tra cứu từ danh mục Quản lý code chuẩn (506 mã ngành nghề)"
              >
                <Select
                  showSearch
                  placeholder="Tìm kiếm theo mã số (ví dụ: 7000, 6962) hoặc tên ngành..."
                  loading={isLoadingCodes}
                  options={codeSelectOptions}
                  filterOption={(input, option) =>
                    Boolean(option?.filterText?.includes(input.toLowerCase().trim()))
                  }
                />
              </Form.Item>
            </Col>

            <Col xs={24} md={12}>
              <Form.Item
                label="Phương pháp đánh giá năng lực"
                name="evaluationMethod"
                rules={[{ required: true, message: 'Vui lòng chọn phương pháp đánh giá!' }]}
              >
                <Select
                  options={[
                    {
                      label: 'Xem xét hồ sơ và phỏng vấn trực tiếp',
                      value: 'Xem xét hồ sơ và phỏng vấn trực tiếp',
                    },
                    {
                      label: 'Đánh giá chứng kiến hiện trường (Witness Audit)',
                      value: 'Đánh giá chứng kiến hiện trường',
                    },
                    {
                      label: 'Đánh giá hồ sơ bằng cấp và kinh nghiệm thực tế',
                      value: 'Đánh giá hồ sơ bằng cấp và kinh nghiệm thực tế',
                    },
                    {
                      label: 'Kiểm tra nghiệp vụ chuyên môn định kỳ',
                      value: 'Kiểm tra nghiệp vụ chuyên môn định kỳ',
                    },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item label="Năng lực & kinh nghiệm" name="description">
            <Input.TextArea
              rows={3}
              placeholder="Ghi rõ số năm kinh nghiệm, các cuộc đánh giá tương tự đã tham gia..."
            />
          </Form.Item>

          <Form.Item
            label="Hồ sơ minh chứng"
            name="documentName"
            extra="Sau khi lưu, dòng này sẽ ở trạng thái 'Bản nháp'. Bạn có thể bấm 'Gửi duyệt' để gửi lên Ban Quản Trị."
          >
            <Input
              prefix={<FileTextOutlined style={{ color: '#8c8c8c' }} />}
              placeholder="Ví dụ: Chung_chi_danh_gia_vien_ISO9001.pdf"
            />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 20 }}>
            <Button onClick={() => setIsCodeModalOpen(false)}>Hủy bỏ</Button>
            <Button type="primary" htmlType="submit">
              {editingCodeRow ? 'Lưu thay đổi' : 'Thêm vào bảng'}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Modal xác nhận gửi duyệt bảng code */}
      <Modal
        title={
          <Space>
            <SendOutlined style={{ color: token.colorPrimary }} />
            <span>Xác nhận gửi duyệt Bảng Vai trò & Mã ngành nghề</span>
          </Space>
        }
        open={isSubmitCodeModalOpen}
        onCancel={() => setIsSubmitCodeModalOpen(false)}
        footer={[
          <Button key="back" onClick={() => setIsSubmitCodeModalOpen(false)}>
            Quay lại
          </Button>,
          <Button
            key="submit"
            type="primary"
            icon={<SendOutlined />}
            loading={submitCodeApprovalMutation.isPending}
            onClick={handleConfirmSubmitCodeApproval}
          >
            Xác nhận gửi duyệt ({pendingOrDraftCount} dòng)
          </Button>,
        ]}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 12 }}>
          <Alert
            type="info"
            showIcon
            message="Thông báo gửi duyệt"
            description={`Có ${pendingOrDraftCount} dòng mã ngành nghề (Bản nháp, Bị từ chối hoặc Yêu cầu bổ sung) sẽ được chuyển sang trạng thái "Chờ duyệt" để Ban Quản Trị thẩm định.`}
          />

          <div>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              Ghi chú gửi kèm cho Ban Quản Trị (tùy chọn):
            </Text>
            <Input.TextArea
              rows={3}
              placeholder="Ví dụ: Kính gửi Ban Quản Trị xem xét duyệt bổ sung mã ngành 70.20 và 62.01..."
              value={codeSubmitNote}
              onChange={(e) => setCodeSubmitNote(e.target.value)}
              maxLength={500}
              showCount
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default MyProfilePage;
