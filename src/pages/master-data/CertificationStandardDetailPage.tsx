import {
  ApartmentOutlined,
  ArrowLeftOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  FileTextOutlined,
  PlusOutlined,
  SearchOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Badge,
  Button,
  Card,
  Descriptions,
  Empty,
  Form,
  Input,
  message,
  Modal,
  Popconfirm,
  Result,
  Select,
  Space,
  Spin,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useCodes } from '../../hooks';
import {
  addClause,
  addLinkedCodes,
  addSubGroup,
  deleteClause,
  deleteSubGroup,
  getCertificationStandardDetail,
  removeLinkedCode,
  updateClause,
  updateSubGroup,
} from '../../services/certificationStandardDetail.service';
import { getMasterDataItemById } from '../../services/masterData.service';
import type {
  CertificationStandardClause,
  CertificationStandardCodeLink,
  CertificationStandardSubGroup,
} from '../../types/masterData';
import { hasUserPermission } from '../../utils/rbac';
import { normalizeVietnameseText } from '../../utils/textNormalize';

const { Title, Text } = Typography;

export const CertificationStandardDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation(['masterData', 'common']);
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const canEdit = useMemo(() => hasUserPermission(user, 'md:certification_standard:edit'), [user]);
  const canViewCodes = useMemo(() => hasUserPermission(user, 'code:manage'), [user]);

  // Queries
  const {
    data: standard,
    isLoading: isLoadingStandard,
    isError: isStandardError,
  } = useQuery({
    queryKey: ['master-data', 'certification_standard', 'item', id],
    queryFn: () => getMasterDataItemById('certification_standard', id!),
    enabled: Boolean(id),
  });

  const { data: detail, isLoading: isLoadingDetail } = useQuery({
    queryKey: ['certification-standard-detail', id],
    queryFn: () => getCertificationStandardDetail(id!),
    enabled: Boolean(id),
  });

  // Bảng Codes đã có trong hệ thống
  const { data: allCrmCodes = [] } = useCodes();
  const crmCodeMap = useMemo(() => {
    const map = new Map<string, (typeof allCrmCodes)[0]>();
    for (const c of allCrmCodes) {
      map.set(c.classCode, c);
    }
    return map;
  }, [allCrmCodes]);

  // Search states cho 3 tab
  const [subGroupKeyword, setSubGroupKeyword] = useState('');
  const [clauseKeyword, setClauseKeyword] = useState('');
  const [codeKeyword, setCodeKeyword] = useState('');

  // Modal states
  const [subGroupModalOpen, setSubGroupModalOpen] = useState(false);
  const [editingSubGroup, setEditingSubGroup] = useState<CertificationStandardSubGroup | null>(
    null,
  );
  const [subGroupForm] = Form.useForm();

  const [clauseModalOpen, setClauseModalOpen] = useState(false);
  const [editingClause, setEditingClause] = useState<CertificationStandardClause | null>(null);
  const [clauseForm] = Form.useForm();

  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [selectedCodeValues, setSelectedCodeValues] = useState<string[]>([]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['certification-standard-detail', id] });
    queryClient.invalidateQueries({ queryKey: ['master-data'] });
  };

  // Mutations: Nhóm phụ
  const addSubGroupMut = useMutation({
    mutationFn: (dto: { code: string; name: string }) => addSubGroup(id!, dto),
    onSuccess: invalidate,
  });
  const updateSubGroupMut = useMutation({
    mutationFn: ({ sgId, dto }: { sgId: string; dto: { code: string; name: string } }) =>
      updateSubGroup(id!, sgId, dto),
    onSuccess: invalidate,
  });
  const deleteSubGroupMut = useMutation({
    mutationFn: (sgId: string) => deleteSubGroup(id!, sgId),
    onSuccess: invalidate,
  });

  // Mutations: Mã (Điều khoản)
  const addClauseMut = useMutation({
    mutationFn: (dto: { code: string; name: string; description?: string }) => addClause(id!, dto),
    onSuccess: invalidate,
  });
  const updateClauseMut = useMutation({
    mutationFn: ({
      clId,
      dto,
    }: {
      clId: string;
      dto: { code: string; name: string; description?: string };
    }) => updateClause(id!, clId, dto),
    onSuccess: invalidate,
  });
  const deleteClauseMut = useMutation({
    mutationFn: (clId: string) => deleteClause(id!, clId),
    onSuccess: invalidate,
  });

  // Mutations: Codes
  const addCodesMut = useMutation({
    mutationFn: (links: CertificationStandardCodeLink[]) => addLinkedCodes(id!, links),
    onSuccess: invalidate,
  });
  const removeCodeMut = useMutation({
    mutationFn: (code: string) => removeLinkedCode(id!, code),
    onSuccess: invalidate,
  });

  // Filtered lists
  const filteredSubGroups = useMemo(() => {
    const list = detail?.subGroups || [];
    if (!subGroupKeyword.trim()) return list;
    const q = normalizeVietnameseText(subGroupKeyword);
    return list.filter(
      (sg) =>
        normalizeVietnameseText(sg.code).includes(q) ||
        normalizeVietnameseText(sg.name).includes(q),
    );
  }, [detail?.subGroups, subGroupKeyword]);

  const filteredClauses = useMemo(() => {
    const list = detail?.clauses || [];
    if (!clauseKeyword.trim()) return list;
    const q = normalizeVietnameseText(clauseKeyword);
    return list.filter(
      (cl) =>
        normalizeVietnameseText(cl.code).includes(q) ||
        normalizeVietnameseText(cl.name).includes(q) ||
        normalizeVietnameseText(cl.description).includes(q),
    );
  }, [detail?.clauses, clauseKeyword]);

  const filteredCodes = useMemo(() => {
    const list = detail?.codes || [];
    if (!codeKeyword.trim()) return list;
    const q = normalizeVietnameseText(codeKeyword);
    return list.filter((c) => {
      const crm = crmCodeMap.get(c.code);
      return (
        normalizeVietnameseText(c.code).includes(q) ||
        normalizeVietnameseText(c.name).includes(q) ||
        (crm && normalizeVietnameseText(crm.vietnameseName || '').includes(q)) ||
        (crm && normalizeVietnameseText(crm.className || '').includes(q))
      );
    });
  }, [detail?.codes, codeKeyword, crmCodeMap]);

  // Options chọn từ bảng Codes đã có (loại các mã đã gắn vào chuẩn mực này)
  const availableCodeOptions = useMemo(() => {
    const linkedSet = new Set((detail?.codes || []).map((c) => c.code));
    return allCrmCodes
      .filter((c) => !linkedSet.has(c.classCode) && c.status !== 'inactive')
      .map((c) => ({
        value: c.classCode,
        label: `${c.classCode} — ${c.vietnameseName || c.className}`,
        searchText: normalizeVietnameseText(
          `${c.classCode} ${c.vietnameseName || ''} ${c.className || ''}`,
        ),
      }));
  }, [allCrmCodes, detail?.codes]);

  // Handlers
  const handleSaveSubGroup = async (values: { code: string; name: string }) => {
    try {
      if (editingSubGroup) {
        await updateSubGroupMut.mutateAsync({ sgId: editingSubGroup.id, dto: values });
        message.success(t('masterData:toast_edit_success'));
      } else {
        await addSubGroupMut.mutateAsync(values);
        message.success(t('masterData:toast_add_success'));
      }
      setSubGroupModalOpen(false);
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common:error_occurred'));
    }
  };

  const handleSaveClause = async (values: { code: string; name: string; description?: string }) => {
    try {
      if (editingClause) {
        await updateClauseMut.mutateAsync({ clId: editingClause.id, dto: values });
        message.success(t('masterData:toast_edit_success'));
      } else {
        await addClauseMut.mutateAsync(values);
        message.success(t('masterData:toast_add_success'));
      }
      setClauseModalOpen(false);
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common:error_occurred'));
    }
  };

  const handleAddLinkedCodes = async () => {
    if (selectedCodeValues.length === 0) return;
    try {
      const links: CertificationStandardCodeLink[] = selectedCodeValues.map((codeVal) => {
        const crm = crmCodeMap.get(codeVal);
        return {
          code: codeVal,
          name: crm?.vietnameseName || crm?.className || codeVal,
        };
      });
      await addCodesMut.mutateAsync(links);
      message.success(t('masterData:toast_add_success'));
      setSelectedCodeValues([]);
      setCodeModalOpen(false);
    } catch (err) {
      message.error(err instanceof Error ? err.message : t('common:error_occurred'));
    }
  };

  // Columns: Tab 1 - Nhóm phụ
  const subGroupColumns: ColumnsType<CertificationStandardSubGroup> = [
    {
      title: t('masterData:col_code'),
      dataIndex: 'code',
      key: 'code',
      width: 140,
      render: (code: string) => (
        <Tag color="blue" style={{ fontWeight: 600 }}>
          {code || '—'}
        </Tag>
      ),
    },
    {
      title: t('masterData:col_sub_group_name'),
      dataIndex: 'name',
      key: 'name',
      render: (name: string) => <Text strong>{name}</Text>,
    },
    ...(canEdit
      ? [
          {
            title: t('masterData:col_actions'),
            key: 'actions',
            width: 120,
            align: 'center' as const,
            render: (_: unknown, record: CertificationStandardSubGroup) => (
              <Space size={4}>
                <Tooltip title={t('common:edit')}>
                  <Button
                    type="text"
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => {
                      setEditingSubGroup(record);
                      subGroupForm.setFieldsValue({ code: record.code, name: record.name });
                      setSubGroupModalOpen(true);
                    }}
                  />
                </Tooltip>
                <Popconfirm
                  title={t('masterData:delete_confirm', { name: record.name })}
                  okText={t('common:delete')}
                  cancelText={t('common:cancel')}
                  okButtonProps={{ danger: true }}
                  onConfirm={async () => {
                    await deleteSubGroupMut.mutateAsync(record.id);
                    message.success(t('masterData:toast_delete_success'));
                  }}
                >
                  <Tooltip title={t('common:delete')}>
                    <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                  </Tooltip>
                </Popconfirm>
              </Space>
            ),
          },
        ]
      : []),
  ];

  // Columns: Tab 2 - Mã (Điều khoản)
  const clauseColumns: ColumnsType<CertificationStandardClause> = [
    {
      title: t('masterData:col_clause_code'),
      dataIndex: 'code',
      key: 'code',
      width: 160,
      render: (code: string) =>
        code ? (
          <Tag color="geekblue" style={{ fontWeight: 600 }}>
            {code}
          </Tag>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: t('masterData:col_clause_name'),
      dataIndex: 'name',
      key: 'name',
      width: 280,
      render: (name: string) =>
        name ? <Text strong>{name}</Text> : <Text type="secondary">—</Text>,
    },
    {
      title: t('masterData:col_clause_desc'),
      dataIndex: 'description',
      key: 'description',
      render: (desc: string) =>
        desc ? (
          <div style={{ whiteSpace: 'pre-line', fontSize: 13 }}>{desc}</div>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    ...(canEdit
      ? [
          {
            title: t('masterData:col_actions'),
            key: 'actions',
            width: 110,
            align: 'center' as const,
            render: (_: unknown, record: CertificationStandardClause) => (
              <Space size={4}>
                <Tooltip title={t('common:edit')}>
                  <Button
                    type="text"
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => {
                      setEditingClause(record);
                      clauseForm.setFieldsValue({
                        code: record.code,
                        name: record.name,
                        description: record.description,
                      });
                      setClauseModalOpen(true);
                    }}
                  />
                </Tooltip>
                <Popconfirm
                  title={t('masterData:delete_confirm', { name: record.name || record.code })}
                  okText={t('common:delete')}
                  cancelText={t('common:cancel')}
                  okButtonProps={{ danger: true }}
                  onConfirm={async () => {
                    await deleteClauseMut.mutateAsync(record.id);
                    message.success(t('masterData:toast_delete_success'));
                  }}
                >
                  <Tooltip title={t('common:delete')}>
                    <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                  </Tooltip>
                </Popconfirm>
              </Space>
            ),
          },
        ]
      : []),
  ];

  // Columns: Tab 3 - Codes (lấy từ bảng Codes đã có)
  const codeColumns: ColumnsType<CertificationStandardCodeLink> = [
    {
      title: 'Code',
      dataIndex: 'code',
      key: 'code',
      width: 140,
      render: (code: string) => {
        const crm = crmCodeMap.get(code);
        if (crm && canViewCodes) {
          return (
            <Link to={`/codes/${encodeURIComponent(code)}`}>
              <Tag color="gold" style={{ fontWeight: 600, cursor: 'pointer' }}>
                {code}
              </Tag>
            </Link>
          );
        }
        return (
          <Tag color={crm ? 'gold' : 'default'} style={{ fontWeight: 600 }}>
            {code}
          </Tag>
        );
      },
    },
    {
      title: t('masterData:col_code_name'),
      key: 'name',
      render: (_, record) => {
        const crm = crmCodeMap.get(record.code);
        return (
          <div>
            <Text strong style={{ fontSize: 13 }}>
              {crm?.vietnameseName || record.name || '—'}
            </Text>
            {crm?.className && (
              <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 2 }}>{crm.className}</div>
            )}
          </div>
        );
      },
    },
    {
      title: t('masterData:col_code_source'),
      key: 'source',
      width: 180,
      render: (_, record) => {
        const crm = crmCodeMap.get(record.code);
        return crm ? (
          <Tag color="green">
            {t('masterData:code_source_system')} ({crm.divisionCode})
          </Tag>
        ) : (
          <Tag color="blue">{t('masterData:code_source_lims')}</Tag>
        );
      },
    },
    ...(canEdit
      ? [
          {
            title: t('masterData:col_actions'),
            key: 'actions',
            width: 90,
            align: 'center' as const,
            render: (_: unknown, record: CertificationStandardCodeLink) => (
              <Popconfirm
                title={t('masterData:delete_confirm', { name: record.code })}
                okText={t('common:delete')}
                cancelText={t('common:cancel')}
                okButtonProps={{ danger: true }}
                onConfirm={async () => {
                  await removeCodeMut.mutateAsync(record.code);
                  message.success(t('masterData:toast_delete_success'));
                }}
              >
                <Tooltip title={t('common:delete')}>
                  <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                </Tooltip>
              </Popconfirm>
            ),
          },
        ]
      : []),
  ];

  if (isLoadingStandard) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (isStandardError || !standard) {
    return (
      <Result
        status="404"
        title={t('masterData:detail_not_found')}
        extra={
          <Button type="primary" onClick={() => navigate('/certification-standards')}>
            {t('common:back')}
          </Button>
        }
      />
    );
  }

  const cycleUnitLabel =
    standard.cycleUnit === 'MONTH'
      ? t('masterData:unit_month')
      : standard.cycleUnit === 'YEAR'
        ? t('masterData:unit_year')
        : t('masterData:unit_day');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <Space size={12} align="center">
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/certification-standards')}>
            {t('common:back')}
          </Button>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 10,
              background: '#f0f5ff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 22,
            }}
          >
            <CheckCircleOutlined style={{ color: '#2f54eb' }} />
          </div>
          <div>
            <Space size={8} wrap>
              <Tag color="blue" style={{ fontWeight: 600, margin: 0 }}>
                {standard.code}
              </Tag>
              <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
                {standard.name}
              </Title>
            </Space>
            <Text type="secondary" style={{ fontSize: 13 }}>
              {t('masterData:detail_subtitle')}
            </Text>
          </div>
        </Space>
      </div>

      {/* Thông tin chung của chuẩn mực */}
      <Card
        bordered={false}
        style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
      >
        <Descriptions column={{ xs: 1, sm: 2, lg: 3 }} size="small">
          <Descriptions.Item label={t('masterData:col_code')}>
            <Tag color="blue" style={{ fontWeight: 600 }}>
              {standard.code}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label={t('masterData:col_product_name')}>
            {standard.productName || '—'}
          </Descriptions.Item>
          <Descriptions.Item label={t('masterData:col_requirement')}>
            {standard.requirement ? <Tag color="geekblue">{standard.requirement}</Tag> : '—'}
          </Descriptions.Item>
          <Descriptions.Item label={t('masterData:col_cycle')}>
            <Tag color="cyan">
              {standard.cycle ?? 0} {cycleUnitLabel}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label={t('masterData:col_warning_days')}>
            {standard.warningDays ?? 0}
          </Descriptions.Item>
          <Descriptions.Item label={t('masterData:col_applicable_types')}>
            {standard.applicableTypes && standard.applicableTypes.length > 0 ? (
              <Space size={[4, 4]} wrap>
                {standard.applicableTypes.map((tp) => (
                  <Tag key={tp} color="purple" style={{ margin: 0 }}>
                    {tp}
                  </Tag>
                ))}
              </Space>
            ) : (
              '—'
            )}
          </Descriptions.Item>
        </Descriptions>
      </Card>

      {/* 3 Tab chi tiết: Nhóm phụ, Mã, Codes */}
      <Card
        bordered={false}
        style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
        bodyStyle={{ padding: '8px 20px 20px' }}
      >
        <Tabs
          defaultActiveKey="subGroups"
          items={[
            {
              key: 'subGroups',
              label: (
                <Space size={6}>
                  <UnorderedListOutlined />
                  <span>{t('masterData:tab_sub_groups')}</span>
                  <Badge
                    count={detail?.subGroups.length ?? 0}
                    showZero
                    style={{ backgroundColor: '#1677ff' }}
                  />
                </Space>
              ),
              children: (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <Input
                      style={{ maxWidth: 380 }}
                      prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
                      placeholder={t('masterData:search_sub_group_placeholder')}
                      value={subGroupKeyword}
                      onChange={(e) => setSubGroupKeyword(e.target.value)}
                      allowClear
                    />
                    {canEdit && (
                      <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() => {
                          setEditingSubGroup(null);
                          subGroupForm.resetFields();
                          setSubGroupModalOpen(true);
                        }}
                      >
                        {t('common:add_new')}
                      </Button>
                    )}
                  </div>

                  <Table<CertificationStandardSubGroup>
                    rowKey="id"
                    columns={subGroupColumns}
                    dataSource={filteredSubGroups}
                    loading={isLoadingDetail}
                    pagination={{
                      pageSize: 10,
                      showSizeChanger: true,
                      pageSizeOptions: ['10', '20', '50', '100'],
                      showTotal: (total, range) =>
                        t('common:pagination_total', {
                          range0: range[0],
                          range1: range[1],
                          total,
                        }),
                    }}
                    locale={{
                      emptyText: <Empty description={t('masterData:empty_sub_groups')} />,
                    }}
                  />
                </div>
              ),
            },
            {
              key: 'clauses',
              label: (
                <Space size={6}>
                  <FileTextOutlined />
                  <span>{t('masterData:tab_clauses')}</span>
                  <Badge
                    count={detail?.clauses.length ?? 0}
                    showZero
                    overflowCount={9999}
                    style={{ backgroundColor: '#722ed1' }}
                  />
                </Space>
              ),
              children: (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <Input
                      style={{ maxWidth: 420 }}
                      prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
                      placeholder={t('masterData:search_clause_placeholder')}
                      value={clauseKeyword}
                      onChange={(e) => setClauseKeyword(e.target.value)}
                      allowClear
                    />
                    {canEdit && (
                      <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() => {
                          setEditingClause(null);
                          clauseForm.resetFields();
                          setClauseModalOpen(true);
                        }}
                      >
                        {t('common:add_new')}
                      </Button>
                    )}
                  </div>

                  <Table<CertificationStandardClause>
                    rowKey="id"
                    columns={clauseColumns}
                    dataSource={filteredClauses}
                    loading={isLoadingDetail}
                    pagination={{
                      defaultPageSize: 20,
                      showSizeChanger: true,
                      showQuickJumper: true,
                      pageSizeOptions: ['10', '20', '50', '100'],
                      showTotal: (total, range) =>
                        t('common:pagination_total', {
                          range0: range[0],
                          range1: range[1],
                          total,
                        }),
                    }}
                    locale={{
                      emptyText: <Empty description={t('masterData:empty_clauses')} />,
                    }}
                  />
                </div>
              ),
            },
            {
              key: 'codes',
              label: (
                <Space size={6}>
                  <ApartmentOutlined />
                  <span>{t('masterData:tab_codes')}</span>
                  <Badge
                    count={detail?.codes.length ?? 0}
                    showZero
                    overflowCount={9999}
                    style={{ backgroundColor: '#52c41a' }}
                  />
                </Space>
              ),
              children: (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <Input
                      style={{ maxWidth: 420 }}
                      prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
                      placeholder={t('masterData:search_code_placeholder')}
                      value={codeKeyword}
                      onChange={(e) => setCodeKeyword(e.target.value)}
                      allowClear
                    />
                    {canEdit && (
                      <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() => {
                          setSelectedCodeValues([]);
                          setCodeModalOpen(true);
                        }}
                      >
                        {t('masterData:btn_add_codes')}
                      </Button>
                    )}
                  </div>

                  <Table<CertificationStandardCodeLink>
                    rowKey="code"
                    columns={codeColumns}
                    dataSource={filteredCodes}
                    loading={isLoadingDetail}
                    pagination={{
                      defaultPageSize: 20,
                      showSizeChanger: true,
                      showQuickJumper: true,
                      pageSizeOptions: ['10', '20', '50', '100'],
                      showTotal: (total, range) =>
                        t('common:pagination_total', {
                          range0: range[0],
                          range1: range[1],
                          total,
                        }),
                    }}
                    locale={{
                      emptyText: <Empty description={t('masterData:empty_codes')} />,
                    }}
                  />
                </div>
              ),
            },
          ]}
        />
      </Card>

      {/* Modal Thêm/Sửa Nhóm phụ */}
      <Modal
        title={
          editingSubGroup
            ? t('masterData:modal_edit_sub_group')
            : t('masterData:modal_add_sub_group')
        }
        open={subGroupModalOpen}
        onCancel={() => setSubGroupModalOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form
          form={subGroupForm}
          layout="vertical"
          onFinish={handleSaveSubGroup}
          style={{ marginTop: 16 }}
        >
          <Form.Item label={t('masterData:col_code')} name="code">
            <Input placeholder="VD: 51.1, 24.1..." />
          </Form.Item>
          <Form.Item
            label={t('masterData:col_sub_group_name')}
            name="name"
            rules={[{ required: true, message: t('masterData:field_name_required') }]}
          >
            <Input placeholder={t('masterData:field_sub_group_name_placeholder')} />
          </Form.Item>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <Button onClick={() => setSubGroupModalOpen(false)}>{t('common:cancel')}</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={addSubGroupMut.isPending || updateSubGroupMut.isPending}
            >
              {editingSubGroup ? t('common:save') : t('common:add_new')}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Modal Thêm/Sửa Mã (Điều khoản) */}
      <Modal
        title={editingClause ? t('masterData:modal_edit_clause') : t('masterData:modal_add_clause')}
        open={clauseModalOpen}
        onCancel={() => setClauseModalOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form
          form={clauseForm}
          layout="vertical"
          onFinish={handleSaveClause}
          style={{ marginTop: 16 }}
        >
          <Form.Item label={t('masterData:col_clause_code')} name="code">
            <Input placeholder="VD: 4.1, 6.1.1 a)..." />
          </Form.Item>
          <Form.Item label={t('masterData:col_clause_name')} name="name">
            <Input placeholder={t('masterData:field_clause_name_placeholder')} />
          </Form.Item>
          <Form.Item label={t('masterData:col_clause_desc')} name="description">
            <Input.TextArea rows={4} placeholder={t('masterData:field_clause_desc_placeholder')} />
          </Form.Item>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <Button onClick={() => setClauseModalOpen(false)}>{t('common:cancel')}</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={addClauseMut.isPending || updateClauseMut.isPending}
            >
              {editingClause ? t('common:save') : t('common:add_new')}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Modal Thêm Codes (chọn từ bảng Codes đã có) */}
      <Modal
        title={t('masterData:modal_add_codes')}
        open={codeModalOpen}
        onCancel={() => setCodeModalOpen(false)}
        onOk={handleAddLinkedCodes}
        okText={t('common:add_new')}
        cancelText={t('common:cancel')}
        confirmLoading={addCodesMut.isPending}
        okButtonProps={{ disabled: selectedCodeValues.length === 0 }}
        width={620}
        destroyOnClose
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
          <Text type="secondary">{t('masterData:modal_add_codes_desc')}</Text>
          <Select
            mode="multiple"
            showSearch
            style={{ width: '100%' }}
            placeholder={t('masterData:select_codes_placeholder')}
            value={selectedCodeValues}
            onChange={setSelectedCodeValues}
            options={availableCodeOptions}
            filterOption={(input, option) =>
              Boolean(option?.searchText?.includes(normalizeVietnameseText(input)))
            }
            maxTagCount="responsive"
          />
        </div>
      </Modal>
    </div>
  );
};

export default CertificationStandardDetailPage;
