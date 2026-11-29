import { Card, Col, Row, Skeleton } from 'antd';
import React from 'react';

export const DashboardSkeleton: React.FC = () => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Skeleton 5 thẻ KPI */}
      <Row gutter={[16, 16]}>
        {[1, 2, 3, 4, 5].map((key) => (
          <Col xs={24} sm={12} md={12} lg={8} xl={4} key={key} style={{ flex: '1 0 18%' }}>
            <Card bordered={false} style={{ borderRadius: 8 }}>
              <Skeleton active paragraph={{ rows: 2 }} />
            </Card>
          </Col>
        ))}
      </Row>

      {/* Skeleton biểu đồ tăng trưởng */}
      <Card bordered={false} style={{ borderRadius: 8 }}>
        <Skeleton active paragraph={{ rows: 7 }} />
      </Card>

      {/* Skeleton 2 biểu đồ tròn và thanh */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card bordered={false} style={{ borderRadius: 8 }}>
            <Skeleton active paragraph={{ rows: 7 }} />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card bordered={false} style={{ borderRadius: 8 }}>
            <Skeleton active paragraph={{ rows: 7 }} />
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default DashboardSkeleton;
