import { ActionToastContainer } from '@/components/common/ActionToastContainer';
import { getMenuByRole } from '@/config';
import { EnterpriseProvider } from '@/contexts/EnterpriseContext';
import { enterpriseToastContainerId } from '@/utils/enterprise/enterpriseToast';
import { PartnerLayout } from './PartnerLayout';
import '@/components/enterprise/enterpriseScreens.css';
import '@/components/enterprise/enterpriseDialogs.css';

// Khung dùng chung của doanh nghiệp gồm điều hướng, hồ sơ phiên đăng nhập và thông báo thao tác.
export default function EnterpriseLayout() {
  return <EnterpriseProvider>
    <PartnerLayout
      role="enterprise"
      navItems={getMenuByRole('enterprise')}
      homePath="/enterprise/dashboard"
      brandSubtitle="Đối tác Doanh nghiệp"
    />
    <ActionToastContainer containerId={enterpriseToastContainerId} label="Thông báo thao tác Doanh nghiệp" />
  </EnterpriseProvider>;
}
