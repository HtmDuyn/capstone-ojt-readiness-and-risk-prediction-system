import { ToastContainer } from 'react-toastify';
import { getMenuByRole } from '@/config';
import { qhdnToastContainerId } from '@/utils/qhdn/qhdnToast';
import { BaseLayout } from './BaseLayout';

export default function QhdnLayout() {
  return (
    <>
      <BaseLayout
        navItems={getMenuByRole('qhdn')}
        homePath="/qhdn/dashboard"
        brandSubtitle="Phòng Quan hệ Doanh nghiệp"
      />
      <ToastContainer
        containerId={qhdnToastContainerId}
        position="top-right"
        autoClose={4500}
        limit={3}
        newestOnTop
        aria-label="Thông báo thao tác QHDN"
        toastClassName="rounded-xl border border-slate-200 text-sm leading-relaxed text-slate-800"
      />
    </>
  );
}
