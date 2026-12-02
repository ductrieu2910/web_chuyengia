import { Spin } from 'antd';
import React, { Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from '../components/common/ProtectedRoute';
import { useAuth } from '../contexts/AuthContext';
import AdminLayout from '../layouts/AdminLayout';

// Lazy loading tất cả các trang
const DashboardPage = React.lazy(() => import('../pages/dashboard/DashboardPage'));
const ExpertListPage = React.lazy(() => import('../pages/experts/ExpertListPage'));
const ExpertDetailPage = React.lazy(() => import('../pages/experts/ExpertDetailPage'));
const ExpertCreatePage = React.lazy(() => import('../pages/experts/ExpertCreatePage'));
const ExpertEditPage = React.lazy(() => import('../pages/experts/ExpertEditPage'));
const ExpertManagementHubPage = React.lazy(
  () => import('../pages/experts/ExpertManagementHubPage'),
);
const CodeListPage = React.lazy(() => import('../pages/codes/CodeListPage'));
const CodeDetailPage = React.lazy(() => import('../pages/codes/CodeDetailPage'));
const SchedulePage = React.lazy(() => import('../pages/schedule/SchedulePage'));
const ProgramManagementHubPage = React.lazy(
  () => import('../pages/schedule/ProgramManagementHubPage'),
);
const NotFoundPage = React.lazy(() => import('../pages/NotFoundPage'));

// Các trang RBAC
const LoginPage = React.lazy(() => import('../pages/auth/LoginPage'));
const ForbiddenPage = React.lazy(() => import('../pages/ForbiddenPage'));
const UserListPage = React.lazy(() => import('../pages/users/UserListPage'));
const UserCreatePage = React.lazy(() => import('../pages/users/UserCreatePage'));
const UserEditPage = React.lazy(() => import('../pages/users/UserEditPage'));
const MyProfilePage = React.lazy(() => import('../pages/me/MyProfilePage'));
const ProfileRequestListPage = React.lazy(
  () => import('../pages/profile-requests/ProfileRequestListPage'),
);
const TeachingApplicationListPage = React.lazy(
  () => import('../pages/teaching-applications/TeachingApplicationListPage'),
);

// 8 Trang Master Data
const PersonnelTypesPage = React.lazy(() => import('../pages/master-data/PersonnelTypesPage'));
const ContractTypesPage = React.lazy(() => import('../pages/master-data/ContractTypesPage'));
const ProfessionalRolesPage = React.lazy(() => import('../pages/master-data/ProfessionalRolesPage'));
const SpecializationsPage = React.lazy(() => import('../pages/master-data/SpecializationsPage'));
const StandardsPage = React.lazy(() => import('../pages/master-data/StandardsPage'));
const TrainingCoursesPage = React.lazy(() => import('../pages/master-data/TrainingCoursesPage'));
const CertificationsPage = React.lazy(() => import('../pages/master-data/CertificationsPage'));
const SkillsPage = React.lazy(() => import('../pages/master-data/SkillsPage'));
const CertificationStandardsPage = React.lazy(
  () => import('../pages/master-data/CertificationStandardsPage'),
);
const CertificationStandardDetailPage = React.lazy(
  () => import('../pages/master-data/CertificationStandardDetailPage'),
);

// Component loading toàn trang khi chuyển route lazy
const PageLoading: React.FC = () => (
  <div
    style={{
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      minHeight: '400px',
    }}
  >
    <Spin size="large" tip="Đang tải dữ liệu trang..." />
  </div>
);

// Component chuyển hướng gốc tùy theo vai trò
const RootRedirect: React.FC = () => {
  const { role } = useAuth();
  if (role === 'user') {
    return <Navigate to="/schedule" replace />;
  }
  return <Navigate to="/dashboard" replace />;
};

// Route wrapper phân loại giao diện theo vai trò
const ScheduleRoute: React.FC = () => {
  const { role } = useAuth();
  if (role === 'admin' || role === 'superadmin') {
    return <ProgramManagementHubPage />;
  }
  return <SchedulePage />;
};

const ExpertRoute: React.FC = () => {
  const { role } = useAuth();
  if (role === 'admin' || role === 'superadmin') {
    return <ExpertManagementHubPage />;
  }
  return <ExpertListPage />;
};

/**
 * Định nghĩa toàn bộ cây routing của ứng dụng
 * Áp dụng Route Guard 3 cấp (Lớp 2):
 * - /login: Trang công khai
 * - Bọc toàn bộ route trong AdminLayout bằng ProtectedRoute
 * - Kiểm tra quyền hạn theo ROUTE_PERMISSIONS
 */
export const AppRoutes: React.FC = () => {
  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        {/* Route công khai: Login */}
        <Route path="/login" element={<LoginPage />} />

        {/* Bọc toàn bộ route trong AdminLayout bằng ProtectedRoute */}
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<AdminLayout />}>
            {/* Chuyển hướng gốc dựa theo vai trò */}
            <Route index element={<RootRedirect />} />

            {/* Dashboard: yêu cầu quyền dashboard:view */}
            <Route element={<ProtectedRoute permission="dashboard:view" />}>
              <Route path="dashboard" element={<DashboardPage />} />
            </Route>

            {/* Quản lý danh sách chuyên gia: superadmin chỉ xem theo dõi, admin quản lý */}
            <Route element={<ProtectedRoute permission={['expert:manage', 'expert:view_all']} />}>
              <Route path="experts" element={<ExpertRoute />} />
              <Route path="expert-management" element={<ExpertRoute />} />
              <Route path="experts/:id" element={<ExpertDetailPage />} />
            </Route>
            <Route element={<ProtectedRoute permission="expert:manage" />}>
              <Route path="experts/create" element={<ExpertCreatePage />} />
              <Route path="experts/:id/edit" element={<ExpertEditPage />} />
            </Route>

            {/* Yêu cầu phê duyệt (Hồ sơ + Bảng code): yêu cầu quyền profile_request:review */}
            <Route element={<ProtectedRoute permission="profile_request:review" />}>
              <Route path="profile-requests" element={<ProfileRequestListPage />} />
            </Route>

            {/* Duyệt ứng tuyển giảng dạy (Module riêng): yêu cầu quyền teaching_application:review */}
            <Route element={<ProtectedRoute permission="teaching_application:review" />}>
              <Route path="teaching-applications" element={<TeachingApplicationListPage />} />
            </Route>

            {/* Quản lý danh mục code: yêu cầu quyền code:manage */}
            <Route element={<ProtectedRoute permission="code:manage" />}>
              <Route path="codes" element={<CodeListPage />} />
              <Route path="codes/:code" element={<CodeDetailPage />} />
            </Route>

            {/* Chương trình: yêu cầu quyền schedule:view */}
            <Route element={<ProtectedRoute permission="schedule:view" />}>
              <Route path="schedule" element={<ScheduleRoute />} />
              <Route path="program-management" element={<ScheduleRoute />} />
            </Route>

            {/* 8 Module Master Data: Yêu cầu quyền xem từng module tương ứng */}
            <Route element={<ProtectedRoute permission="md:personnel_type:view" />}>
              <Route path="personnel-types" element={<PersonnelTypesPage />} />
            </Route>
            <Route element={<ProtectedRoute permission="md:contract_type:view" />}>
              <Route path="contract-types" element={<ContractTypesPage />} />
            </Route>
            <Route element={<ProtectedRoute permission="md:professional_role:view" />}>
              <Route path="professional-roles" element={<ProfessionalRolesPage />} />
            </Route>
            <Route element={<ProtectedRoute permission="md:specialization:view" />}>
              <Route path="specializations" element={<SpecializationsPage />} />
            </Route>
            <Route element={<ProtectedRoute permission="md:standard:view" />}>
              <Route path="standards" element={<StandardsPage />} />
            </Route>
            <Route element={<ProtectedRoute permission="md:training_course:view" />}>
              <Route path="training-courses" element={<TrainingCoursesPage />} />
            </Route>
            <Route element={<ProtectedRoute permission="md:certification:view" />}>
              <Route path="certifications" element={<CertificationsPage />} />
            </Route>
            <Route element={<ProtectedRoute permission="md:skill:view" />}>
              <Route path="skills" element={<SkillsPage />} />
            </Route>
            <Route element={<ProtectedRoute permission="md:certification_standard:view" />}>
              <Route path="certification-standards" element={<CertificationStandardsPage />} />
              <Route
                path="certification-standards/:id"
                element={<CertificationStandardDetailPage />}
              />
            </Route>

            {/* Quản lý tài khoản: yêu cầu quyền user:manage (Chỉ Super Admin) */}
            <Route element={<ProtectedRoute permission="user:manage" />}>
              <Route path="users" element={<UserListPage />} />
              <Route path="users/create" element={<UserCreatePage />} />
              <Route path="users/:id/edit" element={<UserEditPage />} />
            </Route>

            {/* Hồ sơ cá nhân của chuyên gia (/me): yêu cầu quyền profile:view_own */}
            <Route element={<ProtectedRoute permission="profile:view_own" />}>
              <Route path="me" element={<MyProfilePage />} />
            </Route>

            {/* Trang 403 Forbidden */}
            <Route path="403" element={<ForbiddenPage />} />

            {/* 404 Not Found bắt tất cả route không tồn tại */}
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
};

export default AppRoutes;
