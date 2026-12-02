import {
  AppstoreOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  CheckSquareOutlined,
  ClearOutlined,
  FileTextOutlined,
  ReadOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Checkbox,
  Col,
  Divider,
  Modal,
  Row,
  Space,
  Tag,
  Typography,
} from 'antd';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ADMIN_PERMISSION_CLUSTERS,
  normalizeAdminModules,
  type AdminModule,
  type AdminModulePermissionCluster,
} from '../../types/auth';

const { Text } = Typography;

const CLUSTER_ICON_MAP: Record<string, React.ReactNode> = {
  cluster_experts: <TeamOutlined style={{ color: '#1677ff' }} />,
  cluster_schedule: <CalendarOutlined style={{ color: '#722ed1' }} />,
  contract_type: <FileTextOutlined style={{ color: '#13c2c2' }} />,
  professional_role: <SafetyCertificateOutlined style={{ color: '#1677ff' }} />,
  specialization: <AppstoreOutlined style={{ color: '#eb2f96' }} />,
  standard: <SafetyCertificateOutlined style={{ color: '#fa8c16' }} />,
  training_course: <ReadOutlined style={{ color: '#52c41a' }} />,
  certification: <TrophyOutlined style={{ color: '#fadb14' }} />,
  skill: <ThunderboltOutlined style={{ color: '#13c2c2' }} />,
  certification_standard: <CheckCircleOutlined style={{ color: '#2f54eb' }} />,
};

export interface ModulePermissionModalProps {
  open: boolean;
  adminName?: string;
  initialModules: AdminModule[];
  onSave: (modules: AdminModule[]) => Promise<void> | void;
  onCancel: () => void;
  isLoading?: boolean;
}

export const ModulePermissionModal: React.FC<ModulePermissionModalProps> = ({
  open,
  adminName,
  initialModules,
  onSave,
  onCancel,
  isLoading = false,
}) => {
  const { t } = useTranslation(['account', 'common', 'header', 'masterData', 'program']);
  const [selected, setSelected] = useState<AdminModule[]>(() =>
    normalizeAdminModules(initialModules),
  );

  useEffect(() => {
    if (open) {
      setSelected(normalizeAdminModules(initialModules));
    }
  }, [open, initialModules]);

  const handleSelectAll = () => {
    const all = Array.from(new Set(ADMIN_PERMISSION_CLUSTERS.flatMap((c) => c.modules)));
    setSelected(all);
  };

  const handleDeselectAll = () => {
    setSelected([]);
  };

  const handleToggleCluster = (cluster: AdminModulePermissionCluster, checked: boolean) => {
    if (checked) {
      setSelected((prev) => Array.from(new Set([...prev, ...cluster.modules])));
    } else {
      const toRemove = new Set(cluster.modules);
      setSelected((prev) => prev.filter((k) => !toRemove.has(k)));
    }
  };

  const handleConfirmSave = async () => {
    await onSave(normalizeAdminModules(selected));
  };

  const getClusterLabel = (clusterKey: string, fallback: string) => {
    if (clusterKey === 'cluster_experts') return t('account:cluster_experts');
    if (clusterKey === 'cluster_schedule') return t('account:cluster_schedule');
    if (clusterKey === 'contract_type') return t('masterData:module_contract_type');
    if (clusterKey === 'professional_role') return t('masterData:module_professional_role');
    if (clusterKey === 'specialization') return t('masterData:module_specialization');
    if (clusterKey === 'standard') return t('masterData:module_standard');
    if (clusterKey === 'training_course') return t('masterData:module_training_course');
    if (clusterKey === 'certification') return t('masterData:module_certification');
    if (clusterKey === 'skill') return t('masterData:module_skill');
    if (clusterKey === 'certification_standard')
      return t('masterData:module_certification_standard_full');
    return fallback;
  };

  return (
    <Modal
      open={open}
      title={
        <Space size={8}>
          <SafetyCertificateOutlined style={{ color: '#1677ff', fontSize: 18 }} />
          <span>{t('account:form_modules_title')} {adminName ? `- [${adminName}]` : ''}</span>
        </Space>
      }
      onCancel={onCancel}
      width={680}
      destroyOnClose
      footer={[
        <Button key="cancel" onClick={onCancel} disabled={isLoading}>
          {t('common:cancel')}
        </Button>,
        <Button
          key="save"
          type="primary"
          onClick={handleConfirmSave}
          loading={isLoading}
          style={{ minWidth: 100 }}
        >
          {t('common:save')}
        </Button>,
      ]}
    >
      <div style={{ padding: '8px 0' }}>
        <Alert
          type="info"
          showIcon
          message={t('common:module_permissions')}
          description={t('account:cluster_experts_desc')}
          style={{ marginBottom: 16 }}
        />

        {/* Thanh công cụ Chọn tất cả / Bỏ chọn tất cả */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <Tag color={selected.length > 0 ? 'blue' : 'default'} style={{ fontSize: 13, padding: '3px 10px' }}>
            {t('common:select')}: <strong>{ADMIN_PERMISSION_CLUSTERS.filter((c) => c.modules.every((m) => selected.includes(m))).length}/{ADMIN_PERMISSION_CLUSTERS.length}</strong>
          </Tag>

          <Space size={8}>
            <Button
              size="small"
              icon={<CheckSquareOutlined />}
              onClick={handleSelectAll}
            >
              {t('account:form_modules_select_all')}
            </Button>
            <Button
              size="small"
              icon={<ClearOutlined />}
              onClick={handleDeselectAll}
            >
              {t('account:form_modules_clear')}
            </Button>
          </Space>
        </div>

        <Divider style={{ margin: '8px 0 16px' }} />

        {/* Lưới 2 cột checkbox chọn cụm module */}
        <Row gutter={[12, 12]}>
          {ADMIN_PERMISSION_CLUSTERS.map((cluster) => {
            const isChecked = cluster.modules.every((m) => selected.includes(m));
            return (
              <Col xs={24} sm={12} key={cluster.key}>
                <div
                  onClick={() => handleToggleCluster(cluster, !isChecked)}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    padding: '10px 14px',
                    borderRadius: 8,
                    border: `1px solid ${isChecked ? '#91caff' : '#f0f0f0'}`,
                    background: isChecked ? '#e6f4ff' : '#fafafa',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    minHeight: 64,
                  }}
                >
                  <Checkbox
                    checked={isChecked}
                    onChange={(e) => {
                      e.stopPropagation();
                      handleToggleCluster(cluster, e.target.checked);
                    }}
                    style={{ marginRight: 10, marginTop: 2 }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Space size={8}>
                      <span style={{ fontSize: 16 }}>{CLUSTER_ICON_MAP[cluster.key]}</span>
                      <Text
                        strong={isChecked}
                        style={{
                          fontSize: 13,
                          color: isChecked ? '#1677ff' : '#262626',
                        }}
                      >
                        {getClusterLabel(cluster.key, cluster.label)}
                      </Text>
                    </Space>
                    {cluster.subText && (
                      <div
                        style={{
                          fontSize: 11,
                          color: isChecked ? '#0958d9' : '#8c8c8c',
                          marginTop: 3,
                          lineHeight: 1.3,
                        }}
                      >
                        {cluster.subText}
                      </div>
                    )}
                  </div>
                </div>
              </Col>
            );
          })}
        </Row>
      </div>
    </Modal>
  );
};

export default ModulePermissionModal;
