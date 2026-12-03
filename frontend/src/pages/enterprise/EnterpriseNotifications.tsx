import { AccountNotificationsPage } from '@/components/common/AccountNotificationsPage';
import { notifyEnterprise } from '@/utils/enterprise/enterpriseToast';

export default function EnterpriseNotifications() {
  return <AccountNotificationsPage description="Theo dõi thông báo được gửi đến tài khoản doanh nghiệp." badge="Doanh nghiệp" bannerVariant="enterprise" detailed onActionFeedback={notifyEnterprise} />;
}
