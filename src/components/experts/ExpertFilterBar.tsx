import {
  ClearOutlined,
  CloseCircleOutlined,
  FilterOutlined,
  SearchOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import {
  Badge,
  Button,
  Card,
  Col,
  Drawer,
  Form,
  Grid,
  Input,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCodes } from '../../hooks/useCodes';
import { useActiveMasterDataOptions } from '../../hooks/useMasterData';
import type { ExpertStatus } from '../../types/expert';

const { Text } = Typography;

export interface ExpertFilterValues {
  keyword?: string;
  type?: string;
  contract?: string | string[];
  specialization?: string | string[];
  standards?: string | string[];
  role?: string | string[];
  trainingCourses?: string | string[];
  certifications?: string | string[];
  skills?: string | string[];
  codes?: string | string[];
  status?: ExpertStatus | 'all';
}

export interface ExpertFilterBarProps {
  filters: ExpertFilterValues;
  sortField?: string;
  sortOrder?: 'ascend' | 'descend';
  onFilterChange: (filters: ExpertFilterValues) => void;
  onSortChange?: (field?: string, order?: 'ascend' | 'descend') => void;
  onReset: () => void;
  isLoading?: boolean;
}

export const ExpertFilterBar: React.FC<ExpertFilterBarProps> = ({
  filters,
  sortField,
  sortOrder,
  onFilterChange,
  onSortChange,
  onReset,
  isLoading = false,
}) => {
  const { t } = useTranslation(['expert', 'common', 'masterData']);
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.md;

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: t('expert:filter_all_status') },
      { value: 'active', label: t('expert:status_active') },
      { value: 'pending', label: t('expert:status_pending') },
      { value: 'suspended', label: t('expert:status_suspended') },
      { value: 'rejected', label: t('expert:status_rejected') },
    ],
    [t],
  );

  const sortOptions = useMemo(
    () => [
      { value: 'createdAt:descend', label: t('expert:sort_newest') },
      { value: 'createdAt:ascend', label: t('expert:sort_oldest') },
      { value: 'expertName:ascend', label: t('expert:sort_name_asc') },
      { value: 'expertName:descend', label: t('expert:sort_name_desc') },
      { value: 'experience:descend', label: t('expert:sort_exp_desc') },
      { value: 'experience:ascend', label: t('expert:sort_exp_asc') },
      { value: 'manday:descend', label: t('expert:sort_manday_desc') },
      { value: 'manday:ascend', label: t('expert:sort_manday_asc') },
    ],
    [t],
  );

  // Nạp danh mục Master Data phục vụ bộ lọc
  const { data: contractTypes = [] } = useActiveMasterDataOptions('contract_type');
  const { data: roles = [] } = useActiveMasterDataOptions('professional_role');
  const { data: specializations = [] } = useActiveMasterDataOptions('specialization');
  const { data: standards = [] } = useActiveMasterDataOptions('standard');
  const { data: trainingCourses = [] } = useActiveMasterDataOptions('training_course');
  const { data: certifications = [] } = useActiveMasterDataOptions('certification');
  const { data: skills = [] } = useActiveMasterDataOptions('skill');

  // Nạp danh mục Codes
  const { data: allCodes = [] } = useCodes();

  // Local state ô tìm kiếm từ khóa với Debounce
  const [keywordInput, setKeywordInput] = useState<string>(filters.keyword ?? '');

  // State Drawer bộ lọc chi tiết
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);

  // Form tạm bên trong Drawer (chỉ khi bấm "Áp dụng" mới cập nhật ra ngoài)
  const [filterForm] = Form.useForm();

  // Đồng bộ keywordInput khi filters.keyword từ bên ngoài thay đổi (ví dụ khi reset)
  useEffect(() => {
    setKeywordInput(filters.keyword ?? '');
  }, [filters.keyword]);

  // Debounce tìm kiếm khi người dùng nhập từ khóa
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = keywordInput.trim();
      if ((filters.keyword ?? '') !== trimmed) {
        onFilterChange({
          ...filters,
          keyword: trimmed || undefined,
        });
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [keywordInput]);

  // Đếm số lượng bộ lọc nâng cao đang bật (không tính keyword)
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.contract && (Array.isArray(filters.contract) ? filters.contract.length > 0 : filters.contract !== 'all')) count++;
    if (filters.role && (Array.isArray(filters.role) ? filters.role.length > 0 : filters.role !== 'all')) count++;
    if (filters.specialization && (Array.isArray(filters.specialization) ? filters.specialization.length > 0 : filters.specialization !== 'all')) count++;
    if (filters.standards && (Array.isArray(filters.standards) ? filters.standards.length > 0 : filters.standards !== 'all')) count++;
    if (filters.trainingCourses && (Array.isArray(filters.trainingCourses) ? filters.trainingCourses.length > 0 : filters.trainingCourses !== 'all')) count++;
    if (filters.certifications && (Array.isArray(filters.certifications) ? filters.certifications.length > 0 : filters.certifications !== 'all')) count++;
    if (filters.skills && (Array.isArray(filters.skills) ? filters.skills.length > 0 : filters.skills !== 'all')) count++;
    if (filters.codes && (Array.isArray(filters.codes) ? filters.codes.length > 0 : filters.codes !== 'all')) count++;
    if (filters.status && filters.status !== 'all') count++;
    return count;
  }, [filters]);

  // Khi mở Drawer, nạp các giá trị filter hiện tại vào form
  const handleOpenDrawer = () => {
    const normalizeToArray = (val: string | string[] | undefined) => {
      if (!val) return [];
      return Array.isArray(val) ? val : [val];
    };

    filterForm.setFieldsValue({
      contract: normalizeToArray(filters.contract),
      role: normalizeToArray(filters.role),
      specialization: normalizeToArray(filters.specialization),
      standards: normalizeToArray(filters.standards),
      trainingCourses: normalizeToArray(filters.trainingCourses),
      certifications: normalizeToArray(filters.certifications),
      skills: normalizeToArray(filters.skills),
      codes: normalizeToArray(filters.codes),
      status: filters.status || 'all',
    });
    setIsDrawerOpen(true);
  };

  // Bấm nút "Áp dụng" trong Drawer
  const handleApplyDrawerFilters = () => {
    const values = filterForm.getFieldsValue();
    const cleanArray = (arr?: string[]) => (arr && arr.length > 0 ? arr : undefined);

    onFilterChange({
      ...filters,
      contract: cleanArray(values.contract),
      role: cleanArray(values.role),
      specialization: cleanArray(values.specialization),
      standards: cleanArray(values.standards),
      trainingCourses: cleanArray(values.trainingCourses),
      certifications: cleanArray(values.certifications),
      skills: cleanArray(values.skills),
      codes: cleanArray(values.codes),
      status: values.status === 'all' ? undefined : values.status,
    });

    setIsDrawerOpen(false);
  };

  // Bấm nút "Xóa bộ lọc" trong Drawer
  const handleResetDrawerFilters = () => {
    filterForm.resetFields();
    onFilterChange({
      keyword: filters.keyword,
    });
    setIsDrawerOpen(false);
  };

  // Xóa toàn bộ bộ lọc & từ khóa
  const handleResetAll = () => {
    setKeywordInput('');
    filterForm.resetFields();
    onReset();
  };

  // Xóa từng bộ lọc đơn lẻ qua Chip (thẻ)
  const handleRemoveChip = (key: keyof ExpertFilterValues, itemVal?: string) => {
    if (key === 'keyword') {
      setKeywordInput('');
      onFilterChange({ ...filters, keyword: undefined });
      return;
    }

    if (key === 'status') {
      onFilterChange({ ...filters, status: undefined });
      return;
    }

    const currentVal = filters[key];
    if (Array.isArray(currentVal) && itemVal) {
      const remaining = currentVal.filter((v) => v !== itemVal);
      onFilterChange({
        ...filters,
        [key]: remaining.length > 0 ? remaining : undefined,
      });
    } else {
      onFilterChange({
        ...filters,
        [key]: undefined,
      });
    }
  };

  const handleSortSelect = (val: string) => {
    if (!onSortChange) return;
    const [field, order] = val.split(':');
    onSortChange(field, order as 'ascend' | 'descend');
  };

  const currentSortValue =
    sortField && sortOrder ? `${sortField}:${sortOrder}` : 'createdAt:descend';

  return (
    <Card
      bordered={false}
      style={{
        boxShadow: '0 1px 4px rgba(0, 0, 0, 0.05)',
        borderRadius: 8,
      }}
      bodyStyle={{ padding: '14px 16px' }}
    >
      {/* Hàng 1: Thanh tìm kiếm chính + Nút Bộ lọc + Sắp xếp */}
      <Row gutter={[12, 12]} align="middle">
        {/* 1. Thanh tìm kiếm nhanh */}
        <Col xs={24} sm={14} md={13} lg={15}>
          <Input
            size="large"
            placeholder={t('expert:search_placeholder')}
            prefix={<SearchOutlined style={{ color: '#8c8c8c' }} />}
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onPressEnter={() => {
              onFilterChange({
                ...filters,
                keyword: keywordInput.trim() || undefined,
              });
            }}
            allowClear
            style={{ borderRadius: 6 }}
          />
        </Col>

        {/* 2. Nút Bộ lọc nâng cao (kèm Badge đếm) */}
        <Col xs={12} sm={5} md={5} lg={4}>
          <Badge count={activeFilterCount} offset={[-4, 4]} color="#1677ff">
            <Button
              size="large"
              icon={<FilterOutlined style={{ color: activeFilterCount > 0 ? '#1677ff' : undefined }} />}
              onClick={handleOpenDrawer}
              style={{
                width: '100%',
                borderRadius: 6,
                borderColor: activeFilterCount > 0 ? '#91caff' : undefined,
                color: activeFilterCount > 0 ? '#1677ff' : undefined,
                fontWeight: activeFilterCount > 0 ? 600 : 400,
              }}
            >
              {t('expert:filter_button')} {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}
            </Button>
          </Badge>
        </Col>

        {/* 3. Sắp xếp danh sách */}
        <Col xs={12} sm={5} md={6} lg={5}>
          <Select
            size="large"
            placeholder={t('expert:sort_label')}
            suffixIcon={<SwapOutlined rotate={90} />}
            value={currentSortValue}
            onChange={handleSortSelect}
            options={sortOptions}
            style={{ width: '100%' }}
          />
        </Col>
      </Row>

      {/* Hàng 2: Thẻ Chip hiển thị các bộ lọc đang áp dụng */}
      {(activeFilterCount > 0 || (filters.keyword && filters.keyword.trim())) && (
        <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <Text type="secondary" style={{ fontSize: 12, marginRight: 4 }}>
            {t('expert:filtering_by')}
          </Text>

          {/* Chip Keyword */}
          {filters.keyword && (
            <Tag
              closable
              onClose={() => handleRemoveChip('keyword')}
              color="blue"
              style={{ borderRadius: 12, padding: '2px 8px' }}
            >
              {t('expert:keyword_chip')}: <strong>"{filters.keyword}"</strong>
            </Tag>
          )}

          {/* Chip Trạng thái */}
          {filters.status && filters.status !== 'all' && (
            <Tag
              closable
              onClose={() => handleRemoveChip('status')}
              color="orange"
              style={{ borderRadius: 12, padding: '2px 8px' }}
            >
              {t('expert:col_status')}: <strong>{statusOptions.find((s) => s.value === filters.status)?.label || filters.status}</strong>
            </Tag>
          )}

          {/* Chip Hợp đồng */}
          {filters.contract && (Array.isArray(filters.contract) ? filters.contract : [filters.contract]).map((c) => (
            <Tag
              key={`contract-${c}`}
              closable
              onClose={() => handleRemoveChip('contract', c)}
              color="cyan"
              style={{ borderRadius: 12, padding: '2px 8px' }}
            >
              {t('common:contracts')}: <strong>{c}</strong>
            </Tag>
          ))}

          {/* Chip Vai trò */}
          {filters.role && (Array.isArray(filters.role) ? filters.role : [filters.role]).map((r) => (
            <Tag
              key={`role-${r}`}
              closable
              onClose={() => handleRemoveChip('role', r)}
              color="purple"
              style={{ borderRadius: 12, padding: '2px 8px' }}
            >
              {t('common:roles')}: <strong>{r}</strong>
            </Tag>
          ))}

          {/* Chip Chuyên môn */}
          {filters.specialization && (Array.isArray(filters.specialization) ? filters.specialization : [filters.specialization]).map((s) => (
            <Tag
              key={`spec-${s}`}
              closable
              onClose={() => handleRemoveChip('specialization', s)}
              color="geekblue"
              style={{ borderRadius: 12, padding: '2px 8px' }}
            >
              {t('common:expertise')}: <strong>{s}</strong>
            </Tag>
          ))}

          {/* Chip Tiêu chuẩn */}
          {filters.standards && (Array.isArray(filters.standards) ? filters.standards : [filters.standards]).map((std) => (
            <Tag
              key={`std-${std}`}
              closable
              onClose={() => handleRemoveChip('standards', std)}
              color="gold"
              style={{ borderRadius: 12, padding: '2px 8px' }}
            >
              {t('common:standards')}: <strong>{std}</strong>
            </Tag>
          ))}

          {/* Chip Khóa đào tạo */}
          {filters.trainingCourses && (Array.isArray(filters.trainingCourses) ? filters.trainingCourses : [filters.trainingCourses]).map((tItem) => (
            <Tag
              key={`train-${tItem}`}
              closable
              onClose={() => handleRemoveChip('trainingCourses', tItem)}
              color="green"
              style={{ borderRadius: 12, padding: '2px 8px' }}
            >
              {t('common:training')}: <strong>{tItem}</strong>
            </Tag>
          ))}

          {/* Chip Chứng chỉ */}
          {filters.certifications && (Array.isArray(filters.certifications) ? filters.certifications : [filters.certifications]).map((cert) => (
            <Tag
              key={`cert-${cert}`}
              closable
              onClose={() => handleRemoveChip('certifications', cert)}
              color="volcano"
              style={{ borderRadius: 12, padding: '2px 8px' }}
            >
              {t('common:certificates')}: <strong>{cert}</strong>
            </Tag>
          ))}

          {/* Chip Kỹ năng */}
          {filters.skills && (Array.isArray(filters.skills) ? filters.skills : [filters.skills]).map((sk) => (
            <Tag
              key={`skill-${sk}`}
              closable
              onClose={() => handleRemoveChip('skills', sk)}
              color="magenta"
              style={{ borderRadius: 12, padding: '2px 8px' }}
            >
              {t('common:skills')}: <strong>{sk}</strong>
            </Tag>
          ))}

          {/* Chip Code */}
          {filters.codes && (Array.isArray(filters.codes) ? filters.codes : [filters.codes]).map((cd) => (
            <Tag
              key={`code-${cd}`}
              closable
              onClose={() => handleRemoveChip('codes', cd)}
              color="blue"
              style={{ borderRadius: 12, padding: '2px 8px' }}
            >
              {t('common:codes')}: <strong>{cd}</strong>
            </Tag>
          ))}

          {/* Nút Xóa tất cả */}
          <Button
            type="link"
            size="small"
            icon={<CloseCircleOutlined />}
            onClick={handleResetAll}
            style={{ padding: '0 4px', fontSize: 12, color: '#ff4d4f' }}
          >
            {t('expert:clear_all_filters')}
          </Button>
        </div>
      )}

      {/* Drawer Bộ lọc chi tiết (Bên phải trên desktop, toàn màn hình hoặc dưới trên mobile) */}
      <Drawer
        title={
          <Space>
            <FilterOutlined style={{ color: '#1677ff' }} />
            <span>{t('expert:filter_drawer_title')}</span>
          </Space>
        }
        placement={isMobile ? 'bottom' : 'right'}
        width={isMobile ? '100%' : 440}
        height={isMobile ? '85%' : undefined}
        open={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        destroyOnClose
        footer={
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Button icon={<ClearOutlined />} onClick={handleResetDrawerFilters} disabled={isLoading}>
              {t('expert:reset_filter')}
            </Button>
            <Button type="primary" onClick={handleApplyDrawerFilters} loading={isLoading} style={{ minWidth: 120 }}>
              {t('expert:apply_filter')}
            </Button>
          </div>
        }
      >
        <Form form={filterForm} layout="vertical">
          {/* 1. Trạng thái hồ sơ */}
          <Form.Item label={t('expert:filter_status_label')} name="status">
            <Select options={statusOptions} placeholder={t('expert:filter_all_status')} allowClear />
          </Form.Item>

          {/* 2. Loại hợp đồng (Master Data) */}
          <Form.Item label={t('expert:filter_contract_label')} name="contract">
            <Select
              mode="multiple"
              showSearch
              allowClear
              placeholder={t('expert:filter_contract_placeholder')}
              options={contractTypes.map((i) => ({ value: i.name, label: i.label }))}
            />
          </Form.Item>

          {/* 3. Vai trò (Master Data) */}
          <Form.Item label={t('expert:filter_role_label')} name="role">
            <Select
              mode="multiple"
              showSearch
              allowClear
              placeholder={t('expert:filter_role_placeholder')}
              options={roles.map((i) => ({ value: i.name, label: i.name }))}
            />
          </Form.Item>

          {/* 4. Chuyên môn (Master Data) */}
          <Form.Item label={t('expert:filter_spec_label')} name="specialization">
            <Select
              mode="multiple"
              showSearch
              allowClear
              placeholder={t('expert:filter_spec_placeholder')}
              options={specializations.map((i) => ({ value: i.name, label: i.name }))}
            />
          </Form.Item>

          {/* 5. Tiêu chuẩn áp dụng (Master Data) */}
          <Form.Item label={t('expert:filter_standard_label')} name="standards">
            <Select
              mode="multiple"
              showSearch
              allowClear
              placeholder={t('expert:filter_standard_placeholder')}
              options={standards.map((i) => ({ value: i.name, label: i.name }))}
            />
          </Form.Item>

          {/* 6. Khóa đào tạo (Master Data) label="Khóa đào tạo" */}
          <Form.Item label={t('expert:filter_training_label')} name="trainingCourses">
            <Select
              mode="multiple"
              showSearch
              allowClear
              placeholder={t('expert:filter_training_placeholder')}
              options={trainingCourses.map((i) => ({ value: i.name, label: i.name }))}
            />
          </Form.Item>

          {/* 7. Chứng chỉ chuyên nghiệp (Master Data) */}
          <Form.Item label={t('expert:filter_cert_label')} name="certifications">
            <Select
              mode="multiple"
              showSearch
              allowClear
              placeholder={t('expert:filter_cert_placeholder')}
              options={certifications.map((i) => ({ value: i.name, label: i.name }))}
            />
          </Form.Item>

          {/* 8. Kỹ năng chuyên môn (Master Data) */}
          <Form.Item label={t('expert:filter_skill_label')} name="skills">
            <Select
              mode="multiple"
              showSearch
              allowClear
              placeholder={t('expert:filter_skill_placeholder')}
              options={skills.map((i) => ({ value: i.name, label: i.name }))}
            />
          </Form.Item>

          {/* 9. Mã Code đã phê duyệt */}
          <Form.Item label={t('expert:filter_code_label')} name="codes">
            <Select
              mode="multiple"
              showSearch
              allowClear
              placeholder={t('expert:filter_code_placeholder')}
              options={allCodes.map((c) => ({
                value: c.classCode,
                label: `${c.classCode} - ${c.vietnameseName || c.className}`,
              }))}
            />
          </Form.Item>
        </Form>
      </Drawer>
    </Card>
  );
};

export default ExpertFilterBar;
