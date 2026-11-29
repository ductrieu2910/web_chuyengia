import { Button, Result } from 'antd';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

const NotFoundPage: React.FC = () => {
  const { t } = useTranslation(['common', 'header']);
  const navigate = useNavigate();

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: '60vh',
      }}
    >
      <Result
        status="404"
        title="404"
        subTitle={t('common:page_not_found_desc')}
        extra={
          <Button type="primary" onClick={() => navigate('/dashboard')}>
            {t('common:back_to_home')}
          </Button>
        }
      />
    </div>
  );
};

export default NotFoundPage;
