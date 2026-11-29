import { PlusOutlined, TeamOutlined } from '@ant-design/icons';
import { Alert, Badge, Button, Space, Typography } from 'antd';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  CreateTeamModal,
  ExpertBulkToolbar,
  ExpertFilterBar,
  type ExpertFilterValues,
  ExpertTable,
  MyTeamsDrawer,
} from '../../components/experts';
import { useClientExpertTeams, useExpertActions, useExperts } from '../../hooks';

const { Title, Text } = Typography;

export const ExpertListPage: React.FC = () => {
  const { t } = useTranslation(['expert', 'common']);
  const navigate = useNavigate();

  // Quản lý state bộ lọc, phân trang và sắp xếp server-side
  const [filters, setFilters] = useState<ExpertFilterValues>({});
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [sortField, setSortField] = useState<string | undefined>(undefined);
  const [sortOrder, setSortOrder] = useState<'ascend' | 'descend' | undefined>(undefined);

  // State các dòng đang được chọn trong bảng (Bulk Actions)
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);

  // State các popup/drawer quản lý đội chuyên gia (Client-side)
  const [isCreateTeamOpen, setIsCreateTeamOpen] = useState(false);
  const [isMyTeamsOpen, setIsMyTeamsOpen] = useState(false);
  const { teams } = useClientExpertTeams();

  // Hook gọi API lấy danh sách chuyên gia qua TanStack Query
  const { data, isLoading, isError, error, refetch, isFetching } = useExperts({
    ...filters,
    sortField,
    sortOrder,
    page,
    pageSize,
  });

  // Hook xử lý các thao tác hành động (Approve, Reject, Suspend, Delete, Bulk)
  const {
    handleApprove,
    handleReject,
    handleSuspend,
    handleDelete,
    handleBulkApprove,
    handleBulkSuspend,
    handleBulkDelete,
    actionModals,
    isSubmitting,
  } = useExpertActions({
    onSuccess: () => {
      refetch();
    },
  });

  const handleFilterChange = (newFilters: ExpertFilterValues) => {
    setFilters(newFilters);
    setPage(1);
    setSelectedRowKeys([]);
  };

  const handleResetFilters = () => {
    setFilters({});
    setPage(1);
    setSelectedRowKeys([]);
  };

  const handlePageChange = (newPage: number, newPageSize: number) => {
    setPage(newPage);
    setPageSize(newPageSize);
  };

  const handleSortChange = (field?: string, order?: 'ascend' | 'descend') => {
    setSortField(field);
    setSortOrder(order);
  };

  const handleClearSelection = () => {
    setSelectedRowKeys([]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Tiêu đề trang & Nút Thêm chuyên gia */}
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
            {t('expert:list_title')}
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {t('expert:list_subtitle')}
          </Text>
        </div>

        <Space wrap>
          <Badge count={teams.length} overflowCount={99} offset={[-2, 2]}>
            <Button
              icon={<TeamOutlined />}
              onClick={() => setIsMyTeamsOpen(true)}
              style={{ fontWeight: 600 }}
            >
              {t('expert:my_teams')}
            </Button>
          </Badge>

          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => navigate('/experts/create')}
            style={{ fontWeight: 600 }}
          >
            {t('expert:add_expert')}
          </Button>
        </Space>
      </div>

      {/* Hiển thị lỗi nếu có */}
      {isError && (
        <Alert
          message={t('common:error')}
          description={error instanceof Error ? error.message : t('common:error_occurred')}
          type="error"
          showIcon
          style={{ borderRadius: 8 }}
        />
      )}

      {/* Khối bộ lọc tìm kiếm */}
      <ExpertFilterBar
        filters={filters}
        sortField={sortField}
        sortOrder={sortOrder}
        onFilterChange={handleFilterChange}
        onSortChange={handleSortChange}
        onReset={handleResetFilters}
        isLoading={isFetching}
      />

      {/* Thanh công cụ thao tác hàng loạt khi có dòng được chọn */}
      <ExpertBulkToolbar
        selectedRowKeys={selectedRowKeys}
        onClearSelection={handleClearSelection}
        onBulkApprove={handleBulkApprove}
        onBulkSuspend={handleBulkSuspend}
        onBulkDelete={handleBulkDelete}
        isLoading={isSubmitting}
      />

      {/* Bảng dữ liệu */}
      <ExpertTable
        data={data?.data ?? []}
        total={data?.total ?? 0}
        page={page}
        pageSize={pageSize}
        isLoading={isLoading}
        sortField={sortField}
        sortOrder={sortOrder}
        selectedRowKeys={selectedRowKeys}
        onSelectChange={setSelectedRowKeys}
        onPageChange={handlePageChange}
        onSortChange={handleSortChange}
        onApprove={handleApprove}
        onReject={handleReject}
        onSuspend={handleSuspend}
        onDelete={handleDelete}
        onRequestCreateTeam={() => setIsCreateTeamOpen(true)}
      />

      {/* Các modals phục vụ nhập lý do từ chối, tạm đình chỉ */}
      {actionModals}

      {/* Popup Tạo đội mới (Client-side) */}
      <CreateTeamModal open={isCreateTeamOpen} onClose={() => setIsCreateTeamOpen(false)} />

      {/* Panel / Drawer Đội của tôi (Client-side) */}
      <MyTeamsDrawer
        open={isMyTeamsOpen}
        onClose={() => setIsMyTeamsOpen(false)}
        onRequestCreateTeam={() => setIsCreateTeamOpen(true)}
      />
    </div>
  );
};

export default ExpertListPage;
