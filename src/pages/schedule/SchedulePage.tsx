import {
  CalendarOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  CloseOutlined,
  EnvironmentOutlined,
  EyeOutlined,
  LinkOutlined,
  MailOutlined,
  PlusOutlined,
  SendOutlined,
  UnorderedListOutlined,
  UserAddOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Badge,
  Button,
  Calendar,
  Card,
  Checkbox,
  Col,
  DatePicker,
  Descriptions,
  Divider,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Progress,
  Radio,
  Row,
  Segmented,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs, { Dayjs } from 'dayjs';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
  useCancelInvitation,
  useCancelTeachingApplication,
  useInviteExpert,
  useMyAssignedSchedules,
  useMyInvitations,
  useMyProfile,
  useMyTeachingApplications,
  useOpenSchedules,
  useReinviteExpert,
  useRespondToInvitation,
  useScheduleMutations,
  useSchedules,
  useSubmitTeachingApplication,
  useClientExpertTeams,
} from '../../hooks';
import { TEAM_ROLE_OPTIONS } from '../../constants/teamRoles';
import { getExpertsSnapshot } from '../../services/expert.service';
import {
  calculateScheduleProgress,
  type CreateScheduleDTO,
  type ScheduleFormat,
  type ScheduleItem,
} from '../../types/schedule';
import type { TeachingApplication } from '../../types/teachingApplication';
import { formatDate, formatDateTime } from '../../utils/format';

const { Title, Text, Paragraph } = Typography;

const VIETNAM_CITIES = [
  'Hà Nội',
  'TP. Hồ Chí Minh',
  'Đà Nẵng',
  'Hải Phòng',
  'Cần Thơ',
  'An Giang',
  'Bà Rịa - Vũng Tàu',
  'Bắc Giang',
  'Bắc Kạn',
  'Bạc Liêu',
  'Bắc Ninh',
  'Bến Tre',
  'Bình Định',
  'Bình Dương',
  'Bình Phước',
  'Bình Thuận',
  'Cà Mau',
  'Cao Bằng',
  'Đắk Lắk',
  'Đắk Nông',
  'Điện Biên',
  'Đồng Nai',
  'Đồng Tháp',
  'Gia Lai',
  'Hà Giang',
  'Hà Nam',
  'Hà Tĩnh',
  'Hải Dương',
  'Hậu Giang',
  'Hòa Bình',
  'Hưng Yên',
  'Khánh Hòa',
  'Kiên Giang',
  'Kon Tum',
  'Lai Châu',
  'Lâm Đồng',
  'Lạng Sơn',
  'Lào Cai',
  'Long An',
  'Nam Định',
  'Nghệ An',
  'Ninh Bình',
  'Ninh Thuận',
  'Phú Thọ',
  'Phú Yên',
  'Quảng Bình',
  'Quảng Nam',
  'Quảng Ngãi',
  'Quảng Ninh',
  'Quảng Trị',
  'Sóc Trăng',
  'Sơn La',
  'Tây Ninh',
  'Thái Bình',
  'Thái Nguyên',
  'Thanh Hóa',
  'Thừa Thiên Huế',
  'Tiền Giang',
  'Trà Vinh',
  'Tuyên Quang',
  'Vĩnh Long',
  'Vĩnh Phúc',
  'Yên Bái',
];

