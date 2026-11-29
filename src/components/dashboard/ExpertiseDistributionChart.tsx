import { Bar } from '@ant-design/plots';
import { Card, Empty, Space, Typography } from 'antd';
import React, { useMemo } from 'react';
import type { SpecializationDistributionItem } from '../../types/dashboard';

const { Text } = Typography;

export interface ExpertiseDistributionChartProps {
  data: SpecializationDistributionItem[];
}

export const ExpertiseDistributionChart: React.FC<ExpertiseDistributionChartProps> = ({ data }) => {
  // Sắp xếp dữ liệu theo số lượng chuyên gia giảm dần
  const sortedData = useMemo(() => {
    return [...data].sort((a, b) => b.count - a.count);
  }, [data]);

  const barConfig = {
    data: sortedData,
    xField: 'specialization',
    yField: 'count',
    autoFit: true,
    height: 320,
    style: {
      fill: '#13c2c2',
      radiusTopLeft: 4,
      radiusTopRight: 4,
    },
    axis: {
      x: { title: false },
      y: { title: 'Số chuyên gia' },
    },
    tooltip: {
      items: [
        (d: { specialization: string; count: number; percentage: number }) => ({
          name: d.specialization,
          value: `${d.count} chuyên gia (${d.percentage}%)`,
        }),
      ],
    },
  };

  return (
    <Card
      title={
        <Space direction="vertical" size={2}>
          <span style={{ fontSize: 16, fontWeight: 600 }}>Phân bổ theo lĩnh vực chuyên môn</span>
          <Text type="secondary" style={{ fontSize: 12, fontWeight: 'normal' }}>
            Số lượng và tỷ trọng chuyên gia trong 8 ngành nghề trọng điểm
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
      {sortedData.length === 0 ? (
        <Empty description="Chưa có dữ liệu chuyên môn" style={{ padding: '60px 0' }} />
      ) : (
        <Bar {...barConfig} />
      )}
    </Card>
  );
};

export default ExpertiseDistributionChart;
