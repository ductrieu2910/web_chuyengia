import {
  ApartmentOutlined,
  ArrowRightOutlined,
  EyeOutlined,
  SearchOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Col,
  Descriptions,
  Divider,
  Drawer,
  Empty,
  Input,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { ExpertStatusTag } from '../../components/experts';
import { useCodes, useExperts } from '../../hooks';
import { getExpertApprovedCodes } from '../../services/expert.service';
import type { ExpertCode } from '../../types/code';
import type { Expert } from '../../types/expert';

const { Title, Text } = Typography;

export const CodeListPage: React.FC = () => {
  const { t, i18n } = useTranslation(['common']);
  const navigate = useNavigate();

  // Nạp toàn bộ 506 mã ngành từ mock service
  const { data: allCodes = [], isLoading, isError, error, refetch } = useCodes();

  // Nạp danh sách chuyên gia để đếm và thống kê số lượng theo mã ngành
  const { data: expertsData } = useExperts({ pageSize: 100 });
  const allExperts: Expert[] = useMemo(() => expertsData?.data || [], [expertsData]);

  // Map đếm số chuyên gia theo classCode: classCode -> count
  const expertCountByCode = useMemo(() => {
    const map = new Map<string, number>();
    allExperts.forEach((exp) => {
      const expertCodes = getExpertApprovedCodes(exp, allCodes);
      expertCodes.forEach((info) => {
        map.set(info.classCode, (map.get(info.classCode) || 0) + 1);
      });
    });
    return map;
  }, [allExperts, allCodes]);

  // State các bộ lọc
  const [keywordInput, setKeywordInput] = useState<string>('');
  const [selectedDivision, setSelectedDivision] = useState<string | undefined>(undefined);
  const [selectedSubdivision, setSelectedSubdivision] = useState<string | undefined>(undefined);
  const [selectedGroup, setSelectedGroup] = useState<string | undefined>(undefined);

  // State các bộ lọc ĐÃ ÁP DỤNG (sau khi bấm Search)
  const [appliedFilters, setAppliedFilters] = useState<{
    keyword: string;
    division?: string;
    subdivision?: string;
    group?: string;
  }>({
    keyword: '',
    division: undefined,
    subdivision: undefined,
    group: undefined,
  });

  // State Drawer xem chi tiết
  const [drawerCode, setDrawerCode] = useState<ExpertCode | null>(null);

  // Phân trang phía client
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);

  // 1. Danh sách Division (Cấp 1) duy nhất
  const divisionOptions = useMemo(() => {
    const map = new Map<string, string>();
    allCodes.forEach((c) => {
      if (!map.has(c.divisionCode)) {
        map.set(c.divisionCode, c.divisionName);
      }
    });
    return Array.from(map.entries()).map(([code, name]) => ({
      value: code,
      label: `${code} - ${name}`,
    }));
  }, [allCodes]);

  // 2. Danh sách Subdivision (Cấp 2) phụ thuộc vào Division đã chọn
  const subdivisionOptions = useMemo(() => {
    const map = new Map<string, string>();
    allCodes.forEach((c) => {
      if (!selectedDivision || c.divisionCode === selectedDivision) {
        if (!map.has(c.subdivisionCode)) {
          map.set(c.subdivisionCode, c.subdivisionName);
        }
      }
    });
    return Array.from(map.entries()).map(([code, name]) => ({
      value: code,
      label: `${code} - ${name}`,
    }));
  }, [allCodes, selectedDivision]);

  // 3. Danh sách Group (Cấp 3) phụ thuộc vào Subdivision (hoặc Division) đã chọn
  const groupOptions = useMemo(() => {
    const map = new Map<string, string>();
    allCodes.forEach((c) => {
      const matchDiv = !selectedDivision || c.divisionCode === selectedDivision;
      const matchSub = !selectedSubdivision || c.subdivisionCode === selectedSubdivision;
      if (matchDiv && matchSub) {
        if (!map.has(c.groupCode)) {
          map.set(c.groupCode, c.groupName);
        }
      }
    });
    return Array.from(map.entries()).map(([code, name]) => ({
      value: code,
      label: `${code} - ${name}`,
    }));
  }, [allCodes, selectedDivision, selectedSubdivision]);

  // Khi đổi Division -> Reset Subdivision & Group
  const handleDivisionChange = (val?: string) => {
    setSelectedDivision(val);
    setSelectedSubdivision(undefined);
    setSelectedGroup(undefined);
  };

  // Khi đổi Subdivision -> Reset Group
  const handleSubdivisionChange = (val?: string) => {
    setSelectedSubdivision(val);
    setSelectedGroup(undefined);
  };

  // Áp dụng bộ lọc khi bấm nút Search
  const handleSearch = () => {
    setAppliedFilters({
      keyword: keywordInput.trim(),
      division: selectedDivision,
      subdivision: selectedSubdivision,
      group: selectedGroup,
    });
    setCurrentPage(1);
  };

  // Đặt lại toàn bộ bộ lọc
  const handleReset = () => {
    setKeywordInput('');
    setSelectedDivision(undefined);
    setSelectedSubdivision(undefined);
    setSelectedGroup(undefined);
    setAppliedFilters({
      keyword: '',
      division: undefined,
      subdivision: undefined,
      group: undefined,
    });
    setCurrentPage(1);
  };

  // Lọc dữ liệu client-side theo appliedFilters
  const filteredCodes = useMemo(() => {
    return allCodes.filter((item) => {
      // Lọc theo Division
      if (appliedFilters.division && item.divisionCode !== appliedFilters.division) {
        return false;
      }
      // Lọc theo Subdivision
      if (appliedFilters.subdivision && item.subdivisionCode !== appliedFilters.subdivision) {
        return false;
      }
      // Lọc theo Group
      if (appliedFilters.group && item.groupCode !== appliedFilters.group) {
        return false;
      }
      // Lọc theo từ khóa tìm kiếm (Code / Class Name / Vietnamese Name)
      if (appliedFilters.keyword) {
        const q = appliedFilters.keyword.toLowerCase();
        const inCode =
          item.classCode.toLowerCase().includes(q) ||
          item.groupCode.toLowerCase().includes(q) ||
          item.subdivisionCode.toLowerCase().includes(q) ||
          item.divisionCode.toLowerCase().includes(q);
        const inEn = item.className?.toLowerCase().includes(q);
        const inVi = item.vietnameseName?.toLowerCase().includes(q);
        if (!inCode && !inEn && !inVi) {
          return false;
        }
      }
      return true;
    });
  }, [allCodes, appliedFilters]);

  // Danh sách chuyên gia đang gán mã cho Drawer
  const expertsInDrawer = useMemo(() => {
    if (!drawerCode) return [];
    return allExperts.filter((exp) => {
      const expertCodes = getExpertApprovedCodes(exp, allCodes);
      return expertCodes.some((c) => c.classCode === drawerCode.classCode);
    });
  }, [drawerCode, allExperts, allCodes]);

  // Cấu hình các cột của Bảng
  const columns: ColumnsType<ExpertCode> = [
    {
      title: i18n.language === 'en' ? 'Division' : 'Division (Ngành)',
      dataIndex: 'divisionCode',
      key: 'divisionCode',
      width: 190,
      render: (code: string, record: ExpertCode) => (
        <Tooltip title={record.divisionName}>
          <Space size={6}>
            <Tag color="blue">{code}</Tag>
            <Text ellipsis style={{ maxWidth: 130, fontSize: 13 }}>
              {record.divisionName}
            </Text>
          </Space>
        </Tooltip>
      ),
    },
    {
      title: i18n.language === 'en' ? 'Subdivision' : 'Subdivision (Phân ngành)',
      dataIndex: 'subdivisionCode',
      key: 'subdivisionCode',
      width: 200,
      render: (code: string, record: ExpertCode) => (
        <Tooltip title={record.subdivisionName}>
          <Space size={6}>
            <Tag color="cyan">{code}</Tag>
            <Text ellipsis style={{ maxWidth: 140, fontSize: 13 }}>
              {record.subdivisionName}
            </Text>
          </Space>
        </Tooltip>
      ),
    },
    {
      title: i18n.language === 'en' ? 'Group' : 'Group (Nhóm)',
      dataIndex: 'groupCode',
      key: 'groupCode',
      width: 200,
      render: (code: string, record: ExpertCode) => (
        <Tooltip title={record.groupName}>
          <Space size={6}>
            <Tag color="geekblue">{code}</Tag>
            <Text ellipsis style={{ maxWidth: 140, fontSize: 13 }}>
              {record.groupName}
            </Text>
          </Space>
        </Tooltip>
      ),
    },
    {
      title: 'Class Code',
      dataIndex: 'classCode',
      key: 'classCode',
      width: 120,
      render: (code: string) => (
        <Tag color="purple" style={{ fontWeight: 600, fontSize: 13 }}>
          {code}
        </Tag>
      ),
    },
    {
      title: i18n.language === 'en' ? 'Class Name (English)' : 'Class Name (Tiếng Anh)',
      dataIndex: 'className',
      key: 'className',
      width: 250,
      render: (name: string) => <Text style={{ fontSize: 13 }}>{name || '-'}</Text>,
    },
    {
      title: i18n.language === 'en' ? 'Vietnamese Name' : 'Vietnamese Name (Tiếng Việt)',
      dataIndex: 'vietnameseName',
      key: 'vietnameseName',
      width: 260,
      render: (viName?: string) => (
        <Text strong style={{ fontSize: 13, color: viName ? '#262626' : '#8c8c8c' }}>
          {viName || '-'}
        </Text>
      ),
    },
    {
      title: t('common:experts'),
      key: 'expertsCount',
      width: 110,
      align: 'center',
      render: (_: unknown, record: ExpertCode) => {
        const count = expertCountByCode.get(record.classCode) || 0;
        return count > 0 ? (
          <Badge count={count} style={{ backgroundColor: '#52c41a' }} overflowCount={99} />
        ) : (
          <Text type="secondary" style={{ fontSize: 12 }}>
            0
          </Text>
        );
      },
    },
    {
      title: t('common:actions'),
      key: 'actions',
      width: 90,
      align: 'center',
      render: (_: unknown, record: ExpertCode) => (
        <Tooltip title={t('common:view_detail')}>
          <Button
            type="text"
            shape="circle"
            icon={<EyeOutlined style={{ color: '#1677ff', fontSize: 16 }} />}
            onClick={(e) => {
              e.stopPropagation();
              setDrawerCode(record);
            }}
          />
        </Tooltip>
      ),
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 1. Header Trang */}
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
            {t('common:codes')}
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {i18n.language === 'en'
              ? 'Standard 506 classification codes directory VSIC / ISIC (Read-only)'
              : 'Hệ thống tra cứu, phân cấp chuẩn 506 mã ngành nghề VSIC / ISIC (Chỉ đọc)'}
          </Text>
        </div>
      </div>

      {/* Thông báo lỗi nếu nạp service thất bại */}
      {isError && (
        <Alert
          message="Không thể nạp danh mục mã ngành"
          description={
            error instanceof Error
              ? error.message
              : 'Đã xảy ra sự cố trong quá trình truy vấn danh mục mã.'
          }
          type="error"
          showIcon
          action={
            <Button type="primary" danger onClick={() => refetch()}>
              Thử lại
            </Button>
          }
        />
      )}

      {/* 2. Khối Bộ lọc Tìm kiếm & Phân cấp phụ thuộc nhau */}
      <Card
        bordered={false}
        style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
        bodyStyle={{ padding: '16px 20px' }}
      >
        <Row gutter={[12, 12]} align="middle">
          {/* Ô tìm kiếm theo tên hoặc mã code */}
          <Col xs={24} sm={12} lg={6}>
            <Input
              placeholder="Tìm theo Mã, Tên tiếng Anh hoặc Tiếng Việt..."
              prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              onPressEnter={handleSearch}
              allowClear
            />
          </Col>

          {/* Lọc Division (Cấp 1) */}
          <Col xs={24} sm={12} lg={5}>
            <Select
              style={{ width: '100%' }}
              placeholder="Lọc theo Ngành (Division)"
              options={divisionOptions}
              value={selectedDivision}
              onChange={handleDivisionChange}
              allowClear
              showSearch
              filterOption={(input, option) =>
                (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
              }
            />
          </Col>

          {/* Lọc Subdivision (Cấp 2 - Phụ thuộc Division) */}
          <Col xs={24} sm={12} lg={5}>
            <Select
              style={{ width: '100%' }}
              placeholder="Lọc theo Phân ngành (Subdivision)"
              options={subdivisionOptions}
              value={selectedSubdivision}
              onChange={handleSubdivisionChange}
              allowClear
              showSearch
              disabled={subdivisionOptions.length === 0}
              filterOption={(input, option) =>
                (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
              }
            />
          </Col>

          {/* Lọc Group (Cấp 3 - Phụ thuộc Subdivision) */}
          <Col xs={24} sm={12} lg={4}>
            <Select
              style={{ width: '100%' }}
              placeholder="Lọc theo Nhóm (Group)"
              options={groupOptions}
              value={selectedGroup}
              onChange={(val) => setSelectedGroup(val)}
              allowClear
              showSearch
              disabled={groupOptions.length === 0}
              filterOption={(input, option) =>
                (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
              }
            />
          </Col>

          {/* Nút Tìm kiếm & Đặt lại */}
          <Col xs={24} lg={4} style={{ textAlign: 'right' }}>
            <Space>
              <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>
                {t('common:search')}
              </Button>
              <Button onClick={handleReset}>
                {t('common:reset', { defaultValue: 'Đặt lại' })}
              </Button>
            </Space>
          </Col>
        </Row>
      </Card>

      {/* 3. Bảng danh mục 506 mã ngành nghề (Chỉ đọc, click dòng mở Drawer) */}
      <Table<ExpertCode>
        rowKey={(record) => `${record.divisionCode}-${record.classCode}`}
        columns={columns}
        dataSource={filteredCodes}
        loading={isLoading}
        scroll={{ x: 1350 }}
        onRow={(record) => ({
          onClick: () => setDrawerCode(record),
          style: { cursor: 'pointer' },
        })}
        pagination={{
          current: currentPage,
          pageSize: pageSize,
          total: filteredCodes.length,
          showSizeChanger: true,
          pageSizeOptions: ['10', '20', '50', '100'],
          onChange: (p, ps) => {
            setCurrentPage(p);
            setPageSize(ps);
          },
          showTotal: (total, range) =>
            t('common:pagination_total', { range0: range[0], range1: range[1], total }),
        }}
        locale={{
          emptyText: (
            <Empty description={t('common:no_data')} style={{ padding: '30px 0' }}>
              <Button type="primary" onClick={handleReset}>
                {t('common:reset', { defaultValue: 'Đặt lại bộ lọc' })}
              </Button>
            </Empty>
          ),
        }}
        style={{
          borderRadius: 8,
          backgroundColor: '#fff',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
        }}
      />

      {/* 4. Drawer xem chi tiết đầy đủ phân cấp & Danh sách chuyên gia đang dùng */}
      <Drawer
        title={
          <Space>
            <ApartmentOutlined style={{ color: '#1677ff' }} />
            <span>Chi tiết mã ngành nghề: {drawerCode?.classCode}</span>
          </Space>
        }
        width={560}
        open={Boolean(drawerCode)}
        onClose={() => setDrawerCode(null)}
        extra={
          drawerCode && (
            <Button
              type="primary"
              icon={<ArrowRightOutlined />}
              onClick={() => {
                const code = drawerCode.classCode;
                setDrawerCode(null);
                navigate(`/codes/${code}`);
              }}
            >
              Trang chi tiết đầy đủ
            </Button>
          )
        }
      >
        {drawerCode && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Header tóm tắt */}
            <div
              style={{
                padding: '16px 20px',
                backgroundColor: '#f0f5ff',
                borderRadius: 8,
                border: '1px solid #adc6ff',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Tag color="purple" style={{ fontSize: 16, padding: '4px 10px' }}>
                  {drawerCode.classCode}
                </Tag>
                <Title level={5} style={{ margin: 0, color: '#1d39c4' }}>
                  {drawerCode.vietnameseName || drawerCode.className}
                </Title>
              </div>
              {drawerCode.className && drawerCode.vietnameseName && (
                <Text type="secondary" style={{ fontSize: 13, marginTop: 4, display: 'block' }}>
                  En: {drawerCode.className}
                </Text>
              )}
            </div>

            {/* Phân cấp 4 tầng đầy đủ */}
            <div>
              <Text strong style={{ fontSize: 14 }}>
                Cơ cấu phân cấp mã ngành chuẩn (Hierarchy)
              </Text>
              <Divider style={{ margin: '8px 0 16px' }} />

              <Descriptions bordered size="small" column={1}>
                <Descriptions.Item label="Cấp 1 - Ngành chính (Division)">
                  <Space>
                    <Tag color="blue">{drawerCode.divisionCode}</Tag>
                    <Text strong>{drawerCode.divisionName}</Text>
                  </Space>
                </Descriptions.Item>

                <Descriptions.Item label="Cấp 2 - Phân ngành (Subdivision)">
                  <Space>
                    <Tag color="cyan">{drawerCode.subdivisionCode}</Tag>
                    <Text strong>{drawerCode.subdivisionName}</Text>
                  </Space>
                </Descriptions.Item>

                <Descriptions.Item label="Cấp 3 - Nhóm ngành (Group)">
                  <Space>
                    <Tag color="geekblue">{drawerCode.groupCode}</Tag>
                    <Text strong>{drawerCode.groupName}</Text>
                  </Space>
                </Descriptions.Item>

                <Descriptions.Item label="Cấp 4 - Lớp ngành cụ thể (Class)">
                  <Space>
                    <Tag color="purple">{drawerCode.classCode}</Tag>
                    <Text strong>{drawerCode.vietnameseName || drawerCode.className}</Text>
                  </Space>
                </Descriptions.Item>
              </Descriptions>
            </div>

            {/* Số chuyên gia đang dùng Code đó */}
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 12,
                }}
              >
                <Space>
                  <TeamOutlined style={{ color: '#52c41a', fontSize: 16 }} />
                  <Text strong style={{ fontSize: 14 }}>
                    Chuyên gia đang áp dụng mã ngành này ({expertsInDrawer.length})
                  </Text>
                </Space>
                <Tag color={expertsInDrawer.length > 0 ? 'success' : 'default'}>
                  {expertsInDrawer.length} chuyên gia
                </Tag>
              </div>

              {expertsInDrawer.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {expertsInDrawer.map((exp) => (
                    <Card
                      key={exp.id}
                      size="small"
                      style={{
                        borderRadius: 6,
                        backgroundColor: '#fafafa',
                        border: '1px solid #f0f0f0',
                      }}
                      bodyStyle={{ padding: 12 }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <Space>
                          <Avatar icon={<UserOutlined />} style={{ backgroundColor: '#1677ff' }} />
                          <div>
                            <Link
                              to={`/experts/${exp.id}`}
                              style={{ fontWeight: 600, color: '#1677ff' }}
                            >
                              {exp.expertName}
                            </Link>
                            <div>
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                {exp.role} • {exp.experience} năm KN
                              </Text>
                            </div>
                          </div>
                        </Space>
                        <ExpertStatusTag status={exp.status} />
                      </div>
                    </Card>
                  ))}
                </div>
              ) : (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Hiện chưa có chuyên gia nào được gán mã ngành này"
                  style={{ margin: '16px 0' }}
                >
                  <Button
                    type="primary"
                    size="small"
                    onClick={() => {
                      setDrawerCode(null);
                      navigate('/experts/create');
                    }}
                  >
                    Thêm chuyên gia
                  </Button>
                </Empty>
              )}
            </div>

            {/* Ghi chú chỉ đọc */}
            <Alert
              message="Chế độ chỉ đọc (Read-only)"
              description="Danh mục mã phân cấp ngành nghề chuẩn quốc tế VSIC/ISIC được quản lý cố định theo hệ thống và không hỗ trợ chỉnh sửa trực tiếp."
              type="info"
              showIcon
              style={{ borderRadius: 6 }}
            />
          </div>
        )}
      </Drawer>
    </div>
  );
};

export default CodeListPage;
