import { CheckOutlined, GlobalOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { Button, Dropdown } from 'antd';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { setAppLanguage } from '../../i18n';

export interface LanguageSwitcherProps {
  style?: React.CSSProperties;
  className?: string;
  size?: 'small' | 'middle' | 'large';
  bordered?: boolean;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  style,
  className,
  size = 'middle',
  bordered = false,
}) => {
  const { i18n } = useTranslation();
  const { user, refreshUser } = useAuth();

  const currentLang = (i18n.language || 'vi').startsWith('en') ? 'en' : 'vi';

  const handleLanguageChange = (lang: 'vi' | 'en') => {
    if (lang === currentLang) return;
    setAppLanguage(lang, user?.id);
    if (user) {
      refreshUser();
    }
  };

  const menuItems: MenuProps['items'] = [
    {
      key: 'vi',
      label: (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            minWidth: 120,
            padding: '2px 0',
          }}
        >
          <span>Tiếng Việt</span>
          {currentLang === 'vi' && (
            <CheckOutlined style={{ color: '#1677ff', marginLeft: 12, fontSize: 13 }} />
          )}
        </div>
      ),
      onClick: () => handleLanguageChange('vi'),
    },
    {
      key: 'en',
      label: (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            minWidth: 120,
            padding: '2px 0',
          }}
        >
          <span>English</span>
          {currentLang === 'en' && (
            <CheckOutlined style={{ color: '#1677ff', marginLeft: 12, fontSize: 13 }} />
          )}
        </div>
      ),
      onClick: () => handleLanguageChange('en'),
    },
  ];

  return (
    <Dropdown
      menu={{ items: menuItems, selectedKeys: [currentLang] }}
      placement="bottomRight"
      trigger={['click']}
    >
      <Button
        type={bordered ? 'default' : 'text'}
        size={size}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          fontWeight: 600,
          fontSize: 13,
          cursor: 'pointer',
          ...style,
        }}
        className={className}
      >
        <GlobalOutlined style={{ fontSize: 16 }} />
        <span>{currentLang.toUpperCase()}</span>
      </Button>
    </Dropdown>
  );
};

export default LanguageSwitcher;
