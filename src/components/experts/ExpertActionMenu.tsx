import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  MoreOutlined,
  PauseCircleOutlined,
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { Button, Dropdown, Popconfirm, Tooltip } from 'antd';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { usePermission } from '../../hooks';
import { findUserByExpertId } from '../../services/user.service';
import type { Expert } from '../../types/expert';

export interface ExpertActionMenuProps {
  expert: Expert;
  onApprove?: (expert: Expert) => void;
  onReject?: (expert: Expert) => void;
  onSuspend?: (expert: Expert) => void;
  onDelete?: (expert: Expert) => void;
  hideView?: boolean;
  buttonText?: string;
  buttonType?: 'default' | 'primary' | 'text' | 'dashed' | 'link';
  buttonShape?: 'default' | 'circle' | 'round';
  size?: 'small' | 'middle' | 'large';
}

export const ExpertActionMenu: React.FC<ExpertActionMenuProps> = ({
  expert,
  onApprove,
  onReject,
  onSuspend,
  onDelete,
  hideView = false,
  buttonText,
  buttonType = 'text',
  buttonShape = 'circle',
  size,
}) => {
  const { t } = useTranslation(['expert', 'common']);
  const navigate = useNavigate();
  const { can } = usePermission();

  // Quy tắc hiển thị / kích hoạt theo trạng thái:
  // 1. Phê duyệt: chỉ cho phép khi status khác active (pending, suspended, rejected)
  const canApprove = expert.status !== 'active';

  // 2. Từ chối: chỉ cho phép khi đang chờ duyệt (pending)
  const canReject = expert.status === 'pending';

  // 3. Tạm đình chỉ: chỉ cho phép khi đang hoạt động (active)
  const canSuspend = expert.status === 'active';

  // 4. Xóa: không cho phép xóa chuyên gia đang hoạt động (active)
  const canDelete = expert.status !== 'active';

  const userAccount = findUserByExpertId(expert.id);

  const rawMenuItems: MenuProps['items'] = [
    {
      key: 'view',
      icon: <EyeOutlined />,
      label: t('common:view_detail'),
      onClick: () => {
        navigate(`/experts/${expert.id}`);
      },
    },
    ...(can('expert:manage')
      ? [
          {
            key: 'edit',
            icon: <EditOutlined />,
            label: t('common:edit'),
            onClick: () => {
              navigate(`/experts/${expert.id}/edit`);
            },
          },
          {
            type: 'divider' as const,
          },
          {
            key: 'approve',
            icon: <CheckCircleOutlined />,
            label: t('common:approve'),
            disabled: !canApprove,
            onClick: () => {
              if (canApprove) {
                onApprove?.(expert);
              }
            },
          },
          {
            key: 'reject',
            icon: <CloseCircleOutlined />,
            label: t('expert:action_reject'),
            disabled: !canReject,
            onClick: () => {
              if (canReject) {
                onReject?.(expert);
              }
            },
          },
          {
            key: 'suspend',
            icon: <PauseCircleOutlined />,
            label: t('expert:action_suspend'),
            disabled: !canSuspend,
            onClick: () => {
              if (canSuspend) {
                onSuspend?.(expert);
              }
            },
          },
          {
            type: 'divider' as const,
          },
          {
            key: 'delete',
            icon: <DeleteOutlined />,
            danger: true,
            disabled: !canDelete,
            label: canDelete ? (
              <Popconfirm
                title={t('expert:delete_confirm_title')}
                description={
                  userAccount
                    ? t('expert:delete_expert_with_account_desc', { username: userAccount.username })
                    : t('expert:delete_confirm_desc', { name: expert.expertName })
                }
                okText={t('common:delete')}
                cancelText={t('common:cancel')}
                okButtonProps={{ danger: true }}
                onConfirm={(e) => {
                  e?.stopPropagation();
                  onDelete?.(expert);
                }}
                onCancel={(e) => e?.stopPropagation()}
              >
                <span
                  onClick={(e) => e.stopPropagation()}
                  style={{ display: 'inline-block', width: '100%' }}
                >
                  {t('expert:action_delete')}
                </span>
              </Popconfirm>
            ) : (
              <Tooltip title={t('expert:cannot_delete_active')} placement="left">
                <span>{t('expert:action_delete')}</span>
              </Tooltip>
            ),
          },
        ]
      : []),
  ];

  const menuItems = hideView
    ? rawMenuItems.filter((item) => !item || (item as { key?: string }).key !== 'view')
    : rawMenuItems;

  return (
    <Dropdown menu={{ items: menuItems }} trigger={['click']} placement="bottomRight">
      <Button
        type={buttonType}
        shape={buttonText ? undefined : buttonShape}
        size={size}
        icon={<MoreOutlined style={{ fontSize: buttonText ? 14 : 18 }} />}
        onClick={(e) => e.stopPropagation()}
      >
        {buttonText}
      </Button>
    </Dropdown>
  );
};

export default ExpertActionMenu;
