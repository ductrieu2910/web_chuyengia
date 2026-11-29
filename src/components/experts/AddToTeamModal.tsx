import React from 'react';
import { Button, Empty, List, Modal, Space, Tag, Typography, notification } from 'antd';
import {
  CheckCircleOutlined,
  PlusOutlined,
  TeamOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useClientExpertTeams } from '../../hooks';
import type { Expert } from '../../types/expert';

const { Text } = Typography;

interface AddToTeamModalProps {
  expert: Expert | null;
  open: boolean;
  onClose: () => void;
  onRequestCreateTeam?: () => void;
}

export const AddToTeamModal: React.FC<AddToTeamModalProps> = ({
  expert,
  open,
  onClose,
  onRequestCreateTeam,
}) => {
  const { t } = useTranslation(['expert', 'common']);
  const { teams, addExpert } = useClientExpertTeams();

  if (!expert) return null;

  const handleAdd = (teamId: string, teamName: string) => {
    try {
      const result = addExpert(teamId, expert.id);
      if (result.alreadyExists) {
        notification.warning({
          message: t('expert:already_in_team'),
          description: `Chuyên gia ${expert.expertName} đã có trong đội "${teamName}".`,
        });
        return;
      }
      notification.success({
        message: t('expert:expert_added_to_team'),
        description: `Đã thêm ${expert.expertName} vào đội "${teamName}".`,
      });
      onClose();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Thao tác thất bại.';
      notification.error({ message: t('common:error'), description: msg });
    }
  };

  return (
    <Modal
      title={
        <Space>
          <UserAddOutlined style={{ color: '#1677ff' }} />
          <span>
            {t('expert:select_team_title')}: <strong>{expert.expertName}</strong>
          </span>
        </Space>
      }
      open={open}
      onCancel={onClose}
      footer={[
        <Button key="close" onClick={onClose}>
          {t('common:close')}
        </Button>,
      ]}
      width={520}
      destroyOnClose
    >
      <div style={{ marginTop: 12, marginBottom: 16 }}>
        <Text type="secondary">
          {t('expert:select_team_subtitle', { name: expert.expertName })}
        </Text>
      </div>

      {teams.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('expert:no_teams_yet')}>
          {onRequestCreateTeam && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                onClose();
                onRequestCreateTeam();
              }}
            >
              {t('expert:create_team')}
            </Button>
          )}
        </Empty>
      ) : (
        <List
          bordered
          dataSource={teams}
          renderItem={(team) => {
            const isAlreadyInTeam = team.expertIds.includes(expert.id);
            return (
              <List.Item
                key={team.id}
                actions={[
                  isAlreadyInTeam ? (
                    <Tag key="joined" icon={<CheckCircleOutlined />} color="default">
                      {t('expert:already_in_team')}
                    </Tag>
                  ) : (
                    <Button
                      key="add"
                      type="primary"
                      size="small"
                      icon={<PlusOutlined />}
                      onClick={() => handleAdd(team.id, team.name)}
                    >
                      {/* {t('expert:btn_add')} */}
                    </Button>
                  ),
                ]}
              >
                <List.Item.Meta
                  avatar={<TeamOutlined style={{ fontSize: 18, color: '#1677ff', marginTop: 4 }} />}
                  title={<strong>{team.name}</strong>}
                  description={
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {t('expert:team_members_count', { count: team.expertIds.length })}
                    </Text>
                  }
                />
              </List.Item>
            );
          }}
          style={{ maxHeight: 360, overflowY: 'auto' }}
        />
      )}
    </Modal>
  );
};

export default AddToTeamModal;
