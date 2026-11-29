import { Pie } from '@ant-design/plots';
import { Card, Empty, Space, Typography } from 'antd';
import React, { useMemo } from 'react';
import type { StatusDistributionItem } from '../../types/dashboard';

const { Text } = Typography;

export interface ExpertStatusChartProps {
  data: StatusDistributionItem[];
  totalExperts?: number;
}

const STATUS_COLOR_MAP: Record<string, string> = {
  active: '#52c41a', // Xanh lá
  pending: '#faad14', // Cam vàng
  suspended: '#722ed1', // Tím
  rejected: '#ff4d4f', // Đỏ
  draft: '#8c8c8c', // Xám
};

export const ExpertStatusChart: React.FC<ExpertStatusChartProps> = ({ data, totalExperts = 0 }) => {
  const chartData = useMemo(() => {
    return data.filter((item) => item.count > 0);
  }, [data]);

  const colorPalette = useMemo(() => {
    return chartData.map((item) => STATUS_COLOR_MAP[item.status] || '#1677ff');
  }, [chartData]);

  const pieConfig = {
    data: chartData,
    angleField: 'count',
    colorField: 'label',
    innerRadius: 0.6,
    autoFit: true,
    height: 320,
    scale: {
      color: {
        range: colorPalette,
      },
    },
    legend: {
      color: {
        position: 'bottom',
        layout: { justifyContent: 'center' },
      },
    },
    tooltip: {
      items: [
        (d: { label: string; count: number; percentage: number }) => ({
          name: d.label,
          value: `${d.count} chuyên gia (${d.percentage}%)`,
        }),
      ],
    },
    annotations: [
      {
        type: 'text',
        style: {
          text: `Tổng cộng\n${totalExperts}`,
          x: '50%',
          y: '50%',
          textAlign: 'center',
          fontSize: 16,
          fontWeight: 'bold',
          fill: '#262626',
        },
      },
    ],
  };

  return (
    <Card
      title={
        <Space direction="vertical" size={2}>
          <span style={{ fontSize: 16, fontWeight: 600 }}>Phân bổ trạng thái chuyên gia</span>
          <Text type="secondary" style={{ fontSize: 12, fontWeight: 'normal' }}>
            Tỷ lệ giữa các trạng thái phê duyệt và hoạt động
          </Text>
        </Space>
      }
      bordered={false}
      style={{
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
        borderRadius: 8,
        height: '100%',
      }}
    >
      {chartData.length === 0 ? (
        <Empty description="Chưa có dữ liệu trạng thái" style={{ padding: '60px 0' }} />
      ) : (
        <Pie {...pieConfig} />
      )}
    </Card>
  );
};

export default ExpertStatusChart;
