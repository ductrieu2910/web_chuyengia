import {
  ApartmentOutlined,
  ArrowLeftOutlined,
  EyeOutlined,
  InfoCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Col,
  Descriptions,
  Divider,
  Empty,
  Result,
  Row,
  Skeleton,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ExpertStatusTag } from '../../components/experts';
import { useCode, useExpertsByCode } from '../../hooks';
import type { Expert } from '../../types/expert';

const { Title, Text } = Typography;

export const CodeDetailPage: React.FC = () => {
  const { t, i18n } = useTranslation(['common', 'expert']);
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();

  // Nạp thông tin chi tiết mã ngành nghề
  const {
    data: codeDetail,
    isLoading: isCodeLoading,
    isError: isCodeError,
    error: codeError,
    refetch: refetchCode,
  } = useCode(code);

  // Nạp danh sách chuyên gia đang áp dụng mã ngành nghề này
  const {
    data: experts = [],
    isLoading: isExpertsLoading,
    refetch: refetchExperts,
  } = useExpertsByCode(code);

  const isLoading = isCodeLoading || isExpertsLoading;

  // 1. Trạng thái Loading
  if (isLoading && !codeDetail) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Card bordered={false} style={{ borderRadius: 8 }}>
          <Skeleton active avatar paragraph={{ rows: 2 }} />
        </Card>
        <Card bordered={false} style={{ borderRadius: 8 }}>
          <Skeleton active paragraph={{ rows: 8 }} />
        </Card>
      </div>
    );
  }

  // 2. Trạng thái 404 - Không tìm thấy mã
  if (!isCodeLoading && (!codeDetail || (isCodeError && codeError?.message?.includes('404')))) {
    return (
      <Card bordered={false} style={{ borderRadius: 8, padding: '40px 0' }}>
        <Result
          status="404"
          title="404"
          subTitle={`Không tìm thấy mã phân ngành nghề "${code}" trong danh mục chuẩn 506 mã.`}
          extra={
            <Button type="primary" onClick={() => navigate('/codes')}>
              Quay lại danh mục mã code
            </Button>
          }
        />
      </Card>
    );
  }

  // 3. Trạng thái lỗi hệ thống khác
  if (isCodeError) {
    return (
      <Card bordered={false} style={{ borderRadius: 8 }}>
        <Alert
          message="Không thể nạp thông tin mã ngành"
          description={
            codeError instanceof Error
              ? codeError.message
              : 'Đã xảy ra sự cố trong quá trình truy vấn chi tiết mã ngành.'
          }
          type="error"
          showIcon
          action={
            <Space>
              <Button type="primary" danger onClick={() => refetchCode()}>
                Thử lại
              </Button>
              <Button onClick={() => navigate('/codes')}>Quay lại danh mục</Button>
            </Space>
          }
        />
      </Card>
    );
  }

  // Cột bảng danh sách chuyên gia thuộc mã ngành
  const expertColumns: ColumnsType<Expert> = [
    {
      title: t('common:experts'),
      dataIndex: 'expertName',
      key: 'expertName',
      render: (name: string, record: Expert) => (
        <Space>
          <Avatar icon={<UserOutlined />} style={{ backgroundColor: '#1677ff' }} />
          <div>
            <Link
              to={`/experts/${record.id}`}
              style={{ fontWeight: 600, color: '#1677ff', display: 'block' }}
            >
              {name}
            </Link>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {record.email}
            </Text>
          </div>
        </Space>
      ),
    },
    {
      title: t('common:work_type', { defaultValue: 'Loại hình' }),
      dataIndex: 'type',
      key: 'type',
      width: 140,
      render: (type: string) => <Tag color="blue">{type}</Tag>,
    },
    {
      title: t('common:expertise'),
      dataIndex: 'specialization',
      key: 'specialization',
      width: 180,
      render: (specs: string[]) => (
        <Space size={[4, 4]} wrap>
          {specs.map((s) => (
            <Tag key={s} color="cyan">
              {s}
            </Tag>
          ))}
        </Space>
      ),
    },
    {
      title: t('expert:col_experience', { defaultValue: 'Kinh nghiệm' }),
      dataIndex: 'experience',
      key: 'experience',
      width: 130,
      render: (exp: number) => <Text strong>{exp} {i18n.language === 'en' ? 'yrs' : 'năm'}</Text>,
    },
    {
      title: t('common:roles'),
      dataIndex: 'role',
      key: 'role',
      width: 200,
      render: (role: string) => <Text>{role}</Text>,
    },
    {
      title: 'Manday',
      dataIndex: 'manday',
      key: 'manday',
      width: 120,
      render: (manday: number) => <Tag color="gold">{manday} md</Tag>,
    },
    {
      title: t('common:status'),
      dataIndex: 'status',
      key: 'status',
      width: 140,
      render: (status: Expert['status']) => <ExpertStatusTag status={status} />,
    },
    {
      title: t('common:actions'),
      key: 'action',
      width: 110,
      align: 'center',
      render: (_: unknown, record: Expert) => (
        <Button
          type="link"
          size="small"
          icon={<EyeOutlined />}
          onClick={() => navigate(`/experts/${record.id}`)}
        >
          {t('common:view_detail')}
        </Button>
      ),
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 1. Header Trang & Thẻ tóm tắt */}
      <Card
        bordered={false}
        style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <Space size={12} align="center">
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/codes')}>
              {t('common:back')}
            </Button>
            <div>
              <Space size={8} align="center" wrap>
                <Tag color="purple" style={{ fontSize: 16, padding: '4px 10px' }}>
                  {codeDetail?.classCode}
                </Tag>
                <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
                  {codeDetail?.vietnameseName || codeDetail?.className}
                </Title>
                <Tag color="blue">Cấp 1: {codeDetail?.divisionCode}</Tag>
              </Space>
              {codeDetail?.className && codeDetail?.vietnameseName && (
                <div style={{ marginTop: 2 }}>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    Tên tiếng Anh chuẩn: {codeDetail.className}
                  </Text>
                </div>
              )}
            </div>
          </Space>

          <Space>
            <Tag color="default" style={{ padding: '4px 8px', fontSize: 12 }}>
              Chỉ đọc (Read-only)
            </Tag>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => {
                refetchCode();
                refetchExperts();
              }}
            >
              Làm mới
            </Button>
          </Space>
        </div>
      </Card>

      {/* 2. Cấu trúc phân cấp chuẩn 4 tầng (VSIC / ISIC Hierarchy) */}
      <Card
        bordered={false}
        title={
          <Space>
            <ApartmentOutlined style={{ color: '#1677ff' }} />
            <span>Cơ cấu phân cấp mã ngành nghề chuẩn (VSIC / ISIC Hierarchy)</span>
          </Space>
        }
        style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
      >
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} lg={6}>
            <div
              style={{
                padding: '16px',
                backgroundColor: '#f0f5ff',
                borderRadius: 8,
                border: '1px solid #adc6ff',
                height: '100%',
              }}
            >
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                Cấp 1 - Ngành chính (Division)
              </Text>
              <div style={{ marginTop: 6 }}>
                <Tag color="blue" style={{ fontSize: 14 }}>
                  {codeDetail?.divisionCode}
                </Tag>
                <Text strong style={{ fontSize: 13, display: 'block', marginTop: 4 }}>
                  {codeDetail?.divisionName}
                </Text>
              </div>
            </div>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <div
              style={{
                padding: '16px',
                backgroundColor: '#e6fffb',
                borderRadius: 8,
                border: '1px solid #87e8de',
                height: '100%',
              }}
            >
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                Cấp 2 - Phân ngành (Subdivision)
              </Text>
              <div style={{ marginTop: 6 }}>
                <Tag color="cyan" style={{ fontSize: 14 }}>
                  {codeDetail?.subdivisionCode}
                </Tag>
                <Text strong style={{ fontSize: 13, display: 'block', marginTop: 4 }}>
                  {codeDetail?.subdivisionName}
                </Text>
              </div>
            </div>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <div
              style={{
                padding: '16px',
                backgroundColor: '#f9f0ff',
                borderRadius: 8,
                border: '1px solid #d3adf7',
                height: '100%',
              }}
            >
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                Cấp 3 - Nhóm ngành (Group)
              </Text>
              <div style={{ marginTop: 6 }}>
                <Tag color="geekblue" style={{ fontSize: 14 }}>
                  {codeDetail?.groupCode}
                </Tag>
                <Text strong style={{ fontSize: 13, display: 'block', marginTop: 4 }}>
                  {codeDetail?.groupName}
                </Text>
              </div>
            </div>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <div
              style={{
                padding: '16px',
                backgroundColor: '#fff0f6',
                borderRadius: 8,
                border: '1px solid #ffadd2',
                height: '100%',
              }}
            >
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                Cấp 4 - Lớp ngành cụ thể (Class)
              </Text>
              <div style={{ marginTop: 6 }}>
                <Tag color="purple" style={{ fontSize: 14 }}>
                  {codeDetail?.classCode}
                </Tag>
                <Text strong style={{ fontSize: 13, display: 'block', marginTop: 4 }}>
                  {codeDetail?.vietnameseName || codeDetail?.className}
                </Text>
              </div>
            </div>
          </Col>
        </Row>

        <Divider style={{ margin: '16px 0' }} />

        <Descriptions bordered size="small" column={{ xs: 1, md: 2 }}>
          <Descriptions.Item label="Mã phân ngành (Class Code)">
            <Text copyable strong>
              {codeDetail?.classCode}
            </Text>
          </Descriptions.Item>
          <Descriptions.Item label="Mã ngành cấp 1 (Division Code)">
            <Tag color="blue">{codeDetail?.divisionCode}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="Tên tiếng Việt">
            {codeDetail?.vietnameseName || '-'}
          </Descriptions.Item>
          <Descriptions.Item label="Tên tiếng Anh (International Name)">
            {codeDetail?.className || '-'}
          </Descriptions.Item>
        </Descriptions>
      </Card>

      {/* 3. Thống kê & Danh sách chuyên gia đang gán mã ngành này */}
      <Card
        bordered={false}
        title={
          <Space>
            <TeamOutlined style={{ color: '#52c41a' }} />
            <span>Chuyên gia đang áp dụng mã ngành nghề này</span>
          </Space>
        }
        extra={
          <Tag
            color={experts.length > 0 ? 'success' : 'default'}
            style={{ fontSize: 13, padding: '2px 8px' }}
          >
            Tổng cộng: {experts.length} chuyên gia
          </Tag>
        }
        style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
      >
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={8}>
            <Card size="small" style={{ backgroundColor: '#fafafa' }}>
              <Statistic
                title="Tổng chuyên gia đang sử dụng"
                value={experts.length}
                suffix="người"
                valueStyle={{ color: '#1677ff', fontWeight: 700 }}
              />
            </Card>
          </Col>

          <Col xs={24} sm={8}>
            <Card size="small" style={{ backgroundColor: '#fafafa' }}>
              <Statistic
                title="Đang hoạt động (Active)"
                value={experts.filter((e) => e.status === 'active').length}
                suffix="người"
                valueStyle={{ color: '#52c41a', fontWeight: 700 }}
              />
            </Card>
          </Col>

          <Col xs={24} sm={8}>
            <Card size="small" style={{ backgroundColor: '#fafafa' }}>
              <Statistic
                title="Chờ duyệt (Pending)"
                value={experts.filter((e) => e.status === 'pending').length}
                suffix="người"
                valueStyle={{ color: '#faad14', fontWeight: 700 }}
              />
            </Card>
          </Col>
        </Row>

        <Table<Expert>
          rowKey="id"
          columns={expertColumns}
          dataSource={experts}
          loading={isExpertsLoading}
          pagination={false}
          locale={{
            emptyText: (
              <Empty
                description="Hiện tại chưa có chuyên gia nào được gán mã ngành nghề này trong hệ thống"
                style={{ padding: '30px 0' }}
              >
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => navigate('/experts/create')}
                >
                  Thêm chuyên gia
                </Button>
              </Empty>
            ),
          }}
        />
      </Card>

      {/* Lưu ý chính sách chỉ đọc */}
      <Alert
        message="Thông tin chính sách dữ liệu"
        description="Mã phân loại chuẩn ngành nghề quốc tế (VSIC / ISIC) là dữ liệu tham chiếu nền tảng, được cố định nhằm đảm bảo tính thống nhất trong toàn bộ hệ thống đánh giá chuyên gia."
        type="info"
        showIcon
        icon={<InfoCircleOutlined />}
        style={{ borderRadius: 8 }}
      />
    </div>
  );
};

export default CodeDetailPage;