export const SchedulePage: React.FC = () => {
  const { t, i18n } = useTranslation(['program', 'common', 'expert', 'profile', 'validation']);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { notification } = App.useApp();
  const isExpertUser = user?.role === 'user';
  const isAdminOrSuper = user?.role === 'admin' || user?.role === 'superadmin';

  // State chế độ hiển thị Admin (Danh sách vs Lịch)
  const [adminViewMode, setAdminViewMode] = useState<'list' | 'calendar'>('list');

  // State Modal Tạo lịch mới (Admin)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createForm] = Form.useForm();
  const [createFormat, setCreateFormat] = useState<ScheduleFormat>('offline');

  // Đội chuyên gia từ Client-side (localStorage) cho form tạo chương trình
  const { teams } = useClientExpertTeams();
  const [selectedTeamId, setSelectedTeamId] = useState<string | undefined>(undefined);
  const [checkedExpertIds, setCheckedExpertIds] = useState<string[]>([]);
  // Vai trò của từng chuyên gia trong kế hoạch đang tạo (chỉ áp dụng cho kế hoạch này, không thay đổi vai trò gốc của đội)
  const [planMemberRoles, setPlanMemberRoles] = useState<Record<string, string>>({});

  // Watch ngày bắt đầu & ngày kết thúc trong form tạo để tính thời lượng
  const formStartDate = Form.useWatch('startDate', createForm);
  const formEndDate = Form.useWatch('endDate', createForm);
  const formDurationDays = useMemo(() => {
    if (formStartDate && formEndDate) {
      const diff = dayjs(formEndDate).diff(dayjs(formStartDate), 'day') + 1;
      return diff > 0 ? diff : 0;
    }
    return null;
  }, [formStartDate, formEndDate]);

  // State Modal Chi tiết lịch
  const [selectedSchedule, setSelectedSchedule] = useState<ScheduleItem | null>(null);
  const [detailExpertStatusFilter, setDetailExpertStatusFilter] = useState<string>('all');
  const [newInviteExpertId, setNewInviteExpertId] = useState<string | undefined>(undefined);
  const [newInviteRole, setNewInviteRole] = useState<string>('Chuyên gia đánh giá');

  // State Modal Từ chối lời mời (User)
  const [decliningInvite, setDecliningInvite] = useState<{
    scheduleId: string;
    title: string;
  } | null>(null);
  const [declineReasonText, setDeclineReasonText] = useState('');

  // State Modal Ứng tuyển (User)
  const [applySchedule, setApplySchedule] = useState<ScheduleItem | null>(null);
  const [applyForm] = Form.useForm();

  // Queries cho Admin
  const {
    data: adminSchedules = [],
    isLoading: isLoadingAdminSchedules,
    refetch: refetchAdminSchedules,
  } = useSchedules();

  // State bộ lọc trạng thái chương trình phía Admin (Tất cả / Đang diễn ra / Đã kết thúc / Sắp diễn ra)
  const [adminStatusFilter, setAdminStatusFilter] = useState<string>(() => {
    const s = searchParams.get('status');
    return s && ['all', 'ongoing', 'completed', 'upcoming'].includes(s) ? s : 'all';
  });

  useEffect(() => {
    const s = searchParams.get('status');
    if (s && ['all', 'ongoing', 'completed', 'upcoming'].includes(s)) {
      setAdminStatusFilter(s);
    }
  }, [searchParams]);

  // Thống kê số lượng chương trình theo trạng thái (Admin)
  const adminScheduleCounts = useMemo(() => {
    let ongoing = 0;
    let completed = 0;
    let upcoming = 0;

    adminSchedules.forEach((s) => {
      if (s.status === 'cancelled') return;
      const progress = calculateScheduleProgress(s.startDate, s.endDate);
      if (progress.statusKey === 'ongoing') ongoing++;
      else if (progress.statusKey === 'completed') completed++;
      else if (progress.statusKey === 'upcoming') upcoming++;
    });

    return {
      all: adminSchedules.length,
      ongoing,
      completed,
      upcoming,
    };
  }, [adminSchedules]);

  // Danh sách chương trình phía Admin sau khi lọc trạng thái
  const filteredAdminSchedules = useMemo(() => {
    if (adminStatusFilter === 'all') return adminSchedules;
    return adminSchedules.filter((s) => {
      if (s.status === 'cancelled') return false;
      const progress = calculateScheduleProgress(s.startDate, s.endDate);
      return progress.statusKey === adminStatusFilter;
    });
  }, [adminSchedules, adminStatusFilter]);

  // Queries cho User
  const { expert: myExpertProfile } = useMyProfile();
  const {
    data: openSchedules = [],
    isLoading: isLoadingOpenSchedules,
    refetch: refetchOpenSchedules,
  } = useOpenSchedules();

  const [userKeyword, setUserKeyword] = useState<string>('');
  const [userFormatFilter, setUserFormatFilter] = useState<'all' | 'online' | 'offline'>('all');

  // Danh sách chương trình mở sắp xếp theo ngày: gần nhất hiển thị trước
  const processedOpenSchedules = useMemo(() => {
    let list = [...openSchedules];
    if (userKeyword.trim()) {
      const kw = userKeyword.trim().toLowerCase();
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(kw) ||
          s.id.toLowerCase().includes(kw) ||
          (s.requiredCodes && s.requiredCodes.some((c) => c.toLowerCase().includes(kw))) ||
          (s.location && s.location.toLowerCase().includes(kw)),
      );
    }
    if (userFormatFilter !== 'all') {
      list = list.filter((s) => s.format === userFormatFilter);
    }
    return list.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
  }, [openSchedules, userKeyword, userFormatFilter]);

  const {
    data: myAssignedSchedules = [],
    isLoading: isLoadingMyAssigned,
    refetch: refetchMyAssigned,
  } = useMyAssignedSchedules();

  const {
    data: myInvitations = [],
    isLoading: isLoadingMyInvitations,
    refetch: refetchMyInvitations,
  } = useMyInvitations();

  const {
    data: myApplications = [],
    isLoading: isLoadingMyApps,
    refetch: refetchMyApps,
  } = useMyTeachingApplications();

  // Mutations
  const { createSchedule, isCreating } = useScheduleMutations();
  const inviteExpertMutation = useInviteExpert();
  const cancelInvitationMutation = useCancelInvitation();
  const reinviteExpertMutation = useReinviteExpert();
  const respondInvitationMutation = useRespondToInvitation();
  const submitApplicationMutation = useSubmitTeachingApplication();
  const cancelApplicationMutation = useCancelTeachingApplication();

  // Danh sách chuyên gia
  const allExperts = useMemo(() => getExpertsSnapshot(), []);

  // Lấy thông tin đội chuyên gia đang được chọn trong modal tạo chương trình
  const currentSelectedTeam = useMemo(() => {
    if (!selectedTeamId) return null;
    return teams.find((t) => t.id === selectedTeamId) || null;
  }, [selectedTeamId, teams]);

  // Danh sách chuyên gia hợp lệ trong đội đang được chọn (tự loại bỏ chuyên gia đã bị xóa khỏi hệ thống)
  const currentTeamValidExperts = useMemo(() => {
    if (!currentSelectedTeam) return [];
    return currentSelectedTeam.expertIds
      .map((id) => allExperts.find((e) => e.id === id))
      .filter((e): e is (typeof allExperts)[0] => Boolean(e));
  }, [currentSelectedTeam, allExperts]);

  const handleSelectTeamChange = (teamId?: string) => {
    setSelectedTeamId(teamId);
    if (!teamId) {
      setCheckedExpertIds([]);
      setPlanMemberRoles({});
      return;
    }
    const targetTeam = teams.find((t) => t.id === teamId);
    if (targetTeam) {
      const validExpertsInTeam = (
        targetTeam.members && targetTeam.members.length > 0
          ? targetTeam.members
          : targetTeam.expertIds.map((id) => ({ expertId: id, role: '' }))
      ).filter((m) => allExperts.some((e) => e.id === m.expertId));

      const validIds = validExpertsInTeam.map((m) => m.expertId);
      setCheckedExpertIds(validIds);

      // Điền sẵn vai trò từ đội đã lập
      const initialRoles: Record<string, string> = {};
      validExpertsInTeam.forEach((m) => {
        initialRoles[m.expertId] = m.role || '';
      });
      setPlanMemberRoles(initialRoles);
    } else {
      setCheckedExpertIds([]);
      setPlanMemberRoles({});
    }
  };

  const handlePlanMemberRoleChange = (expertId: string, role: string) => {
    setPlanMemberRoles((prev) => ({
      ...prev,
      [expertId]: role || '',
    }));
  };

  const hasMissingPlanRole = useMemo(() => {
    if (!selectedTeamId || checkedExpertIds.length === 0) return false;
    return checkedExpertIds.some((id) => !planMemberRoles[id] || !planMemberRoles[id].trim());
  }, [selectedTeamId, checkedExpertIds, planMemberRoles]);

  // Đồng bộ selectedSchedule khi adminSchedules cập nhật
  const currentSelectedSchedule = useMemo(() => {
    if (!selectedSchedule) return null;
    return adminSchedules.find((s) => s.id === selectedSchedule.id) || selectedSchedule;
  }, [selectedSchedule, adminSchedules]);

  // Xử lý tạo lịch mới (Admin)
  const handleFinishCreate = async (values: Record<string, unknown>) => {
    try {
      if (!selectedTeamId) {
        notification.error({
          message: t('common:error'),
          description: t('program:select_expert_team_required'),
        });
        return;
      }

      if (checkedExpertIds.length === 0) {
        notification.error({
          message: t('common:error'),
          description: t('program:select_at_least_one_expert'),
        });
        return;
      }

      if (hasMissingPlanRole) {
        notification.error({
          message: t('common:error'),
          description: t('program:all_members_must_have_role_error'),
        });
        return;
      }

      const startDate = (values.startDate as Dayjs).format('YYYY-MM-DD');
      const endDate = (values.endDate as Dayjs).format('YYYY-MM-DD');

      if (dayjs(endDate).isBefore(dayjs(startDate))) {
        notification.error({
          message: 'Lỗi thời gian',
          description: 'Ngày kết thúc phải lớn hơn hoặc bằng Ngày bắt đầu.',
        });
        return;
      }

      const initialExperts = checkedExpertIds.map((id) => ({
        expertId: id,
        role: planMemberRoles[id]?.trim() || '',
      }));

      const payload: CreateScheduleDTO = {
        title: (values.title as string).trim(),
        description: values.description ? (values.description as string).trim() : undefined,
        startDate,
        endDate,
        format: values.format as ScheduleFormat,
        city: (values.city as string)?.trim() || undefined,
        location: values.format === 'offline' ? (values.location as string)?.trim() : undefined,
        onlineLink: values.format === 'online' ? (values.onlineLink as string)?.trim() : undefined,
        slotsNeeded: checkedExpertIds.length || 1,
        assignmentType: 'direct',
        initialExpertIds: checkedExpertIds,
        initialExperts,
      };

      await createSchedule(payload);
      notification.success({
        message: 'Tạo chương trình thành công',
        description: `Đã tạo chương trình và gửi lời mời tham gia tới ${checkedExpertIds.length} chuyên gia trong nhóm.`,
      });

      setIsCreateModalOpen(false);
      createForm.resetFields();
      setSelectedTeamId(undefined);
      setCheckedExpertIds([]);
      setPlanMemberRoles({});
      refetchAdminSchedules();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Tạo chương trình thất bại.';
      notification.error({ message: 'Lỗi', description: msg });
    }
  };

  // Xử lý Admin mời thêm chuyên gia vào chương trình
  const handleAddExpertInvite = async () => {
    if (!currentSelectedSchedule || !newInviteExpertId) return;
    try {
      await inviteExpertMutation.mutateAsync({
        scheduleId: currentSelectedSchedule.id,
        expertId: newInviteExpertId,
        roleOrCode: newInviteRole,
      });
      notification.success({
        message: 'Gửi lời mời thành công',
        description: `Đã gửi lời mời tham gia chương trình tới chuyên gia [${newInviteExpertId}]. Trạng thái hiện tại: Chờ phản hồi.`,
      });
      setNewInviteExpertId(undefined);
      refetchAdminSchedules();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gửi lời mời thất bại.';
      notification.error({ message: 'Lỗi', description: msg });
    }
  };

  // Xử lý Admin hủy lời mời
  const handleCancelInvite = async (expertId: string) => {
    if (!currentSelectedSchedule) return;
    try {
      await cancelInvitationMutation.mutateAsync({
        scheduleId: currentSelectedSchedule.id,
        expertId,
      });
      notification.success({
        message: 'Đã hủy lời mời',
        description: 'Lời mời chuyên gia đã được hủy thành công.',
      });
      refetchAdminSchedules();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Hủy lời mời thất bại.';
      notification.error({ message: 'Lỗi', description: msg });
    }
  };

  // Xử lý Admin mời lại người đã từ chối
  const handleReinvite = async (expertId: string) => {
    if (!currentSelectedSchedule) return;
    try {
      await reinviteExpertMutation.mutateAsync({
        scheduleId: currentSelectedSchedule.id,
        expertId,
      });
      notification.success({
        message: 'Đã gửi lại lời mời',
        description: 'Hệ thống đã gửi lại lời mời tới chuyên gia với trạng thái Chờ phản hồi.',
      });
      refetchAdminSchedules();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Mời lại thất bại.';
      notification.error({ message: 'Lỗi', description: msg });
    }
  };

  // Xử lý User chấp nhận lời mời tham gia
  const handleAcceptInvite = async (scheduleId: string, scheduleTitle: string) => {
    if (!myExpertProfile) return;
    try {
      await respondInvitationMutation.mutateAsync({
        scheduleId,
        expertId: myExpertProfile.id,
        accept: true,
      });
      notification.success({
        message: 'Đã đồng ý tham gia',
        description: `Bạn đã tham gia chính thức chương trình "${scheduleTitle}".`,
      });
      refetchMyInvitations();
      refetchMyAssigned();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Đồng ý thất bại.';
      notification.error({ message: 'Lỗi', description: msg });
    }
  };

  // Xử lý User từ chối lời mời tham gia
  const handleConfirmDeclineInvite = async () => {
    if (!decliningInvite || !myExpertProfile) return;
    try {
      await respondInvitationMutation.mutateAsync({
        scheduleId: decliningInvite.scheduleId,
        expertId: myExpertProfile.id,
        accept: false,
        declineReason: declineReasonText.trim() || undefined,
      });
      notification.info({
        message: 'Đã từ chối lời mời',
        description: `Bạn đã từ chối lời mời tham gia chương trình "${decliningInvite.title}".`,
      });
      setDecliningInvite(null);
      setDeclineReasonText('');
      refetchMyInvitations();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Từ chối thất bại.';
      notification.error({ message: 'Lỗi', description: msg });
    }
  };

  // Xử lý nộp đơn ứng tuyển (User)
  const handleFinishApply = async (values: Record<string, unknown>) => {
    if (!applySchedule) return;
    try {
      await submitApplicationMutation.mutateAsync({
        scheduleId: applySchedule.id,
        appliedRole: (values.appliedRole as string).trim(),
        notes: values.notes ? (values.notes as string).trim() : undefined,
      });

      notification.success({
        message: 'Nộp đơn thành công',
        description: `Đã gửi đơn ứng tuyển cho chương trình "${applySchedule.title}". Vui lòng chờ xét duyệt.`,
      });

      setApplySchedule(null);
      applyForm.resetFields();
      refetchOpenSchedules();
      refetchMyApps();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Ứng tuyển thất bại.';
      notification.error({ message: 'Lỗi', description: msg });
    }
  };

  // Xử lý hủy đơn ứng tuyển (User)
  const handleCancelApplication = async (appId: string) => {
    try {
      await cancelApplicationMutation.mutateAsync(appId);
      notification.success({
        message: 'Đã hủy đơn ứng tuyển',
        description: 'Đơn ứng tuyển của bạn đã được rút lại thành công.',
      });
      refetchOpenSchedules();
      refetchMyApps();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Hủy đơn thất bại.';
      notification.error({ message: 'Lỗi', description: msg });
    }
  };

  // Helper kiểm tra chuyên gia có code phù hợp để ứng tuyển không
  const canApplyToSchedule = (schedule: ScheduleItem): { eligible: boolean; reason?: string } => {
    if (!myExpertProfile) return { eligible: false, reason: 'Chưa liên kết hồ sơ chuyên gia' };

    // Kiểm tra trạng thái chương trình đã kết thúc chưa
    const prog = calculateScheduleProgress(schedule.startDate, schedule.endDate);
    if (prog.statusKey === 'completed') {
      return { eligible: false, reason: 'Chương trình đã kết thúc, không nhận ứng tuyển mới' };
    }

    if (schedule.status !== 'open')
      return { eligible: false, reason: 'Chương trình đã đủ số lượng hoặc đóng' };

    // Kiểm tra đã nộp đơn chưa
    const existingApp = myApplications.find(
      (a: TeachingApplication) => a.scheduleId === schedule.id && a.status !== 'cancelled',
    );
    if (existingApp) {
      return {
        eligible: false,
        reason: `Bạn đã nộp đơn (${
          existingApp.status === 'approved'
            ? 'Đã duyệt'
            : existingApp.status === 'pending'
              ? 'Chờ duyệt'
              : 'Đã từ chối'
        })`,
      };
    }

    // Kiểm tra đã được phân công hoặc đã nhận lời mời chưa
    const existingAssign = schedule.assignedExperts.find((e) => e.expertId === myExpertProfile.id);
    if (existingAssign) {
      if (existingAssign.status === 'pending') {
        return { eligible: false, reason: 'Bạn đang có lời mời chờ phản hồi từ chương trình này' };
      }
      if (existingAssign.status === 'accepted') {
        return {
          eligible: false,
          reason: 'Bạn đã là thành viên chính thức tham gia chương trình này',
        };
      }
    }

    // Kiểm tra yêu cầu code
    if (schedule.requiredCodes && schedule.requiredCodes.length > 0) {
      const approvedCodes = (myExpertProfile.codeRows || [])
        .filter((r) => r.status === 'approved')
        .map((r) => r.code);
      if (myExpertProfile.code?.classCode) approvedCodes.push(myExpertProfile.code.classCode);

      const hasMatch = schedule.requiredCodes.some((code: string) => approvedCodes.includes(code));
      if (!hasMatch) {
        return {
          eligible: false,
          reason: `Yêu cầu mã ngành: ${schedule.requiredCodes.join(', ')} (Bạn chưa có code này được duyệt)`,
        };
      }
    }

    return { eligible: true };
  };

  // Helper render thanh tiến trình và badge trạng thái thời gian
  const renderProgressBarAndStatus = (startDate: string, endDate: string) => {
    const p = calculateScheduleProgress(startDate, endDate);
    const color =
      p.statusKey === 'completed' ? 'default' : p.statusKey === 'ongoing' ? 'green' : 'blue';
    const statusText =
      p.statusKey === 'completed'
        ? t('program:status_completed')
        : p.statusKey === 'ongoing'
          ? t('program:status_ongoing')
          : t('program:status_upcoming');

    return (
      <Space direction="vertical" size={4} style={{ width: '100%', minWidth: 150 }}>
        <Space size={6}>
          <Tag color={color} style={{ margin: 0, fontWeight: 600 }}>
            {statusText}
          </Tag>
          <Text strong style={{ fontSize: 12 }}>
            {p.percent}%
          </Text>
        </Space>
        <Progress
          percent={p.percent}
          size="small"
          showInfo={false}
          strokeColor={
            p.statusKey === 'completed'
              ? '#8c8c8c'
              : p.statusKey === 'ongoing'
                ? '#52c41a'
                : '#1677ff'
          }
        />
      </Space>
    );
  };

  // ======================== GIAO DIỆN ADMIN ========================
  const renderAdminView = () => {
    const adminColumns: ColumnsType<ScheduleItem> = [
      {
        title: t('common:stt'),
        key: 'stt',
        width: 60,
        align: 'center',
        render: (_, __, i) => i + 1,
      },
      {
        title: t('program:program_name'),
        dataIndex: 'title',
        key: 'title',
        render: (title: string, r) => (
          <Space direction="vertical" size={2}>
            <a onClick={() => setSelectedSchedule(r)} style={{ fontWeight: 600, fontSize: 14 }}>
              {title}
            </a>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {t('common:code')}: {r.id}
            </Text>
          </Space>
        ),
      },
      {
        title: t('program:time_range'),
        key: 'dates',
        width: 190,
        render: (_, r) => {
          const diffDays = dayjs(r.endDate).diff(dayjs(r.startDate), 'day') + 1;
          return (
            <Space direction="vertical" size={0}>
              <Text style={{ fontSize: 13, fontWeight: 500 }}>
                {formatDate(r.startDate, i18n.language)} - {formatDate(r.endDate, i18n.language)}
              </Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {t('program:duration_label')}:{' '}
                <strong>{t('program:duration_days', { days: diffDays })}</strong>
              </Text>
            </Space>
          );
        },
      },
      {
        title: t('program:col_progress'),
        key: 'progress',
        width: 180,
        render: (_, r) => renderProgressBarAndStatus(r.startDate, r.endDate),
      },
      {
        title: t('program:col_format_location'),
        key: 'format',
        width: 170,
        render: (_, r) => (
          <Space direction="vertical" size={2}>
            <Space size={4} wrap>
              <Tag color={r.format === 'online' ? 'blue' : 'green'}>
                {r.format === 'online' ? t('program:format_online') : t('program:format_offline')}
              </Tag>
              {r.city && <Tag color="cyan">{r.city}</Tag>}
            </Space>
            <Text ellipsis style={{ maxWidth: 150, fontSize: 12 }}>
              {r.format === 'online' ? r.onlineLink || 'Link' : r.location || '—'}
            </Text>
          </Space>
        ),
      },
      {
        title: t('program:assigned_experts'),
        key: 'slots',
        width: 160,
        render: (_, r) => {
          const acceptedCount = r.assignedExperts.filter((e) => e.status === 'accepted').length;
          const pendingCount = r.assignedExperts.filter((e) => e.status === 'pending').length;

          return (
            <Space direction="vertical" size={2}>
              <Text strong>
                {acceptedCount} {t('program:status_accepted_short')}
              </Text>
              {pendingCount > 0 && (
                <Tag color="warning" style={{ margin: 0, fontSize: 11 }}>
                  {t('program:pending_response', { count: pendingCount })}
                </Tag>
              )}
            </Space>
          );
        },
      },
      {
        title: t('common:actions'),
        key: 'action',
        width: 100,
        align: 'center',
        render: (_, r) => (
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined style={{ color: '#040404' }} />}
            onClick={() => setSelectedSchedule(r)}
          ></Button>
        ),
      },
    ];

    // Cell render cho Calendar view
    const dateCellRender = (value: Dayjs) => {
      const dateStr = value.format('YYYY-MM-DD');
      const listData = filteredAdminSchedules.filter((s) => {
        return dateStr >= s.startDate && dateStr <= s.endDate;
      });

      return (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {listData.map((item) => (
            <li key={item.id} style={{ marginBottom: 2 }}>
              <Badge
                status={item.assignmentType === 'direct' ? 'processing' : 'warning'}
                text={
                  <span
                    style={{ fontSize: 11, cursor: 'pointer', color: '#1677ff' }}
                    onClick={() => setSelectedSchedule(item)}
                  >
                    {item.title}
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      );
    };

    return (
      <Card
        bordered={false}
        style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <Space wrap size={16}>
            <Space>
              <Text strong>{t('common:status')}:</Text>
              <Segmented
                value={adminStatusFilter}
                onChange={(v) => setAdminStatusFilter(v as string)}
                options={[
                  /* Tất cả (${adminScheduleCounts.all}) */
                  { label: `${t('common:all')} (${adminScheduleCounts.all})`, value: 'all' },
                  /* Đang diễn ra (${adminScheduleCounts.ongoing}) */
                  {
                    label: `${t('program:status_ongoing')} (${adminScheduleCounts.ongoing})`,
                    value: 'ongoing',
                  },
                  /* Đã kết thúc (${adminScheduleCounts.completed}) */
                  {
                    label: `${t('program:status_completed')} (${adminScheduleCounts.completed})`,
                    value: 'completed',
                  },
                  {
                    label: `${t('program:status_upcoming')} (${adminScheduleCounts.upcoming})`,
                    value: 'upcoming',
                  },
                ]}
              />
            </Space>

            <Space>
              <Text strong>{t('program:view_mode_label')}</Text>
              <Segmented
                value={adminViewMode}
                onChange={(v) => setAdminViewMode(v as 'list' | 'calendar')}
                options={[
                  {
                    label: t('program:view_mode_list'),
                    value: 'list',
                    icon: <UnorderedListOutlined />,
                  },
                  {
                    label: t('program:view_mode_calendar'),
                    value: 'calendar',
                    icon: <CalendarOutlined />,
                  },
                ]}
              />
            </Space>
          </Space>

          <Text type="secondary" style={{ fontSize: 13 }}>
            {t('program:showing_programs', {
              filtered: filteredAdminSchedules.length,
              total: adminSchedules.length,
            })}
          </Text>
        </div>

        {adminViewMode === 'list' ? (
          <Table<ScheduleItem>
            rowKey="id"
            columns={adminColumns}
            dataSource={filteredAdminSchedules}
            loading={isLoadingAdminSchedules}
            pagination={{ pageSize: 10, showTotal: (tot) => `Total: ${tot}` }}
          />
        ) : (
          <Calendar cellRender={dateCellRender} />
        )}
      </Card>
    );
  };

  // ======================== GIAO DIỆN CHUYÊN GIA (USER) ========================
  const renderUserView = () => {
    // 1. Cột bảng Lời mời tham gia (Mục mới - Module 6)
    const invitationColumns: ColumnsType<ScheduleItem> = [
      {
        title: t('common:stt'),
        key: 'stt',
        width: 60,
        align: 'center',
        render: (_, __, i) => i + 1,
      },
      {
        title: t('program:program_name'),
        dataIndex: 'title',
        key: 'title',
        render: (title: string, r) => (
          <Space direction="vertical" size={2}>
            <Text strong style={{ color: '#1677ff', fontSize: 14 }}>
              {title}
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {r.description || '—'} • {t('common:code')}: {r.id}
            </Text>
          </Space>
        ),
      },
      {
        title: t('program:time_range'),
        key: 'dates',
        width: 180,
        render: (_, r) => {
          const diffDays = dayjs(r.endDate).diff(dayjs(r.startDate), 'day') + 1;
          return (
            <Space direction="vertical" size={0}>
              <Text style={{ fontSize: 13, fontWeight: 500 }}>
                {formatDate(r.startDate, i18n.language)} - {formatDate(r.endDate, i18n.language)}
              </Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {t('program:duration_label')}:{' '}
                <strong>{t('program:duration_days', { days: diffDays })}</strong>
              </Text>
            </Space>
          );
        },
      },
      {
        title: t('program:col_format_location'),
        key: 'format',
        width: 170,
        render: (_, r) => (
          <Space direction="vertical" size={2}>
            <Space size={4} wrap>
              <Tag color={r.format === 'online' ? 'blue' : 'green'}>
                {r.format === 'online' ? t('program:format_online') : t('program:format_offline')}
              </Tag>
              {r.city && <Tag color="cyan">{r.city}</Tag>}
            </Space>
            <Text ellipsis style={{ maxWidth: 150, fontSize: 12 }}>
              {r.format === 'online' ? r.onlineLink || 'Link' : r.location || '—'}
            </Text>
          </Space>
        ),
      },
      {
        title: t('program:invited_by', { name: '' }).replace(': ', ''),
        key: 'invitedBy',
        width: 150,
        render: (_, r) => {
          const myAssign = r.assignedExperts.find((e) => e.expertId === myExpertProfile?.id);
          return (
            <Space direction="vertical" size={0}>
              <Text strong>{myAssign?.invitedBy || 'Admin'}</Text>
              {myAssign?.invitedAt && (
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {formatDateTime(myAssign.invitedAt, i18n.language)}
                </Text>
              )}
            </Space>
          );
        },
      },
      {
        title: t('common:invitation'),
        key: 'action',
        width: 180,
        align: 'center',
        render: (_, r) => (
          <Space size={8}>
            <Popconfirm
              title={t('common:accept')}
              description={t('program:review_approve_confirm', {
                name: myExpertProfile?.expertName || '',
                program: r.title,
              })}
              onConfirm={() => handleAcceptInvite(r.id, r.title)}
              okText={t('common:accept')}
              cancelText={t('common:cancel')}
            >
              <Button
                type="primary"
                size="small"
                icon={<CheckOutlined />}
                loading={respondInvitationMutation.isPending}
              >
                {t('common:accept')}
              </Button>
            </Popconfirm>

            <Button
              danger
              size="small"
              icon={<CloseOutlined />}
              onClick={() => {
                setDecliningInvite({ scheduleId: r.id, title: r.title });
                setDeclineReasonText('');
              }}
            >
              {t('common:decline')}
            </Button>
          </Space>
        ),
      },
    ];

    // 2. Cột bảng Lịch mở (Đổi text thành Chương trình mở)
    const openScheduleColumns: ColumnsType<ScheduleItem> = [
      {
        title: t('common:stt'),
        key: 'stt',
        width: 60,
        align: 'center',
        render: (_, __, i) => i + 1,
      },
      {
        title: t('program:program_name'),
        dataIndex: 'title',
        key: 'title',
        render: (title: string, r) => {
          const isToday =
            dayjs().isSame(r.startDate, 'day') ||
            (dayjs().isAfter(r.startDate) && dayjs().isBefore(r.endDate));
          const daysUntil = dayjs(r.startDate).diff(dayjs(), 'day');
          const isUpcoming = daysUntil >= 0 && daysUntil <= 7;

          return (
            <Space direction="vertical" size={2}>
              <Space wrap size={6}>
                <Text strong style={{ color: '#1677ff', fontSize: 14 }}>
                  {title}
                </Text>
                {isToday && <Tag color="error">{t('program:today')}</Tag>}
                {!isToday && isUpcoming && (
                  <Tag color="warning">
                    {t('program:status_upcoming')} (
                    {daysUntil === 0
                      ? t('program:tomorrow')
                      : t('program:in_days', { days: daysUntil })}
                    )
                  </Tag>
                )}
              </Space>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {r.description || '—'} • {t('common:code')}: {r.id}
              </Text>
            </Space>
          );
        },
      },
      {
        title: t('program:time_range'),
        key: 'dates',
        width: 180,
        render: (_, r) => {
          const diffDays = dayjs(r.endDate).diff(dayjs(r.startDate), 'day') + 1;
          return (
            <Space direction="vertical" size={0}>
              <Text style={{ fontSize: 13, fontWeight: 500 }}>
                {formatDate(r.startDate, i18n.language)} - {formatDate(r.endDate, i18n.language)}
              </Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {t('program:duration_label')}:{' '}
                <strong>{t('program:duration_days', { days: diffDays })}</strong>
              </Text>
            </Space>
          );
        },
      },
      {
        title: t('program:col_progress'),
        key: 'progress',
        width: 170,
        render: (_, r) => renderProgressBarAndStatus(r.startDate, r.endDate),
      },
      {
        title: t('program:col_format_location'),
        key: 'format',
        width: 160,
        render: (_, r) => (
          <Space direction="vertical" size={2}>
            <Space size={4} wrap>
              <Tag color={r.format === 'online' ? 'blue' : 'green'}>
                {r.format === 'online' ? t('program:format_online') : t('program:format_offline')}
              </Tag>
              {r.city && <Tag color="cyan">{r.city}</Tag>}
            </Space>
            <Text ellipsis style={{ maxWidth: 140, fontSize: 12 }}>
              {r.format === 'online' ? r.onlineLink || 'Link' : r.location || '—'}
            </Text>
          </Space>
        ),
      },
      {
        title: t('common:codes'),
        key: 'reqs',
        width: 160,
        render: (_, r) => (
          <Space size={[4, 4]} wrap>
            {r.requiredCodes && r.requiredCodes.length > 0 ? (
              r.requiredCodes.map((c: string) => (
                <Tag key={c} color="purple">
                  {c}
                </Tag>
              ))
            ) : (
              <Text type="secondary">{t('program:all_experts')}</Text>
            )}
          </Space>
        ),
      },
      {
        title: t('program:max_participants'),
        key: 'slots',
        width: 120,
        render: (_, r) => {
          const accepted = r.assignedExperts.filter((e) => e.status === 'accepted').length;
          return (
            <Text strong>
              {accepted} / {r.slotsNeeded}
            </Text>
          );
        },
      },
      {
        title: t('common:actions'),
        key: 'action',
        width: 120,
        align: 'center',
        render: (_, r) => {
          const check = canApplyToSchedule(r);
          return (
            <Tooltip title={check.reason}>
              <Button
                type="primary"
                size="small"
                icon={<SendOutlined />}
                disabled={!check.eligible}
                onClick={() => setApplySchedule(r)}
              >
                {t('program:apply_button')}
              </Button>
            </Tooltip>
          );
        },
      },
    ];

    // 3. Cột bảng Đơn ứng tuyển của tôi
    const applicationColumns: ColumnsType<TeachingApplication> = [
      {
        title: t('common:stt'),
        key: 'stt',
        width: 60,
        align: 'center',
        render: (_, __, i) => i + 1,
      },
      {
        title: t('program:col_program'),
        dataIndex: 'scheduleTitle',
        key: 'scheduleTitle',
        render: (title: string, r) => (
          <Space direction="vertical" size={2}>
            <Text strong>{title}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {t('common:code')}: {r.id} • {t('program:col_program')}: {r.scheduleId}
            </Text>
          </Space>
        ),
      },
      {
        title: t('program:time_range'),
        key: 'dates',
        width: 180,
        render: (_, r) => (
          <Text style={{ fontSize: 13 }}>
            {formatDate(r.scheduleStartDate, i18n.language)} -{' '}
            {formatDate(r.scheduleEndDate, i18n.language)}
          </Text>
        ),
      },
      {
        title: t('common:role'),
        dataIndex: 'appliedRole',
        key: 'appliedRole',
        width: 160,
        render: (role: string) => <Tag color="purple">{role}</Tag>,
      },
      {
        title: t('program:col_applied_at'),
        dataIndex: 'createdAt',
        key: 'createdAt',
        width: 140,
        render: (d: string) => formatDateTime(d, i18n.language),
      },
      {
        title: t('common:status'),
        dataIndex: 'status',
        key: 'status',
        width: 140,
        render: (st: string, r) => {
          if (st === 'approved') return <Tag color="success">{t('program:approved_status')}</Tag>;
          if (st === 'rejected') {
            return (
              <Tooltip title={r.rejectionReason}>
                <Tag color="error">{t('program:rejected_status')}</Tag>
              </Tooltip>
            );
          }
          if (st === 'cancelled') return <Tag color="default">{t('common:cancel')}</Tag>;
          return <Tag color="processing">{t('common:pending')}</Tag>;
        },
      },
      {
        title: t('program:reject_reason_note'),
        dataIndex: 'rejectionReason',
        key: 'rejectionReason',
        ellipsis: true,
        render: (reason?: string) =>
          reason ? <Text type="danger">{reason}</Text> : <Text type="secondary">—</Text>,
      },
      {
        title: t('common:actions'),
        key: 'action',
        width: 110,
        align: 'center',
        render: (_, r) => {
          if (r.status === 'pending') {
            return (
              <Popconfirm
                title={t('program:cancel_apply_button')}
                description={t('program:cancel_apply_confirm')}
                onConfirm={() => handleCancelApplication(r.id)}
                okText={t('common:confirm')}
                cancelText={t('common:cancel')}
              >
                <Button danger type="link" size="small">
                  {t('program:cancel_apply_button')}
                </Button>
              </Popconfirm>
            );
          }
          return <Text type="secondary">—</Text>;
        },
      },
    ];

    // 4. Cột bảng Chương trình được phân công chính thức của tôi
    const myScheduleColumns: ColumnsType<ScheduleItem> = [
      {
        title: t('common:stt'),
        key: 'stt',
        width: 60,
        align: 'center',
        render: (_, __, i) => i + 1,
      },
      {
        title: t('program:program_name'),
        dataIndex: 'title',
        key: 'title',
        render: (titleText: string, r) => {
          const isToday =
            dayjs().isSame(r.startDate, 'day') ||
            (dayjs().isAfter(r.startDate) && dayjs().isBefore(r.endDate));
          const daysUntil = dayjs(r.startDate).diff(dayjs(), 'day');
          const isUpcoming = daysUntil >= 0 && daysUntil <= 7;

          return (
            <Space direction="vertical" size={2}>
              <Space wrap size={6}>
                <Text strong style={{ fontSize: 14 }}>
                  {titleText}
                </Text>
                {isToday && <Tag color="error">{t('program:today')}</Tag>}
                {!isToday && isUpcoming && (
                  <Tag color="warning">
                    {t('program:status_upcoming')} (
                    {daysUntil === 0
                      ? t('program:tomorrow')
                      : t('program:in_days', { days: daysUntil })}
                    )
                  </Tag>
                )}
              </Space>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {t('common:code')}: {r.id}
              </Text>
            </Space>
          );
        },
      },
      {
        title: t('program:time_range'),
        key: 'dates',
        width: 190,
        render: (_, r) => {
          const diffDays = dayjs(r.endDate).diff(dayjs(r.startDate), 'day') + 1;
          return (
            <Space direction="vertical" size={0}>
              <Text style={{ fontSize: 13, fontWeight: 500 }}>
                {formatDate(r.startDate, i18n.language)} - {formatDate(r.endDate, i18n.language)}
              </Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {t('program:duration_label')}:{' '}
                <strong>{t('program:duration_days', { days: diffDays })}</strong>
              </Text>
            </Space>
          );
        },
      },
      {
        title: t('program:col_progress'),
        key: 'progress',
        width: 170,
        render: (_, r) => renderProgressBarAndStatus(r.startDate, r.endDate),
      },
      {
        title: t('program:col_format_location'),
        key: 'format',
        width: 200,
        render: (_, r) => (
          <Space direction="vertical" size={2}>
            <Tag color={r.format === 'online' ? 'blue' : 'green'}>
              {r.format === 'online' ? t('program:format_online') : t('program:format_offline')}
            </Tag>
            {r.format === 'online' ? (
              r.onlineLink ? (
                <a href={r.onlineLink} target="_blank" rel="noreferrer">
                  <LinkOutlined /> Link
                </a>
              ) : (
                <Text type="secondary">—</Text>
              )
            ) : (
              <Text style={{ fontSize: 12 }}>
                <EnvironmentOutlined /> {r.location || '—'}
              </Text>
            )}
          </Space>
        ),
      },
      {
        title: t('common:role'),
        key: 'myRole',
        width: 160,
        render: (_, r) => {
          const assign = r.assignedExperts.find((e) => e.expertId === myExpertProfile?.id);
          return <Tag color="purple">{assign?.role || t('common:experts')}</Tag>;
        },
      },
    ];

    // Kiểm tra hồ sơ chưa hoàn thiện
    const isProfileIncomplete =
      !myExpertProfile ||
      !myExpertProfile.expertName ||
      !myExpertProfile.phone ||
      !myExpertProfile.email ||
      !myExpertProfile.contract ||
      !myExpertProfile.specialization ||
      myExpertProfile.specialization.length === 0;

    const initialTab =
      searchParams.get('tab') === 'invitations'
        ? 'invitations'
        : myInvitations.length > 0
          ? 'invitations'
          : myAssignedSchedules.length > 0
            ? 'my-schedules'
            : 'open';

    return (
      <Card
        bordered={false}
        style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)' }}
      >
        {isProfileIncomplete && (
          <Alert
            type="warning"
            showIcon
            closable
            message={t('profile:incomplete_banner_title')}
            description={
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginTop: 4,
                }}
              >
                <span>{t('profile:incomplete_banner_desc')}</span>
                <Button
                  size="small"
                  type="primary"
                  ghost
                  icon={<UserOutlined />}
                  onClick={() => navigate('/me')}
                >
                  {t('profile:update_profile_now')}
                </Button>
              </div>
            }
            style={{ marginBottom: 16 }}
          />
        )}

        <Tabs
          defaultActiveKey={initialTab}
          items={[
            {
              key: 'invitations',
              label: (
                <Badge count={myInvitations.length} size="small" offset={[10, 0]}>
                  <span>
                    <MailOutlined /> {t('program:tab_invitations')} ({myInvitations.length})
                  </span>
                </Badge>
              ),
              children: (
                <div style={{ paddingTop: 8 }}>
                  <Paragraph type="secondary" style={{ marginBottom: 16 }}>
                    {t('program:invitation_banner_desc')}
                  </Paragraph>
                  <Table<ScheduleItem>
                    rowKey="id"
                    columns={invitationColumns}
                    dataSource={myInvitations}
                    loading={isLoadingMyInvitations}
                    pagination={{ pageSize: 10 }}
                    locale={{
                      emptyText: <Empty description={t('program:empty_invitations')} />,
                    }}
                  />
                </div>
              ),
            },
            {
              key: 'my-schedules',
              label: (
                <span>
                  <CheckCircleOutlined /> {t('program:tab_my_programs')} (
                  {myAssignedSchedules.length})
                </span>
              ),
              children: (
                <div style={{ paddingTop: 8 }}>
                  <Table<ScheduleItem>
                    rowKey="id"
                    columns={myScheduleColumns}
                    dataSource={myAssignedSchedules}
                    loading={isLoadingMyAssigned}
                    pagination={{ pageSize: 10 }}
                    locale={{
                      emptyText: <Empty description={t('program:empty_my_programs')} />,
                    }}
                  />
                </div>
              ),
            },
            {
              key: 'open',
              label: (
                <span>
                  <CalendarOutlined /> {t('common:open_programs')} ({processedOpenSchedules.length})
                </span>
              ),
              children: (
                <div style={{ paddingTop: 8 }}>
                  <Paragraph type="secondary" style={{ marginBottom: 16 }}>
                    {t('program:open_programs_banner_desc')}
                  </Paragraph>

                  {/* Bộ lọc tìm kiếm */}
                  <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
                    <Col xs={24} sm={16} md={12}>
                      <Input
                        placeholder={t('program:search_open_placeholder')}
                        allowClear
                        value={userKeyword}
                        onChange={(e) => setUserKeyword(e.target.value)}
                      />
                    </Col>
                    <Col xs={24} sm={8} md={6}>
                      <Select
                        style={{ width: '100%' }}
                        value={userFormatFilter}
                        onChange={(val) => setUserFormatFilter(val)}
                        options={[
                          { label: t('program:format_all'), value: 'all' },
                          { label: t('program:format_online'), value: 'online' },
                          { label: t('program:format_offline'), value: 'offline' },
                        ]}
                      />
                    </Col>
                  </Row>

                  <Table<ScheduleItem>
                    rowKey="id"
                    columns={openScheduleColumns}
                    dataSource={processedOpenSchedules}
                    loading={isLoadingOpenSchedules}
                    pagination={{ pageSize: 10, showSizeChanger: true }}
                    locale={{
                      emptyText: (
                        <Empty
                          description={t('program:empty_open_programs')}
                          style={{ padding: '24px 0' }}
                        >
                          {(userKeyword || userFormatFilter !== 'all') && (
                            <Button
                              onClick={() => {
                                setUserKeyword('');
                                setUserFormatFilter('all');
                              }}
                            >
                              {t('program:reset_filter')}
                            </Button>
                          )}
                        </Empty>
                      ),
                    }}
                  />
                </div>
              ),
            },
            {
              key: 'my-apps',
              label: (
                <span>
                  <SendOutlined /> {t('program:tab_my_apps')} ({myApplications.length})
                </span>
              ),
              children: (
                <div style={{ paddingTop: 8 }}>
                  <Table<TeachingApplication>
                    rowKey="id"
                    columns={applicationColumns}
                    dataSource={myApplications}
                    loading={isLoadingMyApps}
                    pagination={{ pageSize: 10 }}
                    locale={{ emptyText: <Empty description={t('program:empty_my_apps')} /> }}
                  />
                </div>
              ),
            },
          ]}
        />
      </Card>
    );
  };

  // Helper lọc danh sách chuyên gia trong modal chi tiết
  const filteredDetailExperts = useMemo(() => {
    if (!currentSelectedSchedule) return [];
    const list = currentSelectedSchedule.assignedExperts || [];
    if (detailExpertStatusFilter === 'all') return list;
    return list.filter((e) => e.status === detailExpertStatusFilter);
  }, [currentSelectedSchedule, detailExpertStatusFilter]);

  // Các chuyên gia có thể mời thêm (loại trừ các chuyên gia đang pending hoặc accepted)
  const availableExpertsToInvite = useMemo(() => {
    if (!currentSelectedSchedule) {
      return allExperts.map((exp) => ({ ...exp, isOccupied: false }));
    }
    const occupiedExpertIds = currentSelectedSchedule.assignedExperts
      .filter((e) => e.status === 'pending' || e.status === 'accepted')
      .map((e) => e.expertId);

    return allExperts.map((exp) => ({
      ...exp,
      isOccupied: occupiedExpertIds.includes(exp.id),
    }));
  }, [allExperts, currentSelectedSchedule]);

  const selectedScheduleProgress = useMemo(() => {
    if (!currentSelectedSchedule) return null;
    return calculateScheduleProgress(
      currentSelectedSchedule.startDate,
      currentSelectedSchedule.endDate,
    );
  }, [currentSelectedSchedule]);

  const isSelectedScheduleEnded = selectedScheduleProgress?.statusKey === 'completed';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Tiêu đề & Action Bar */}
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
            {isExpertUser ? t('program:user_page_title') : t('program:admin_page_title')}
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {isExpertUser ? t('program:user_page_subtitle') : t('program:admin_page_subtitle')}
          </Text>
        </div>

        <Space>
          {isAdminOrSuper && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setIsCreateModalOpen(true)}
            ></Button>
          )}
        </Space>
      </div>

      {/* Nội dung theo vai trò */}
      {isExpertUser ? renderUserView() : renderAdminView()}

      {/* ================= MODAL TẠO CHƯƠNG TRÌNH (ADMIN) ================= */}
      <Modal
        title={
          <Space>
            <CalendarOutlined style={{ color: '#1677ff' }} />
            <span>Thêm mới</span>
          </Space>
        }
        open={isCreateModalOpen}
        onCancel={() => {
          setIsCreateModalOpen(false);
          setSelectedTeamId(undefined);
          setCheckedExpertIds([]);
        }}
        footer={null}
        width={720}
        destroyOnClose
      >
        <Form
          form={createForm}
          layout="vertical"
          onFinish={handleFinishCreate}
          initialValues={{
            format: 'offline',
            startDate: dayjs().add(2, 'day'),
            endDate: dayjs().add(5, 'day'),
          }}
          style={{ marginTop: 16 }}
        >
          <Form.Item
            label="Tên"
            name="title"
            rules={[{ required: true, message: 'Vui lòng nhập tên chương trình!' }]}
          >
            <Input
              placeholder="Ví dụ: Đánh giá ISO 9001 tại Nhà máy Thép Hòa Phát..."
              size="large"
            />
          </Form.Item>

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                label="Ngày bắt đầu"
                name="startDate"
                rules={[{ required: true, message: 'Vui lòng chọn ngày bắt đầu!' }]}
              >
                <DatePicker
                  style={{ width: '100%' }}
                  size="large"
                  format="DD/MM/YYYY"
                  placeholder="Chọn ngày bắt đầu"
                />
              </Form.Item>
            </Col>

            <Col xs={24} md={12}>
              <Form.Item
                label="Ngày kết thúc"
                name="endDate"
                dependencies={['startDate']}
                rules={[
                  { required: true, message: 'Vui lòng chọn ngày kết thúc!' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      const start = getFieldValue('startDate');
                      if (
                        !value ||
                        !start ||
                        dayjs(value).isSame(dayjs(start), 'day') ||
                        dayjs(value).isAfter(dayjs(start))
                      ) {
                        return Promise.resolve();
                      }
                      return Promise.reject(
                        new Error('Ngày kết thúc phải lớn hơn hoặc bằng Ngày bắt đầu!'),
                      );
                    },
                  }),
                ]}
              >
                <DatePicker
                  style={{ width: '100%' }}
                  size="large"
                  format="DD/MM/YYYY"
                  placeholder="Chọn ngày kết thúc"
                  disabledDate={(current) => {
                    const start = createForm.getFieldValue('startDate');
                    return start ? current && current < dayjs(start).startOf('day') : false;
                  }}
                />
              </Form.Item>
            </Col>
          </Row>

          {/* Hiển thị tự tính: Thời lượng X ngày */}
          {formDurationDays !== null && formDurationDays > 0 && (
            <Alert
              type="info"
              showIcon
              message={
                <Space>
                  <span>Thời lượng chương trình:</span>
                  <strong style={{ color: '#1677ff', fontSize: 15 }}>
                    {formDurationDays} ngày
                  </strong>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    (Từ {formStartDate?.format('DD/MM/YYYY')} đến{' '}
                    {formEndDate?.format('DD/MM/YYYY')})
                  </Text>
                </Space>
              }
              style={{ marginBottom: 16, borderRadius: 8 }}
            />
          )}

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item label="Hình thức" name="format" rules={[{ required: true }]}>
                <Radio.Group
                  onChange={(e) => setCreateFormat(e.target.value)}
                  value={createFormat}
                  buttonStyle="solid"
                >
                  <Radio.Button value="offline">Trực tiếp (Offline)</Radio.Button>
                  <Radio.Button value="online">Trực tuyến (Online)</Radio.Button>
                </Radio.Group>
              </Form.Item>
            </Col>

            <Col xs={24} md={12}>
              <Form.Item
                label={t('program:city')}
                name="city"
                rules={
                  createFormat === 'offline'
                    ? [{ required: true, message: t('program:city_required') }]
                    : []
                }
              >
                <Select
                  placeholder={t('program:city_placeholder')}
                  showSearch
                  allowClear
                  options={VIETNAM_CITIES.map((c) => ({ label: c, value: c }))}
                  filterOption={(input, option) =>
                    (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
                  }
                />
              </Form.Item>
            </Col>
          </Row>

          {createFormat === 'offline' ? (
            <Form.Item
              label="Địa điểm"
              name="location"
              rules={[{ required: true, message: 'Vui lòng nhập địa điểm tổ chức!' }]}
            >
              <Input placeholder="Ví dụ: KCN Phố Nối A, Hưng Yên hoặc Văn phòng Hà Nội" />
            </Form.Item>
          ) : (
            <Form.Item
              label="Đường dẫn phòng học / Họp trực tuyến"
              name="onlineLink"
              rules={[{ required: true, message: 'Vui lòng nhập link trực tuyến!' }]}
            >
              <Input placeholder="Ví dụ: https://meet.google.com/abc-defg-hij hoặc Zoom link" />
            </Form.Item>
          )}

          <Divider style={{ margin: '12px 0 16px' }} />

          {/* Chọn nhóm chuyên gia (Client-side teams) */}
          <Form.Item
            label={t('program:select_expert_team')}
            required
            help={teams.length === 0 ? t('program:no_teams_available') : undefined}
            validateStatus={teams.length === 0 ? 'warning' : undefined}
          >
            <Select
              placeholder={t('program:select_expert_team_placeholder')}
              value={selectedTeamId}
              onChange={handleSelectTeamChange}
              options={teams.map((tm) => {
                const hasUnassigned = tm.members?.some((m) => !m.role || !m.role.trim());
                return {
                  label: `${tm.name} (${tm.expertIds.length} ${t('common:experts').toLowerCase()})${hasUnassigned ? ` - [${t('program:team_has_unassigned_roles_tag')}]` : ''}`,
                  value: tm.id,
                };
              })}
              allowClear
              onClear={() => handleSelectTeamChange(undefined)}
            />
          </Form.Item>

          {selectedTeamId && (
            <div style={{ marginBottom: 16 }}>
              {currentTeamValidExperts.length === 0 ? (
                <Alert
                  type="warning"
                  showIcon
                  message={t('program:empty_team_warning')}
                  style={{ borderRadius: 6 }}
                />
              ) : (
                <div
                  style={{
                    border: '1px solid #d9d9d9',
                    borderRadius: 8,
                    padding: '12px 14px',
                    background: '#fafafa',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 10,
                      paddingBottom: 8,
                      borderBottom: '1px solid #f0f0f0',
                    }}
                  >
                    <Checkbox
                      indeterminate={
                        checkedExpertIds.length > 0 &&
                        checkedExpertIds.length < currentTeamValidExperts.length
                      }
                      checked={
                        checkedExpertIds.length > 0 &&
                        checkedExpertIds.length === currentTeamValidExperts.length
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setCheckedExpertIds(currentTeamValidExperts.map((exp) => exp.id));
                        } else {
                          setCheckedExpertIds([]);
                        }
                      }}
                    >
                      <strong>{t('program:select_all')}</strong>
                    </Checkbox>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {t('program:selected_experts_count', {
                        count: checkedExpertIds.length,
                        total: currentTeamValidExperts.length,
                      })}
                    </Text>
                  </div>

                  <div
                    style={{
                      maxHeight: 260,
                      overflowY: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    {currentTeamValidExperts.map((exp) => {
                      const isChecked = checkedExpertIds.includes(exp.id);
                      const roleValue = planMemberRoles[exp.id];
                      const isMissingRole = isChecked && (!roleValue || !roleValue.trim());

                      return (
                        <div
                          key={exp.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '6px 10px',
                            borderRadius: 6,
                            background: isChecked ? '#fff' : 'transparent',
                            border: isMissingRole ? '1px solid #ff4d4f' : '1px solid #e8e8e8',
                            gap: 12,
                          }}
                        >
                          <Checkbox
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setCheckedExpertIds((prev) => [...prev, exp.id]);
                              } else {
                                setCheckedExpertIds((prev) => prev.filter((id) => id !== exp.id));
                              }
                            }}
                            style={{ flex: 1 }}
                          >
                            <Space direction="vertical" size={0}>
                              <span style={{ fontSize: 13, fontWeight: 500 }}>
                                {exp.expertName}
                              </span>
                              <Text type="secondary" style={{ fontSize: 11 }}>
                                ID: {exp.id}
                              </Text>
                            </Space>
                          </Checkbox>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                              {t('program:col_team_role')}:
                            </Text>
                            <Select
                              placeholder={t('program:select_role_placeholder')}
                              value={roleValue || undefined}
                              onChange={(val) => handlePlanMemberRoleChange(exp.id, val || '')}
                              options={TEAM_ROLE_OPTIONS}
                              disabled={!isChecked}
                              status={isMissingRole ? 'error' : undefined}
                              style={{ width: 140 }}
                              size="small"
                              allowClear
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {hasMissingPlanRole && (
                    <Alert
                      type="warning"
                      showIcon
                      message={t('program:missing_role_warning')}
                      style={{ marginTop: 10, borderRadius: 6 }}
                    />
                  )}
                </div>
              )}
            </div>
          )}

          <Form.Item label="Ghi chú / Yêu cầu chi tiết" name="description">
            <Input.TextArea
              rows={3}
              placeholder="Nội dung tóm tắt kế hoạch, tài liệu cần chuẩn bị..."
            />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 24 }}>
            <Button
              onClick={() => {
                setIsCreateModalOpen(false);
                setSelectedTeamId(undefined);
                setCheckedExpertIds([]);
                setPlanMemberRoles({});
              }}
            >
              Hủy bỏ
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={isCreating}
              disabled={!selectedTeamId || checkedExpertIds.length === 0 || hasMissingPlanRole}
            >
              Tạo chương trình
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ================= MODAL CHI TIẾT CHƯƠNG TRÌNH (ADMIN) ================= */}
      <Modal
        title={
          <Space>
            <CalendarOutlined style={{ color: '#1677ff' }} />
            <span>Chi tiết chương trình: {currentSelectedSchedule?.title}</span>
          </Space>
        }
        open={!!currentSelectedSchedule}
        onCancel={() => setSelectedSchedule(null)}
        footer={[
          <Button key="close" type="primary" onClick={() => setSelectedSchedule(null)}>
            Đóng
          </Button>,
        ]}
        width={850}
      >
        {currentSelectedSchedule && selectedScheduleProgress && (
          <Tabs
            defaultActiveKey="info"
            items={[
              {
                key: 'info',
                label: `${t('common:detail')} & ${t('program:col_progress')}`,
                children: (
                  <div style={{ marginTop: 8 }}>
                    {/* Banner tiến trình theo thời gian */}
                    <Card
                      size="small"
                      style={{
                        marginBottom: 16,
                        background: '#fafafa',
                        borderRadius: 8,
                        border: '1px solid #f0f0f0',
                      }}
                    >
                      <Row gutter={[16, 12]} align="middle">
                        <Col xs={24} sm={12}>
                          <Space direction="vertical" size={2}>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                              {t('program:status_auto')}:
                            </Text>
                            <Space size={8}>
                              <Tag
                                color={
                                  selectedScheduleProgress.statusKey === 'completed'
                                    ? 'default'
                                    : selectedScheduleProgress.statusKey === 'ongoing'
                                      ? 'green'
                                      : 'blue'
                                }
                                style={{ fontSize: 13, padding: '2px 10px', fontWeight: 600 }}
                              >
                                {selectedScheduleProgress.statusKey === 'completed'
                                  ? t('program:status_completed')
                                  : selectedScheduleProgress.statusKey === 'ongoing'
                                    ? t('program:status_ongoing')
                                    : t('program:status_upcoming')}
                              </Tag>
                              <Text strong style={{ fontSize: 16 }}>
                                {selectedScheduleProgress.percent}%
                              </Text>
                            </Space>
                          </Space>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Progress
                            percent={selectedScheduleProgress.percent}
                            status={
                              selectedScheduleProgress.statusKey === 'completed'
                                ? 'normal'
                                : 'active'
                            }
                            strokeColor={
                              selectedScheduleProgress.statusKey === 'completed'
                                ? '#8c8c8c'
                                : selectedScheduleProgress.statusKey === 'ongoing'
                                  ? '#52c41a'
                                  : '#1677ff'
                            }
                          />
                        </Col>
                      </Row>
                    </Card>

                    <Descriptions bordered size="small" column={1}>
                      <Descriptions.Item label={t('program:program_name')}>
                        <strong>{currentSelectedSchedule.title}</strong> ({t('common:code')}:{' '}
                        {currentSelectedSchedule.id})
                      </Descriptions.Item>
                      <Descriptions.Item label={t('program:time_range')}>
                        {formatDate(currentSelectedSchedule.startDate, i18n.language)} -{' '}
                        {formatDate(currentSelectedSchedule.endDate, i18n.language)} (
                        <strong>
                          {t('program:duration_days', { days: selectedScheduleProgress.totalDays })}
                        </strong>
                        )
                      </Descriptions.Item>
                      <Descriptions.Item label={t('program:col_format_location')}>
                        <Tag color={currentSelectedSchedule.format === 'online' ? 'blue' : 'green'}>
                          {currentSelectedSchedule.format === 'online'
                            ? t('program:format_online')
                            : t('program:format_offline')}
                        </Tag>
                      </Descriptions.Item>
                      {currentSelectedSchedule.city && (
                        <Descriptions.Item label={t('program:city')}>
                          <Tag color="cyan" style={{ fontSize: 13, fontWeight: 500 }}>
                            {currentSelectedSchedule.city}
                          </Tag>
                        </Descriptions.Item>
                      )}
                      <Descriptions.Item
                        label={
                          currentSelectedSchedule.format === 'online'
                            ? 'Link'
                            : t('program:location')
                        }
                      >
                        {currentSelectedSchedule.format === 'online'
                          ? currentSelectedSchedule.onlineLink || '—'
                          : currentSelectedSchedule.location || '—'}
                      </Descriptions.Item>
                      <Descriptions.Item label={t('program:assigned_experts')}>
                        <Space size={8} wrap>
                          <Tag color="success" style={{ fontWeight: 600 }}>
                            {
                              currentSelectedSchedule.assignedExperts.filter(
                                (e) => e.status === 'accepted',
                              ).length
                            }{' '}
                            {t('program:status_accepted_short')}
                          </Tag>
                          <span>·</span>
                          <Tag color="warning" style={{ fontWeight: 600 }}>
                            {
                              currentSelectedSchedule.assignedExperts.filter(
                                (e) => e.status === 'pending',
                              ).length
                            }{' '}
                            {t('program:status_pending_short')}
                          </Tag>
                          <span>·</span>
                          <Tag color="error" style={{ fontWeight: 600 }}>
                            {
                              currentSelectedSchedule.assignedExperts.filter(
                                (e) => e.status === 'declined',
                              ).length
                            }{' '}
                            {t('program:status_declined_short')}
                          </Tag>
                        </Space>
                      </Descriptions.Item>
                      <Descriptions.Item label={t('common:description')}>
                        {currentSelectedSchedule.description || '—'}
                      </Descriptions.Item>
                    </Descriptions>
                  </div>
                ),
              },
              {
                key: 'experts',
                label: `${t('program:assigned_experts')} (${currentSelectedSchedule.assignedExperts.length})`,
                children: (
                  <div style={{ paddingTop: 8 }}>
                    {/* Thống kê lời mời & Bộ lọc nhanh theo trạng thái */}
                    {(() => {
                      const accCount = currentSelectedSchedule.assignedExperts.filter(
                        (e) => e.status === 'accepted',
                      ).length;
                      const pendCount = currentSelectedSchedule.assignedExperts.filter(
                        (e) => e.status === 'pending',
                      ).length;
                      const decCount = currentSelectedSchedule.assignedExperts.filter(
                        (e) => e.status === 'declined',
                      ).length;

                      return (
                        <Card
                          size="small"
                          style={{
                            marginBottom: 16,
                            background: '#fafafa',
                            borderRadius: 8,
                            border: '1px solid #f0f0f0',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              gap: 12,
                            }}
                          >
                            <Space size={8} wrap>
                              <Text strong style={{ fontSize: 13 }}>
                                {t('program:assigned_experts')}:
                              </Text>
                              <Tag color="success" style={{ fontWeight: 600, padding: '1px 8px' }}>
                                {accCount} {t('program:status_accepted_short')}
                              </Tag>
                              <span>·</span>
                              <Tag color="warning" style={{ fontWeight: 600, padding: '1px 8px' }}>
                                {pendCount} {t('program:status_pending_short')}
                              </Tag>
                              <span>·</span>
                              <Tag color="error" style={{ fontWeight: 600, padding: '1px 8px' }}>
                                {decCount} {t('program:status_declined_short')}
                              </Tag>
                            </Space>

                            <Segmented
                              value={detailExpertStatusFilter}
                              onChange={(v) => setDetailExpertStatusFilter(v as string)}
                              options={[
                                {
                                  label: `${t('common:all')} (${currentSelectedSchedule.assignedExperts.length})`,
                                  value: 'all',
                                },
                                {
                                  label: `${t('program:status_accepted')} (${accCount})`,
                                  value: 'accepted',
                                },
                                {
                                  label: `${t('program:status_pending')} (${pendCount})`,
                                  value: 'pending',
                                },
                                {
                                  label: `${t('program:status_declined')} (${decCount})`,
                                  value: 'declined',
                                },
                              ]}
                            />
                          </div>
                        </Card>
                      );
                    })()}

                    {/* Phần mời thêm chuyên gia */}
                    <Card
                      size="small"
                      title={
                        <Space>
                          <UserAddOutlined style={{ color: '#1677ff' }} />
                          <span>{t('program:invite_more')}</span>
                        </Space>
                      }
                      style={{
                        marginBottom: 16,
                        background: '#fcfcfc',
                        border: '1px solid #e8e8e8',
                        borderRadius: 8,
                      }}
                    >
                      {isSelectedScheduleEnded ? (
                        <Alert
                          type="warning"
                          showIcon
                          message={t('program:program_ended_warning')}
                        />
                      ) : (
                        <Row gutter={[12, 12]} align="middle">
                          <Col xs={24} sm={12}>
                            <Select
                              style={{ width: '100%' }}
                              placeholder={t('expert:search_placeholder')}
                              value={newInviteExpertId}
                              onChange={(val) => setNewInviteExpertId(val)}
                              showSearch
                              filterOption={(input, opt) =>
                                (opt?.label as string)?.toLowerCase().includes(input.toLowerCase())
                              }
                              options={availableExpertsToInvite.map((exp) => ({
                                label: `${exp.expertName} (${exp.id}) ${exp.isOccupied ? `— ${t('program:occupied_in_program')}` : ''}`,
                                value: exp.id,
                                disabled: exp.isOccupied,
                              }))}
                            />
                          </Col>
                          <Col xs={24} sm={8}>
                            <Select
                              style={{ width: '100%' }}
                              placeholder={t('expert:select_role_placeholder')}
                              value={newInviteRole}
                              onChange={(val) => setNewInviteRole(val || '')}
                              options={TEAM_ROLE_OPTIONS}
                              allowClear
                            />
                          </Col>
                          <Col xs={24} sm={4}>
                            <Button
                              type="primary"
                              icon={<UserAddOutlined />}
                              disabled={!newInviteExpertId}
                              loading={inviteExpertMutation.isPending}
                              onClick={handleAddExpertInvite}
                              style={{ width: '100%' }}
                            >
                              {t('program:invite_expert')}
                            </Button>
                          </Col>
                        </Row>
                      )}
                    </Card>

                    <Table
                      rowKey="expertId"
                      columns={[
                        {
                          title: t('common:stt'),
                          key: 'stt',
                          width: 50,
                          render: (_, __, i) => i + 1,
                        },
                        {
                          title: t('common:experts'),
                          dataIndex: 'expertName',
                          key: 'name',
                          render: (tName, r) => (
                            <Space direction="vertical" size={0}>
                              <Link to={`/experts/${r.expertId}`}>
                                <strong>{tName}</strong>
                              </Link>
                              <Text type="secondary" style={{ fontSize: 11 }}>
                                {t('common:code')}: {r.expertId}
                              </Text>
                            </Space>
                          ),
                        },
                        {
                          title: t('program:col_team_role'),
                          dataIndex: 'role',
                          key: 'role',
                          width: 140,
                          render: (r, rec) => {
                            const roleVal = r || rec.roleOrCode;
                            return roleVal ? (
                              <Tag color="blue">{roleVal}</Tag>
                            ) : (
                              <Text type="secondary">—</Text>
                            );
                          },
                        },
                        {
                          title: t('program:response_status'),
                          dataIndex: 'status',
                          key: 'status',
                          width: 170,
                          render: (st: string) => {
                            if (st === 'accepted') {
                              return (
                                <Tag color="success" style={{ fontWeight: 600 }}>
                                  {t('program:status_accepted')}
                                </Tag>
                              );
                            }
                            if (st === 'pending') {
                              return (
                                <Tag color="warning" style={{ fontWeight: 600 }}>
                                  {t('program:status_pending')}
                                </Tag>
                              );
                            }
                            if (st === 'declined') {
                              return (
                                <Space direction="vertical" size={2}>
                                  <Tag color="error" style={{ fontWeight: 600 }}>
                                    {t('program:status_declined')}
                                  </Tag>
                                  <Text type="secondary" style={{ fontSize: 11, color: '#ff4d4f' }}>
                                    {t('program:not_in_program_note')}
                                  </Text>
                                </Space>
                              );
                            }
                            return <Tag>{st}</Tag>;
                          },
                        },
                        {
                          title: t('program:reject_reason_note'),
                          key: 'declineReason',
                          render: (_, r) => {
                            if (r.status === 'declined') {
                              return r.declineReason ? (
                                <Text type="danger">{r.declineReason}</Text>
                              ) : (
                                <Text type="secondary">{t('program:no_reason')}</Text>
                              );
                            }
                            if (r.invitedBy) {
                              return (
                                <Text type="secondary" style={{ fontSize: 11 }}>
                                  {t('program:invited_by', { name: r.invitedBy })}
                                </Text>
                              );
                            }
                            return <Text type="secondary">—</Text>;
                          },
                        },
                        {
                          title: t('common:actions'),
                          key: 'action',
                          width: 120,
                          align: 'center',
                          render: (_, r) => {
                            if (r.status === 'pending') {
                              return (
                                <Popconfirm
                                  title={t('program:cancel_invite')}
                                  description={t('program:cancel_apply_confirm')}
                                  onConfirm={() => handleCancelInvite(r.expertId)}
                                  okText={t('common:confirm')}
                                  cancelText={t('common:close')}
                                >
                                  <Button danger size="small" type="link">
                                    {t('program:cancel_invite')}
                                  </Button>
                                </Popconfirm>
                              );
                            }
                            if (r.status === 'declined') {
                              return (
                                <Popconfirm
                                  title={t('program:reinvite_expert')}
                                  description={t('program:reinvite_expert') + '?'}
                                  onConfirm={() => handleReinvite(r.expertId)}
                                  okText={t('common:confirm')}
                                  cancelText={t('common:close')}
                                >
                                  <Button size="small" type="link">
                                    {t('program:reinvite_expert')}
                                  </Button>
                                </Popconfirm>
                              );
                            }
                            return <Text type="secondary">—</Text>;
                          },
                        },
                      ]}
                      dataSource={filteredDetailExperts}
                      pagination={false}
                      size="small"
                      locale={{
                        emptyText: <Empty description={t('common:no_data')} />,
                      }}
                    />
                  </div>
                ),
              },
            ]}
          />
        )}
      </Modal>

      {/* ================= MODAL TỪ CHỐI LỜI MỜI (USER) ================= */}
      <Modal
        title={t('program:decline_modal_title')}
        open={!!decliningInvite}
        onCancel={() => {
          setDecliningInvite(null);
          setDeclineReasonText('');
        }}
        onOk={handleConfirmDeclineInvite}
        okText={t('common:decline')}
        okButtonProps={{ danger: true, loading: respondInvitationMutation.isPending }}
        cancelText={t('common:cancel')}
        destroyOnClose
      >
        <Paragraph>{decliningInvite?.title}</Paragraph>
        <Form.Item label={t('program:decline_reason_label')}>
          <Input.TextArea
            rows={3}
            placeholder={t('program:decline_reason_placeholder')}
            value={declineReasonText}
            onChange={(e) => setDeclineReasonText(e.target.value)}
          />
        </Form.Item>
      </Modal>

      {/* ================= MODAL ỨNG TUYỂN (USER) ================= */}
      <Modal
        title={
          <Space>
            <SendOutlined style={{ color: '#1677ff' }} />
            <span>{t('program:apply_modal_title')}</span>
          </Space>
        }
        open={!!applySchedule}
        onCancel={() => setApplySchedule(null)}
        footer={null}
        destroyOnClose
      >
        {applySchedule && (
          <Form
            form={applyForm}
            layout="vertical"
            onFinish={handleFinishApply}
            initialValues={{
              appliedRole: myExpertProfile?.role || 'Chuyên gia đánh giá chính',
            }}
            style={{ marginTop: 12 }}
          >
            <Alert
              type="info"
              showIcon
              message={applySchedule.title}
              description={
                <div>
                  <div>
                    {t('program:time_range')}: {formatDate(applySchedule.startDate, i18n.language)}{' '}
                    - {formatDate(applySchedule.endDate, i18n.language)} (
                    {t('program:duration_days', {
                      days:
                        dayjs(applySchedule.endDate).diff(dayjs(applySchedule.startDate), 'day') +
                        1,
                    })}
                    )
                  </div>
                  <div>
                    {t('program:col_format_location')}:{' '}
                    {applySchedule.format === 'online'
                      ? t('program:format_online')
                      : `${t('program:format_offline')} (${applySchedule.location || '—'})`}
                  </div>
                </div>
              }
              style={{ marginBottom: 16 }}
            />

            <Form.Item
              label={t('common:role')}
              name="appliedRole"
              rules={[{ required: true, message: t('validation:required') }]}
            >
              <Select
                options={[
                  {
                    label: 'Chuyên gia đánh giá chính (Lead Auditor)',
                    value: 'Chuyên gia đánh giá chính',
                  },
                  {
                    label: 'Chuyên gia đánh giá kỹ thuật (Technical Auditor)',
                    value: 'Chuyên gia đánh giá kỹ thuật',
                  },
                  {
                    label: 'Giảng viên chuyên sâu (Senior Trainer)',
                    value: 'Giảng viên chuyên sâu',
                  },
                  { label: 'Chuyên gia giám sát (Observer)', value: 'Chuyên gia giám sát' },
                ]}
              />
            </Form.Item>

            <Form.Item label={t('program:apply_note_label')} name="notes">
              <Input.TextArea rows={3} placeholder={t('program:apply_note_placeholder')} />
            </Form.Item>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 20 }}>
              <Button onClick={() => setApplySchedule(null)}>{t('common:cancel')}</Button>
              <Button
                type="primary"
                htmlType="submit"
                icon={<SendOutlined />}
                loading={submitApplicationMutation.isPending}
              >
                {t('program:apply_button')}
              </Button>
            </div>
          </Form>
        )}
      </Modal>
    </div>
  );
};

export default SchedulePage;
