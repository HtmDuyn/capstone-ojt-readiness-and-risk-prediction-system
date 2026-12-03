import { ActionToastContainer } from '@/components/common/ActionToastContainer';
import { getMenuByRole } from '@/config';
import { EnterpriseProvider } from '@/contexts/EnterpriseContext';
import { enterpriseToastContainerId } from '@/utils/enterprise/enterpriseToast';
import { BaseLayout } from './BaseLayout';

export default function EnterpriseLayout() {
  return <EnterpriseProvider>
    <BaseLayout
      navItems={getMenuByRole('enterprise')}
      homePath="/enterprise/dashboard"
      brandSubtitle="Đối tác Doanh nghiệp"
    />
    <ActionToastContainer containerId={enterpriseToastContainerId} label="Thông báo thao tác Doanh nghiệp" />
  </EnterpriseProvider>;
}
