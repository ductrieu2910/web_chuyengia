import { Column, Line } from '@ant-design/plots';
import { Card, Empty, Radio, Segmented, Space, Typography } from 'antd';
import React, { useMemo, useState } from 'react';
import type { MonthlyGrowthPoint } from '../../types/dashboard';

const { Text } = Typography;

export interface ExpertGrowthChartProps {
  data: MonthlyGrowthPoint[];
}

export const ExpertGrowthChart: React.FC<ExpertGrowthChartProps> = ({ data }) => {
  const [chartType, setChartType] = useState<'line' | 'column'>('column');
  const [metricType, setMetricType] = useState<'total' | 'newExperts'>('total');

  // Chuẩn bị dữ liệu hiển thị
  const chartData = useMemo(() => {
    return data.map((item) => ({
      month: item.month,
      label: item.label,
      value: metricType === 'total' ? item.total : item.newExperts,
      seriesName: metricType === 'total' ? 'Tổng lũy kế' : 'Số mới trong tháng',
    }));
  }, [data, metricType]);

  const columnConfig = {
    data: chartData,
    xField: 'label',
    yField: 'value',
    autoFit: true,
    height: 320,
    style: {
      fill: metricType === 'total' ? '#1677ff' : '#52c41a',
      radiusTopLeft: 6,
      radiusTopRight: 6,
    },
    axis: {
      x: { title: false, labelSpacing: 4 },
      y: { title: 'Số lượng chuyên gia' },
    },
    tooltip: {
      items: [
        (d: { label: string; value: number; seriesName: string }) => ({
          name: d.seriesName,
          value: `${d.value} chuyên gia`,
        }),
      ],
    },
  };

  const lineConfig = {
    data: chartData,
    xField: 'label',
    yField: 'value',
    autoFit: true,
    height: 320,
    point: {
      shapeField: 'circle',
      sizeField: 4,
    },
    style: {
      stroke: metricType === 'total' ? '#1677ff' : '#52c41a',
      lineWidth: 3,
    },
    axis: {
      x: { title: false, labelSpacing: 4 },
      y: { title: 'Số lượng chuyên gia' },
    },
    tooltip: {
      items: [
        (d: { label: string; value: number; seriesName: string }) => ({
          name: d.seriesName,
          value: `${d.value} chuyên gia`,
        }),
      ],
    },
  };

  return (
    <Card
      title={
        <Space direction="vertical" size={2}>
          <span style={{ fontSize: 16, fontWeight: 600 }}>Tăng trưởng chuyên gia theo tháng</span>
          <Text type="secondary" style={{ fontSize: 12, fontWeight: 'normal' }}>
            Theo dõi tốc độ gia nhập và tổng số lượng chuyên gia qua các tháng
          </Text>
        </Space>
      }
      bordered={false}
      style={{
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
        borderRadius: 8,
        height: '100%',
      }}
      extra={
        <Space size={12} wrap>
          <Radio.Group
            size="small"
            value={metricType}
            onChange={(e) => setMetricType(e.target.value)}
            optionType="button"
            buttonStyle="solid"
          >
            <Radio.Button value="total">Lũy kế</Radio.Button>
            <Radio.Button value="newExperts">Mới tạo</Radio.Button>
          </Radio.Group>

          <Segmented
            size="small"
            value={chartType}
            onChange={(val) => setChartType(val as 'line' | 'column')}
            options={[
              { label: 'Cột', value: 'column' },
              { label: 'Đường', value: 'line' },
            ]}
          />
        </Space>
      }
    >
      {chartData.length === 0 ? (
        <Empty description="Chưa có dữ liệu tăng trưởng" style={{ padding: '60px 0' }} />
      ) : chartType === 'column' ? (
        <Column {...columnConfig} />
      ) : (
        <Line {...lineConfig} />
      )}
    </Card>
  );
};

export default ExpertGrowthChart;
