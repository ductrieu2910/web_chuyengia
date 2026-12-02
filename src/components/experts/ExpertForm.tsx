import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  FileDoneOutlined,
  FileOutlined,
  FilePdfOutlined,
  FileWordOutlined,
  IdcardOutlined,
  InboxOutlined,
  PlusOutlined,
  SaveOutlined,
  SendOutlined,
  UploadOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Col,
  DatePicker,
  Divider,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Tabs,
  Tag,
  Typography,
  Upload,
} from 'antd';
import type { RcFile, UploadFile } from 'antd/es/upload/interface';
import dayjs from 'dayjs';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ExpertCode } from '../../types/code';
import type { Expert, ExpertDocument, ExpertExperience } from '../../types/expert';
import { useCodes } from '../../hooks';
import { useActiveMasterDataOptions } from '../../hooks/useMasterData';
import { getExpertApprovedCodes } from '../../services/expert.service';
import { isDuplicateName } from '../../utils/textNormalize';

const { Title, Text, Paragraph } = Typography;

export interface ExpertFormValues {
  expertName: string;
  email: string;
  phone: string;
  gender?: string;
  dateOfBirth?: dayjs.Dayjs;
  address?: string;
  city?: string;
  country?: string;
  type: string;
  contract: string;
  contractStartDate?: dayjs.Dayjs;
  contractEndDate?: string;
  specialization: string[];
  training: string[];
  standards: string[];
  roles: string[];
  role?: string;
  code?: ExpertCode;
  experience: number;
  education?: string;
  experienceSummary?: string;
  experiences?: ExpertExperience[];
  manday: number;
  skills?: string[];
  certifications?: string[];
  certificationStandards?: string[];
}

export interface ExpertFormProps {
  initialValues?: Partial<Expert>;
  isEdit?: boolean;
  isSubmitting?: boolean;
  onSubmit: (values: Partial<Expert>, asDraft?: boolean) => Promise<void> | void;
  onCancel: () => void;
  mode?: 'create' | 'edit' | 'self-edit';
  submitButtonText?: string;
}

// Cấu hình tài liệu 5 danh mục
interface DocCategoryConfig {
  key: string;
  label: string;
  accept: string[];
  acceptText: string;
  maxSizeMB: number;
  maxCount: number;
}

const DOC_CATEGORIES: DocCategoryConfig[] = [
  {
    key: 'avatar',
    label: 'Ảnh chân dung (Avatar)',
    accept: ['.jpg', '.jpeg', '.png', '.webp'],
    acceptText: 'JPG, PNG, WEBP',
    maxSizeMB: 2,
    maxCount: 1,
  },
  {
    key: 'cv',
    label: 'Hồ sơ năng lực / CV',
    accept: ['.pdf', '.doc', '.docx'],
    acceptText: 'PDF, DOC, DOCX',
    maxSizeMB: 10,
    maxCount: 1,
  },
  {
    key: 'certificate',
    label: 'Bằng cấp & Chứng chỉ hành nghề',
    accept: ['.pdf', '.jpg', '.jpeg', '.png', '.doc', '.docx'],
    acceptText: 'PDF, JPG, PNG, DOC, DOCX',
    maxSizeMB: 10,
    maxCount: 5,
  },
  {
    key: 'training',
    label: 'Chứng nhận đào tạo',
    accept: ['.pdf', '.jpg', '.jpeg', '.png'],
    acceptText: 'PDF, JPG, PNG',
    maxSizeMB: 10,
    maxCount: 5,
  },
  {
    key: 'other',
    label: 'Tài liệu khác',
    accept: ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.jpg', '.png'],
    acceptText: 'PDF, DOC, DOCX, XLS, XLSX, JPG, PNG',
    maxSizeMB: 10,
    maxCount: 5,
  },
];

const MasterDataNotFoundContent: React.FC<{ moduleName: string }> = ({ moduleName }) => (
  <div style={{ padding: '10px 14px', textAlign: 'center', color: '#595959', fontSize: 13 }}>
    <div>Không tìm thấy mục "{moduleName}" phù hợp trong danh mục chuẩn hóa.</div>
  </div>
);

