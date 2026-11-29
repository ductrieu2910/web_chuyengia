import { Badge, Card, Progress, Space, Statistic, Typography } from 'antd';
import React from 'react';

const { Text } = Typography;

export interface StatCardProps {
  title: string;
  value: number | string;
  icon: React.ReactNode;
  iconColor?: string;
  iconBg?: string;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  badgeText?: string;
  badgeStatus?: 'success' | 'processing' | 'default' | 'error' | 'warning';
  progressPercent?: number;
  progressColor?: string;
  helperText?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  icon,
  iconColor = '#1677ff',
  iconBg = 'rgba(22, 119, 255, 0.1)',
  prefix,
  suffix,
  badgeText,
  badgeStatus = 'processing',
  progressPercent,
  progressColor,
  helperText,
}) => {
  return (
    <Card
      bordered={false}
      style={{
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
        borderRadius: 8,
        height: '100%',
      }}
      bodyStyle={{ padding: '20px 24px' }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 12,
        }}
      >
        <Text type="secondary" style={{ fontSize: 14, fontWeight: 500 }}>
          {title}
        </Text>
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 8,
            backgroundColor: iconBg,
            color: iconColor,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 20,
            flexShrink: 0,
          }}
        >
          {icon}
        </div>
      </div>

      <Statistic
        value={value}
        prefix={prefix}
        suffix={suffix}
        valueStyle={{ fontSize: 28, fontWeight: 700, lineHeight: 1.2 }}
      />

      {/* Phần bổ trợ: Progress hoặc Badge / Helper text */}
      <div style={{ marginTop: 12, minHeight: 22 }}>
        {typeof progressPercent === 'number' ? (
          <div>
            <Progress
              percent={progressPercent}
              size="small"
              strokeColor={progressColor || iconColor}
              showInfo={false}
            />
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginTop: 4,
                fontSize: 12,
              }}
            >
              <Text type="secondary">{helperText || 'Tỷ lệ'}</Text>
              <Text strong>{progressPercent}%</Text>
            </div>
          </div>
        ) : badgeText ? (
          <Space size={6}>
            <Badge status={badgeStatus} />
            <Text type="secondary" style={{ fontSize: 13 }}>
              {badgeText}
            </Text>
          </Space>
        ) : helperText ? (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {helperText}
          </Text>
        ) : null}
      </div>
    </Card>
  );
};

export default StatCard;
