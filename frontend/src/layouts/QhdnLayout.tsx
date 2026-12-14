import { ActionToastContainer } from '@/components/common/ActionToastContainer';
import { getMenuByRole } from '@/config';
import { qhdnToastContainerId } from '@/utils/qhdn/qhdnToast';
import { PartnerLayout } from './PartnerLayout';

export default function QhdnLayout() {
  return (
    <>
      <PartnerLayout
        role="qhdn"
        navItems={getMenuByRole('qhdn')}
        homePath="/qhdn/dashboard"
      />
      <ActionToastContainer containerId={qhdnToastContainerId} label="Thông báo thao tác QHDN" />
    </>
  );
}
