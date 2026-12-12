import { EnterpriseScreenHeader } from '@/components/enterprise/EnterpriseScreenHeader';
import { PartnerNotificationsPage } from '@/components/partner/PartnerNotificationsPage';
import { notifyEnterprise } from '@/utils/enterprise/enterpriseToast';

// Dùng hộp thông báo tài khoản chung và gửi phản hồi thao tác tới vùng toast của doanh nghiệp.
export default function EnterpriseNotifications() {
  return <PartnerNotificationsPage description="Theo dõi thông báo được gửi đến tài khoản doanh nghiệp." badge="Doanh nghiệp" bannerVariant="enterprise" banner={<EnterpriseScreenHeader title="Thông báo" description="Theo dõi các cập nhật gửi đến tài khoản doanh nghiệp." />} onActionFeedback={notifyEnterprise} />;
}
