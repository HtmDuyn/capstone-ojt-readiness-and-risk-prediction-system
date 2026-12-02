import { ActionToastContainer } from '@/components/common/ActionToastContainer';
import { getMenuByRole } from '@/config';
import { educationToastContainerId } from '@/utils/education/educationToast';
import { BaseLayout } from './BaseLayout';

export default function EducationLayout() {
  return <>
    <BaseLayout
      navItems={getMenuByRole('education')}
      homePath="/education/dashboard"
      brandSubtitle="Phòng Đào tạo"
    />
    <ActionToastContainer containerId={educationToastContainerId} label="Thông báo thao tác Đào tạo" />
  </>;
}
