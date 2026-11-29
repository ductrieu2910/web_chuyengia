import {
  CalendarOutlined,
  ClockCircleOutlined,
} from '@ant-design/icons';
import { Badge, Tabs } from 'antd';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { useTeachingApplications } from '../../hooks';
import { SchedulePage } from './SchedulePage';
import { TeachingApplicationListPage } from '../teaching-applications/TeachingApplicationListPage';

export const ProgramManagementHubPage: React.FC = () => {
  const { t } = useTranslation(['common', 'program']);
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = searchParams.get('tab') || 'programs';
  const { data: apps = [] } = useTeachingApplications();
  const pendingTeachingCount = apps.filter((a) => a.status === 'pending').length;

  const handleTabChange = (key: string) => {
    setSearchParams({ tab: key });
  };

  const tabItems = [
    {
      key: 'programs',
      label: (
        <span>
          <CalendarOutlined /> {t('common:programs')}
        </span>
      ),
      children: <SchedulePage />,
    },
    {
      key: 'applications',
      label: (
        <Badge count={pendingTeachingCount} size="small" offset={[10, 0]}>
          <span>
            <ClockCircleOutlined /> {t('program:tab_applications')}
          </span>
        </Badge>
      ),
      children: <TeachingApplicationListPage />,
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Tabs
        activeKey={currentTab}
        onChange={handleTabChange}
        type="card"
        size="large"
        items={tabItems}
        style={{
          background: '#fff',
          padding: '16px 20px',
          borderRadius: 12,
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
        }}
      />
    </div>
  );
};

export default ProgramManagementHubPage;