export const ExpertForm: React.FC<ExpertFormProps> = ({
  initialValues,
  isEdit = false,
  isSubmitting = false,
  onSubmit,
  onCancel,
  mode = 'create',
  submitButtonText,
}) => {
  const { t } = useTranslation(['expert', 'common', 'masterData', 'validation', 'profile']);
  const isSelfEdit = mode === 'self-edit';
  const effectiveIsEdit = isEdit || isSelfEdit;
  const [form] = Form.useForm<ExpertFormValues>();

  // Lấy các options từ các module Master Data
  const { data: contractTypeOptions = [] } = useActiveMasterDataOptions(
    'contract_type',
    [initialValues?.contractTypeId, initialValues?.contract].filter(Boolean) as string[],
  );
  const { data: roleOptions = [] } = useActiveMasterDataOptions(
    'professional_role',
    [
      ...(initialValues?.roleIds || []),
      ...(initialValues?.roles || []),
      initialValues?.role,
    ].filter(Boolean) as string[],
  );
  const { data: specializationOptions = [] } = useActiveMasterDataOptions(
    'specialization',
    [...(initialValues?.specializationIds || []), ...(initialValues?.specialization || [])].filter(
      Boolean,
    ) as string[],
  );
  const { data: standardOptions = [] } = useActiveMasterDataOptions(
    'standard',
    [...(initialValues?.standardIds || []), ...(initialValues?.standards || [])].filter(
      Boolean,
    ) as string[],
  );
  const { data: trainingOptions = [] } = useActiveMasterDataOptions(
    'training_course',
    [...(initialValues?.trainingIds || []), ...(initialValues?.training || [])].filter(
      Boolean,
    ) as string[],
  );
  const { data: certificationOptions = [] } = useActiveMasterDataOptions(
    'certification',
    [...(initialValues?.certificationIds || []), ...(initialValues?.certifications || [])].filter(
      Boolean,
    ) as string[],
  );
  const { data: skillOptions = [] } = useActiveMasterDataOptions(
    'skill',
    [...(initialValues?.skillIds || []), ...(initialValues?.skills || [])].filter(
      Boolean,
    ) as string[],
  );
  const { data: certStandardOptions = [] } = useActiveMasterDataOptions(
    'certification_standard',
    [
      ...(initialValues?.certificationStandardIds || []),
      ...(initialValues?.certificationStandards || []),
    ].filter(Boolean) as string[],
  );

  // Lấy danh mục mã ngành chuẩn và danh sách mã đã được duyệt của chuyên gia
  const { data: allCodes = [] } = useCodes();
  const approvedCodes = React.useMemo(() => {
    return getExpertApprovedCodes(initialValues as Expert, allCodes);
  }, [initialValues, allCodes]);

  // Quản lý danh sách file theo 5 danh mục upload
  const [docFiles, setDocFiles] = useState<Record<string, UploadFile[]>>({
    avatar: [],
    cv: [],
    certificate: [],
    training: [],
    other: [],
  });

  // State phục vụ modal xem trước ảnh/tài liệu
  const [previewFile, setPreviewFile] = useState<{ name: string; url: string } | null>(null);

  // Khởi tạo và đồng bộ dữ liệu vào Form
  useEffect(() => {
    if (initialValues) {
      const resolveInitialVal = (
        rawVal: string | undefined,
        idVal: string | undefined,
        opts: { value: string; name: string }[],
      ) => {
        if (idVal) return idVal;
        if (!rawVal) return undefined;
        const matched = opts.find(
          (o) => o.value === rawVal || o.name === rawVal || isDuplicateName(o.name, rawVal),
        );
        return matched ? matched.value : rawVal;
      };

      const resolveInitialList = (
        rawList: string[] | undefined,
        idList: string[] | undefined,
        opts: { value: string; name: string }[],
      ) => {
        if (idList && idList.length > 0) return idList;
        if (!rawList || rawList.length === 0) return [];
        return rawList.map((val) => {
          const matched = opts.find(
            (o) => o.value === val || o.name === val || isDuplicateName(o.name, val),
          );
          return matched ? matched.value : val;
        });
      };

      const rawRoles =
        initialValues.roles && initialValues.roles.length > 0
          ? initialValues.roles
          : initialValues.role
            ? [initialValues.role]
            : [];

      form.setFieldsValue({
        expertName: initialValues.expertName,
        email: initialValues.email,
        phone: initialValues.phone,
        gender: initialValues.gender || 'Nam',
        dateOfBirth: initialValues.dateOfBirth ? dayjs(initialValues.dateOfBirth) : undefined,
        address: initialValues.address,
        city: initialValues.city,
        country: initialValues.country || 'Việt Nam',
        contract: resolveInitialVal(
          initialValues.contract,
          initialValues.contractTypeId,
          contractTypeOptions,
        ),
        contractStartDate: initialValues.contractStartDate
          ? dayjs(initialValues.contractStartDate)
          : initialValues.createdAt
          ? dayjs(initialValues.createdAt)
          : dayjs(),
        roles: resolveInitialList(rawRoles, initialValues.roleIds, roleOptions),
        role: initialValues.role,
        specialization: resolveInitialList(
          initialValues.specialization,
          initialValues.specializationIds,
          specializationOptions,
        ),
        training: resolveInitialList(
          initialValues.training,
          initialValues.trainingIds,
          trainingOptions,
        ),
        standards: resolveInitialList(
          initialValues.standards,
          initialValues.standardIds,
          standardOptions,
        ),
        code: initialValues.code,
        experience: initialValues.experience ?? 0,
        education: initialValues.education,
        experienceSummary:
          initialValues.experiences && initialValues.experiences.length > 0
            ? initialValues.experiences[0]?.description
            : undefined,
        experiences: initialValues.experiences || [],
        manday: initialValues.manday ?? 0,
        skills: resolveInitialList(initialValues.skills, initialValues.skillIds, skillOptions),
        certifications: resolveInitialList(
          initialValues.certifications,
          initialValues.certificationIds,
          certificationOptions,
        ),
        certificationStandards: resolveInitialList(
          initialValues.certificationStandards,
          initialValues.certificationStandardIds,
          certStandardOptions,
        ),
      });

      // Phân bổ các documents hiện có vào 5 danh mục upload
      if (initialValues.documents && initialValues.documents.length > 0) {
        const initialDocsMap: Record<string, UploadFile[]> = {
          avatar: [],
          cv: [],
          certificate: [],
          training: [],
          other: [],
        };

        initialValues.documents.forEach((doc, idx) => {
          const lowerName = doc.name.toLowerCase();
          let targetCategory = 'other';

          if (
            lowerName.includes('avatar') ||
            lowerName.includes('chan_dung') ||
            lowerName.includes('anh')
          ) {
            targetCategory = 'avatar';
          } else if (
            lowerName.includes('cv') ||
            lowerName.includes('ly_lich') ||
            lowerName.includes('resume')
          ) {
            targetCategory = 'cv';
          } else if (
            lowerName.includes('chung_chi') ||
            lowerName.includes('bang') ||
            lowerName.includes('cccd')
          ) {
            targetCategory = 'certificate';
          } else if (lowerName.includes('dao_tao') || lowerName.includes('training')) {
            targetCategory = 'training';
          }

          initialDocsMap[targetCategory]?.push({
            uid: doc.id || `doc-${idx}`,
            name: doc.name,
            status: 'done',
            url: doc.url,
          });
        });

        setDocFiles(initialDocsMap);
      }
    }
  }, [
    form,
    initialValues,
    contractTypeOptions,
    roleOptions,
    specializationOptions,
    standardOptions,
    trainingOptions,
    certificationOptions,
    skillOptions,
    certStandardOptions,
  ]);

  // Kiểm tra tính hợp lệ của tệp khi tải lên (Type, Size, Max Count)
  const validateUploadedFile = (
    file: RcFile,
    categoryKey: string,
  ): boolean | typeof Upload.LIST_IGNORE => {
    const config = DOC_CATEGORIES.find((c) => c.key === categoryKey);
    if (!config) return true;

    // 1. Kiểm tra phần mở rộng (Extension)
    const ext = `.${file.name.split('.').pop()?.toLowerCase()}`;
    const isValidExt = config.accept.includes(ext);
    if (!isValidExt) {
      message.error(
        `Định dạng tệp "${file.name}" không hợp lệ. Chỉ chấp nhận các định dạng: ${config.acceptText}`,
      );
      return Upload.LIST_IGNORE;
    }

    // 2. Kiểm tra dung lượng tệp
    const isUnderLimit = file.size / 1024 / 1024 <= config.maxSizeMB;
    if (!isUnderLimit) {
      message.error(
        `Tệp "${file.name}" vượt quá dung lượng tối đa cho phép (${config.maxSizeMB}MB).`,
      );
      return Upload.LIST_IGNORE;
    }

    // 3. Kiểm tra số lượng tệp tối đa
    const currentList = docFiles[categoryKey] || [];
    if (currentList.length >= config.maxCount) {
      message.warning(
        `Mục "${config.label}" chỉ cho phép tải lên tối đa ${config.maxCount} tệp tin.`,
      );
      return Upload.LIST_IGNORE;
    }

    return true;
  };

  // Xử lý thay đổi file upload
  const handleUploadChange = (categoryKey: string, fileList: UploadFile[]) => {
    // Giả lập trạng thái tải lên thành công
    const updated = fileList.map((f) => ({
      ...f,
      status: 'done' as const,
      url: f.url || `https://storage.example.com/docs/${encodeURIComponent(f.name)}`,
    }));

    setDocFiles((prev) => ({
      ...prev,
      [categoryKey]: updated,
    }));
  };

  // Thu thập toàn bộ documents từ các danh mục upload
  const aggregateDocuments = (): ExpertDocument[] => {
    const allDocs: ExpertDocument[] = [];
    const now = new Date().toISOString();

    Object.values(docFiles).forEach((files) => {
      files.forEach((f) => {
        const existingDoc = initialValues?.documents?.find(
          (d) => d.id === f.uid || d.name === f.name,
        );
        allDocs.push({
          id: existingDoc
            ? existingDoc.id
            : f.uid || `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: f.name,
          url: f.url || `https://storage.example.com/docs/${encodeURIComponent(f.name)}`,
          uploadedAt: existingDoc ? existingDoc.uploadedAt : now,
        });
      });
    });

    return allDocs;
  };

  // Submit form
  const handleFormSubmit = async (asDraft = false) => {
    try {
      const values = await form.validateFields();

      const resolveItem = (val: string | undefined, options: { value: string; name: string }[]) => {
        if (!val) return { id: undefined, name: '' };
        const found = options.find(
          (opt) => opt.value === val || opt.name === val || isDuplicateName(opt.name, val),
        );
        return {
          id: found?.value || val,
          name: found?.name || val,
        };
      };

      const resolveItemsList = (
        vals: string[] | undefined,
        options: { value: string; name: string }[],
      ) => {
        if (!vals || vals.length === 0) return { ids: [], names: [] };
        const ids: string[] = [];
        const names: string[] = [];
        vals.forEach((v) => {
          const found = options.find(
            (opt) => opt.value === v || opt.name === v || isDuplicateName(opt.name, v),
          );
          if (found) {
            ids.push(found.value);
            names.push(found.name);
          } else {
            ids.push(v);
            names.push(v);
          }
        });
        return { ids, names };
      };

      const resolvedContract = resolveItem(values.contract, contractTypeOptions);
      const resolvedRoles = resolveItemsList(
        values.roles || (values.role ? [values.role] : []),
        roleOptions,
      );
      const resolvedSpecs = resolveItemsList(values.specialization, specializationOptions);
      const resolvedStds = resolveItemsList(values.standards, standardOptions);
      const resolvedTrns = resolveItemsList(values.training, trainingOptions);
      const resolvedCerts = resolveItemsList(values.certifications, certificationOptions);
      const resolvedSkills = resolveItemsList(values.skills, skillOptions);
      const resolvedCertStds = resolveItemsList(
        values.certificationStandards,
        certStandardOptions,
      );

      // Chuẩn hóa dữ liệu gửi lên
      const payload: Partial<Expert> = {
        expertName: values.expertName.trim(),
        email: values.email.trim(),
        phone: values.phone.trim(),
        gender: values.gender,
        dateOfBirth: values.dateOfBirth ? values.dateOfBirth.format('YYYY-MM-DD') : undefined,
        address: values.address?.trim(),
        city: values.city?.trim(),
        country: values.country?.trim() || 'Việt Nam',

        // Master Data Fields
        contractTypeId: resolvedContract.id,
        contract: resolvedContract.name || values.contract,
        type: resolvedContract.name || values.contract,
        contractStartDate: values.contractStartDate
          ? values.contractStartDate.format('YYYY-MM-DD')
          : dayjs().format('YYYY-MM-DD'),
        contractEndDate: (() => {
          const startDateStr = values.contractStartDate
            ? values.contractStartDate.format('YYYY-MM-DD')
            : dayjs().format('YYYY-MM-DD');
          const chosenOpt = contractTypeOptions.find(
            (o) => o.value === resolvedContract.id || o.name === resolvedContract.name || o.value === values.contract,
          );
          if (chosenOpt?.durationValue && chosenOpt?.durationUnit) {
            return dayjs(startDateStr).add(chosenOpt.durationValue, chosenOpt.durationUnit).format('YYYY-MM-DD');
          }
          return undefined;
        })(),

        roleIds: resolvedRoles.ids,
        roles: resolvedRoles.names,
        role: resolvedRoles.names[0] || values.role || 'Chuyên gia đánh giá',

        specializationIds: resolvedSpecs.ids,
        specialization: resolvedSpecs.names,

        standardIds: resolvedStds.ids,
        standards: resolvedStds.names,

        trainingIds: resolvedTrns.ids,
        training: resolvedTrns.names,

        certificationIds: resolvedCerts.ids,
        certifications: resolvedCerts.names,

        skillIds: resolvedSkills.ids,
        skills: resolvedSkills.names,

        certificationStandardIds: resolvedCertStds.ids,
        certificationStandards: resolvedCertStds.names,

        code: initialValues?.code,
        experience: Number(values.experience) || 0,
        education: values.education?.trim(),
        experiences:
          values.experiences && values.experiences.length > 0
            ? values.experiences
            : values.experienceSummary
              ? [
                  {
                    id: `exp-${Date.now()}`,
                    organization: 'Tổ chức thẩm định / đánh giá độc lập',
                    position: resolvedRoles.names[0] || 'Chuyên gia đánh giá',
                    startDate: '2020-01',
                    endDate: 'Hiện tại',
                    description: values.experienceSummary.trim(),
                  },
                ]
              : [],
        manday: Number(values.manday) || 0,
        documents: aggregateDocuments(),
      };

      if (asDraft) {
        payload.status = 'draft';
      } else if (!effectiveIsEdit) {
        payload.status = 'pending';
      } else if (isSelfEdit && initialValues?.status) {
        payload.status = initialValues.status;
      }

      await onSubmit(payload, asDraft);
    } catch (err) {
      if (err && typeof err === 'object' && 'errorFields' in err) {
        message.error(
          'Vui lòng kiểm tra lại các trường thông tin bắt buộc còn thiếu hoặc sai định dạng.',
        );
      }
    }
  };

  return (
    <Form form={form} layout="vertical" scrollToFirstError>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Thanh tiêu đề & các nút hành động Sticky Top/Header */}
        <Card
          bordered={false}
          style={{
            borderRadius: 8,
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
          }}
          bodyStyle={{ padding: '16px 24px' }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 16,
            }}
          >
            <Space size={12} align="center">
              <Button icon={<ArrowLeftOutlined />} onClick={onCancel}>
                {t('common:back')}
              </Button>
              <Avatar
                size={44}
                icon={<UserOutlined />}
                style={{
                  backgroundColor: isSelfEdit ? '#1677ff' : isEdit ? '#722ed1' : '#1677ff',
                }}
              />
              <div>
                <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
                  {isSelfEdit
                    ? `${t('profile:modal_request_title')}: ${initialValues?.expertName || ''}`
                    : isEdit
                      ? `${t('expert:edit_expert')}: ${initialValues?.expertName || ''}`
                      : t('expert:add_expert')}
                </Title>
                <Text type="secondary" style={{ fontSize: 13 }}>
                  {isSelfEdit
                    ? t('profile:modal_request_desc')
                    : isEdit
                      ? t('expert:list_subtitle')
                      : t('expert:list_subtitle')}
                </Text>
              </div>
            </Space>

            <Space size={10} wrap>
              <Button onClick={onCancel} disabled={isSubmitting}>
                {t('common:cancel')}
              </Button>

              {!effectiveIsEdit && (
                <Button
                  icon={<FileDoneOutlined />}
                  onClick={() => handleFormSubmit(true)}
                  loading={isSubmitting}
                >
                  {t('common:draft')}
                </Button>
              )}

              <Button
                type="primary"
                icon={
                  isSelfEdit ? (
                    <SendOutlined />
                  ) : isEdit ? (
                    <SaveOutlined />
                  ) : (
                    <CheckCircleOutlined />
                  )
                }
                onClick={() => handleFormSubmit(false)}
                loading={isSubmitting}
              >
                {isSelfEdit
                  ? submitButtonText || t('profile:btn_request_update')
                  : isEdit
                    ? t('expert:btn_submit_update')
                    : t('expert:btn_submit_create')}
              </Button>
            </Space>
          </div>
        </Card>

        {/* Card 1: Basic Information */}
        <Card
          bordered={false}
          title={
            <Space>
              <UserOutlined style={{ color: '#1677ff' }} />
              <span>1. {t('expert:create_step1')}</span>
            </Space>
          }
          style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
        >
          <Row gutter={[20, 12]}>
            <Col xs={24} md={8}>
              <Form.Item
                name="expertName"
                label="Họ và tên chuyên gia"
                rules={[
                  { required: true, message: 'Vui lòng nhập họ và tên chuyên gia' },
                  { min: 3, message: 'Họ tên phải có ít nhất 3 ký tự' },
                ]}
              >
                <Input placeholder="Ví dụ: Nguyễn Văn An" size="large" />
              </Form.Item>
            </Col>

            {isSelfEdit && (
              <Col xs={24} md={8}>
                <Form.Item label="Trạng thái hồ sơ">
                  <Input
                    value={
                      initialValues?.status === 'active'
                        ? 'Đang hoạt động'
                        : initialValues?.status === 'pending'
                          ? 'Chờ duyệt'
                          : initialValues?.status === 'suspended'
                            ? 'Tạm dừng'
                            : initialValues?.status === 'rejected'
                              ? 'Từ chối'
                              : initialValues?.status === 'draft'
                                ? 'Bản nháp'
                                : 'Đang hoạt động'
                    }
                    size="large"
                    disabled
                  />
                </Form.Item>
              </Col>
            )}

            <Col xs={24} md={8}>
              <Form.Item
                name="email"
                label="Địa chỉ Email"
                rules={[
                  { required: true, message: 'Vui lòng nhập địa chỉ email liên hệ' },
                  { type: 'email', message: 'Địa chỉ email không hợp lệ' },
                ]}
              >
                <Input placeholder="chuyengia@example.com" size="large" />
              </Form.Item>
            </Col>

            <Col xs={24} md={8}>
              <Form.Item
                name="phone"
                label="Số điện thoại"
                rules={[
                  { required: true, message: 'Vui lòng nhập số điện thoại liên lạc' },
                  { pattern: /^[0-9+() -]{9,15}$/, message: 'Số điện thoại không đúng định dạng' },
                ]}
              >
                <Input placeholder="0912 345 678" size="large" />
              </Form.Item>
            </Col>

            <Col xs={24} md={6}>
              <Form.Item name="gender" label="Giới tính">
                <Select size="large">
                  <Select.Option value="Nam">Nam</Select.Option>
                  <Select.Option value="Nữ">Nữ</Select.Option>
                  <Select.Option value="Khác">Khác</Select.Option>
                </Select>
              </Form.Item>
            </Col>

            <Col xs={24} md={6}>
              <Form.Item name="dateOfBirth" label="Ngày sinh (DOB)">
                <DatePicker
                  style={{ width: '100%' }}
                  size="large"
                  format="DD/MM/YYYY"
                  placeholder="Chọn ngày sinh"
                />
              </Form.Item>
            </Col>

            <Col xs={24} md={12}>
              <Form.Item name="address" label="Địa chỉ thường trú">
                <Input placeholder="Số nhà, tên đường, phường/xã, quận/huyện" size="large" />
              </Form.Item>
            </Col>

            <Col xs={24} md={6}>
              <Form.Item name="city" label="Tỉnh / Thành phố">
                <Input placeholder="Ví dụ: Hà Nội, TP. Hồ Chí Minh, Đà Nẵng..." size="large" />
              </Form.Item>
            </Col>

            <Col xs={24} md={6}>
              <Form.Item name="country" label="Quốc gia">
                <Input placeholder="Việt Nam" size="large" />
              </Form.Item>
            </Col>

            <Col xs={24} md={12}>
              <Form.Item name="education" label="Trình độ học vấn">
                <Input
                  placeholder="Ví dụ: Thạc sĩ Công nghệ Thông tin - Đại học Bách Khoa"
                  size="large"
                />
              </Form.Item>
            </Col>
          </Row>
        </Card>

        {/* Card 2: Expert Classification */}
        <Card
          bordered={false}
          title={
            <Space>
              <IdcardOutlined style={{ color: '#52c41a' }} />
              <span>2. Phân loại chuyên gia (Expert Classification)</span>
            </Space>
          }
          style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
        >
          <Row gutter={[20, 12]}>
            {/* 1. Loại hợp đồng (Contract) */}
            <Col xs={24} md={12}>
              <Form.Item
                name="contract"
                label="Loại hợp đồng (Contract)"
                rules={[{ required: true, message: 'Vui lòng chọn loại hợp đồng' }]}
              >
                <Select
                  size="large"
                  showSearch
                  placeholder="Chọn loại hợp đồng..."
                  options={contractTypeOptions}
                  filterOption={(input, option) =>
                    ((option?.label as string) || '').toLowerCase().includes(input.toLowerCase())
                  }
                  notFoundContent={<MasterDataNotFoundContent moduleName="Loại hợp đồng" />}
                />
              </Form.Item>
            </Col>

            {/* Ngày bắt đầu hợp đồng */}
            <Col xs={24} md={12}>
              <Form.Item
                name="contractStartDate"
                label="Ngày bắt đầu hợp đồng"
                rules={[{ required: true, message: 'Vui lòng chọn ngày bắt đầu hợp đồng' }]}
              >
                <DatePicker
                  size="large"
                  style={{ width: '100%' }}
                  format="DD/MM/YYYY"
                  placeholder="Chọn ngày bắt đầu hợp đồng..."
                />
              </Form.Item>
            </Col>

            {/* Thông tin tự động tính ngày hết hạn */}
            <Col xs={24}>
              <Form.Item
                noStyle
                shouldUpdate={(prev, curr) =>
                  prev.contract !== curr.contract || prev.contractStartDate !== curr.contractStartDate
                }
              >
                {({ getFieldValue }) => {
                  const selContract = getFieldValue('contract');
                  const selStartDate = getFieldValue('contractStartDate') as dayjs.Dayjs | undefined;
                  const matchedOpt = contractTypeOptions.find(
                    (o) => o.value === selContract || o.name === selContract,
                  );

                  if (matchedOpt) {
                    const hasDuration = matchedOpt.durationValue && matchedOpt.durationUnit;
                    const unitLabel =
                      matchedOpt.durationUnit === 'day'
                        ? 'Ngày'
                        : matchedOpt.durationUnit === 'month'
                        ? 'Tháng'
                        : 'Năm';
                    const endDateStr = hasDuration && selStartDate
                      ? selStartDate.add(matchedOpt.durationValue!, matchedOpt.durationUnit!).format('DD/MM/YYYY')
                      : hasDuration
                      ? '—'
                      : 'Không thời hạn';
                    return (
                      <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 12, borderRadius: 8 }}
                        message={
                          <span>
                            Loại hợp đồng: <strong>{matchedOpt.name}</strong> ({matchedOpt.code}) &nbsp;|&nbsp;
                            Thời hạn hợp đồng: <strong>{hasDuration ? `${matchedOpt.durationValue} ${unitLabel}` : 'Không thời hạn'}</strong> &nbsp;|&nbsp;
                            Hệ thống tự tính <strong>Ngày hết hạn hợp đồng</strong>: <strong style={{ color: '#1677ff' }}>{endDateStr}</strong>
                          </span>
                        }
                      />
                    );
                  }

                  if (selContract) {
                    return (
                      <Alert
                        type="success"
                        showIcon
                        style={{ marginBottom: 12 }}
                        message={
                          <span>
                            Loại hợp đồng: <strong>{selContract}</strong> — <strong>Không thời hạn</strong> (không có ngày hết hạn).
                          </span>
                        }
                      />
                    );
                  }

                  return null;
                }}
              </Form.Item>
            </Col>

            {/* 2. Vai trò (Hỗ trợ chọn nhiều vai trò) */}
            <Col xs={24} md={12}>
              <Form.Item
                name="roles"
                label="Vai trò (Roles - Chọn nhiều)"
                rules={[
                  { required: true, message: 'Vui lòng chọn ít nhất một vai trò' },
                ]}
                extra="Một chuyên gia có thể đảm nhiệm nhiều vai trò"
              >
                <Select
                  mode="multiple"
                  size="large"
                  showSearch
                  placeholder="Chọn các vai trò..."
                  options={roleOptions}
                  filterOption={(input, option) =>
                    ((option?.label as string) || '').toLowerCase().includes(input.toLowerCase())
                  }
                  notFoundContent={<MasterDataNotFoundContent moduleName="Vai trò" />}
                />
              </Form.Item>
            </Col>

            {/* 4. Chuyên môn */}
            <Col xs={24} md={12}>
              <Form.Item
                name="specialization"
                label="Chuyên môn (Specialization)"
                rules={[
                  { required: true, message: 'Vui lòng chọn ít nhất một chuyên môn' },
                ]}
              >
                <Select
                  mode="multiple"
                  size="large"
                  showSearch
                  placeholder="Chọn các chuyên môn..."
                  options={specializationOptions}
                  filterOption={(input, option) =>
                    ((option?.label as string) || '').toLowerCase().includes(input.toLowerCase())
                  }
                  notFoundContent={<MasterDataNotFoundContent moduleName="Chuyên môn" />}
                />
              </Form.Item>
            </Col>

            {/* 5. Tiêu chuẩn áp dụng (Không cho nhập tự do, chọn từ Master Data) */}
            <Col xs={24} md={12}>
              <Form.Item
                name="standards"
                label="Tiêu chuẩn áp dụng (Standards)"
                rules={[
                  { required: true, message: 'Vui lòng chọn ít nhất một tiêu chuẩn áp dụng' },
                ]}
              >
                <Select
                  mode="multiple"
                  size="large"
                  showSearch
                  placeholder="Chọn tiêu chuẩn áp dụng (ISO 9001, ISO 27001...)"
                  options={standardOptions}
                  filterOption={(input, option) =>
                    ((option?.label as string) || '').toLowerCase().includes(input.toLowerCase())
                  }
                  notFoundContent={<MasterDataNotFoundContent moduleName="Tiêu chuẩn áp dụng" />}
                />
              </Form.Item>
            </Col>

            {/* 6. Khóa đào tạo (Không cho nhập tự do) */}
            <Col xs={24}>
              <Form.Item
                name="training"
                label="Khóa đào tạo (Training)"
                rules={[
                  { required: true, message: 'Vui lòng chọn ít nhất một khóa đào tạo/chứng chỉ' },
                ]}
                extra="Chọn các khóa đào tạo chuẩn hóa theo danh mục."
              >
                <Select
                  mode="multiple"
                  size="large"
                  showSearch
                  placeholder="Tìm và chọn khóa đào tạo..."
                  options={trainingOptions}
                  filterOption={(input, option) =>
                    ((option?.label as string) || '').toLowerCase().includes(input.toLowerCase())
                  }
                  notFoundContent={
                    <MasterDataNotFoundContent moduleName="Khóa đào tạo" />
                  }
                />
              </Form.Item>
            </Col>

            {/* 7. Chứng chỉ chuyên nghiệp (Không cho nhập tự do) */}
            <Col xs={24} md={12}>
              <Form.Item
                name="certifications"
                label="Chứng chỉ chuyên nghiệp (Certifications)"
                extra="Chọn các chứng chỉ hành nghề chuẩn hóa (CISSP, CISA, CPA, PMP...)"
              >
                <Select
                  mode="multiple"
                  size="large"
                  showSearch
                  placeholder="Tìm và chọn chứng chỉ chuyên nghiệp..."
                  options={certificationOptions}
                  filterOption={(input, option) =>
                    ((option?.label as string) || '').toLowerCase().includes(input.toLowerCase())
                  }
                  notFoundContent={
                    <MasterDataNotFoundContent moduleName="Chứng chỉ chuyên nghiệp" />
                  }
                />
              </Form.Item>
            </Col>

            {/* 8. Kỹ năng chuyên môn chính (Không cho nhập tự do) */}
            <Col xs={24} md={12}>
              <Form.Item
                name="skills"
                label="Kỹ năng chuyên môn chính (Skills)"
                extra="Chọn các kỹ năng trọng tâm từ danh mục chuẩn hóa"
              >
                <Select
                  mode="multiple"
                  size="large"
                  showSearch
                  placeholder="Tìm và chọn kỹ năng chuyên môn..."
                  options={skillOptions}
                  filterOption={(input, option) =>
                    ((option?.label as string) || '').toLowerCase().includes(input.toLowerCase())
                  }
                  notFoundContent={<MasterDataNotFoundContent moduleName="Kỹ năng chuyên môn" />}
                />
              </Form.Item>
            </Col>

            {/* 9. Chuẩn mực chứng nhận (Không cho nhập tự do, chọn từ Master Data) */}
            <Col xs={24}>
              <Form.Item
                name="certificationStandards"
                label="Chuẩn mực chứng nhận"
                extra="Chỉ được chọn từ danh mục Chuẩn mực chứng nhận chuẩn hóa (không nhập tự do)"
              >
                <Select
                  mode="multiple"
                  size="large"
                  showSearch
                  placeholder="Tìm và chọn chuẩn mực chứng nhận..."
                  options={certStandardOptions}
                  filterOption={(input, option) =>
                    ((option?.label as string) || '').toLowerCase().includes(input.toLowerCase())
                  }
                  notFoundContent={
                    <MasterDataNotFoundContent moduleName="Chuẩn mực chứng nhận" />
                  }
                />
              </Form.Item>
            </Col>
          </Row>
        </Card>

        {/* Card 3: Mã ngành nghề (Code) - Chỉ đọc (Hiển thị tự động từ Phần B đã duyệt) */}
        <Card
          bordered={false}
          title={
            <Space>
              <CheckCircleOutlined style={{ color: '#722ed1' }} />
              <span>3. Mã ngành nghề (Code)</span>
              <Tag color="blue">Chỉ đọc</Tag>
            </Space>
          }
          style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
        >
          {approvedCodes.length > 0 ? (
            <Space direction="vertical" size={10} style={{ width: '100%' }}>
              <Space wrap size={[8, 8]}>
                {approvedCodes.map((c) => (
                  <Tag
                    key={c.classCode}
                    color="purple"
                    style={{ padding: '6px 12px', fontSize: 13, borderRadius: 6 }}
                  >
                    <strong>{c.classCode}</strong> - {c.name}
                  </Tag>
                ))}
              </Space>
              <Text type="secondary" style={{ fontSize: 12 }}>
                * Danh sách mã ngành nghề được tự động hiển thị từ các mã đã được phê duyệt tại Phần B (Bảng duyệt Vai trò & Mã ngành nghề).
                {isSelfEdit
                  ? ' Bạn không cần cập nhật mã ngành tại đây; để đề xuất mã ngành mới, vui lòng gửi yêu cầu tại Bảng duyệt Vai trò & Mã ngành nghề (Phần B) ở bên dưới.'
                  : ' Admin không nhập hay chọn code ở trường này.'}
              </Text>
            </Space>
          ) : (
            <Alert
              type="info"
              showIcon
              message="Chưa có code được duyệt"
              description={
                isSelfEdit
                  ? 'Chưa có mã ngành nghề nào được phê duyệt. Bạn không cần cập nhật tại đây; hãy thêm và gửi duyệt mã ngành mới tại Bảng duyệt Vai trò & Mã ngành nghề (Phần B) ở bên dưới.'
                  : 'Các mã ngành nghề (Code) sẽ được hiển thị tự động tại đây sau khi đề xuất trong Bảng duyệt Vai trò & Mã ngành nghề (Phần B) được phê duyệt.'
              }
            />
          )}
        </Card>

        {/* Card 4: Experience & Manday */}
        <Row gutter={[20, 20]}>
          <Col xs={24} lg={16}>
            <Card
              bordered={false}
              title={
                <Space>
                  <FileDoneOutlined style={{ color: '#faad14' }} />
                  <span>4. Kinh nghiệm làm việc (Experience)</span>
                </Space>
              }
              style={{
                borderRadius: 8,
                height: '100%',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
              }}
            >
              <Row gutter={[16, 12]}>
                <Col xs={24} sm={10}>
                  <Form.Item
                    name="experience"
                    label="Số năm kinh nghiệm làm việc"
                    rules={[
                      { required: true, message: 'Vui lòng nhập số năm kinh nghiệm' },
                      {
                        type: 'number',
                        min: 0,
                        max: 60,
                        message: 'Số năm kinh nghiệm từ 0 đến 60',
                      },
                    ]}
                  >
                    <InputNumber
                      min={0}
                      max={60}
                      size="large"
                      style={{ width: '100%' }}
                      addonAfter="năm"
                    />
                  </Form.Item>
                </Col>

                <Col xs={24} sm={14}>
                  <Form.Item
                    name="experienceSummary"
                    label="Tóm tắt quá trình công tác & năng lực thực tế"
                    extra="Mô tả các đợt đánh giá, kiểm toán hoặc các dự án tiêu biểu đã phụ trách"
                  >
                    <Input.TextArea
                      rows={4}
                      placeholder="Mô tả quá trình hoạt động thực tế, thành tích và vai trò trong các đoàn đánh giá..."
                      maxLength={1000}
                      showCount
                    />
                  </Form.Item>
                </Col>
              </Row>

              {/* Danh sách các mốc kinh nghiệm chi tiết (Form.List) */}
              <Divider style={{ margin: '12px 0 16px' }} />
              <div style={{ marginBottom: 12 }}>
                <Text strong style={{ fontSize: 13 }}>
                  Lịch sử công tác chi tiết (Tùy chọn)
                </Text>
              </div>

              <Form.List name="experiences">
                {(fields, { add, remove }) => (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {fields.map(({ key, name, ...restField }) => (
                      <Card
                        key={key}
                        size="small"
                        style={{ backgroundColor: '#fcfcfc', border: '1px solid #f0f0f0' }}
                        extra={
                          <Popconfirm
                            title="Xóa mốc kinh nghiệm này?"
                            onConfirm={() => remove(name)}
                          >
                            <Button type="text" danger size="small" icon={<DeleteOutlined />} />
                          </Popconfirm>
                        }
                      >
                        <Row gutter={[12, 8]}>
                          <Col xs={24} sm={12}>
                            <Form.Item
                              {...restField}
                              name={[name, 'organization']}
                              label="Tổ chức / Doanh nghiệp"
                              rules={[{ required: true, message: 'Nhập tên tổ chức' }]}
                            >
                              <Input placeholder="Tên công ty / viện / tổ chức" />
                            </Form.Item>
                          </Col>
                          <Col xs={24} sm={12}>
                            <Form.Item
                              {...restField}
                              name={[name, 'position']}
                              label="Vị trí đảm nhiệm"
                              rules={[{ required: true, message: 'Nhập chức vụ' }]}
                            >
                              <Input placeholder="Ví dụ: Trưởng nhóm kiểm toán ISO" />
                            </Form.Item>
                          </Col>
                          <Col xs={24} sm={12}>
                            <Form.Item
                              {...restField}
                              name={[name, 'startDate']}
                              label="Thời gian bắt đầu"
                            >
                              <Input placeholder="Ví dụ: 03/2018" />
                            </Form.Item>
                          </Col>
                          <Col xs={24} sm={12}>
                            <Form.Item
                              {...restField}
                              name={[name, 'endDate']}
                              label="Thời gian kết thúc"
                            >
                              <Input placeholder="Ví dụ: 12/2023 hoặc Hiện tại" />
                            </Form.Item>
                          </Col>
                          <Col xs={24}>
                            <Form.Item
                              {...restField}
                              name={[name, 'description']}
                              label="Mô tả công việc"
                            >
                              <Input.TextArea rows={2} placeholder="Nội dung công việc phụ trách" />
                            </Form.Item>
                          </Col>
                        </Row>
                      </Card>
                    ))}

                    <Button
                      type="dashed"
                      onClick={() => add()}
                      block
                      icon={<PlusOutlined />}
                      style={{ marginTop: 4 }}
                    >
                      + Thêm mốc kinh nghiệm công tác
                    </Button>
                  </div>
                )}
              </Form.List>
            </Card>
          </Col>

          {/* Card 5: Manday */}
          <Col xs={24} lg={8}>
            <Card
              bordered={false}
              title={
                <Space>
                  <FileDoneOutlined style={{ color: '#13c2c2' }} />
                  <span>5. Số ngày công tích lũy (Manday)</span>
                </Space>
              }
              style={{
                borderRadius: 8,
                height: '100%',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
              }}
            >
              <Form.Item
                name="manday"
                label="Tổng số ngày công (Manday)"
                rules={[
                  { required: true, message: 'Vui lòng nhập số ngày công tích lũy' },
                  {
                    validator: (_, value) => {
                      if (value === undefined || value === null) {
                        return Promise.reject(new Error('Vui lòng nhập số ngày công'));
                      }
                      if (Number(value) < 0) {
                        return Promise.reject(new Error('Số ngày công phải lớn hơn hoặc bằng 0'));
                      }
                      return Promise.resolve();
                    },
                  },
                ]}
                extra="Số ngày công tham gia các đợt đánh giá thẩm định được ghi nhận trong hệ thống"
              >
                <InputNumber
                  min={0}
                  step={1}
                  size="large"
                  style={{ width: '100%' }}
                  addonAfter="manday"
                />
              </Form.Item>

              <div
                style={{
                  marginTop: 24,
                  padding: 16,
                  borderRadius: 6,
                  backgroundColor: '#e6fffb',
                  border: '1px solid #87e8de',
                }}
              >
                <Text strong style={{ color: '#006d75', fontSize: 13 }}>
                  Lưu ý về quy đổi Manday:
                </Text>
                <Paragraph style={{ margin: '6px 0 0', fontSize: 12, color: '#00474f' }}>
                  1 Manday tương đương 8 giờ làm việc đánh giá tại hiện trường hoặc thẩm xét hồ sơ.
                  Chỉ số này dùng để xếp hạng năng lực chuyên gia và phân bổ định mức công việc.
                </Paragraph>
              </div>
            </Card>
          </Col>
        </Row>

        {/* Card 6: Documents Upload */}
        <Card
          bordered={false}
          title={
            <Space>
              <UploadOutlined style={{ color: '#1677ff' }} />
              <span>6. Hồ sơ & Tài liệu đính kèm (Documents)</span>
            </Space>
          }
          style={{ borderRadius: 8, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)' }}
        >
          <Paragraph type="secondary" style={{ marginBottom: 16 }}>
            Tải lên các tài liệu chứng minh nhân thân, lý lịch, bằng cấp chứng chỉ và hồ sơ năng
            lực. Hệ thống tự động kiểm tra định dạng tệp, dung lượng tối đa và giới hạn số lượng.
          </Paragraph>

          <Tabs
            defaultActiveKey="avatar"
            items={DOC_CATEGORIES.map((cat) => {
              const currentFiles = docFiles[cat.key] || [];
              const count = currentFiles.length;

              return {
                key: cat.key,
                label: (
                  <span>
                    {cat.label}{' '}
                    <Tag color={count > 0 ? 'blue' : 'default'}>
                      {count}/{cat.maxCount}
                    </Tag>
                  </span>
                ),
                children: (
                  <div style={{ padding: '12px 0' }}>
                    <div style={{ marginBottom: 16 }}>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        Định dạng hỗ trợ:{' '}
                        <strong style={{ color: '#1677ff' }}>{cat.acceptText}</strong> • Dung lượng
                        tối đa: <strong style={{ color: '#52c41a' }}>{cat.maxSizeMB} MB</strong> •
                        Tối đa: <strong>{cat.maxCount} tệp</strong>
                      </Text>
                    </div>

                    <Upload.Dragger
                      fileList={currentFiles}
                      multiple={cat.maxCount > 1}
                      beforeUpload={(file) => validateUploadedFile(file, cat.key)}
                      onChange={({ fileList }) => handleUploadChange(cat.key, fileList)}
                      onPreview={(file) => {
                        setPreviewFile({
                          name: file.name,
                          url: file.url || 'https://storage.example.com/docs/' + file.name,
                        });
                      }}
                      onRemove={(file) => {
                        if (isSelfEdit) {
                          const isExistingDoc = initialValues?.documents?.some(
                            (d) => d.id === file.uid || d.name === file.name,
                          );
                          if (isExistingDoc) {
                            message.warning(
                              'Không được phép xóa tài liệu đã lưu trong hồ sơ. Bạn chỉ có thể tải lên thêm tài liệu mới.',
                            );
                            return false;
                          }
                        }
                        setDocFiles((prev) => ({
                          ...prev,
                          [cat.key]: (prev[cat.key] || []).filter((f) => f.uid !== file.uid),
                        }));
                      }}
                      disabled={currentFiles.length >= cat.maxCount}
                    >
                      <p className="ant-upload-drag-icon">
                        <InboxOutlined style={{ color: '#1677ff', fontSize: 40 }} />
                      </p>
                      <p className="ant-upload-text" style={{ fontSize: 14 }}>
                        Kéo thả tệp tin vào đây, hoặc nhấp chuột để chọn tệp
                      </p>
                      <p className="ant-upload-hint" style={{ fontSize: 12, color: '#8c8c8c' }}>
                        {currentFiles.length >= cat.maxCount
                          ? `Đã đạt giới hạn tối đa ${cat.maxCount} tệp tin cho mục này.`
                          : `Tải lên tệp hợp lệ cho mục ${cat.label}.`}
                      </p>
                    </Upload.Dragger>
                  </div>
                ),
              };
            })}
          />
        </Card>

        {/* Thanh nút hành động ở cuối trang */}
        <Card bordered={false} style={{ borderRadius: 8 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <Button size="large" onClick={onCancel} disabled={isSubmitting}>
              Hủy bỏ
            </Button>

            {!effectiveIsEdit && (
              <Button
                size="large"
                icon={<FileDoneOutlined />}
                onClick={() => handleFormSubmit(true)}
                loading={isSubmitting}
              >
                Lưu bản nháp (Save Draft)
              </Button>
            )}

            <Button
              size="large"
              type="primary"
              icon={
                isSelfEdit ? <SendOutlined /> : isEdit ? <SaveOutlined /> : <CheckCircleOutlined />
              }
              onClick={() => handleFormSubmit(false)}
              loading={isSubmitting}
            >
              {isSelfEdit
                ? submitButtonText || 'Gửi yêu cầu'
                : isEdit
                  ? 'Lưu thay đổi'
                  : 'Tạo chuyên gia'}
            </Button>
          </div>
        </Card>
      </div>

      {/* Modal xem trước file */}
      <Modal
        title={`Xem trước tệp: ${previewFile?.name || ''}`}
        open={Boolean(previewFile)}
        onCancel={() => setPreviewFile(null)}
        footer={[
          <Button key="close" onClick={() => setPreviewFile(null)}>
            Đóng
          </Button>,
          <a
            key="open"
            href={previewFile?.url}
            target="_blank"
            rel="noopener noreferrer"
            style={{ marginLeft: 8 }}
          >
            <Button type="primary">Mở đường dẫn tệp</Button>
          </a>,
        ]}
      >
        <div style={{ textAlign: 'center', padding: '24px 0' }}>
          <div style={{ fontSize: 44, color: '#1677ff', marginBottom: 12 }}>
            {previewFile?.name?.endsWith('.pdf') ? (
              <FilePdfOutlined style={{ color: '#ff4d4f' }} />
            ) : previewFile?.name?.match(/\.(doc|docx)$/i) ? (
              <FileWordOutlined style={{ color: '#1677ff' }} />
            ) : (
              <FileOutlined />
            )}
          </div>
          <Text strong style={{ fontSize: 16 }}>
            {previewFile?.name}
          </Text>
          <div style={{ marginTop: 8 }}>
            <Text type="secondary">{previewFile?.url}</Text>
          </div>
        </div>
      </Modal>
    </Form>
  );
};

export default ExpertForm;
