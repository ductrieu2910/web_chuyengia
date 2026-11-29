import React, { useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Collapse,
  Drawer,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  notification,
} from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  TeamOutlined,
  UserAddOutlined,
  UserDeleteOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useClientExpertTeams } from '../../hooks';
import { getExpertsSnapshot } from '../../services/expert.service';
import { TEAM_ROLE_OPTIONS } from '../../services/expertTeam.service';
import type { Expert } from '../../types/expert';

const { Text } = Typography;

interface MyTeamsDrawerProps {
  open: boolean;
  onClose: () => void;
  onRequestCreateTeam: () => void;
}

export const MyTeamsDrawer: React.FC<MyTeamsDrawerProps> = ({
  open,
  onClose,
  onRequestCreateTeam,
}) => {
  const { t } = useTranslation(['expert', 'common']);
  const { teams, renameTeam, deleteTeam, addExpert, updateMemberRole, removeExpert } =
    useClientExpertTeams();

  // Snapshot danh sách chuyên gia toàn hệ thống để resolve thông tin
  const allExperts = useMemo(() => getExpertsSnapshot(), [teams]);
  const expertsMap = useMemo(() => {
    const map = new Map<string, Expert>();
    allExperts.forEach((exp) => map.set(exp.id, exp));
    return map;
  }, [allExperts]);

  // State đổi tên đội
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editingTeamName, setEditingTeamName] = useState<string>('');

  // State thêm chuyên gia trực tiếp vào đội trong Drawer
  const [addingExpertForTeamId, setAddingExpertForTeamId] = useState<Record<string, string | undefined>>({});

  const handleStartRename = (teamId: string, currentName: string) => {
    setEditingTeamId(teamId);
    setEditingTeamName(currentName);
  };

  const handleConfirmRename = () => {
    if (!editingTeamId) return;
    const trimmed = editingTeamName.trim();
    if (!trimmed) {
      notification.error({
        message: t('common:error'),
        description: t('expert:team_name_required'),
      });
      return;
    }
    try {
      renameTeam(editingTeamId, trimmed);
      notification.success({
        message: t('expert:team_renamed_success'),
        description: trimmed,
      });
      setEditingTeamId(null);
      setEditingTeamName('');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Đổi tên thất bại.';
      notification.error({ message: t('common:error'), description: msg });
    }
  };

  const handleDeleteTeam = (teamId: string, teamName: string) => {
    try {
      deleteTeam(teamId);
      notification.success({
        message: t('expert:team_deleted_success'),
        description: teamName,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Xóa đội thất bại.';
      notification.error({ message: t('common:error'), description: msg });
    }
  };

  const handleRoleChange = (teamId: string, expertId: string, newRole: string) => {
    try {
      updateMemberRole(teamId, expertId, newRole);
      notification.success({
        message: t('expert:role_updated_success'),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Cập nhật vai trò thất bại.';
      notification.error({ message: t('common:error'), description: msg });
    }
  };

  const handleRemoveExpert = (teamId: string, expertId: string, expertName: string) => {
    try {
      removeExpert(teamId, expertId);
      notification.success({
        message: t('expert:expert_removed_from_team'),
        description: `${expertName}`,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Xóa chuyên gia khỏi đội thất bại.';
      notification.error({ message: t('common:error'), description: msg });
    }
  };

  const handleAddExpertToExistingTeam = (teamId: string, expertId?: string) => {
    if (!expertId) return;
    try {
      const res = addExpert(teamId, expertId, '');
      const exp = expertsMap.get(expertId);
      if (res.alreadyExists) {
        notification.warning({
          message: t('expert:already_in_team'),
        });
      } else {
        notification.success({
          message: t('expert:expert_added_to_team'),
          description: exp?.expertName || expertId,
        });
      }
      setAddingExpertForTeamId((prev) => ({ ...prev, [teamId]: undefined }));
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Thêm chuyên gia thất bại.';
      notification.error({ message: t('common:error'), description: msg });
    }
  };

  return (
    <>
      <Drawer
        title={
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
              paddingRight: 24,
            }}
          >
            <Space>
              <TeamOutlined style={{ color: '#1677ff' }} />
              <span>
                {t('expert:my_teams')} ({teams.length})
              </span>
            </Space>
            <Button
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              onClick={onRequestCreateTeam}
            >
              {t('expert:create_team')}
            </Button>
          </div>
        }
        placement="right"
        width={780}
        onClose={onClose}
        open={open}
        destroyOnClose
      >
        {teams.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={t('expert:no_teams_yet')}
            style={{ marginTop: 60 }}
          >
            <Button type="primary" icon={<PlusOutlined />} onClick={onRequestCreateTeam}>
              {t('expert:create_team')}
            </Button>
          </Empty>
        ) : (
          <Collapse
            defaultActiveKey={teams.length > 0 ? [teams[0]!.id] : []}
            items={teams.map((team) => {
              // Tự động loại bỏ các ID chuyên gia không còn tồn tại trong hệ thống
              const validMembers = (team.members || []).filter((m) => expertsMap.has(m.expertId));
              const hasUnassignedRoles =
                validMembers.length > 0 && validMembers.some((m) => !m.role || !m.role.trim());

              const alreadyMemberIds = new Set(team.members.map((m) => m.expertId));
              const candidatesToAdd = allExperts.filter((e) => !alreadyMemberIds.has(e.id));

              return {
                key: team.id,
                label: (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      width: '100%',
                      paddingRight: 8,
                    }}
                    onClick={(e) => {
                      const target = e.target as HTMLElement;
                      if (target.closest('.team-action-btn')) {
                        e.stopPropagation();
                      }
                    }}
                  >
                    <Space size={8} wrap>
                      <strong style={{ fontSize: 15 }}>{team.name}</strong>
                      <Tag color="blue">
                        {t('expert:team_members_count', { count: validMembers.length })}
                      </Tag>
                      {hasUnassignedRoles && (
                        <Tag color="warning">{t('expert:unassigned_role')}</Tag>
                      )}
                    </Space>
                    <Space size={4} className="team-action-btn" onClick={(e) => e.stopPropagation()}>
                      <Button
                        type="text"
                        size="small"
                        icon={<EditOutlined />}
                        title={t('expert:rename_team')}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartRename(team.id, team.name);
                        }}
                      />
                      <Popconfirm
                        title={t('expert:delete_team')}
                        description={t('expert:team_delete_confirm')}
                        onConfirm={(e) => {
                          e?.stopPropagation();
                          handleDeleteTeam(team.id, team.name);
                        }}
                        okText={t('common:delete')}
                        cancelText={t('common:cancel')}
                        okButtonProps={{ danger: true }}
                      >
                        <Button
                          type="text"
                          danger
                          size="small"
                          icon={<DeleteOutlined />}
                          title={t('expert:delete_team')}
                          onClick={(e) => e.stopPropagation()}
                        />
                      </Popconfirm>
                    </Space>
                  </div>
                ),
                children: (
                  <div>
                    {hasUnassignedRoles && (
                      <Alert
                        type="warning"
                        showIcon
                        message={t('expert:team_has_unassigned_roles_desc')}
                        style={{ marginBottom: 14, borderRadius: 6 }}
                      />
                    )}

                    {/* Thêm nhanh chuyên gia vào đội */}
                    <div
                      style={{
                        marginBottom: 14,
                        padding: '10px 12px',
                        background: '#fafafa',
                        borderRadius: 6,
                        border: '1px solid #f0f0f0',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <Select
                        showSearch
                        placeholder={t('expert:search_expert_to_add')}
                        value={addingExpertForTeamId[team.id]}
                        onChange={(val) =>
                          setAddingExpertForTeamId((prev) => ({ ...prev, [team.id]: val }))
                        }
                        style={{ flex: 1 }}
                        filterOption={(input, option) =>
                          (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
                        }
                        options={candidatesToAdd.map((exp) => ({
                          label: `${exp.expertName} (${exp.id}) - ${exp.email || ''}`,
                          value: exp.id,
                        }))}
                        allowClear
                        size="small"
                      />
                      <Button
                        type="primary"
                        size="small"
                        icon={<UserAddOutlined />}
                        disabled={!addingExpertForTeamId[team.id]}
                        onClick={() =>
                          handleAddExpertToExistingTeam(team.id, addingExpertForTeamId[team.id])
                        }
                      >
                        {t('expert:add_expert_to_team')}
                      </Button>
                    </div>

                    {validMembers.length === 0 ? (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description={t('expert:empty_team_notice')}
                        style={{ padding: '16px 0' }}
                      />
                    ) : (
                      <Table
                        rowKey="expertId"
                        size="small"
                        pagination={false}
                        dataSource={validMembers}
                        columns={[
                          {
                            title: t('common:stt'),
                            key: 'stt',
                            width: 45,
                            align: 'center',
                            render: (_, __, idx) => idx + 1,
                          },
                          {
                            title: t('expert:col_fullname'),
                            key: 'name',
                            render: (_, item) => {
                              const exp = expertsMap.get(item.expertId);
                              if (!exp) return item.expertId;
                              return (
                                <Space direction="vertical" size={0}>
                                  <Link
                                    to={`/experts/${exp.id}`}
                                    style={{ fontWeight: 600, color: '#1677ff' }}
                                    onClick={onClose}
                                  >
                                    <UserOutlined style={{ marginRight: 4 }} />
                                    {exp.expertName}
                                  </Link>
                                  <Text type="secondary" style={{ fontSize: 11 }}>
                                    ID: {exp.id}
                                  </Text>
                                </Space>
                              );
                            },
                          },
                          {
                            title: t('common:contact'),
                            key: 'contact',
                            render: (_, item) => {
                              const exp = expertsMap.get(item.expertId);
                              if (!exp) return '—';
                              return (
                                <Space direction="vertical" size={0} style={{ fontSize: 12 }}>
                                  <span>{exp.email}</span>
                                  <Text type="secondary" style={{ fontSize: 11 }}>
                                    {exp.phone}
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
                            width: 160,
                            render: (_, item) => (
                              <Select
                                style={{ width: '100%' }}
                                placeholder={t('expert:select_role_placeholder')}
                                value={item.role || undefined}
                                onChange={(val) =>
                                  handleRoleChange(team.id, item.expertId, val || '')
                                }
                                options={TEAM_ROLE_OPTIONS}
                                status={!item.role ? 'warning' : undefined}
                                allowClear
                                size="small"
                              />
                            ),
                          },
                          {
                            title: t('common:actions'),
                            key: 'action',
                            width: 70,
                            align: 'center',
                            render: (_, item) => {
                              const exp = expertsMap.get(item.expertId);
                              const expName = exp?.expertName || item.expertId;
                              return (
                                <Popconfirm
                                  title={t('expert:remove_from_team')}
                                  description={t('expert:remove_from_team_confirm')}
                                  onConfirm={() =>
                                    handleRemoveExpert(team.id, item.expertId, expName)
                                  }
                                  okText={t('common:confirm')}
                                  cancelText={t('common:cancel')}
                                  okButtonProps={{ danger: true }}
                                >
                                  <Button
                                    type="text"
                                    danger
                                    size="small"
                                    icon={<UserDeleteOutlined />}
                                    title={t('expert:remove_from_team')}
                                  />
                                </Popconfirm>
                              );
                            },
                          },
                        ]}
                      />
                    )}
                  </div>
                ),
              };
            })}
          />
        )}
      </Drawer>

      {/* Modal đổi tên đội */}
      <Modal
        title={t('expert:rename_team')}
        open={!!editingTeamId}
        onCancel={() => {
          setEditingTeamId(null);
          setEditingTeamName('');
        }}
        onOk={handleConfirmRename}
        okText={t('common:save')}
        cancelText={t('common:cancel')}
        destroyOnClose
      >
        <div style={{ marginTop: 12 }}>
          <Text strong style={{ display: 'block', marginBottom: 8 }}>
            {t('expert:team_name')}:
          </Text>
          <Input
            value={editingTeamName}
            onChange={(e) => setEditingTeamName(e.target.value)}
            onPressEnter={handleConfirmRename}
            placeholder={t('expert:team_name_placeholder')}
            autoFocus
            maxLength={60}
          />
        </div>
      </Modal>
    </>
  );
};

export default MyTeamsDrawer;
