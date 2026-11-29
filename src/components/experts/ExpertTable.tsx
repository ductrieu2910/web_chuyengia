import { PlusOutlined, UserOutlined } from '@ant-design/icons';
import type { TableProps } from 'antd';
import { Button, Empty, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { getLocalMasterDataStore } from '../../services/masterData.service';
import type { Expert } from '../../types/expert';
import { formatDate } from '../../utils/format';
import AddToTeamModal from './AddToTeamModal';
import ExpertActionMenu from './ExpertActionMenu';
import ExpertStatusTag from './ExpertStatusTag';

const { Text } = Typography;

export interface ExpertTableProps {
  data: Expert[];
  total: number;
  page: number;
  pageSize: number;
  isLoading: boolean;
  sortField?: string;
  sortOrder?: 'ascend' | 'descend';
  selectedRowKeys?: React.Key[];
  onSelectChange?: (keys: React.Key[]) => void;
  onPageChange: (page: number, pageSize: number) => void;
  onSortChange: (field?: string, order?: 'ascend' | 'descend') => void;
  onApprove?: (expert: Expert) => void;
  onReject?: (expert: Expert) => void;
  onSuspend?: (expert: Expert) => void;
  onDelete?: (expert: Expert) => void;
  onRequestCreateTeam?: () => void;
}

export const ExpertTable: React.FC<ExpertTableProps> = ({
  data,
  total,
  page,
  pageSize,
  isLoading,
  sortField,
  sortOrder,
  selectedRowKeys,
  onSelectChange,
  onPageChange,
  onSortChange,
  onApprove,
  onReject,
  onSuspend,
  onDelete,
  onRequestCreateTeam,
}) => {
  const { t, i18n } = useTranslation(['expert', 'common']);
  const navigate = useNavigate();
  const [teamModalExpert, setTeamModalExpert] = useState<Expert | null>(null);

  const handleTableChange: TableProps<Expert>['onChange'] = (pagination, _filters, sorter) => {
    if (pagination.current && (pagination.current !== page || pagination.pageSize !== pageSize)) {
      onPageChange(pagination.current, pagination.pageSize || 10);
    }

    if (!Array.isArray(sorter)) {
      if (sorter.field && sorter.order) {
        onSortChange(sorter.field as string, sorter.order);
      } else {
        onSortChange(undefined, undefined);
      }
    }
  };

  const adminColumns: ColumnsType<Expert> = [
    {
      title: t('common:stt'),
      key: 'stt',
      width: 70,
      align: 'center',
      render: (_val, _rec, index) => (page - 1) * pageSize + index + 1,
    },
    {
      title: t('expert:col_fullname'),
      dataIndex: 'expertName',
      key: 'expertName',
      sorter: true,
      sortOrder: sortField === 'expertName' ? sortOrder : undefined,
      render: (name: string, record: Expert) => (
        <Space direction="vertical" size={2}>
          <Link
            to={`/experts/${record.id}`}
            style={{
              fontWeight: 600,
              color: '#1677ff',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <UserOutlined style={{ fontSize: 13, color: '#8c8c8c' }} />
            <span>{name}</span>
          </Link>
          <Text type="secondary" style={{ fontSize: 11 }}>
            ID: {record.id}
          </Text>
        </Space>
      ),
    },
    {
      title: t('expert:col_email'),
      dataIndex: 'email',
      key: 'email',
      render: (email: string) => <Text style={{ fontSize: 13 }}>{email || '—'}</Text>,
    },
    {
      title: t('expert:col_phone'),
      dataIndex: 'phone',
      key: 'phone',
      render: (phone: string) => <Text style={{ fontSize: 13 }}>{phone || '—'}</Text>,
    },
    {
      title: t('expert:col_contract_info'),
      key: 'contractInfo',
      width: 190,
      render: (_: unknown, record: Expert) => {
        const allMd = getLocalMasterDataStore();
        const contractType = allMd.find(
          (m) =>
            m.type === 'contract_type' &&
            (m.id === record.contractTypeId || m.name === record.contract),
        );

        const hasDuration = contractType?.durationValue && contractType?.durationUnit;
        const startDate = record.contractStartDate || record.createdAt;
        let endDate = record.contractEndDate;

        if (!endDate && hasDuration && startDate) {
          const start = dayjs(startDate);
          if (start.isValid()) {
            endDate = start
              .add(contractType!.durationValue!, contractType!.durationUnit!)
              .format('YYYY-MM-DD');
          }
        }

        const isExpired = endDate ? dayjs().isAfter(dayjs(endDate), 'day') : false;
        const durUnit =
          contractType?.durationUnit === 'day'
            ? t('expert:unit_day')
            : contractType?.durationUnit === 'month'
              ? t('expert:unit_month')
              : t('expert:unit_year');
        const durText = hasDuration
          ? `${contractType!.durationValue} ${durUnit}`
          : t('expert:contract_no_limit');

        return (
          <Space direction="vertical" size={2}>
            <Text strong style={{ fontSize: 13 }}>
              {record.contract || '—'}
            </Text>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {/* Thời hạn: {durText} */}
              <Tag color="cyan" style={{ fontSize: 11, margin: 0 }}>
                {t('expert:contract_duration', { duration: durText })}
              </Tag>
              {endDate ? (
                <Tag color={isExpired ? 'error' : 'blue'} style={{ fontSize: 11, margin: 0 }}>
                  {isExpired
                    ? t('expert:contract_expired', { date: formatDate(endDate, i18n.language) })
                    : t('expert:contract_due', { date: formatDate(endDate, i18n.language) })}
                </Tag>
              ) : (
                <Tag color="default" style={{ fontSize: 11, margin: 0 }}>
                  {t('expert:contract_no_limit')}
                </Tag>
              )}
            </div>
          </Space>
        );
      },
    },
    {
      title: t('expert:col_status'),
      dataIndex: 'status',
      key: 'status',
      width: 140,
      render: (status: Expert['status']) => <ExpertStatusTag status={status} />,
    },
    {
      title: t('expert:col_actions'),
      key: 'action',
      width: 190,
      align: 'center',
      render: (_: unknown, record: Expert) => (
        <Space size={8}>
          <Button
            size="small"
            type="default"
            icon={<PlusOutlined />}
            onClick={() => setTeamModalExpert(record)}
            style={{ fontWeight: 500 }}
          >
            {/* {t('expert:btn_add')} */}
          </Button>
          <ExpertActionMenu
            expert={record}
            onApprove={onApprove}
            onReject={onReject}
            onSuspend={onSuspend}
            onDelete={onDelete}
          />
        </Space>
      ),
    },
  ];

  const columns = adminColumns;

  const rowSelection: TableProps<Expert>['rowSelection'] = onSelectChange
    ? {
        selectedRowKeys,
        onChange: onSelectChange,
      }
    : undefined;

  return (
    <>
      <Table<Expert>
        rowKey="id"
        columns={columns}
        dataSource={data}
        loading={isLoading}
        rowSelection={rowSelection}
        onChange={handleTableChange}
        pagination={{
          current: page,
          pageSize: pageSize,
          total: total,
          pageSizeOptions: ['10', '20', '50', '100'],
          showSizeChanger: true,
          showQuickJumper: true,
          showTotal: (totalCount, range) =>
            t('common:pagination_experts', {
              range0: range[0],
              range1: range[1],
              total: totalCount,
            }),
        }}
        locale={{
          emptyText: (
            <Empty description={t('expert:empty_experts')} style={{ padding: '40px 0' }}>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => navigate('/experts/create')}
              >
                {t('expert:empty_add_expert')}
              </Button>
            </Empty>
          ),
        }}
        style={{
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
          borderRadius: 8,
          backgroundColor: '#fff',
        }}
      />

      <AddToTeamModal
        expert={teamModalExpert}
        open={!!teamModalExpert}
        onClose={() => setTeamModalExpert(null)}
        onRequestCreateTeam={onRequestCreateTeam}
      />
    </>
  );
};

export default ExpertTable;
