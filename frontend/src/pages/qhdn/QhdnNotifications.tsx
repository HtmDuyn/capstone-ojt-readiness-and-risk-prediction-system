import { AccountNotificationsPage } from '@/components/common/AccountNotificationsPage';
import { QhdnPageHeader } from '@/components/qhdn/QhdnPageHeader';
import { notifyQhdn } from '@/utils/qhdn/qhdnToast';

export default function QhdnNotifications() {
  return <AccountNotificationsPage
    description="Theo dõi thông báo được gửi đến tài khoản Quan hệ Doanh nghiệp."
    badge="Phòng QHDN"
    detailed
    bannerVariant="qhdn"
    onActionFeedback={notifyQhdn}
    banner={<QhdnPageHeader
      title="Thông báo"
      description="Theo dõi thông báo được gửi đến tài khoản Quan hệ Doanh nghiệp."
    />}
  />;
}
