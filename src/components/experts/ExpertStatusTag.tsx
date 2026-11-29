import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  PauseCircleOutlined,
} from '@ant-design/icons';
import { Tag } from 'antd';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ExpertStatus } from '../../types/expert';

export interface ExpertStatusTagProps {
  status: ExpertStatus;
}

export const ExpertStatusTag: React.FC<ExpertStatusTagProps> = ({ status }) => {
  const { t } = useTranslation('common');

  switch (status) {
    case 'active':
      return (
        <Tag color="success" icon={<CheckCircleOutlined />}>
          {t('active')}
        </Tag>
      );
    case 'pending':
      return (
        <Tag color="warning" icon={<ClockCircleOutlined />}>
          {t('pending')}
        </Tag>
      );
    case 'suspended':
      return (
        <Tag color="purple" icon={<PauseCircleOutlined />}>
          {t('suspended')}
        </Tag>
      );
    case 'rejected':
      return (
        <Tag color="error" icon={<CloseCircleOutlined />}>
          {t('rejected')}
        </Tag>
      );
    case 'draft':
      return <Tag color="default">{t('draft')}</Tag>;
    default:
      return <Tag>{status}</Tag>;
  }
};

export default ExpertStatusTag;
