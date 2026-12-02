import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  CopyOutlined,
  KeyOutlined,
  MailOutlined,
  PhoneOutlined,
  SaveOutlined,
  SafetyCertificateOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  DatePicker,
  Divider,
  Form,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { useActiveMasterDataOptions } from '../../hooks';
import { createExpertWithAccount, validateVietnamesePhone } from '../../services/expert.service';
import type { CreateExpertWithAccountDTO } from '../../types/expert';
import { formatDate } from '../../utils/format';

const { Title, Text, Paragraph } = Typography;

export const ExpertCreatePage: React.FC = () => {
  const { t, i18n } = useTranslation(['expert', 'common', 'validation', 'account', 'masterData']);
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [form] = Form.useForm<CreateExpertWithAccountDTO & { contractStartDate?: dayjs.Dayjs }>();
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Master Data Options
  const { data: contractOptions = [] } = useActiveMasterDataOptions('contract_type');
  const { data: roleOptions = [] } = useActiveMasterDataOptions('professional_role');
  const { data: specOptions = [] } = useActiveMasterDataOptions('specialization');
  const { data: standardOptions = [] } = useActiveMasterDataOptions('standard');
  const { data: trainingOptions = [] } = useActiveMasterDataOptions('training_course');
  const { data: certOptions = [] } = useActiveMasterDataOptions('certification');
  const { data: skillOptions = [] } = useActiveMasterDataOptions('skill');
  const { data: certStandardOptions = [] } = useActiveMasterDataOptions('certification_standard');

  // Modal hiển thị mật khẩu ban đầu
  const [successModalVisible, setSuccessModalVisible] = useState(false);
  const [createdResult, setCreatedResult] = useState<{
    expertName: string;
    expertId: string;
    username: string;
    personalEmail: string;
    phone: string;
    initialPassword: string;
  } | null>(null);

  const handleFinish = async (values: CreateExpertWithAccountDTO & { contractStartDate?: dayjs.Dayjs }) => {
    try {
      setIsSubmitting(true);

      const chosenContract = contractOptions.find(
        (o) => o.value === values.contract || o.name === values.contract,
      );
      const contractStartDate = values.contractStartDate
        ? values.contractStartDate.format('YYYY-MM-DD')
        : dayjs().format('YYYY-MM-DD');

      let contractEndDate: string | undefined = undefined;
      if (chosenContract?.durationValue && chosenContract?.durationUnit) {
        contractEndDate = dayjs(contractStartDate)
          .add(chosenContract.durationValue, chosenContract.durationUnit)
          .format('YYYY-MM-DD');
      }

      const result = await createExpertWithAccount({
        expertName: values.expertName.trim(),
        personalEmail: values.personalEmail.trim(),
        companyEmail: values.companyEmail?.trim() || undefined,
        phone: values.phone.trim(),
        workplace: values.workplace?.trim() || undefined,
        contract: chosenContract?.name || values.contract,
        contractTypeId: chosenContract?.value,
        contractStartDate,
        contractEndDate,
        specialization: values.specialization || [],
        standards: values.standards || [],
        role: values.role,
        roles: values.roles,
        training: values.training || [],
        certifications: values.certifications || [],
        skills: values.skills || [],
        certificationStandards: values.certificationStandards || [],
        certificationStandardIds: (values.certificationStandards || [])
          .map((name) => certStandardOptions.find((o) => o.name === name)?.value)
          .filter(Boolean) as string[],
        education: values.education?.trim() || undefined,
        address: values.address?.trim() || undefined,
        city: values.city?.trim() || undefined,
      });

      setCreatedResult({
        expertName: result.expert.expertName,
        expertId: result.expert.id,
        username: result.expert.personalEmail || result.expert.email,
        personalEmail: result.expert.personalEmail || result.expert.email,
        phone: result.expert.phone,
        initialPassword: result.initialPassword,
      });

      setSuccessModalVisible(true);
    } catch (err) {
      message.error(
        err instanceof Error
          ? err.message
          : t('common:error_occurred'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyPassword = () => {
    if (createdResult?.initialPassword) {
      navigator.clipboard.writeText(createdResult.initialPassword);
      message.success(t('expert:copy_password_success'));
    }
  };

  const handleGoToDetail = () => {
    setSuccessModalVisible(false);
    if (createdResult?.expertId) {
      navigate(`/experts/${createdResult.expertId}`);
    } else {
      navigate('/experts');
    }
  };

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Space size={12}>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/experts')}>
            {t('common:back')}
          </Button>
          <div>
            <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
              {t('expert:create_page_title')}
            </Title>
            <Text type="secondary" style={{ fontSize: 13 }}>
              {t('expert:create_page_desc')}
            </Text>
          </div>
        </Space>
      </div>

      <Card
        bordered={false}
        style={{ borderRadius: 12, boxShadow: '0 2px 10px rgba(0, 0, 0, 0.04)' }}
      >
        <div style={{ marginBottom: 20 }}>
          <Space align="center" size={8}>
            <UserAddOutlined style={{ fontSize: 20, color: '#1677ff' }} />
            <Text strong style={{ fontSize: 16 }}>
              {t('expert:sec1_title')}
            </Text>
            <Tag color="green">{t('expert:sec1_tag')}</Tag>
          </Space>
          <Paragraph type="secondary" style={{ margin: '6px 0 0', fontSize: 13 }}>
            {t('expert:sec1_desc')}
          </Paragraph>
        </div>

        <Form
          form={form}
          layout="vertical"
          onFinish={handleFinish}
        >
          <Row gutter={24}>
            {/* Họ và tên */}
            <Col xs={24} md={12}>
              <Form.Item
                label={t('expert:field_fullname')}
                name="expertName"
                rules={[
                  { required: true, message: t('validation:required') },
                  { min: 3, message: 'Họ tên tối thiểu 3 ký tự!' },
                ]}
              >
                <Input placeholder="Ví dụ: GS.TS. Nguyễn Văn An" size="large" />
              </Form.Item>
            </Col>

            {/* Số điện thoại */}
            <Col xs={24} md={12}>
              <Form.Item
                label={t('expert:field_phone')}
                name="phone"
                rules={[
                  { required: true, message: t('validation:required') },
                  {
                    validator: (_, value) => {
                      if (!value || validateVietnamesePhone(value)) {
                        return Promise.resolve();
                      }
                      return Promise.reject(
                        new Error(t('validation:invalid_phone')),
                      );
                    },
                  },
                ]}
                extra={t('account:phone_hint')}
              >
                <Input
                  prefix={<PhoneOutlined style={{ color: 'rgba(0,0,0,0.25)' }} />}
                  placeholder="0912 345 678"
                  size="large"
                />
              </Form.Item>
            </Col>

            {/* Email cá nhân */}
            <Col xs={24} md={12}>
              <Form.Item
                label={t('expert:field_personal_email')}
                name="personalEmail"
                rules={[
                  { required: true, message: t('validation:required') },
                  { type: 'email', message: t('validation:invalid_email') },
                ]}
                extra={t('account:personal_email_hint')}
              >
                <Input
                  prefix={<MailOutlined style={{ color: 'rgba(0,0,0,0.25)' }} />}
                  placeholder="an.nguyen@gmail.com"
                  size="large"
                />
              </Form.Item>
            </Col>

            {/* Email công ty */}
            <Col xs={24} md={12}>
              <Form.Item
                label={t('expert:field_company_email')}
                name="companyEmail"
                rules={[{ type: 'email', message: t('validation:invalid_email') }]}
                extra={t('account:company_email_hint')}
              >
                <Input
                  prefix={<MailOutlined style={{ color: 'rgba(0,0,0,0.25)' }} />}
                  placeholder="an.nguyen@vietnamcert.com"
                  size="large"
                />
              </Form.Item>
            </Col>
          </Row>

          <Divider style={{ margin: '20px 0' }} />

          <div style={{ marginBottom: 20 }}>
            <Space align="center" size={8}>
              <SafetyCertificateOutlined style={{ fontSize: 20, color: '#52c41a' }} />
              <Text strong style={{ fontSize: 16 }}>
                {t('expert:sec2_title')}
              </Text>
            </Space>
          </div>

          <Row gutter={24}>
            {/* Loại hợp đồng */}
            <Col xs={24} md={12}>
              <Form.Item
                label={t('expert:field_contract_type')}
                name="contract"
                rules={[{ required: true, message: t('validation:required') }]}
              >
                <Select
                  size="large"
                  showSearch
                  placeholder={t('expert:filter_contract_placeholder')}
                  options={contractOptions}
                  filterOption={(input, option) =>
                    ((option?.label as string) || (option?.name as string) || '')
                      .toLowerCase()
                      .includes(input.toLowerCase())
                  }
                />
              </Form.Item>
            </Col>

            {/* Ngày bắt đầu hợp đồng */}
            <Col xs={24} md={12}>
              <Form.Item
                label={t('expert:field_contract_start')}
                name="contractStartDate"
                initialValue={dayjs()}
                rules={[{ required: true, message: t('validation:required') }]}
              >
                <DatePicker
                  size="large"
                  style={{ width: '100%' }}
                  format={i18n.language === 'en' ? 'MM/DD/YYYY' : 'DD/MM/YYYY'}
                  placeholder={t('expert:field_contract_start')}
                />
              </Form.Item>
            </Col>

            {/* Khối hiển thị thông tin thời hạn hợp đồng & ngày hết hạn tự tính */}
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
                  const matchedOpt = contractOptions.find(
                    (o) => o.value === selContract || o.name === selContract,
                  );

                  if (matchedOpt) {
                    const hasDuration = matchedOpt.durationValue && matchedOpt.durationUnit;
                    const unitLabel =
                      matchedOpt.durationUnit === 'day'
                        ? t('masterData:unit_day')
                        : matchedOpt.durationUnit === 'month'
                        ? t('masterData:unit_month')
                        : t('masterData:unit_year');
                    const endDateStr = hasDuration && selStartDate
                      ? formatDate(selStartDate.add(matchedOpt.durationValue!, matchedOpt.durationUnit!), i18n.language)
                      : hasDuration
                      ? t('expert:contract_no_start_date')
                      : t('expert:contract_no_limit');

                    return (
                      <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 16, borderRadius: 8 }}
                        message={
                          <span>
                            {/* Thời hạn hợp đồng: */} {/* Ngày hết hạn hợp đồng */}
                            {t('expert:contract_alert_type')} <strong>{matchedOpt.name}</strong> ({matchedOpt.code}) &nbsp;|&nbsp;
                            {t('expert:contract_alert_duration')} <strong>{hasDuration ? `${matchedOpt.durationValue} ${unitLabel}` : t('expert:contract_no_limit')}</strong> &nbsp;|&nbsp;
                            {t('expert:contract_alert_end_date')} <strong style={{ color: '#1677ff' }}>{endDateStr}</strong>
                          </span>
                        }
                      />
                    );
                  }
                  return null;
                }}
              </Form.Item>
            </Col>

            {/* Vai trò */}
            <Col xs={24} md={12}>
              <Form.Item
                label={t('expert:field_roles')}
                name="roles"
                rules={[{ required: true, message: t('validation:required') }]}
              >
                <Select
                  mode="multiple"
                  size="large"
                  placeholder={t('expert:filter_role_placeholder')}
                  options={roleOptions.map((opt) => ({ label: opt.name, value: opt.name }))}
                />
              </Form.Item>
            </Col>

            {/* Lĩnh vực chuyên môn */}
            <Col xs={24} md={12}>
              <Form.Item
                label={t('expert:field_specializations')}
                name="specialization"
                rules={[{ required: true, message: t('validation:required') }]}
              >
                <Select
                  mode="multiple"
                  size="large"
                  placeholder={t('expert:filter_spec_placeholder')}
                  options={specOptions.map((opt) => ({ label: opt.name, value: opt.name }))}
                />
              </Form.Item>
            </Col>

            {/* Tiêu chuẩn */}
            <Col xs={24} md={12}>
              <Form.Item label={t('expert:field_standards')} name="standards">
                <Select
                  mode="multiple"
                  size="large"
                  placeholder={t('expert:filter_standard_placeholder')}
                  options={standardOptions.map((opt) => ({ label: opt.name, value: opt.name }))}
                />
              </Form.Item>
            </Col>

            {/* Khóa đào tạo */}
            <Col xs={24} md={12}>
              <Form.Item label={t('expert:field_training_courses')} name="training">
                <Select
                  mode="multiple"
                  size="large"
                  placeholder={t('expert:filter_training_placeholder')}
                  options={trainingOptions.map((opt) => ({ label: opt.name, value: opt.name }))}
                />
              </Form.Item>
            </Col>

            {/* Chứng chỉ */}
            <Col xs={24} md={12}>
              <Form.Item label={t('expert:field_certifications')} name="certifications">
                <Select
                  mode="multiple"
                  size="large"
                  placeholder={t('expert:filter_cert_placeholder')}
                  options={certOptions.map((opt) => ({ label: opt.name, value: opt.name }))}
                />
              </Form.Item>
            </Col>

            {/* Kỹ năng */}
            <Col xs={24} md={12}>
              <Form.Item label={t('expert:field_skills')} name="skills">
                <Select
                  mode="multiple"
                  size="large"
                  placeholder={t('expert:filter_skill_placeholder')}
                  options={skillOptions.map((opt) => ({ label: opt.name, value: opt.name }))}
                />
              </Form.Item>
            </Col>

            {/* Chuẩn mực chứng nhận (chỉ chọn từ Master Data, không nhập tự do) */}
            <Col xs={24} md={12}>
              <Form.Item
                label={t('masterData:module_certification_standard_full')}
                name="certificationStandards"
              >
                <Select
                  mode="multiple"
                  size="large"
                  showSearch
                  placeholder={t('masterData:search_placeholder', {
                    itemLabel: t('masterData:module_certification_standard_full'),
                  })}
                  options={certStandardOptions.map((opt) => ({
                    label: opt.label,
                    value: opt.name,
                  }))}
                  filterOption={(input, option) =>
                    ((option?.label as string) || '').toLowerCase().includes(input.toLowerCase())
                  }
                />
              </Form.Item>
            </Col>

            {/* Học vấn / Trình độ */}
            <Col xs={24} md={12}>
              <Form.Item label={t('expert:field_education')} name="education">
                <Input placeholder="Ví dụ: Thạc sĩ Quản trị Kinh doanh - ĐH Quốc Gia" size="large" />
              </Form.Item>
            </Col>

            {/* Tỉnh / Thành phố */}
            <Col xs={24} md={12}>
              <Form.Item label="Tỉnh / Thành phố" name="city">
                <Input placeholder="Ví dụ: Hà Nội, TP. Hồ Chí Minh" size="large" />
              </Form.Item>
            </Col>
          </Row>

          <Divider style={{ margin: '24px 0 20px' }} />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <Button size="large" onClick={() => navigate('/experts')} disabled={isSubmitting}>
              {t('common:cancel')}
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              icon={<SaveOutlined />}
              loading={isSubmitting}
              style={{ fontWeight: 600, minWidth: 160 }}
            >
              {t('expert:btn_save_and_create_account')}
            </Button>
          </div>
        </Form>
      </Card>

      {/* Modal hiển thị mật khẩu ban đầu sau khi tạo thành công */}
      <Modal
        title={
          <Space>
            <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 22 }} />
            <span style={{ fontSize: 17, fontWeight: 700 }}>{t('expert:success_modal_title')}</span>
          </Space>
        }
        open={successModalVisible}
        closable={false}
        footer={[
          <Button key="copy" icon={<CopyOutlined />} onClick={handleCopyPassword}>
            {t('expert:copy_password')}
          </Button>,
          <Button key="detail" type="primary" onClick={handleGoToDetail} style={{ fontWeight: 600 }}>
            {t('expert:go_to_profile')}
          </Button>,
        ]}
        width={580}
      >
        <div style={{ padding: '8px 0' }}>
          <Alert
            type="success"
            showIcon
            message={t('expert:success_alert_msg', { name: createdResult?.expertName, id: createdResult?.expertId })}
            description={t('expert:success_alert_desc')}
            style={{ marginBottom: 20 }}
          />

          <Card
            size="small"
            style={{
              background: '#fafafa',
              borderRadius: 8,
              border: '1px dashed #d9d9d9',
              marginBottom: 16,
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <Text type="secondary">{t('account:form_username')}:</Text>
                <Text strong>{createdResult?.personalEmail}</Text>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <Text type="secondary">{t('account:form_phone')}:</Text>
                <Text strong>{createdResult?.phone}</Text>
              </div>
              <Divider style={{ margin: '6px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text type="secondary" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <KeyOutlined style={{ color: '#1677ff' }} />
                  <span>{t('expert:initial_password_label')}</span>
                </Text>
                <Space>
                  <Tag
                    color="blue"
                    style={{
                      fontSize: 16,
                      fontWeight: 700,
                      padding: '4px 12px',
                      letterSpacing: 1,
                    }}
                  >
                    {createdResult?.initialPassword}
                  </Tag>
                  <Button size="small" icon={<CopyOutlined />} onClick={handleCopyPassword}>
                    Copy
                  </Button>
                </Space>
              </div>
            </div>
          </Card>

          <Paragraph type="secondary" style={{ fontSize: 13, marginBottom: 0 }}>
            ⚠️ <strong>{t('common:warning')}:</strong> {t('expert:initial_password_note')}
          </Paragraph>
        </div>
      </Modal>
    </div>
  );
};

export default ExpertCreatePage;
