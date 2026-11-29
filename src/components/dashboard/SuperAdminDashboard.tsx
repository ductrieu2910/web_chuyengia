import {
  AppstoreOutlined,
  AuditOutlined,
  PlusOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import { Column } from '@ant-design/plots';
import { Button, Card, Col, Empty, Row, Space, Typography } from 'antd';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import StatCard from '../common/StatCard';
import { getLocalUsersStore } from '../../services/auth.service';
import { getExpertsSnapshot } from '../../services/expert.service';
import { getLocalMasterDataStore } from '../../services/masterData.service';
import { isDuplicateName } from '../../utils/textNormalize';
import type { Expert } from '../../types/expert';
import type { MasterDataItem } from '../../types/masterData';

const { Title, Text, Paragraph } = Typography;

interface RoleChartItem {
  roleName: string;
  count: number;
}

interface SpecChartItem {
  specialization: string;
  count: number;
}

export const SuperAdminDashboard: React.FC = () => {
  const { t } = useTranslation(['dashboard', 'common', 'header', 'account']);
  const navigate = useNavigate();
  const [adminCount, setAdminCount] = useState<number>(0);
  const [totalExperts, setTotalExperts] = useState<number>(0);
  const [roleChartData, setRoleChartData] = useState<RoleChartItem[]>([]);
  const [specChartData, setSpecChartData] = useState<SpecChartItem[]>([]);

  const loadData = () => {
    try {
      // 1. Số lượng Quản trị viên (Admin)
      const users = getLocalUsersStore();
      const admins = users.filter((u) => u.role === 'admin' && u.status === 'active');
      setAdminCount(admins.length);

      // 2. Dữ liệu chuyên gia thực tế
      const experts: Expert[] = getExpertsSnapshot();
      setTotalExperts(experts.length);

      // 3. Dữ liệu Master Data
      const allMasterData = getLocalMasterDataStore();

      // a) Biểu đồ Vai trò
      let roleItems = allMasterData.filter((item) => item.type === 'professional_role');
      if (roleItems.length === 0) {
        roleItems = [
          {
            id: 'VT-001',
            type: 'professional_role',
            code: 'VT001',
            name: 'Trưởng đoàn đánh giá',
            normalizedName: 'truong doan danh gia',
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'VT-002',
            type: 'professional_role',
            code: 'VT002',
            name: 'Chuyên gia đánh giá',
            normalizedName: 'chuyen gia danh gia',
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'VT-003',
            type: 'professional_role',
            code: 'VT003',
            name: 'Chuyên gia kỹ thuật',
            normalizedName: 'chuyen gia ky thuat',
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'VT-004',
            type: 'professional_role',
            code: 'VT004',
            name: 'Giám sát viên',
            normalizedName: 'giam sat vien',
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'VT-005',
            type: 'professional_role',
            code: 'VT005',
            name: 'Chuyên gia tư vấn cao cấp',
            normalizedName: 'chuyen gia tu van cao cap',
            createdAt: '',
            updatedAt: '',
          },
        ] as MasterDataItem[];
      }

      const roleStats: RoleChartItem[] = roleItems.map((roleItem) => {
        const roleNameClean = roleItem.name.trim();
        const count = experts.filter((exp) => {
          const roleIds = ((exp as unknown as Record<string, unknown>).roleIds as string[]) || [];
          if (roleIds.includes(roleItem.id)) return true;

          if (
            exp.role &&
            (isDuplicateName(exp.role, roleNameClean) ||
              exp.role.toLowerCase().includes(roleNameClean.toLowerCase()) ||
              roleNameClean.toLowerCase().includes(exp.role.toLowerCase()))
          ) {
            return true;
          }

          const roles = ((exp as unknown as Record<string, unknown>).roles as string[]) || [];
          if (
            roles.some(
              (r) =>
                isDuplicateName(r, roleNameClean) ||
                r.toLowerCase().includes(roleNameClean.toLowerCase()) ||
                roleNameClean.toLowerCase().includes(r.toLowerCase()),
            )
          ) {
            return true;
          }

          if (
            exp.codeRows &&
            exp.codeRows.some(
              (cr) =>
                cr.role &&
                (isDuplicateName(cr.role, roleNameClean) ||
                  cr.role.toLowerCase().includes(roleNameClean.toLowerCase()) ||
                  roleNameClean.toLowerCase().includes(cr.role.toLowerCase())),
            )
          ) {
            return true;
          }

          return false;
        }).length;

        return {
          roleName: roleItem.name,
          count,
        };
      });

      setRoleChartData(roleStats);

      // b) Biểu đồ Chuyên gia (theo Chuyên môn)
      let specItems = allMasterData.filter((item) => item.type === 'specialization');
      if (specItems.length === 0) {
        specItems = [
          {
            id: 'LV-001',
            type: 'specialization',
            code: 'IT',
            name: 'Công nghệ thông tin',
            normalizedName: 'cong nghe thong tin',
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'LV-002',
            type: 'specialization',
            code: 'Finance',
            name: 'Tài chính - Ngân hàng',
            normalizedName: 'tai chinh ngan hang',
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'LV-003',
            type: 'specialization',
            code: 'Marketing',
            name: 'Marketing & Truyền thông',
            normalizedName: 'marketing',
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'LV-004',
            type: 'specialization',
            code: 'HR',
            name: 'Quản trị nhân lực',
            normalizedName: 'quan tri nhan luc',
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'LV-005',
            type: 'specialization',
            code: 'Legal',
            name: 'Pháp lý & Tuân thủ',
            normalizedName: 'phap ly',
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'LV-006',
            type: 'specialization',
            code: 'Healthcare',
            name: 'Y tế & Chăm sóc sức khỏe',
            normalizedName: 'y te',
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'LV-007',
            type: 'specialization',
            code: 'Education',
            name: 'Giáo dục & Đào tạo',
            normalizedName: 'giao duc',
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'LV-008',
            type: 'specialization',
            code: 'Other',
            name: 'Lĩnh vực khác',
            normalizedName: 'linh vuc khac',
            createdAt: '',
            updatedAt: '',
          },
        ] as MasterDataItem[];
      }

      const specStats: SpecChartItem[] = specItems.map((specItem) => {
        const specName = specItem.name.trim();
        const specCode = specItem.code.trim();

        const count = experts.filter((exp) => {
          const specIds =
            ((exp as unknown as Record<string, unknown>).specializationIds as string[]) || [];
          if (specIds.includes(specItem.id)) return true;

          return (exp.specialization || []).some((s) => {
            if (!s) return false;
            const cleanS = s.trim();
            if (cleanS.toLowerCase() === specCode.toLowerCase()) return true;
            if (isDuplicateName(cleanS, specName)) return true;
            if (specName.toLowerCase().includes(cleanS.toLowerCase())) return true;
            if (cleanS.toLowerCase().includes(specName.toLowerCase())) return true;
            return false;
          });
        }).length;

        return {
          specialization: specItem.name,
          count,
        };
      });

      setSpecChartData(specStats);
    } catch (err) {
      console.error('Lỗi khi tải dữ liệu SuperAdmin Dashboard:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const roleChartConfig = {
    data: roleChartData,
    xField: 'roleName',
    yField: 'count',
    autoFit: true,
    height: 320,
    style: {
      fill: '#1677ff',
      radiusTopLeft: 4,
      radiusTopRight: 4,
    },
    axis: {
      x: {
        title: false,
        labelSpacing: 4,
        label: {
          autoRotate: true,
          autoHide: false,
        },
      },
      y: {
        title: t('common:experts'),
        min: 0,
        tickInterval: 1,
      },
    },
    tooltip: {
      items: [
        (d: { roleName: string; count: number }) => ({
          name: d.roleName,
          value: `${d.count} ${t('common:experts')}`,
        }),
      ],
    },
  };

  const specChartConfig = {
    data: specChartData,
    xField: 'specialization',
    yField: 'count',
    autoFit: true,
    height: 320,
    style: {
      fill: '#13c2c2',
      radiusTopLeft: 4,
      radiusTopRight: 4,
    },
    axis: {
      x: {
        title: false,
        labelSpacing: 4,
        label: {
          autoRotate: true,
          autoHide: false,
        },
      },
      y: {
        title: t('common:experts'),
        min: 0,
        tickInterval: 1,
      },
    },
    tooltip: {
      items: [
        (d: { specialization: string; count: number }) => ({
          name: d.specialization,
          value: `${d.count} ${t('common:experts')}`,
        }),
      ],
    },
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Tiêu đề & Nút làm mới dữ liệu */}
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
            {t('dashboard:superadmin_hub_title')}
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {t('dashboard:overview_title')}
          </Text>
        </div>

        <Space>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/users/create')}>
            {t('account:create_account')}
          </Button>
        </Space>
      </div>

      {/* 1. Ô thống kê Quản trị viên (Admin) */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} md={8} lg={6}>
          <StatCard
            title={t('common:administrators')}
            value={adminCount}
            icon={<UserSwitchOutlined />}
            iconColor="#722ed1"
            iconBg="rgba(114, 46, 209, 0.1)"
            badgeText={t('common:active')}
            badgeStatus="success"
            helperText={t('account:col_modules')}
          />
        </Col>
      </Row>

      {/* 2. Hai biểu đồ */}
      <Row gutter={[16, 16]}>
        {/* Biểu đồ Vai trò */}
        <Col xs={24} lg={12}>
          <Card
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <AuditOutlined style={{ color: '#1677ff' }} />
                <span style={{ fontWeight: 600 }}>{t('common:roles')}</span>
              </div>
            }
            bordered={false}
            style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
          >
            <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 16 }}>
              {t('common:roles')} ({t('common:experts')})
            </Paragraph>
            {roleChartData.length === 0 ? (
              <Empty description={t('common:no_data')} style={{ padding: '40px 0' }} />
            ) : (
              <Column {...roleChartConfig} />
            )}
          </Card>
        </Col>

        {/* Biểu đồ Chuyên môn */}
        <Col xs={24} lg={12}>
          <Card
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <AppstoreOutlined style={{ color: '#13c2c2' }} />
                <span style={{ fontWeight: 600 }}>
                  {t('common:expertise')} ({totalExperts} {t('common:experts')})
                </span>
              </div>
            }
            bordered={false}
            style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
          >
            <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 16 }}>
              {t('common:expertise')} ({t('common:experts')})
            </Paragraph>
            {specChartData.length === 0 ? (
              <Empty description={t('common:no_data')} style={{ padding: '40px 0' }} />
            ) : (
              <Column {...specChartConfig} />
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default SuperAdminDashboard;
