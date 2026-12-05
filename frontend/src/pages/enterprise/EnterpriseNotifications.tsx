import { AccountNotificationsPage } from '@/components/common/AccountNotificationsPage';
import { notifyEnterprise } from '@/utils/enterprise/enterpriseToast';

// Dùng hộp thông báo tài khoản chung và gửi phản hồi thao tác tới vùng toast của doanh nghiệp.
export default function EnterpriseNotifications() {
  return <AccountNotificationsPage description="Theo dõi thông báo được gửi đến tài khoản doanh nghiệp." badge="Doanh nghiệp" bannerVariant="enterprise" detailed onActionFeedback={notifyEnterprise} />;
}
