import {
  AuditOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { Badge, Tabs } from 'antd';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { usePendingRequestCount } from '../../hooks';
import { ExpertListPage } from './ExpertListPage';
import { ProfileRequestListPage } from '../profile-requests/ProfileRequestListPage';

export const ExpertManagementHubPage: React.FC = () => {
  const { t } = useTranslation(['expert', 'common']);
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = searchParams.get('tab') || 'experts';
  const { data: pendingProfileCount = 0 } = usePendingRequestCount();

  const handleTabChange = (key: string) => {
    setSearchParams({ tab: key });
  };

  const tabItems = [
    {
      key: 'experts',
      label: (
        <span>
          <TeamOutlined /> {t('expert:list_title')}
        </span>
      ),
      children: <ExpertListPage />,
    },
    {
      key: 'requests',
      label: (
        <Badge count={pendingProfileCount} size="small" offset={[10, 0]}>
          <span>
            <AuditOutlined /> {t('common:approval_requests')}
          </span>
        </Badge>
      ),
      children: <ProfileRequestListPage />,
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

export default ExpertManagementHubPage;
