import {
  ApartmentOutlined,
  BranchesOutlined,
  InfoCircleOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  Card,
  Cascader,
  Col,
  Empty,
  Row,
  Segmented,
  Select,
  Skeleton,
  Space,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { DefaultOptionType } from 'antd/es/cascader';
import React, { useMemo, useState } from 'react';
import { useActiveCodes, useCodeTree, useCodes } from '../../hooks';
import type { CodeTreeNode, ExpertCode } from '../../types/code';

const { Text } = Typography;

export interface CodeSelectorProps {
  value?: ExpertCode | string | null;
  onChange?: (code: ExpertCode | undefined) => void;
  disabled?: boolean;
  placeholder?: string;
}

interface EnhancedOption extends DefaultOptionType {
  value: string;
  label: string;
  level: number;
  englishName?: string;
  vietnameseName?: string;
  children?: EnhancedOption[];
}

export const CodeSelector: React.FC<CodeSelectorProps> = ({
  value,
  onChange,
  disabled = false,
  placeholder = 'Tìm kiếm theo mã số (ví dụ: 7000, 6962, 6419) hoặc tên ngành nghề...',
}) => {
  const [selectMode, setSelectMode] = useState<'search' | 'cascader'>('search');

  // Lấy toàn bộ danh mục mã ngành để tra cứu
  const { data: allCodes = [], isLoading: isLoadingAll } = useCodes();

  // Xác định classCode hiện tại
  const currentClassCode = useMemo(() => {
    if (!value) return undefined;
    if (typeof value === 'string') return value;
    return value.classCode;
  }, [value]);

  // Nạp danh sách các mã đang hoạt động (kèm mã hiện tại nếu có)
  const { data: activeCodes = [], isLoading: isLoadingActive } = useActiveCodes(
    undefined,
    currentClassCode ? [currentClassCode] : [],
  );

  // Nạp cây phân cấp
  const { data: rawTree, isLoading: isLoadingTree } = useCodeTree();

  // Chuẩn hóa đối tượng ExpertCode hiện tại
  const resolvedCode = useMemo<ExpertCode | undefined>(() => {
    if (!value) return undefined;
    if (typeof value === 'object' && value.classCode) {
      // Ưu tiên đối tượng có đầy đủ thông tin
      if (value.divisionName && value.groupName) return value;
      const found = allCodes.find((c) => c.classCode === value.classCode);
      return found || value;
    }
    if (typeof value === 'string') {
      return allCodes.find((c) => c.classCode === value);
    }
    return undefined;
  }, [value, allCodes]);

  // Options phục vụ ô Select tìm kiếm nhanh
  const selectOptions = useMemo(() => {
    return activeCodes.map((item) => {
      const isInactive = item.status === 'inactive';
      return {
        label: (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span>
              <strong>{item.classCode}</strong> – {item.vietnameseName || item.className}
            </span>
            {isInactive && (
              <Tag color="error" style={{ fontSize: 11, margin: 0 }}>
                Đã tạm ngưng
              </Tag>
            )}
          </div>
        ),
        value: item.classCode,
        filterText: `${item.classCode} ${item.vietnameseName || ''} ${item.className} ${item.divisionName} ${item.subdivisionName}`.toLowerCase(),
      };
    });
  }, [activeCodes]);

  // Options phục vụ Cascader
  const cascaderOptions = useMemo<EnhancedOption[]>(() => {
    if (!rawTree || rawTree.length === 0) return [];

    const buildTree = (nodes: CodeTreeNode[], level = 1): EnhancedOption[] => {
      return nodes.map((node) => {
        const matchCode = level === 4 ? allCodes.find((c) => c.classCode === node.value) : undefined;

        const opt: EnhancedOption = {
          value: node.value,
          label: node.label,
          level,
          englishName: matchCode?.className,
          vietnameseName: matchCode?.vietnameseName,
        };

        if (node.children && node.children.length > 0) {
          opt.children = buildTree(node.children, level + 1);
        }

        return opt;
      });
    };

    return buildTree(rawTree, 1);
  }, [rawTree, allCodes]);

  // Giá trị Cascader dưới dạng mảng 4 cấp [division, subdivision, group, class]
  const cascaderValue = useMemo<string[] | undefined>(() => {
    if (!resolvedCode || !resolvedCode.classCode) return undefined;
    return [
      resolvedCode.divisionCode,
      resolvedCode.subdivisionCode,
      resolvedCode.groupCode,
      resolvedCode.classCode,
    ].filter(Boolean) as string[];
  }, [resolvedCode]);

  // Handler khi chọn từ Select tìm kiếm nhanh
  const handleSelectChange = (selectedClassCode?: string) => {
    if (!selectedClassCode) {
      onChange?.(undefined);
      return;
    }
    const found = allCodes.find((c) => c.classCode === selectedClassCode);
    onChange?.(found);
  };

  // Handler khi chọn từ Cascader phân cấp
  const handleCascaderChange = (val: (string | number)[]) => {
    if (!val || val.length === 0) {
      onChange?.(undefined);
      return;
    }
    const classCode = String(val[val.length - 1]);
    const divisionCode = String(val[0]);

    const found =
      allCodes.find((c) => c.classCode === classCode && c.divisionCode === divisionCode) ||
      allCodes.find((c) => c.classCode === classCode);

    onChange?.(found);
  };

  const isLoading = isLoadingAll || isLoadingActive || isLoadingTree;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
      {/* 1. Thanh chuyển đổi chế độ chọn */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <Segmented
          size="small"
          value={selectMode}
          onChange={(val) => setSelectMode(val as 'search' | 'cascader')}
          options={[
            {
              label: (
                <Space size={4}>
                  <SearchOutlined />
                  <span>Tìm kiếm nhanh (Khuyên dùng)</span>
                </Space>
              ),
              value: 'search',
            },
            {
              label: (
                <Space size={4}>
                  <BranchesOutlined />
                  <span>Cây phân cấp 4 cấp</span>
                </Space>
              ),
              value: 'cascader',
            },
          ]}
        />
        {resolvedCode && (
          <Text type="secondary" style={{ fontSize: 12 }}>
            Đang chọn:{' '}
            <Tag color="purple" style={{ fontWeight: 600 }}>
              {resolvedCode.classCode}
            </Tag>{' '}
            {resolvedCode.vietnameseName || resolvedCode.className}
          </Text>
        )}
      </div>

      {/* 2. Ô chọn dữ liệu tùy theo chế độ */}
      {isLoading ? (
        <Skeleton.Input active block style={{ height: 40 }} />
      ) : selectMode === 'search' ? (
        <Select
          showSearch
          allowClear
          size="large"
          style={{ width: '100%' }}
          placeholder={placeholder}
          disabled={disabled}
          value={resolvedCode?.classCode}
          onChange={handleSelectChange}
          options={selectOptions}
          filterOption={(input, option) =>
            Boolean(option?.filterText?.includes(input.toLowerCase().trim()))
          }
          notFoundContent={<Empty description="Không tìm thấy mã ngành phù hợp" />}
        />
      ) : (
        <Cascader
          options={cascaderOptions}
          value={cascaderValue}
          onChange={(val) => handleCascaderChange(val as (string | number)[])}
          placeholder="Lựa chọn lần lượt: Cấp 1 > Cấp 2 > Cấp 3 > Cấp 4..."
          allowClear
          disabled={disabled}
          style={{ width: '100%' }}
          size="large"
          showSearch={{
            filter: (inputValue, path) =>
              path.some(
                (opt) =>
                  opt.label?.toString().toLowerCase().includes(inputValue.toLowerCase()) ||
                  opt.value?.toString().toLowerCase().includes(inputValue.toLowerCase()),
              ),
          }}
          optionRender={(opt) => {
            const enhanced = opt as EnhancedOption;
            if (enhanced.level === 4 && (enhanced.vietnameseName || enhanced.englishName)) {
              return (
                <Tooltip
                  placement="right"
                  title={
                    <div>
                      {enhanced.vietnameseName && (
                        <div>
                          <strong>Tiếng Việt:</strong> {enhanced.vietnameseName}
                        </div>
                      )}
                      {enhanced.englishName && (
                        <div>
                          <strong>Tiếng Anh:</strong> {enhanced.englishName}
                        </div>
                      )}
                    </div>
                  }
                >
                  <span style={{ display: 'inline-block', width: '100%' }}>
                    {enhanced.label} <InfoCircleOutlined style={{ color: '#1677ff', fontSize: 11 }} />
                  </span>
                </Tooltip>
              );
            }
            return <span>{enhanced.label}</span>;
          }}
        />
      )}

      {/* 3. Khối hiển thị phân cấp chi tiết (Hierarchy) bên dưới */}
      <Card
        size="small"
        bordered
        style={{
          borderRadius: 8,
          backgroundColor: resolvedCode ? '#fafafa' : '#fcfcfc',
          border: resolvedCode ? '1px solid #d9d9d9' : '1px dashed #d9d9d9',
        }}
        title={
          <Space size={6}>
            <ApartmentOutlined style={{ color: '#1677ff' }} />
            <Text strong style={{ fontSize: 13 }}>
              Cơ cấu phân cấp mã ngành nghề (VSIC / ISIC Hierarchy)
            </Text>
          </Space>
        }
      >
        {resolvedCode && resolvedCode.classCode ? (
          <Row gutter={[12, 12]}>
            <Col xs={24} sm={12} md={6}>
              <div
                style={{
                  padding: '8px 10px',
                  backgroundColor: '#fff',
                  borderRadius: 6,
                  border: '1px solid #f0f0f0',
                  height: '100%',
                }}
              >
                <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
                  Cấp 1 - Ngành chính (Division)
                </Text>
                <div style={{ marginTop: 4 }}>
                  <Tag color="blue">{resolvedCode.divisionCode}</Tag>
                  <Text strong style={{ fontSize: 12 }}>
                    {resolvedCode.divisionName}
                  </Text>
                </div>
              </div>
            </Col>

            <Col xs={24} sm={12} md={6}>
              <div
                style={{
                  padding: '8px 10px',
                  backgroundColor: '#fff',
                  borderRadius: 6,
                  border: '1px solid #f0f0f0',
                  height: '100%',
                }}
              >
                <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
                  Cấp 2 - Phân ngành (Subdivision)
                </Text>
                <div style={{ marginTop: 4 }}>
                  <Tag color="cyan">{resolvedCode.subdivisionCode}</Tag>
                  <Text strong style={{ fontSize: 12 }}>
                    {resolvedCode.subdivisionName}
                  </Text>
                </div>
              </div>
            </Col>

            <Col xs={24} sm={12} md={6}>
              <div
                style={{
                  padding: '8px 10px',
                  backgroundColor: '#fff',
                  borderRadius: 6,
                  border: '1px solid #f0f0f0',
                  height: '100%',
                }}
              >
                <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
                  Cấp 3 - Nhóm ngành (Group)
                </Text>
                <div style={{ marginTop: 4 }}>
                  <Tag color="geekblue">{resolvedCode.groupCode}</Tag>
                  <Text strong style={{ fontSize: 12 }}>
                    {resolvedCode.groupName}
                  </Text>
                </div>
              </div>
            </Col>

            <Col xs={24} sm={12} md={6}>
              <div
                style={{
                  padding: '8px 10px',
                  backgroundColor: '#fff',
                  borderRadius: 6,
                  border: '1px solid #f0f0f0',
                  height: '100%',
                }}
              >
                <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
                  Cấp 4 - Lớp ngành cụ thể (Class)
                </Text>
                <div style={{ marginTop: 4 }}>
                  <Tag color="purple">{resolvedCode.classCode}</Tag>
                  <Text strong style={{ fontSize: 12 }}>
                    {resolvedCode.vietnameseName || resolvedCode.className}
                  </Text>
                </div>
                {resolvedCode.className && resolvedCode.vietnameseName && (
                  <Text type="secondary" style={{ fontSize: 11, display: 'block', marginTop: 2 }}>
                    En: {resolvedCode.className}
                  </Text>
                )}
              </div>
            </Col>
          </Row>
        ) : (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Chưa chọn mã ngành. Vui lòng tìm kiếm mã hoặc chọn phân cấp từ ô chọn phía trên."
            style={{ margin: '8px 0' }}
          />
        )}
      </Card>
    </div>
  );
};

export default CodeSelector;
