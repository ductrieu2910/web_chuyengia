import React, { useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Typography,
  notification,
} from 'antd';
import { DeleteOutlined, TeamOutlined, UserAddOutlined, UserOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useClientExpertTeams } from '../../hooks';
import { getExpertsSnapshot } from '../../services/expert.service';
import { TEAM_ROLE_OPTIONS, type ClientExpertTeamMember } from '../../services/expertTeam.service';
import type { Expert } from '../../types/expert';

const { Text } = Typography;

interface CreateTeamModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: (newTeamId: string) => void;
}

export const CreateTeamModal: React.FC<CreateTeamModalProps> = ({ open, onClose, onSuccess }) => {
  const { t } = useTranslation(['expert', 'common']);
  const [form] = Form.useForm();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { createTeam } = useClientExpertTeams();

  // Snapshot toàn bộ chuyên gia để admin tìm và add vào đội
  const allExperts = useMemo(() => getExpertsSnapshot(), [open]);
  const expertsMap = useMemo(() => {
    const map = new Map<string, Expert>();
    allExperts.forEach((exp) => map.set(exp.id, exp));
    return map;
  }, [allExperts]);

  // Danh sách thành viên tạm thời khi tạo đội
  const [draftMembers, setDraftMembers] = useState<ClientExpertTeamMember[]>([]);
  const [selectedExpertToAdd, setSelectedExpertToAdd] = useState<string | undefined>(undefined);

  const availableExperts = useMemo(() => {
    const addedIds = new Set(draftMembers.map((m) => m.expertId));
    return allExperts.filter((exp) => !addedIds.has(exp.id));
  }, [allExperts, draftMembers]);

  const handleAddExpertToDraft = (expertId: string) => {
    if (!expertId) return;
    setDraftMembers((prev) => [...prev, { expertId, role: '' }]);
    setSelectedExpertToAdd(undefined);
  };

  const handleRoleChangeInDraft = (expertId: string, role: string) => {
    setDraftMembers((prev) =>
      prev.map((m) => (m.expertId === expertId ? { ...m, role: role || '' } : m)),
    );
  };

  const handleRemoveMemberFromDraft = (expertId: string) => {
    setDraftMembers((prev) => prev.filter((m) => m.expertId !== expertId));
  };

  const hasUnassignedRole = draftMembers.some((m) => !m.role || !m.role.trim());

  const handleFinish = async (values: { name: string }) => {
    try {
      setIsSubmitting(true);
      const newTeam = createTeam(values.name, draftMembers);
      notification.success({
        message: t('expert:team_created_success'),
        description: `${values.name.trim()}`,
      });
      form.resetFields();
      setDraftMembers([]);
      setSelectedExpertToAdd(undefined);
      onClose();
      onSuccess?.(newTeam.id);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Tạo đội thất bại.';
      notification.error({ message: t('common:error'), description: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    form.resetFields();
    setDraftMembers([]);
    setSelectedExpertToAdd(undefined);
    onClose();
  };

  return (
    <Modal
      title={
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <TeamOutlined style={{ color: '#1677ff' }} />
          <span>{t('expert:create_team')}</span>
        </span>
      }
      open={open}
      onCancel={handleCancel}
      onOk={() => form.submit()}
      okText={t('expert:create_team')}
      cancelText={t('common:cancel')}
      confirmLoading={isSubmitting}
      destroyOnClose
      width={680}
    >
      <Form form={form} layout="vertical" onFinish={handleFinish} style={{ marginTop: 16 }}>
        <Form.Item
          label={t('expert:team_name')}
          name="name"
          rules={[
            { required: true, message: t('expert:team_name_required') },
            {
              validator: (_, value) => {
                if (value && !value.trim()) {
                  return Promise.reject(new Error(t('expert:team_name_required')));
                }
                return Promise.resolve();
              },
            },
          ]}
        >
          <Input
            placeholder={t('expert:team_name_placeholder')}
            autoFocus
            maxLength={60}
            showCount
          />
        </Form.Item>

        {/* Thêm chuyên gia vào đội */}
        <div style={{ marginBottom: 16 }}>
          <Text strong style={{ display: 'block', marginBottom: 8 }}>
            {t('expert:add_expert_to_team')}
          </Text>
          <Select
            showSearch
            placeholder={t('expert:search_expert_to_add')}
            value={selectedExpertToAdd}
            onChange={(val) => handleAddExpertToDraft(val)}
            style={{ width: '100%' }}
            filterOption={(input, option) =>
              (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
            }
            options={availableExperts.map((exp) => ({
              label: `${exp.expertName} (${exp.id}) - ${exp.email || ''}`,
              value: exp.id,
            }))}
            suffixIcon={<UserAddOutlined />}
            allowClear
          />
        </div>

        {/* Bảng danh sách thành viên trong đội */}
        <div style={{ marginBottom: 16 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
            }}
          >
            <Text strong>{t('expert:team_members_list')} ({draftMembers.length})</Text>
            {hasUnassignedRole && (
              <Text type="warning" style={{ fontSize: 12 }}>
                ⚠️ {t('expert:team_has_unassigned_roles_warning')}
              </Text>
            )}
          </div>

          {draftMembers.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t('expert:empty_team_notice')}
              style={{ padding: '12px 0' }}
            />
          ) : (
            <Table
              rowKey="expertId"
              size="small"
              pagination={false}
              dataSource={draftMembers}
              columns={[
                {
                  title: t('common:stt'),
                  key: 'stt',
                  width: 50,
                  align: 'center',
                  render: (_, __, idx) => idx + 1,
                },
                {
                  title: t('expert:col_fullname'),
                  key: 'name',
                  render: (_, item) => {
                    const exp = expertsMap.get(item.expertId);
                    return (
                      <Space direction="vertical" size={0}>
                        <span style={{ fontWeight: 600 }}>
                          <UserOutlined style={{ marginRight: 6, color: '#1677ff' }} />
                          {exp?.expertName || item.expertId}
                        </span>
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          ID: {item.expertId} {exp?.phone ? `• ${exp.phone}` : ''}
                        </Text>
                      </Space>
                    );
                  },
                },
                {
                  title: (
                    <span>
                      <span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>
                      {t('expert:team_role')}
                    </span>
                  ),
                  key: 'role',
                  width: 170,
                  render: (_, item) => (
                    <Select
                      style={{ width: '100%' }}
                      placeholder={t('expert:select_role_placeholder')}
                      value={item.role || undefined}
                      onChange={(val) => handleRoleChangeInDraft(item.expertId, val)}
                      options={TEAM_ROLE_OPTIONS}
                      status={!item.role ? 'warning' : undefined}
                      allowClear
                    />
                  ),
                },
                {
                  title: t('common:actions'),
                  key: 'action',
                  width: 80,
                  align: 'center',
                  render: (_, item) => (
                    <Button
                      type="text"
                      danger
                      size="small"
                      icon={<DeleteOutlined />}
                      title={t('expert:remove_from_team')}
                      onClick={() => handleRemoveMemberFromDraft(item.expertId)}
                    />
                  ),
                },
              ]}
              style={{
                border: '1px solid #f0f0f0',
                borderRadius: 8,
                overflow: 'hidden',
              }}
            />
          )}
        </div>

        {hasUnassignedRole && (
          <Alert
            type="warning"
            showIcon
            message={t('expert:team_has_unassigned_roles_desc')}
            style={{ borderRadius: 6 }}
          />
        )}
      </Form>
    </Modal>
  );
};

export default CreateTeamModal;
