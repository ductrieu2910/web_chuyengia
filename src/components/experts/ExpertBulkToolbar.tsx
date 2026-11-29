import { CheckCircleOutlined, DeleteOutlined, PauseCircleOutlined } from '@ant-design/icons';
import { Button, Card, Space, Typography } from 'antd';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Can } from '../auth';

const { Text } = Typography;

export interface ExpertBulkToolbarProps {
  selectedRowKeys: React.Key[];
  onClearSelection: () => void;
  onBulkApprove: (selectedIds: string[], onDone?: () => void) => void;
  onBulkSuspend: (selectedIds: string[], onDone?: () => void) => void;
  onBulkDelete: (selectedIds: string[], onDone?: () => void) => void;
  isLoading?: boolean;
}

export const ExpertBulkToolbar: React.FC<ExpertBulkToolbarProps> = ({
  selectedRowKeys,
  onClearSelection,
  onBulkApprove,
  onBulkSuspend,
  onBulkDelete,
  isLoading,
}) => {
  const { t } = useTranslation(['expert', 'common']);
  if (selectedRowKeys.length === 0) return null;

  const count = selectedRowKeys.length;
  const ids = selectedRowKeys.map(String);

  return (
    <Card
      bordered
      style={{
        borderRadius: 8,
        backgroundColor: '#f0f5ff',
        borderColor: '#adc6ff',
        boxShadow: '0 2px 6px rgba(22, 119, 255, 0.08)',
        transition: 'all 0.3s ease',
      }}
      bodyStyle={{
        padding: '10px 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12,
      }}
    >
      <Space size={8} align="center">
        <Text style={{ fontSize: 14 }}>
          {t('expert:bulk_selected', { count })}
        </Text>
        <Button
          type="link"
          size="small"
          onClick={onClearSelection}
          style={{ padding: '0 4px', fontSize: 13 }}
        >
          {t('common:deselect_all')}
        </Button>
      </Space>

      <Space size={8} wrap>
        <Can permission="expert:manage">
          <Button
            type="primary"
            icon={<CheckCircleOutlined />}
            onClick={() => onBulkApprove(ids, onClearSelection)}
            loading={isLoading}
          >
            {t('common:approve')} ({count})
          </Button>

          <Button
            icon={<PauseCircleOutlined />}
            onClick={() => onBulkSuspend(ids, onClearSelection)}
            loading={isLoading}
          >
            {t('expert:action_suspend')} ({count})
          </Button>

          <Button
            danger
            icon={<DeleteOutlined />}
            onClick={() => onBulkDelete(ids, onClearSelection)}
            loading={isLoading}
          >
            {t('common:delete')} ({count})
          </Button>
        </Can>
      </Space>
    </Card>
  );
};

export default ExpertBulkToolbar;
