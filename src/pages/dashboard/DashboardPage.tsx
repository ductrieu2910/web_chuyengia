import {
  AuditOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  ReloadOutlined,
  TeamOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import { Alert, Button, Card, Col, Empty, Row, Space, Typography } from 'antd';
import React from 'react';
import StatCard from '../../components/common/StatCard';
import DashboardSkeleton from '../../components/dashboard/DashboardSkeleton';
import ExpertGrowthChart from '../../components/dashboard/ExpertGrowthChart';
import ExpertStatusChart from '../../components/dashboard/ExpertStatusChart';
import ExpertiseDistributionChart from '../../components/dashboard/ExpertiseDistributionChart';
import SuperAdminDashboard from '../../components/dashboard/SuperAdminDashboard';
import AdminTileDashboard from '../../components/dashboard/AdminTileDashboard';
import { useAuth } from '../../contexts/AuthContext';
import { useDashboard } from '../../hooks';

const { Title, Text } = Typography;

const AdminDashboardContent: React.FC = () => {
  const { data, isLoading, isError, error, refetch, isFetching } = useDashboard();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Tiêu đề trang & Nút tải lại */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
            Dashboard - Tổng quan hệ thống
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Theo dõi chỉ số hiệu suất, tăng trưởng và cơ cấu phân bổ mạng lưới chuyên gia
          </Text>
        </div>

        <Space>
          <Button
            icon={<ReloadOutlined spin={isFetching} />}
            onClick={() => refetch()}
            loading={isFetching}
          >
            Làm mới dữ liệu
          </Button>
        </Space>
      </div>

      {/* Thông báo lỗi & nút Thử lại (Retry) */}
      {isError && (
        <Alert
          message="Lỗi khi tải dữ liệu thống kê Dashboard"
          description={
            error instanceof Error
              ? error.message
              : 'Hệ thống gặp sự cố trong quá trình nạp dữ liệu. Vui lòng thử lại.'
          }
          type="error"
          showIcon
          style={{ borderRadius: 8 }}
          action={
            <Button size="middle" type="primary" danger onClick={() => refetch()}>
              Thử lại
            </Button>
          }
        />
      )}

      {/* Hiển thị Skeleton khi đang nạp dữ liệu lần đầu */}
      {isLoading && <DashboardSkeleton />}

      {/* Nội dung Dashboard khi có dữ liệu */}
      {!isLoading && data && (
        <>
          {/* Hàng 1: 5 Thẻ KPI Thống kê tổng quan chuẩn đặc tả 2.1 */}
          <Row gutter={[16, 16]}>
            {/* 1. Số chuyên gia */}
            <Col xs={24} sm={12} md={12} lg={8} xl={4} style={{ flex: '1 1 200px' }}>
              <StatCard
                title="Số chuyên gia"
                value={data.kpis.totalExperts}
                icon={<TeamOutlined />}
                iconColor="#1677ff"
                iconBg="rgba(22, 119, 255, 0.1)"
                badgeText="Toàn hệ thống"
                badgeStatus="processing"
                helperText={`${data.kpis.activeExperts} đang hoạt động`}
              />
            </Col>

            {/* 2. Số Admin */}
            <Col xs={24} sm={12} md={12} lg={8} xl={4} style={{ flex: '1 1 200px' }}>
              <StatCard
                title="Số Admin"
                value={data.kpis.totalAdmins}
                icon={<UserSwitchOutlined />}
                iconColor="#722ed1"
                iconBg="rgba(114, 46, 209, 0.1)"
                badgeText="Quản trị viên"
                badgeStatus="success"
                helperText="Phân quyền module"
              />
            </Col>

            {/* 3. Yêu cầu phê duyệt đang chờ (hồ sơ + code) */}
            <Col xs={24} sm={12} md={12} lg={8} xl={4} style={{ flex: '1 1 200px' }}>
              <StatCard
                title="Yêu cầu chờ duyệt"
                value={data.kpis.pendingReviewRequests}
                icon={<AuditOutlined />}
                iconColor="#faad14"
                iconBg="rgba(250, 173, 20, 0.1)"
                badgeText="Hồ sơ & Bảng code"
                badgeStatus={data.kpis.pendingReviewRequests > 0 ? 'warning' : 'default'}
                helperText="Cần phê duyệt"
              />
            </Col>

            {/* 4. Số đơn ứng tuyển đang chờ */}
            <Col xs={24} sm={12} md={12} lg={8} xl={4} style={{ flex: '1 1 200px' }}>
              <StatCard
                title="Đơn ứng tuyển chờ"
                value={data.kpis.pendingApplications}
                icon={<ClockCircleOutlined />}
                iconColor="#fa8c16"
                iconBg="rgba(250, 140, 22, 0.1)"
                badgeText="Lịch làm việc"
                badgeStatus={data.kpis.pendingApplications > 0 ? 'warning' : 'default'}
                helperText="Đang chờ xét tuyển"
              />
            </Col>

            {/* 5. Lịch làm việc sắp tới */}
            <Col xs={24} sm={12} md={12} lg={8} xl={4} style={{ flex: '1 1 200px' }}>
              <StatCard
                title="Lịch sắp tới"
                value={data.kpis.upcomingSchedulesCount}
                icon={<CalendarOutlined />}
                iconColor="#52c41a"
                iconBg="rgba(82, 196, 26, 0.1)"
                badgeText="Kế hoạch công tác"
                badgeStatus="success"
                helperText="Đợt đánh giá & giảng dạy"
              />
            </Col>
          </Row>

          {/* Hàng 2: Biểu đồ tăng trưởng theo tháng */}
          <ExpertGrowthChart data={data.monthlyGrowth} />

          {/* Hàng 3: Biểu đồ tròn trạng thái & Biểu đồ thanh lĩnh vực */}
          <Row gutter={[16, 16]}>
            <Col xs={24} lg={12}>
              <ExpertStatusChart
                data={data.statusDistribution}
                totalExperts={data.kpis.totalExperts}
              />
            </Col>
            <Col xs={24} lg={12}>
              <ExpertiseDistributionChart data={data.specializationDistribution} />
            </Col>
          </Row>
        </>
      )}

      {/* Hiển thị Empty nếu không có dữ liệu và không có lỗi */}
      {!isLoading && !data && !isError && (
        <Card bordered={false} style={{ borderRadius: 8, padding: '40px 0' }}>
          <Empty description="Chưa có dữ liệu thống kê tổng quan">
            <Button type="primary" onClick={() => refetch()}>
              Tải lại dữ liệu
            </Button>
          </Empty>
        </Card>
      )}
    </div>
  );
};

export const DashboardPage: React.FC = () => {
  const { role } = useAuth();
  if (role === 'superadmin') {
    return <SuperAdminDashboard />;
  }
  if (role === 'admin') {
    return <AdminTileDashboard />;
  }
  return <AdminDashboardContent />;
};

export default DashboardPage;
