import {
  FileTextOutlined,
  PlusCircleOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { Space, Table, Tag, Tooltip, Typography, theme } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import React from 'react';
import type { Expert, ExpertDocument, ExpertExperience } from '../../types/expert';
import {
  PROFILE_FIELD_LABELS,
  type ProfileFieldChange,
} from '../../types/profileRequest';

const { Text } = Typography;

export interface ProfileRequestDiffTableProps {
  changes: ProfileFieldChange[];
  currentExpert?: Expert | null;
  conflictedFields?: string[];
  size?: 'small' | 'middle';
}

/**
 * Component hiển thị bảng so sánh khác biệt (Diff Table) giữa giá trị hiện tại và giá trị đề xuất:
 * - Tô nổi bật phần khác nhau
 * - documents: hiển thị rõ danh sách file mới thêm
 * - experiences: hiển thị từng mục được thêm/sửa/xóa kèm Tag
 * - Mảng đơn giản (skills, certifications, training...): hiển thị phần thêm (xanh) và phần bỏ (đỏ)
 */
export const ProfileRequestDiffTable: React.FC<ProfileRequestDiffTableProps> = ({
  changes,
  currentExpert,
  conflictedFields = [],
  size = 'small',
}) => {
  const { token } = theme.useToken();

  // Helper render mảng đơn giản (skills, certifications, training...)
  const renderSimpleArrayDiff = (
    currentArr: string[] = [],
    proposedArr: string[] = [],
    isProposedColumn: boolean,
  ) => {
    const currentSet = new Set(currentArr.map((s) => String(s).trim().toLowerCase()));
    const proposedSet = new Set(proposedArr.map((s) => String(s).trim().toLowerCase()));

    if (isProposedColumn) {
      if (proposedArr.length === 0) {
        return <Text type="secondary" italic>(Trống)</Text>;
      }
      return (
        <Space wrap size={[6, 6]}>
          {proposedArr.map((item, idx) => {
            const isAdded = !currentSet.has(String(item).trim().toLowerCase());
            return (
              <Tag
                key={idx}
                color={isAdded ? 'success' : 'default'}
                style={{
                  borderStyle: isAdded ? 'dashed' : 'solid',
                  fontWeight: isAdded ? 600 : 400,
                }}
              >
                {isAdded ? `+ ${item}` : item}
              </Tag>
            );
          })}
        </Space>
      );
    }

    // Cột giá trị hiện tại
    if (currentArr.length === 0) {
      return <Text type="secondary" italic>(Trống)</Text>;
    }
    return (
      <Space wrap size={[6, 6]}>
        {currentArr.map((item, idx) => {
          const isRemoved = !proposedSet.has(String(item).trim().toLowerCase());
          return (
            <Tag
              key={idx}
              color={isRemoved ? 'error' : 'default'}
              style={{
                textDecoration: isRemoved ? 'line-through' : 'none',
                opacity: isRemoved ? 0.75 : 1,
              }}
            >
              {isRemoved ? `- ${item}` : item}
            </Tag>
          );
        })}
      </Space>
    );
  };

  // Helper render danh sách documents
  const renderDocumentsDiff = (
    currentDocs: ExpertDocument[] = [],
    proposedDocs: ExpertDocument[] = [],
    isProposedColumn: boolean,
  ) => {
    const currentIds = new Set(currentDocs.map((d) => d.id).filter(Boolean));
    const currentNames = new Set(currentDocs.map((d) => d.name));

    if (isProposedColumn) {
      const addedDocs = proposedDocs.filter(
        (d) => (d.id && !currentIds.has(d.id)) || (!d.id && !currentNames.has(d.name)),
      );

      if (addedDocs.length === 0) {
        return <Text type="secondary">(Không tải thêm tài liệu mới)</Text>;
      }

      return (
        <Space direction="vertical" size={6} style={{ width: '100%' }}>
          <Tag color="success" icon={<PlusCircleOutlined />} style={{ fontWeight: 600 }}>
            {addedDocs.length} tệp tài liệu mới tải lên:
          </Tag>
          {addedDocs.map((doc, idx) => (
            <div
              key={idx}
              style={{
                padding: '4px 8px',
                borderRadius: 4,
                backgroundColor: token.colorSuccessBg,
                border: `1px solid ${token.colorSuccessBorder}`,
              }}
            >
              <Space size={6}>
                <FileTextOutlined style={{ color: token.colorSuccess }} />
                <Text strong style={{ fontSize: 13, color: token.colorSuccessText }}>
                  {doc.name}
                </Text>
              </Space>
            </div>
          ))}
        </Space>
      );
    }

    // Cột hiện tại
    if (currentDocs.length === 0) {
      return <Text type="secondary" italic>(Chưa có tài liệu)</Text>;
    }

    return (
      <Space direction="vertical" size={4}>
        <Text type="secondary" style={{ fontSize: 12 }}>
          Tổng cộng {currentDocs.length} tài liệu hiện có
        </Text>
        {currentDocs.slice(0, 3).map((doc, idx) => (
          <Space key={idx} size={6}>
            <FileTextOutlined style={{ color: '#8c8c8c' }} />
            <Text style={{ fontSize: 12 }}>{doc.name}</Text>
          </Space>
        ))}
        {currentDocs.length > 3 && (
          <Text type="secondary" style={{ fontSize: 11 }}>
            ... và {currentDocs.length - 3} tài liệu khác
          </Text>
        )}
      </Space>
    );
  };

  // Helper render kinh nghiệm (experiences)
  const renderExperiencesDiff = (
    currentExps: ExpertExperience[] = [],
    proposedExps: ExpertExperience[] = [],
    isProposedColumn: boolean,
  ) => {
    if (isProposedColumn) {
      if (proposedExps.length === 0) {
        return <Text type="secondary" italic>(Trống)</Text>;
      }

      return (
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          {proposedExps.map((exp, idx) => {
            const isMatchOld = currentExps.some(
              (o) =>
                o.organization === exp.organization &&
                o.position === exp.position &&
                o.startDate === exp.startDate,
            );

            return (
              <div
                key={idx}
                style={{
                  padding: '6px 10px',
                  borderRadius: 6,
                  backgroundColor: !isMatchOld ? token.colorSuccessBg : '#fafafa',
                  border: `1px solid ${!isMatchOld ? token.colorSuccessBorder : '#f0f0f0'}`,
                }}
              >
                <Space size={6} wrap>
                  <Tag color={!isMatchOld ? 'success' : 'default'} style={{ fontSize: 11 }}>
                    {!isMatchOld ? '+ Thêm mới' : 'Hiện có'}
                  </Tag>
                  <Text strong>{exp.position}</Text>
                  <Text>tại {exp.organization}</Text>
                </Space>
                <div style={{ marginTop: 2 }}>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    Thời gian: {exp.startDate} – {exp.endDate || 'Hiện tại'}
                  </Text>
                </div>
              </div>
            );
          })}
        </Space>
      );
    }

    // Cột hiện tại
    if (currentExps.length === 0) {
      return <Text type="secondary" italic>(Trống)</Text>;
    }

    return (
      <Space direction="vertical" size={8} style={{ width: '100%' }}>
        {currentExps.map((exp, idx) => {
          const isRemoved = !proposedExps.some(
            (n) =>
              n.organization === exp.organization &&
              n.position === exp.position &&
              n.startDate === exp.startDate,
          );

          return (
            <div
              key={idx}
              style={{
                padding: '6px 10px',
                borderRadius: 6,
                backgroundColor: isRemoved ? token.colorErrorBg : '#fafafa',
                border: `1px solid ${isRemoved ? token.colorErrorBorder : '#f0f0f0'}`,
                opacity: isRemoved ? 0.75 : 1,
              }}
            >
              <Space size={6} wrap>
                {isRemoved && (
                  <Tag color="error" style={{ fontSize: 11 }}>
                    - Đã xóa
                  </Tag>
                )}
                <Text strong style={{ textDecoration: isRemoved ? 'line-through' : 'none' }}>
                  {exp.position}
                </Text>
                <Text style={{ textDecoration: isRemoved ? 'line-through' : 'none' }}>
                  tại {exp.organization}
                </Text>
              </Space>
              <div style={{ marginTop: 2 }}>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  Thời gian: {exp.startDate} – {exp.endDate || 'Hiện tại'}
                </Text>
              </div>
            </div>
          );
        })}
      </Space>
    );
  };

  // Helper render trường dữ liệu thông thường
  const renderNormalField = (field: string, val: unknown, isProposed: boolean) => {
    if (val === undefined || val === null || val === '') {
      return <Text type="secondary" italic>(Trống)</Text>;
    }
    if (field === 'gender') {
      return <Tag color={isProposed ? 'blue' : 'default'}>{String(val)}</Tag>;
    }
    if (field === 'dateOfBirth') {
      return (
        <Text strong={isProposed} style={{ color: isProposed ? token.colorPrimary : undefined }}>
          {dayjs(val as string).format('DD/MM/YYYY')}
        </Text>
      );
    }
    if (field === 'code') {
      if (val && typeof val === 'object') {
        const codeObj = val as { classCode?: string; vietnameseName?: string; className?: string };
        return (
          <Space size={6} wrap>
            <Tag color={isProposed ? 'purple' : 'default'} style={{ fontWeight: 600 }}>
              {codeObj.classCode || 'Mã ngành'}
            </Tag>
            <Text strong={isProposed} style={{ color: isProposed ? token.colorPrimary : undefined }}>
              {codeObj.vietnameseName || codeObj.className || ''}
            </Text>
          </Space>
        );
      }
      return (
        <Tag color={isProposed ? 'purple' : 'default'} style={{ fontWeight: 600 }}>
          {String(val)}
        </Tag>
      );
    }
    return (
      <Text
        strong={isProposed}
        style={{
          color: isProposed ? token.colorPrimary : undefined,
          wordBreak: 'break-word',
        }}
      >
        {String(val)}
      </Text>
    );
  };

  // Lọc bỏ các trường ID kỹ thuật để giao diện hiển thị tinh gọn các trường nghiệp vụ
  const displayChanges = changes.filter(
    (c) => !c.field.endsWith('Id') && !c.field.endsWith('Ids') && c.field !== 'id',
  );

  // Cấu hình các cột của bảng Diff
  const columns: ColumnsType<ProfileFieldChange> = [
    {
      title: 'Trường thông tin',
      key: 'field',
      width: 200,
      render: (_, record) => {
        const isConflicted = conflictedFields.includes(record.field);
        return (
          <div>
            <Space size={4} align="center">
              <Text strong>{record.label || PROFILE_FIELD_LABELS[record.field] || record.field}</Text>
              {isConflicted && (
                <Tooltip title="Trường này có xung đột giữa giá trị lúc user gửi và giá trị hiện tại của chuyên gia">
                  <WarningOutlined style={{ color: '#faad14' }} />
                </Tooltip>
              )}
            </Space>
            <div>
              <Text type="secondary" style={{ fontSize: 11 }}>
                ({record.field})
              </Text>
            </div>
          </div>
        );
      },
    },
    {
      title: 'Giá trị hiện tại',
      key: 'currentValue',
      render: (_, record) => {
        const field = record.field;
        // Ưu tiên giá trị hiện tại của currentExpert nếu được truyền vào, ngược lại dùng oldValue
        const actualVal = currentExpert ? currentExpert[field as keyof Expert] : record.oldValue;

        const isSimpleArray =
          field === 'skills' ||
          field === 'certifications' ||
          field === 'training' ||
          field === 'roles' ||
          field === 'specialization' ||
          field === 'standards';

        if (isSimpleArray) {
          return renderSimpleArrayDiff(
            (actualVal as string[]) || [],
            (record.newValue as string[]) || [],
            false,
          );
        }
        if (field === 'documents') {
          return renderDocumentsDiff(
            (actualVal as ExpertDocument[]) || [],
            (record.newValue as ExpertDocument[]) || [],
            false,
          );
        }
        if (field === 'experiences') {
          return renderExperiencesDiff(
            (actualVal as ExpertExperience[]) || [],
            (record.newValue as ExpertExperience[]) || [],
            false,
          );
        }
        return renderNormalField(field, actualVal, false);
      },
    },
    {
      title: 'Giá trị đề xuất (Mới)',
      key: 'newValue',
      render: (_, record) => {
        const field = record.field;
        const actualVal = currentExpert ? currentExpert[field as keyof Expert] : record.oldValue;
        const isConflicted = conflictedFields.includes(field);

        const isSimpleArray =
          field === 'skills' ||
          field === 'certifications' ||
          field === 'training' ||
          field === 'roles' ||
          field === 'specialization' ||
          field === 'standards';

        const content = (() => {
          if (isSimpleArray) {
            return renderSimpleArrayDiff(
              (actualVal as string[]) || [],
              (record.newValue as string[]) || [],
              true,
            );
          }
          if (field === 'documents') {
            return renderDocumentsDiff(
              (actualVal as ExpertDocument[]) || [],
              (record.newValue as ExpertDocument[]) || [],
              true,
            );
          }
          if (field === 'experiences') {
            return renderExperiencesDiff(
              (actualVal as ExpertExperience[]) || [],
              (record.newValue as ExpertExperience[]) || [],
              true,
            );
          }
          return renderNormalField(field, record.newValue, true);
        })();

        return (
          <div
            style={{
              padding: '6px 10px',
              borderRadius: 6,
              backgroundColor: isConflicted
                ? token.colorWarningBg
                : token.colorSuccessBg,
              border: `1px solid ${
                isConflicted ? token.colorWarningBorder : token.colorSuccessBorder
              }`,
            }}
          >
            {content}
          </div>
        );
      },
    },
  ];

  return (
    <Table<ProfileFieldChange>
      rowKey="field"
      columns={columns}
      dataSource={displayChanges}
      pagination={false}
      size={size}
      bordered
      rowClassName={(record) => {
        if (conflictedFields.includes(record.field)) {
          return 'diff-row-conflicted';
        }
        return '';
      }}
    />
  );
};

export default ProfileRequestDiffTable;
