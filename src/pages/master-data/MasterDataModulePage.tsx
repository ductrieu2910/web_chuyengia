import {
  ApartmentOutlined,
  AppstoreOutlined,
  AuditOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  EyeOutlined,
  FileTextOutlined,
  MergeCellsOutlined,
  PlusOutlined,
  ReadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Radio,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  Upload,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { formatDateTime } from '../../utils/format';
import { useMasterDataList, useMasterDataMutations } from '../../hooks';
import {
  CERTIFICATION_STANDARD_TYPE_FLAGS,
  MASTER_DATA_MODULES,
  type CreateMasterDataItemDTO,
  type MasterDataItem,
  type MasterDataType,
} from '../../types/masterData';
import { hasUserPermission } from '../../utils/rbac';

const { Title, Text } = Typography;

export interface MasterDataModulePageProps {
  type: MasterDataType;
}

const MODULE_ICON_MAP: Record<MasterDataType, React.ReactNode> = {
  personnel_type: <ApartmentOutlined style={{ color: '#1677ff' }} />,
  contract_type: <FileTextOutlined style={{ color: '#722ed1' }} />,
  professional_role: <AuditOutlined style={{ color: '#fa8c16' }} />,
  specialization: <AppstoreOutlined style={{ color: '#13c2c2' }} />,
  standard: <SafetyCertificateOutlined style={{ color: '#52c41a' }} />,
  training_course: <ReadOutlined style={{ color: '#eb2f96' }} />,
  certification: <TrophyOutlined style={{ color: '#fadb14' }} />,
  skill: <ThunderboltOutlined style={{ color: '#fa541c' }} />,
  certification_standard: <CheckCircleOutlined style={{ color: '#2f54eb' }} />,
};

export const MasterDataModulePage: React.FC<MasterDataModulePageProps> = ({ type }) => {
  const { t, i18n } = useTranslation(['masterData', 'common']);
  const navigate = useNavigate();
  const { user } = useAuth();
  const config = useMemo(() => MASTER_DATA_MODULES.find((m) => m.type === type)!, [type]);
  const moduleTitle = t(`masterData:module_${type}`, { defaultValue: config.label });

  // Kiểm tra quyền người dùng hiện tại đối với các hành động
  const canCreate = useMemo(() => hasUserPermission(user, `md:${type}:create`), [user, type]);
  const canEdit = useMemo(() => hasUserPermission(user, `md:${type}:edit`), [user, type]);
  const canDeleteMerge = useMemo(
    () => hasUserPermission(user, `md:${type}:delete_merge`),
    [user, type],
  );
  const canImportExport = useMemo(
    () => hasUserPermission(user, `md:${type}:import_export`),
    [user, type],
  );

  // Bộ lọc, tìm kiếm, phân trang và sắp xếp mặc định theo tên A-Z
  const [keyword, setKeyword] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [sortField, setSortField] = useState<string | undefined>('name');
  const [sortOrder, setSortOrder] = useState<'ascend' | 'descend' | undefined>('ascend');

  // Dòng được chọn trong bảng (phục vụ Gộp trùng)
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);

  // Modals state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MasterDataItem | null>(null);
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [targetMergeId, setTargetMergeId] = useState<string | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<{
    successCount: number;
    errorCount: number;
    errors: string[];
  } | null>(null);

  const [form] = Form.useForm();

  // Queries & Mutations
  const { data, isLoading, refetch } = useMasterDataList(type, {
    keyword,
    page,
    pageSize,
    sortField,
    sortOrder,
  });

  const {
    createMutation,
    updateMutation,
    deleteMutation,
    mergeMutation,
    exportExcel,
    importExcelMutation,
  } = useMasterDataMutations(type);

  // Mở modal Thêm mới (Mã ID tự sinh ngẫu nhiên, không cần nhập tay)
  const handleOpenCreate = () => {
    setEditingItem(null);
    form.resetFields();
    if (type === 'contract_type') {
      form.setFieldsValue({ durationUnit: 'month' });
    }
    if (type === 'certification_standard') {
      form.setFieldsValue({
        cycle: 0,
        cycleUnit: 'DAY',
        warningDays: 0,
        applicableTypes: [],
      });
    }
    setIsFormModalOpen(true);
  };

  // Mở modal Chỉnh sửa
  const handleOpenEdit = (item: MasterDataItem) => {
    setEditingItem(item);
    form.setFieldsValue({
      name: item.name,
      description: item.description,
      durationValue: item.durationValue,
      durationUnit: item.durationUnit || 'month',
      productName: item.productName || '',
      requirement: item.requirement || '',
      cycle: item.cycle ?? 0,
      cycleUnit: item.cycleUnit || 'DAY',
      warningDays: item.warningDays ?? 0,
      applicableTypes: item.applicableTypes || [],
    });
    setIsFormModalOpen(true);
  };

  // Submit Form Tạo mới / Chỉnh sửa
  const handleFormSubmit = async (values: CreateMasterDataItemDTO) => {
    try {
      const durVal =
        values.durationValue !== undefined &&
        values.durationValue !== null &&
        !isNaN(Number(values.durationValue)) &&
        Number(values.durationValue) > 0
          ? Number(values.durationValue)
          : undefined;
      const durUnit = durVal ? values.durationUnit || 'month' : undefined;

      const certStdPayload =
        type === 'certification_standard'
          ? {
              productName: values.productName,
              requirement: values.requirement,
              cycle:
                values.cycle !== undefined && values.cycle !== null && !isNaN(Number(values.cycle))
                  ? Math.max(0, Math.floor(Number(values.cycle)))
                  : 0,
              cycleUnit: values.cycleUnit || 'DAY',
              warningDays:
                values.warningDays !== undefined &&
                values.warningDays !== null &&
                !isNaN(Number(values.warningDays))
                  ? Math.max(0, Math.floor(Number(values.warningDays)))
                  : 0,
              applicableTypes: values.applicableTypes || [],
            }
          : {};

      if (editingItem) {
        await updateMutation.mutateAsync({
          id: editingItem.id,
          dto: {
            name: values.name,
            description: values.description,
            durationValue: durVal,
            durationUnit: durUnit,
            ...certStdPayload,
          },
        });
        message.success(t('masterData:toast_edit_success'));
      } else {
        await createMutation.mutateAsync({
          type,
          name: values.name,
          description: values.description,
          durationValue: durVal,
          durationUnit: durUnit,
          ...certStdPayload,
        });
        message.success(t('masterData:toast_add_success'));
      }
      setIsFormModalOpen(false);
      refetch();
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : t('common:error_occurred'));
    }
  };

  // Xóa bản ghi
  const handleDelete = async (item: MasterDataItem) => {
    try {
      await deleteMutation.mutateAsync(item.id);
      message.success(t('masterData:toast_delete_success'));
      setSelectedRowKeys((prev) => prev.filter((k) => k !== item.id));
      refetch();
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : t('common:error_occurred'));
    }
  };

  // Mở modal Gộp trùng
  const handleOpenMerge = () => {
    if (selectedRowKeys.length < 2) {
      message.warning('Vui lòng chọn ít nhất 2 bản ghi để thực hiện gộp trùng.');
      return;
    }
    setTargetMergeId(selectedRowKeys[0] as string);
    setIsMergeModalOpen(true);
  };

  // Thực hiện Gộp trùng
  const handleConfirmMerge = async () => {
    if (!targetMergeId) {
      message.error(t('masterData:select_target_standard'));
      return;
    }

    try {
      await mergeMutation.mutateAsync({
        type,
        sourceIds: selectedRowKeys as string[],
        targetId: targetMergeId,
      });

      message.success(t('masterData:toast_merge_success'));
      setIsMergeModalOpen(false);
      setSelectedRowKeys([]);
      refetch();
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : t('common:error_occurred'));
    }
  };

  // Xuất file Excel
  const handleExportExcel = async () => {
    try {
      const blob = await exportExcel();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `DanhSach_${config.slug}_${dayjs().format('YYYYMMDD_HHmm')}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      message.success(t('common:success'));
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : t('common:error_occurred'));
    }
  };

  // Import file Excel
  const handleConfirmImport = async () => {
    if (!importFile) {
      message.warning(t('masterData:btn_choose_excel'));
      return;
    }

    try {
      const res = await importExcelMutation.mutateAsync(importFile);
      setImportResult(res);
      if (res.successCount > 0) {
        message.success(
          t('masterData:import_result_summary', {
            success: res.successCount,
            errors: res.errorCount,
          }),
        );
        refetch();
      } else {
        message.warning(t('common:no_data'));
      }
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : t('common:error_occurred'));
    }
  };

  // Cấu hình bảng dữ liệu: Chỉ gồm các cột cần thiết (ID dạng rút gọn chỉ đọc, Tên, Mô tả, Ngày cập nhật, Thao tác)
  const columns: ColumnsType<MasterDataItem> = [
    {
      title: t('masterData:col_code'),
      dataIndex: 'code',
      key: 'code',
      width: 140,
      render: (code: string) => (
        <Tag color="blue" style={{ fontWeight: 600 }}>
          {code}
        </Tag>
      ),
    },
    {
      title: `${t('masterData:col_name')} ${moduleTitle.toLowerCase()}`,
      dataIndex: 'name',
      key: 'name',
      sorter: true,
      sortOrder: sortField === 'name' ? sortOrder : undefined,
      render: (name: string, record) => (
        <div>
          {type === 'certification_standard' ? (
            <Link
              to={`/certification-standards/${record.id}`}
              style={{ fontWeight: 600, fontSize: 13, color: '#1677ff' }}
            >
              {name}
            </Link>
          ) : (
            <Text strong style={{ fontSize: 13 }}>
              {name}
            </Text>
          )}
          {record.description && (
            <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 2 }}>{record.description}</div>
          )}
        </div>
      ),
    },
    ...(type === 'contract_type'
      ? [
          {
            title: t('masterData:col_duration'),
            key: 'duration',
            width: 170,
            render: (_: unknown, record: MasterDataItem) => {
              if (record.durationValue && record.durationUnit) {
                const unitLabel =
                  record.durationUnit === 'day'
                    ? t('masterData:unit_day')
                    : record.durationUnit === 'month'
                      ? t('masterData:unit_month')
                      : t('masterData:unit_year');
                return (
                  <Tag color="cyan" style={{ fontSize: 13, padding: '2px 8px', fontWeight: 500 }}>
                    {record.durationValue} {unitLabel}
                  </Tag>
                );
              }
              return <Tag color="default">{t('masterData:duration_none')}</Tag>;
            },
          },
        ]
      : []),
    ...(type === 'certification_standard'
      ? [
          {
            title: t('masterData:col_product_name'),
            dataIndex: 'productName',
            key: 'productName',
            width: 200,
            render: (val?: string) =>
              val ? <Text style={{ fontSize: 13 }}>{val}</Text> : <Text type="secondary">—</Text>,
          },
        ]
      : []),
    {
      title: t('masterData:col_updated_at'),
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      width: 160,
      sorter: true,
      sortOrder: sortField === 'updatedAt' ? sortOrder : undefined,
      render: (date: string) => formatDateTime(date, i18n.language),
    },
    {
      title: t('masterData:col_actions'),
      key: 'actions',
      width: 140,
      align: 'center',
      render: (_, record) => {
        return (
          <Space size={4}>
            {type === 'certification_standard' && (
              <Tooltip title={t('common:detail')}>
                <Button
                  type="text"
                  size="small"
                  icon={<EyeOutlined />}
                  onClick={() => navigate(`/certification-standards/${record.id}`)}
                />
              </Tooltip>
            )}
            {canEdit && (
              <Tooltip title={t('common:edit')}>
                <Button
                  type="text"
                  size="small"
                  icon={<EditOutlined />}
                  onClick={() => handleOpenEdit(record)}
                />
              </Tooltip>
            )}

            {canDeleteMerge && (
              <Popconfirm
                title={t('masterData:delete_confirm', { name: record.name })}
                description={t('masterData:delete_confirm_desc', { name: record.name })}
                okText={t('common:delete')}
                cancelText={t('common:cancel')}
                okButtonProps={{ danger: true }}
                onConfirm={() => handleDelete(record)}
              >
                <Tooltip title={t('common:delete')}>
                  <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                </Tooltip>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  // Danh sách bản ghi đang được chọn phục vụ Modal Gộp trùng
  const selectedRecords = useMemo(() => {
    const list = data?.data || [];
    return list.filter((item) => selectedRowKeys.includes(item.id));
  }, [data?.data, selectedRowKeys]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Tiêu đề trang & Thanh công cụ hành động chính */}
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
            {MODULE_ICON_MAP[type]}
          </div>
          <div>
            <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
              {moduleTitle}
            </Title>
            <Text type="secondary" style={{ fontSize: 13 }}>
              {config.description} (
              {config.isMultiSelect
                ? i18n.language === 'en'
                  ? 'Multiple'
                  : 'Chọn nhiều'
                : i18n.language === 'en'
                  ? 'Single'
                  : 'Chọn 1'}
              )
            </Text>
          </div>
        </Space>

        <Space wrap>
          {canImportExport && (
            <>
              <Button icon={<DownloadOutlined />} onClick={handleExportExcel}>
                {t('masterData:btn_export')}
              </Button>
              <Button
                icon={<UploadOutlined />}
                onClick={() => {
                  setImportFile(null);
                  setImportResult(null);
                  setIsImportModalOpen(true);
                }}
              >
                {t('masterData:btn_import')}
              </Button>
            </>
          )}

          {canCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={handleOpenCreate}>
              {t('common:add_new')}
            </Button>
          )}
        </Space>
      </div>

      {/* Thanh bộ lọc & tìm kiếm */}
      <Card
        bordered={false}
        style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
        bodyStyle={{ padding: 16 }}
      >
        <Row gutter={[12, 12]} align="middle">
          <Col xs={24} sm={14} md={14}>
            <Input
              placeholder={t('masterData:search_placeholder', { itemLabel: moduleTitle })}
              prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              allowClear
            />
          </Col>
          <Col xs={24} sm={6} md={6}>
            <Select
              style={{ width: '100%' }}
              value={`${sortField}:${sortOrder}`}
              onChange={(val) => {
                const [f, o] = val.split(':');
                setSortField(f);
                setSortOrder(o === 'descend' ? 'descend' : 'ascend');
              }}
              options={[
                { label: t('masterData:sort_name_asc'), value: 'name:ascend' },
                { label: t('masterData:sort_name_desc'), value: 'name:descend' },
                { label: t('masterData:sort_updated_desc'), value: 'updatedAt:descend' },
              ]}
            />
          </Col>
          <Col xs={24} sm={4} md={4} style={{ textAlign: 'right' }}>
            <Button
              onClick={() => {
                setKeyword('');
                setSortField('name');
                setSortOrder('ascend');
                setPage(1);
              }}
            >
              {t('masterData:btn_reset')}
            </Button>
          </Col>
        </Row>
      </Card>

      {/* Thanh tác vụ Gộp trùng khi chọn từ 2 dòng trở lên */}
      {selectedRowKeys.length > 0 && (
        <Alert
          type="info"
          showIcon
          style={{ borderRadius: 8 }}
          message={
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>{t('masterData:selecting_records', { count: selectedRowKeys.length })}</span>
              <Space>
                <Button size="small" onClick={() => setSelectedRowKeys([])}>
                  {t('masterData:deselect')}
                </Button>
                {canDeleteMerge && (
                  <Button
                    type="primary"
                    size="small"
                    icon={<MergeCellsOutlined />}
                    disabled={selectedRowKeys.length < 2}
                    onClick={handleOpenMerge}
                  >
                    {t('masterData:btn_merge')} ({selectedRowKeys.length})
                  </Button>
                )}
              </Space>
            </div>
          }
        />
      )}

      {/* Bảng dữ liệu */}
      <Table<MasterDataItem>
        title={() => (
          <Text strong style={{ fontSize: 14 }}>
            {t('masterData:page_title', { moduleName: moduleTitle })}
          </Text>
        )}
        rowKey="id"
        columns={columns}
        dataSource={data?.data || []}
        loading={isLoading}
        scroll={type === 'certification_standard' ? { x: 1150 } : undefined}
        rowSelection={
          canDeleteMerge
            ? {
                selectedRowKeys,
                onChange: (keys) => setSelectedRowKeys(keys),
              }
            : undefined
        }
        onChange={(pagination, _filter, sorter) => {
          if (
            pagination.current &&
            (pagination.current !== page || pagination.pageSize !== pageSize)
          ) {
            setPage(pagination.current);
            setPageSize(pagination.pageSize || 10);
          }
          if (!Array.isArray(sorter)) {
            setSortField(sorter.field as string | undefined);
            setSortOrder(sorter.order ?? undefined);
          }
        }}
        pagination={{
          current: page,
          pageSize: pageSize,
          total: data?.total || 0,
          showSizeChanger: true,
          showQuickJumper: true,
          pageSizeOptions: ['10', '20', '50', '100'],
          showTotal: (total, range) =>
            t('common:pagination_total', { range0: range[0], range1: range[1], total }),
        }}
        locale={{
          emptyText: (
            <Empty description={t('masterData:empty_master_data')} style={{ padding: '40px 0' }}>
              {canCreate && (
                <Button type="primary" icon={<PlusOutlined />} onClick={handleOpenCreate}>
                  {t('masterData:add_first_record')}
                </Button>
              )}
            </Empty>
          ),
        }}
        style={{
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
          borderRadius: 8,
          backgroundColor: '#fff',
        }}
      />

      {/* Modal Thêm mới / Chỉnh sửa */}
      <Modal
        title={
          editingItem
            ? t('masterData:modal_edit_title', { name: editingItem.name })
            : t('masterData:modal_add_title', { label: moduleTitle })
        }
        open={isFormModalOpen}
        onCancel={() => setIsFormModalOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form form={form} layout="vertical" onFinish={handleFormSubmit} style={{ marginTop: 16 }}>
          {editingItem && (
            <Form.Item label={t('masterData:field_code_label')}>
              <Tag color="blue" style={{ fontSize: 13, padding: '4px 10px', fontWeight: 600 }}>
                {editingItem.code}
              </Tag>
            </Form.Item>
          )}

          <Form.Item
            label={t('masterData:field_name_label')}
            name="name"
            rules={[{ required: true, message: t('masterData:field_name_required') }]}
            extra={t('masterData:field_name_extra')}
          >
            <Input
              placeholder={t('masterData:field_name_placeholder', {
                label: moduleTitle.toLowerCase(),
              })}
            />
          </Form.Item>

          <Form.Item label={t('masterData:field_desc_label')} name="description">
            <Input.TextArea rows={3} placeholder={t('masterData:field_desc_placeholder')} />
          </Form.Item>

          {type === 'contract_type' && (
            <Form.Item
              label={t('masterData:field_contract_duration_label')}
              extra={t('masterData:field_contract_duration_extra')}
            >
              <Space.Compact style={{ width: '100%' }}>
                <Form.Item name="durationValue" noStyle>
                  <InputNumber
                    min={1}
                    step={1}
                    precision={0}
                    style={{ width: '60%' }}
                    placeholder={t('masterData:duration_amount_placeholder')}
                  />
                </Form.Item>
                <Form.Item name="durationUnit" noStyle>
                  <Select
                    style={{ width: '40%' }}
                    placeholder={t('masterData:duration_unit_placeholder')}
                    options={[
                      { label: t('masterData:unit_day'), value: 'day' },
                      { label: t('masterData:unit_month'), value: 'month' },
                      { label: t('masterData:unit_year'), value: 'year' },
                    ]}
                  />
                </Form.Item>
              </Space.Compact>
            </Form.Item>
          )}

          {type === 'certification_standard' && (
            <>
              <Form.Item label={t('masterData:field_product_name_label')} name="productName">
                <Input placeholder={t('masterData:field_product_name_placeholder')} />
              </Form.Item>

              <Row gutter={12}>
                <Col xs={24} sm={12}>
                  <Form.Item label={t('masterData:field_requirement_label')} name="requirement">
                    <Input placeholder={t('masterData:field_requirement_placeholder')} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item label={t('masterData:field_warning_days_label')} name="warningDays">
                    <InputNumber
                      min={0}
                      step={1}
                      precision={0}
                      style={{ width: '100%' }}
                      placeholder="0"
                    />
                  </Form.Item>
                </Col>
              </Row>

              <Form.Item label={t('masterData:field_cycle_label')}>
                <Space.Compact style={{ width: '100%' }}>
                  <Form.Item name="cycle" noStyle>
                    <InputNumber
                      min={0}
                      step={1}
                      precision={0}
                      style={{ width: '60%' }}
                      placeholder="0"
                    />
                  </Form.Item>
                  <Form.Item name="cycleUnit" noStyle>
                    <Select
                      style={{ width: '40%' }}
                      options={[
                        { label: t('masterData:unit_day'), value: 'DAY' },
                        { label: t('masterData:unit_month'), value: 'MONTH' },
                        { label: t('masterData:unit_year'), value: 'YEAR' },
                      ]}
                    />
                  </Form.Item>
                </Space.Compact>
              </Form.Item>

              <Form.Item
                label={t('masterData:field_applicable_types_label')}
                name="applicableTypes"
              >
                <Select
                  mode="multiple"
                  allowClear
                  placeholder={t('masterData:field_applicable_types_placeholder')}
                  options={CERTIFICATION_STANDARD_TYPE_FLAGS.map((flag) => ({
                    label: flag,
                    value: flag,
                  }))}
                />
              </Form.Item>
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 16 }}>
            <Button onClick={() => setIsFormModalOpen(false)}>{t('common:cancel')}</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={createMutation.isPending || updateMutation.isPending}
            >
              {editingItem ? t('common:save') : t('common:add_new')}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Modal Gộp trùng */}
      <Modal
        title={
          <Space>
            <MergeCellsOutlined style={{ color: '#1677ff' }} />
            <span>
              {t('masterData:modal_merge_title', {
                itemLabel: moduleTitle,
                count: selectedRowKeys.length,
              })}
            </span>
          </Space>
        }
        open={isMergeModalOpen}
        onCancel={() => setIsMergeModalOpen(false)}
        onOk={handleConfirmMerge}
        okText={t('masterData:confirm_merge_btn')}
        confirmLoading={mergeMutation.isPending}
        okButtonProps={{ type: 'primary', danger: true }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 12 }}>
          <Alert
            type="warning"
            showIcon
            message={t('masterData:modal_merge_note_title')}
            description={t('masterData:modal_merge_note_desc')}
          />

          <div>
            <Text strong>{t('masterData:select_target_standard')}</Text>
            <Radio.Group
              value={targetMergeId}
              onChange={(e) => setTargetMergeId(e.target.value)}
              style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}
            >
              {selectedRecords.map((item) => (
                <Radio key={item.id} value={item.id}>
                  <Space>
                    <Tag color="blue">{item.code}</Tag>
                    <strong>{item.name}</strong>
                  </Space>
                </Radio>
              ))}
            </Radio.Group>
          </div>
        </div>
      </Modal>

      {/* Modal Import Excel */}
      <Modal
        title={t('masterData:import_modal_title', { label: moduleTitle })}
        open={isImportModalOpen}
        onCancel={() => setIsImportModalOpen(false)}
        onOk={handleConfirmImport}
        okText={t('masterData:btn_start_import')}
        confirmLoading={importExcelMutation.isPending}
        okButtonProps={{ disabled: !importFile }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 12 }}>
          <Text>{t('masterData:import_desc')}</Text>

          <Upload
            beforeUpload={(file) => {
              setImportFile(file);
              setImportResult(null);
              return false;
            }}
            maxCount={1}
            onRemove={() => setImportFile(null)}
            accept=".xlsx,.xls"
          >
            <Button icon={<UploadOutlined />}>{t('masterData:btn_choose_excel')}</Button>
          </Upload>

          {importResult && (
            <Alert
              type={importResult.errorCount > 0 ? 'warning' : 'success'}
              showIcon
              message={t('masterData:import_result_summary', {
                success: importResult.successCount,
                errors: importResult.errorCount,
              })}
              description={
                importResult.errors.length > 0 ? (
                  <ul
                    style={{
                      margin: '8px 0 0 16px',
                      padding: 0,
                      maxHeight: 120,
                      overflowY: 'auto',
                    }}
                  >
                    {importResult.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                ) : undefined
              }
            />
          )}
        </div>
      </Modal>
    </div>
  );
};

export default MasterDataModulePage;
