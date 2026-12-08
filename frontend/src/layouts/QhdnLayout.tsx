import { ActionToastContainer } from '@/components/common/ActionToastContainer';
import { getMenuByRole } from '@/config';
import { qhdnToastContainerId } from '@/utils/qhdn/qhdnToast';
import { BaseLayout } from './BaseLayout';
import '@/components/enterprise/enterpriseDialogs.css';

export default function QhdnLayout() {
  return (
    <>
      <BaseLayout
        navItems={getMenuByRole('qhdn')}
        homePath="/qhdn/dashboard"
        brandSubtitle="Phòng Quan hệ Doanh nghiệp"
      />
      <ActionToastContainer containerId={qhdnToastContainerId} label="Thông báo thao tác QHDN" />
    </>
  );
}
