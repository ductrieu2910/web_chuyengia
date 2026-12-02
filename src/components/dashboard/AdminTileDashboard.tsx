import {
  AppstoreOutlined,
  ArrowRightOutlined,
  AuditOutlined,
  BellOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  FileTextOutlined,
  ReadOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { Badge, Card, Col, Empty, Row, Tag, Typography } from 'antd';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useMasterDataCounts, usePendingRequestCount, useTeachingApplications } from '../../hooks';
import { getExpertsSnapshot } from '../../services/expert.service';
import { getLocalSchedulesStore } from '../../services/schedule.service';
import { calculateScheduleProgress } from '../../types/schedule';
import type { AdminModule } from '../../types/auth';

const { Title, Text, Paragraph } = Typography;

interface ClusterStatItem {
  value: number | string;
  label: string;
  path?: string;
}

interface TileConfig {
  key: string;
  clusterKeys?: AdminModule[];
  title: string;
  subtitle: string;
  path: string;
  icon: React.ReactNode;
  iconBg: string;
  iconColor: string;
  statNumber?: number | string;
  statLabel?: string;
  clusterStats?: ClusterStatItem[];
  pendingCount?: number;
  pendingLabel?: string;
  pendingColor?: string;
}

export const AdminTileDashboard: React.FC = () => {
  const { t } = useTranslation([
    'dashboard',
    'common',
    'header',
    'masterData',
    'program',
    'expert',
    'account',
  ]);
  const navigate = useNavigate();
  const { user } = useAuth();
  const adminModules = user?.adminModules || [];

  // Hooks lấy số liệu
  const { data: pendingProfileCount = 0 } = usePendingRequestCount();
  const { data: teachingApps = [] } = useTeachingApplications();
  const { data: mdData } = useMasterDataCounts();

  const pendingTeachingCount = useMemo(
    () => teachingApps.filter((a) => a.status === 'pending').length,
    [teachingApps],
  );

  // Số liệu chuyên gia
  const totalExperts = useMemo(() => {
    try {
      return getExpertsSnapshot().length;
    } catch {
      return 0;
    }
  }, []);

  // Số liệu chương trình đang diễn ra
  const ongoingProgramsCount = useMemo(() => {
    try {
      const list = getLocalSchedulesStore();
      return list.filter((s) => {
        if (s.status === 'cancelled') return false;
        const p = calculateScheduleProgress(s.startDate, s.endDate);
        return p.statusKey === 'ongoing';
      }).length;
    } catch {
      return 0;
    }
  }, []);

  // Số liệu chương trình đã kết thúc
  const completedProgramsCount = useMemo(() => {
    try {
      const list = getLocalSchedulesStore();
      return list.filter((s) => {
        if (s.status === 'cancelled') return false;
        const p = calculateScheduleProgress(s.startDate, s.endDate);
        return p.statusKey === 'completed';
      }).length;
    } catch {
      return 0;
    }
  }, []);

  // Tổng số việc cần làm (yêu cầu chờ duyệt)
  const totalPendingAction = pendingProfileCount + pendingTeachingCount;

  // Cấu hình các ô (Tile): Cụm A, Cụm B và 7 module Master data
  const allTiles: TileConfig[] = useMemo(
    () => [
      // CỤM A: Gộp 2 module (Quản lý chuyên gia, Yêu cầu phê duyệt)
      {
        key: 'cluster_experts',
        clusterKeys: ['experts', 'profile_requests'],
        title: t('dashboard:tile_experts'),
        subtitle: t('dashboard:tile_experts_desc'),
        path: '/experts',
        icon: <TeamOutlined />,
        iconBg: '#e6f4ff',
        iconColor: '#1677ff',
        clusterStats: [
          { label: t('common:pending'), value: pendingProfileCount, path: '/experts?tab=requests' },
          { label: t('common:experts'), value: totalExperts, path: '/experts?tab=experts' },
        ],
        pendingCount: pendingProfileCount,
        pendingLabel: t('common:pending'),
        pendingColor: '#ff4d4f',
      },
      // CỤM B: Gộp 2 module (Chương trình, Duyệt ứng tuyển giảng dạy)
      {
        key: 'cluster_schedule',
        clusterKeys: ['schedule', 'teaching_applications'],
        title: t('dashboard:tile_schedule'),
        subtitle: t('dashboard:tile_schedule_desc'),
        path: '/schedule',
        icon: <CalendarOutlined />,
        iconBg: '#f9f0ff',
        iconColor: '#722ed1',
        clusterStats: [
          {
            label: t(
              'dashboard:stat_teaching_applications',
              'Đơn chờ duyệt',
            ) /* label: 'Đơn chờ duyệt' */,
            value: pendingTeachingCount,
            path: '/schedule?tab=applications',
          },
          {
            label: t('dashboard:stat_ongoing', 'Đang diễn ra') /* label: 'Đang diễn ra' */,
            value: ongoingProgramsCount,
            path: '/schedule?tab=programs&status=ongoing',
          },
          {
            label: t('dashboard:stat_completed', 'Đã kết thúc') /* label: 'Đã kết thúc' */,
            value: completedProgramsCount,
            path: '/schedule?tab=programs&status=completed',
          },
        ],
        pendingCount: pendingTeachingCount,
        pendingLabel: t('dashboard:stat_teaching_applications'),
        pendingColor: '#faad14',
      },
      // 7 Module Master Data
      {
        key: 'contract_type',
        title: t('dashboard:tile_contract_type'),
        subtitle: t('dashboard:tile_contract_type_desc'),
        path: '/contract-types',
        icon: <FileTextOutlined />,
        iconBg: '#e6f4ff',
        iconColor: '#1677ff',
        statNumber: mdData?.counts?.contract_type?.total ?? 0,
        statLabel: t('common:detail'),
      },
      {
        key: 'professional_role',
        title: t('dashboard:tile_professional_role'),
        subtitle: t('dashboard:tile_professional_role_desc'),
        path: '/professional-roles',
        icon: <AuditOutlined />,
        iconBg: '#f6ffed',
        iconColor: '#52c41a',
        statNumber: mdData?.counts?.professional_role?.total ?? 0,
        statLabel: t('common:detail'),
      },
      {
        key: 'specialization',
        title: t('dashboard:tile_specialization'),
        subtitle: t('dashboard:tile_specialization_desc'),
        path: '/specializations',
        icon: <AppstoreOutlined />,
        iconBg: '#e6fffb',
        iconColor: '#13c2c2',
        statNumber: mdData?.counts?.specialization?.total ?? 0,
        statLabel: t('common:detail'),
      },
      {
        key: 'standard',
        title: t('dashboard:tile_standard'),
        subtitle: t('dashboard:tile_standard_desc'),
        path: '/standards',
        icon: <SafetyCertificateOutlined />,
        iconBg: '#fff0f6',
        iconColor: '#eb2f96',
        statNumber: mdData?.counts?.standard?.total ?? 0,
        statLabel: t('common:detail'),
      },
      {
        key: 'training_course',
        title: t('dashboard:tile_training_course'),
        subtitle: t('dashboard:tile_training_course_desc'),
        path: '/training-courses',
        icon: <ReadOutlined />,
        iconBg: '#fff7e6',
        iconColor: '#fa8c16',
        statNumber: mdData?.counts?.training_course?.total ?? 0,
        statLabel: t('common:detail'),
      },
      {
        key: 'certification',
        title: t('dashboard:tile_certification'),
        subtitle: t('dashboard:tile_certification_desc'),
        path: '/certifications',
        icon: <TrophyOutlined />,
        iconBg: '#fcffe6',
        iconColor: '#a0d911',
        statNumber: mdData?.counts?.certification?.total ?? 0,
        statLabel: t('common:detail'),
      },
      {
        key: 'skill',
        title: t('dashboard:tile_skill'),
        subtitle: t('dashboard:tile_skill_desc'),
        path: '/skills',
        icon: <ThunderboltOutlined />,
        iconBg: '#feffe6',
        iconColor: '#fadb14',
        statNumber: mdData?.counts?.skill?.total ?? 0,
        statLabel: t('common:detail'),
      },
      {
        key: 'certification_standard',
        title: t('dashboard:tile_certification_standard'),
        subtitle: t('dashboard:tile_certification_standard_desc'),
        path: '/certification-standards',
        icon: <CheckCircleOutlined />,
        iconBg: '#f0f5ff',
        iconColor: '#2f54eb',
        statNumber: mdData?.counts?.certification_standard?.total ?? 0,
        statLabel: t('common:detail'),
      },
    ],
    [
      t,
      totalExperts,
      pendingProfileCount,
      ongoingProgramsCount,
      completedProgramsCount,
      pendingTeachingCount,
      mdData?.counts,
    ],
  );

  // Lọc các ô được hiển thị theo quyền phân bổ của tài khoản hiện tại
  const grantedTiles = useMemo(() => {
    return allTiles.filter((tile) => {
      if (tile.clusterKeys) {
        return tile.clusterKeys.some((k) => adminModules.includes(k));
      }
      return adminModules.includes(tile.key as AdminModule);
    });
  }, [allTiles, adminModules]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, paddingBottom: 24 }}>
      {/* 1. Header chào mừng */}
      <div
        style={{
          background: 'linear-gradient(135deg, #1677ff 0%, #0958d9 100%)',
          borderRadius: 16,
          padding: '24px 28px',
          color: '#fff',
          boxShadow: '0 8px 24px rgba(22, 119, 255, 0.2)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <Title level={3} style={{ color: '#fff', margin: 0, fontWeight: 700 }}>
            {user?.fullName || t('common:administrators')}! 👋
          </Title>
          <Paragraph
            style={{ color: 'rgba(255, 255, 255, 0.85)', margin: '6px 0 0', fontSize: 14 }}
          >
            {t('dashboard:admin_hub_title')}
          </Paragraph>
        </div>

        {totalPendingAction > 0 ? (
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.2)',
              backdropFilter: 'blur(8px)',
              padding: '12px 20px',
              borderRadius: 12,
              border: '1px solid rgba(255, 255, 255, 0.3)',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <Badge count={totalPendingAction} overflowCount={99}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: '#ff4d4f',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  fontSize: 18,
                }}
              >
                <BellOutlined />
              </div>
            </Badge>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14, color: '#fff' }}>
                {totalPendingAction} {t('dashboard:stat_pending_requests')}
              </div>
              <div style={{ fontSize: 12, color: 'rgba(255, 255, 255, 0.8)' }}>
                {pendingProfileCount} {t('common:approval_requests')} + {pendingTeachingCount}{' '}
                {t('dashboard:stat_teaching_applications')}
              </div>
            </div>
          </div>
        ) : (
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.2)',
              backdropFilter: 'blur(8px)',
              padding: '12px 20px',
              borderRadius: 12,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <CheckCircleOutlined style={{ fontSize: 20, color: '#52c41a' }} />
            <span style={{ fontSize: 13, color: '#fff' }}>{t('common:success')}</span>
          </div>
        )}
      </div>

      {/* 2. Tiêu đề danh sách ô module */}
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
            {t('common:module_permissions')} ({grantedTiles.length})
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {t('dashboard:admin_hub_title')}
          </Text>
        </div>
      </div>

      {/* 3. Lưới ô (Card Tile Grid) trực quan, responsive */}
      {grantedTiles.length === 0 ? (
        <Card bordered={false} style={{ borderRadius: 16, textAlign: 'center', padding: '40px 0' }}>
          <Empty description={t('dashboard:no_modules_assigned')} />
        </Card>
      ) : (
        <Row gutter={[20, 20]}>
          {grantedTiles.map((tile) => {
            const hasPending = Boolean(tile.pendingCount && tile.pendingCount > 0);

            return (
              <Col xs={24} sm={12} md={12} lg={tile.clusterStats ? 12 : 6} key={tile.key}>
                <Card
                  hoverable
                  onClick={() => navigate(tile.path)}
                  style={{
                    borderRadius: 14,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    border: hasPending ? `1.5px solid ${tile.pendingColor}` : '1px solid #f0f0f0',
                    boxShadow: hasPending
                      ? '0 4px 16px rgba(255, 77, 79, 0.12)'
                      : '0 2px 8px rgba(0, 0, 0, 0.04)',
                    transition: 'all 0.25s ease',
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                  bodyStyle={{
                    padding: 20,
                    display: 'flex',
                    flexDirection: 'column',
                    height: '100%',
                    justifyContent: 'space-between',
                  }}
                >
                  {/* Badge việc cần làm nổi bật ở góc phải */}
                  {hasPending && (
                    <div style={{ position: 'absolute', top: 12, right: 12 }}>
                      <Tag
                        color={tile.key === 'cluster_experts' ? 'error' : 'warning'}
                        style={{
                          fontWeight: 700,
                          borderRadius: 20,
                          padding: '2px 10px',
                          margin: 0,
                          boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                        }}
                      >
                        {tile.pendingCount} {tile.pendingLabel}
                      </Tag>
                    </div>
                  )}

                  <div>
                    {/* Icon và Tên module */}
                    <div
                      style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}
                    >
                      <div
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 12,
                          background: tile.iconBg,
                          color: tile.iconColor,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 22,
                          flexShrink: 0,
                        }}
                      >
                        {tile.icon}
                      </div>

                      <div style={{ paddingRight: hasPending ? 80 : 0 }}>
                        <Title level={5} style={{ margin: 0, fontWeight: 600, fontSize: 16 }}>
                          {tile.title}
                        </Title>
                        <Text
                          type="secondary"
                          style={{ fontSize: 12, lineHeight: 1.3, display: 'block', marginTop: 2 }}
                        >
                          {tile.subtitle}
                        </Text>
                      </div>
                    </div>

                    {/* Con số thống kê: dạng cụm gộp hoặc đơn lẻ */}
                    {tile.clusterStats ? (
                      <div
                        style={{
                          padding: '12px 16px',
                          background: '#fafafa',
                          borderRadius: 10,
                          marginBottom: 16,
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 12,
                        }}
                      >
                        {tile.clusterStats.map((item, idx) => (
                          <div
                            key={idx}
                            onClick={(e) => {
                              if (item.path) {
                                e.stopPropagation();
                                navigate(item.path);
                              }
                            }}
                            style={{
                              flex: 1,
                              textAlign: 'center',
                              cursor: item.path ? 'pointer' : 'default',
                              borderRight:
                                idx < tile.clusterStats!.length - 1 ? '1px solid #e8e8e8' : 'none',
                            }}
                          >
                            <div
                              style={{
                                fontSize: 22,
                                fontWeight: 700,
                                color:
                                  item.label.includes(t('common:pending')) && Number(item.value) > 0
                                    ? '#ff4d4f'
                                    : '#1f1f1f',
                                lineHeight: 1.2,
                              }}
                            >
                              {item.value}
                            </div>
                            <div style={{ fontSize: 11, color: '#8c8c8c', marginTop: 4 }}>
                              {item.label}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div
                        style={{
                          padding: '12px 16px',
                          background: '#fafafa',
                          borderRadius: 10,
                          marginBottom: 16,
                        }}
                      >
                        <div
                          style={{
                            fontSize: 26,
                            fontWeight: 700,
                            color: hasPending ? tile.pendingColor : '#1f1f1f',
                            lineHeight: 1.2,
                          }}
                        >
                          {tile.statNumber}
                        </div>
                        <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 2 }}>
                          {tile.statLabel}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Nút/link chuyển tới module */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingTop: 8,
                      borderTop: '1px solid #f5f5f5',
                    }}
                  >
                    <span style={{ fontSize: 13, fontWeight: 500, color: '#1677ff' }}>
                      {t('common:view_details')}
                    </span>
                    <ArrowRightOutlined style={{ fontSize: 12, color: '#1677ff' }} />
                  </div>
                </Card>
              </Col>
            );
          })}
        </Row>
      )}
    </div>
  );
};

export default AdminTileDashboard;
