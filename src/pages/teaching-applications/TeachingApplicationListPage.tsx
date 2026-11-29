import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  EyeOutlined,
  SearchOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Form,
  Input,
  message,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useApproveApplication,
  useBatchApproveApplications,
  useRejectApplication,
  useSchedules,
  useTeachingApplications,
} from '../../hooks';
import { checkScheduleConflict } from '../../services/teachingApplication.service';
import type { TeachingApplication } from '../../types/teachingApplication';
import { formatDate } from '../../utils/format';

const { Title, Text } = Typography;

export const TeachingApplicationListPage: React.FC = () => {
  const { t, i18n } = useTranslation(['program', 'common', 'validation']);
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [scheduleFilter, setScheduleFilter] = useState<string>('all');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);

  // Modals
  const [detailApp, setDetailApp] = useState<TeachingApplication | null>(null);
  const [rejectingApp, setRejectingApp] = useState<TeachingApplication | null>(null);
  const [rejectForm] = Form.useForm<{ reason: string }>();

  // Data fetching
  const { data: applications = [], isLoading } = useTeachingApplications({
    status: statusFilter,
    scheduleId: scheduleFilter,
    keyword,
  });

  const { data: schedules = [] } = useSchedules();

  const { mutate: approve, isPending: isApproving } = useApproveApplication();
  const { mutate: reject, isPending: isRejecting } = useRejectApplication();
  const { mutate: batchApprove, isPending: isBatchApproving } = useBatchApproveApplications();

  // Handlers
  const handleApprove = (app: TeachingApplication) => {
    approve(app.id, {
      onSuccess: () => {
        message.success(t('program:review_approve_success'));
        if (detailApp?.id === app.id) setDetailApp(null);
      },
      onError: (err: unknown) => {
        message.error((err as Error)?.message || t('common:error_occurred'));
      },
    });
  };

  const handleOpenReject = (app: TeachingApplication) => {
    setRejectingApp(app);
    rejectForm.resetFields();
  };

  const handleConfirmReject = async () => {
    try {
      const values = await rejectForm.validateFields();
      if (!rejectingApp) return;

      reject(
        { id: rejectingApp.id, reason: values.reason },
        {
          onSuccess: () => {
            message.success(t('program:review_reject_success'));
            setRejectingApp(null);
            if (detailApp?.id === rejectingApp.id) setDetailApp(null);
          },
          onError: (err: unknown) => {
            message.error((err as Error)?.message || t('common:error_occurred'));
          },
        },
      );
    } catch {
      // Form validation error
    }
  };

  const handleBatchApprove = () => {
    const ids = selectedRowKeys as string[];
    if (ids.length === 0) return;

    batchApprove(ids, {
      onSuccess: () => {
        message.success(t('program:review_approve_success'));
        setSelectedRowKeys([]);
      },
      onError: (err: unknown) => {
        message.error((err as Error)?.message || t('common:error_occurred'));
      },
    });
  };

  const selectedSchedule = useMemo(() => {
    if (!detailApp) return null;
    return schedules.find((s) => s.id === detailApp.scheduleId);
  }, [detailApp, schedules]);

  const conflictInfo = useMemo(() => {
    if (!detailApp) return { hasConflict: false };
    return checkScheduleConflict(detailApp.expertId, detailApp.scheduleId);
  }, [detailApp]);

  // Columns definition
  const columns: ColumnsType<TeachingApplication> = [
    {
      title: t('common:stt'),
      key: 'index',
      width: 60,
      align: 'center',
      render: (_, __, idx) => idx + 1,
    },
    {
      title: t('common:experts'),
      key: 'expert',
      render: (_, record) => (
        <div>
          <div style={{ fontWeight: 600, color: '#1677ff' }}>{record.expertName}</div>
          <div style={{ fontSize: 12, color: '#888' }}>
            {record.expertEmail} {record.expertPhone && `• ${record.expertPhone}`}
          </div>
        </div>
      ),
    },
    {
      title: t('common:programs'),
      key: 'schedule',
      render: (_, record) => (
        <div>
          <div style={{ fontWeight: 500 }}>{record.scheduleTitle}</div>
          <div style={{ fontSize: 12, color: '#666' }}>{record.scheduleSubject}</div>
        </div>
      ),
    },
    {
      title: t('program:time_range'),
      dataIndex: 'scheduleTime',
      key: 'time',
      width: 170,
      render: (val) => <Text style={{ fontSize: 13 }}>{val}</Text>,
    },
    {
      title: t('common:type'),
      key: 'location',
      width: 180,
      render: (_, record) => (
        <div>
          <Tag color={record.scheduleFormat === 'online' ? 'blue' : 'green'}>
            {record.scheduleFormat === 'online' ? 'Online' : 'Offline'}
          </Tag>
          <div style={{ fontSize: 12, color: '#666', marginTop: 2 }}>{record.scheduleLocation}</div>
        </div>
      ),
    },
    {
      title: t('common:roles'),
      dataIndex: 'expertCodeOrRole',
      key: 'expertCodeOrRole',
      render: (val) => <Tag color="geekblue">{val}</Tag>,
    },
    {
      title: t('program:col_applied_at'),
      dataIndex: 'appliedAt',
      key: 'appliedAt',
      width: 120,
      render: (val) => <span style={{ fontSize: 12 }}>{formatDate(val, i18n.language)}</span>,
    },
    {
      title: t('common:status'),
      dataIndex: 'status',
      key: 'status',
      width: 120,
      align: 'center',
      render: (status: string) => {
        if (status === 'approved') return <Tag color="success">{t('program:approved_status')}</Tag>;
        if (status === 'rejected') return <Tag color="error">{t('program:rejected_status')}</Tag>;
        if (status === 'cancelled') return <Tag color="default">{t('common:cancel')}</Tag>;
        return <Tag color="warning">{t('program:applied_status')}</Tag>;
      },
    },
    {
      title: t('common:actions'),
      key: 'action',
      width: 150,
      align: 'center',
      render: (_, record) => (
        <Space size={4}>
          <Button
            type="text"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => setDetailApp(record)}
          ></Button>

          {record.status === 'pending' && (
            <>
              <Popconfirm
                title={t('program:review_approve_confirm', {
                  name: record.expertName,
                  program: record.scheduleTitle,
                })}
                onConfirm={() => handleApprove(record)}
                okText={t('program:btn_review_approve')}
                cancelText={t('common:cancel')}
              >
                <Button
                  type="text"
                  size="small"
                  icon={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
                  loading={isApproving}
                />
              </Popconfirm>

              <Button
                type="text"
                size="small"
                danger
                icon={<CloseCircleOutlined />}
                onClick={() => handleOpenReject(record)}
              />
            </>
          )}
        </Space>
      ),
    },
  ];

  const rowSelection = {
    selectedRowKeys,
    onChange: (keys: React.Key[]) => setSelectedRowKeys(keys),
    getCheckboxProps: (record: TeachingApplication) => ({
      disabled: record.status !== 'pending',
    }),
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Tiêu đề & Action bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
            {t('program:tab_applications')}
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {t('program:hub_subtitle')}
          </Text>
        </div>

        <Space>
          {selectedRowKeys.length > 0 && (
            <Button
              type="primary"
              icon={<CheckCircleOutlined />}
              onClick={handleBatchApprove}
              loading={isBatchApproving}
            >
              {t('program:btn_review_approve')} ({selectedRowKeys.length})
            </Button>
          )}
        </Space>
      </div>

      {/* Filter Card */}
      <Card bordered={false} bodyStyle={{ padding: '16px' }} style={{ borderRadius: 8 }}>
        <Row gutter={[12, 12]} align="middle">
          <Col xs={24} sm={8} md={8}>
            <Input
              placeholder={t('common:search')}
              prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              allowClear
            />
          </Col>
          <Col xs={12} sm={8} md={6}>
            <Select
              style={{ width: '100%' }}
              value={scheduleFilter}
              onChange={setScheduleFilter}
              options={[
                { value: 'all', label: t('common:all') },
                ...schedules.map((s) => ({ value: s.id, label: s.title })),
              ]}
            />
          </Col>
          <Col xs={12} sm={8} md={6}>
            <Select
              style={{ width: '100%' }}
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all', label: t('common:all') },
                { value: 'pending', label: t('common:pending') },
                { value: 'approved', label: t('common:approved') },
                { value: 'rejected', label: t('common:rejected') },
              ]}
            />
          </Col>
        </Row>
      </Card>

      {/* Table Card */}
      <Card bordered={false} bodyStyle={{ padding: 0 }} style={{ borderRadius: 8 }}>
        <Table<TeachingApplication>
          rowKey="id"
          rowSelection={rowSelection}
          columns={columns}
          dataSource={applications}
          loading={isLoading}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showTotal: (total, range) =>
              t('common:pagination_total', { range0: range[0], range1: range[1], total }),
          }}
          locale={{ emptyText: t('common:no_data') }}
        />
      </Card>

      {/* Modal Chi tiết đơn ứng tuyển */}
      <Modal
        title={t('program:tab_applications')}
        open={Boolean(detailApp)}
        onCancel={() => setDetailApp(null)}
        width={680}
        footer={[
          <Button key="close" onClick={() => setDetailApp(null)}>
            {t('common:close')}
          </Button>,
          detailApp?.status === 'pending' && (
            <Button
              key="reject"
              danger
              onClick={() => {
                const app = detailApp;
                setDetailApp(null);
                handleOpenReject(app);
              }}
            >
              {t('program:btn_review_reject')}
            </Button>
          ),
          detailApp?.status === 'pending' && (
            <Button
              key="approve"
              type="primary"
              icon={<CheckCircleOutlined />}
              loading={isApproving}
              onClick={() => detailApp && handleApprove(detailApp)}
            >
              {t('program:btn_review_approve')}
            </Button>
          ),
        ]}
      >
        {detailApp && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {conflictInfo.hasConflict && (
              <Alert
                type="warning"
                showIcon
                icon={<WarningOutlined />}
                message={t('common:warning')}
                description={
                  <span>
                    {detailApp.expertName} - {conflictInfo.conflictingScheduleTitle}
                  </span>
                }
              />
            )}

            <Descriptions title={t('common:experts')} bordered size="small" column={2}>
              <Descriptions.Item label={t('expert:field_fullname')} span={2}>
                <strong>{detailApp.expertName}</strong>
              </Descriptions.Item>
              <Descriptions.Item label={t('common:personal_email')}>
                {detailApp.expertEmail || '—'}
              </Descriptions.Item>
              <Descriptions.Item label={t('common:phone_number')}>
                {detailApp.expertPhone || '—'}
              </Descriptions.Item>
              <Descriptions.Item label={t('common:roles')} span={2}>
                <Tag color="geekblue">{detailApp.expertCodeOrRole}</Tag>
              </Descriptions.Item>
              {detailApp.note && (
                <Descriptions.Item label={t('common:note')} span={2}>
                  {detailApp.note}
                </Descriptions.Item>
              )}
            </Descriptions>

            <Descriptions title={t('common:programs')} bordered size="small" column={2}>
              <Descriptions.Item label={t('program:program_name')} span={2}>
                <strong>{detailApp.scheduleTitle}</strong>
              </Descriptions.Item>
              <Descriptions.Item label={t('program:time_range')}>
                {detailApp.scheduleTime}
              </Descriptions.Item>
              <Descriptions.Item label={t('common:type')} span={2}>
                <Tag color={detailApp.scheduleFormat === 'online' ? 'blue' : 'green'}>
                  {detailApp.scheduleFormat === 'online' ? 'Online' : 'Offline'}
                </Tag>
                {detailApp.scheduleLocation}
              </Descriptions.Item>
              {selectedSchedule && (
                <>
                  <Descriptions.Item label={t('program:max_participants')}>
                    {selectedSchedule.requiredExperts}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('common:status')}>
                    <strong style={{ color: '#52c41a' }}>
                      {Math.max(
                        0,
                        selectedSchedule.requiredExperts - selectedSchedule.assignedExperts.length,
                      )}
                    </strong>
                  </Descriptions.Item>
                </>
              )}
            </Descriptions>

            {detailApp.rejectionReason && (
              <Alert
                type="error"
                message={t('program:review_reject_reason_label')}
                description={detailApp.rejectionReason}
              />
            )}
          </div>
        )}
      </Modal>

      {/* Modal Từ chối đơn ứng tuyển */}
      <Modal
        title={t('program:review_reject_modal_title')}
        open={Boolean(rejectingApp)}
        onCancel={() => setRejectingApp(null)}
        onOk={handleConfirmReject}
        okText={t('common:confirm')}
        okButtonProps={{ danger: true, loading: isRejecting }}
        cancelText={t('common:cancel')}
      >
        <p>
          {rejectingApp?.expertName} - {rejectingApp?.scheduleTitle}
        </p>
        <Form form={rejectForm} layout="vertical">
          <Form.Item
            name="reason"
            label={t('program:review_reject_reason_label')}
            rules={[{ required: true, message: t('validation:required') }]}
          >
            <Input.TextArea rows={4} placeholder={t('program:review_reject_reason_placeholder')} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default TeachingApplicationListPage;
