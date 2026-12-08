import { Suspense, useEffect } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/shared/useAuth';
import { useSidebar } from '@/hooks/shared/useSidebar';
import { StudentPortalProvider, useStudentPortal } from '@/contexts/StudentPortalContext';
import { Sidebar } from '@/components/common/Sidebar';
import { Footer } from '@/components/common/Footer';
import { ActionToastContainer } from '@/components/common/ActionToastContainer';
import { StudentHeader } from '@/components/student/StudentHeader';
import { STUDENT_NAV_ITEMS } from '@/config/menus/studentMenu';
import { FirstPasswordChangePage } from '@/pages/auth/FirstPasswordChangePage';
import { useStudentResource } from '@/hooks/student/useStudentResource';
import { getStudentNotifications } from '@/services/studentService';
import { studentToastContainerId } from '@/utils/student/studentToast';

function StudentShell() {
  const { user, logout } = useAuth();
  const portal = useStudentPortal();
  const navigate = useNavigate();
  const { onOpenMobile, ...sidebar } = useSidebar('student');
  const notificationBadge = useStudentResource(
    portal.profile && !portal.loading && !portal.mustChangePassword
      ? `notification-badge:${portal.profile.id}:${portal.revision}` : null,
    signal => getStudentNotifications(1, signal, undefined, 1),
  );
  const { setUnreadCount } = portal;
  useEffect(() => {
    if (notificationBadge.data) {
      setUnreadCount(previous => previous ?? notificationBadge.data!.unreadCount);
    }
  }, [notificationBadge.data, setUnreadCount]);
  const navItems = STUDENT_NAV_ITEMS.map(item => item.id === 'notifications'
    ? { ...item, hasBadge: (portal.unreadCount ?? 0) > 0 } : item);
  if (portal.mustChangePassword) return <FirstPasswordChangePage />;
  if (portal.loading && !portal.profile) return null;
  const profile = portal.profile;
  const handleLogout = () => { logout(); navigate('/login'); };
  return <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#f7f9ff] text-slate-800 antialiased selection:bg-orange-500 selection:text-white">
    <div className="app-background" aria-hidden="true" />
    <Sidebar navItems={navItems} title="FPT University" subtitle="Cổng Sinh viên" homePath="/student/dashboard"
      {...sidebar} onLogout={handleLogout} />
    <div className={`relative z-10 flex min-h-screen min-w-0 flex-1 flex-col ${sidebar.desktopOpen ? 'lg:pl-[260px]' : 'lg:pl-14'}`}>
      <StudentHeader user={{
        fullName:profile?.fullName || user?.name || 'Sinh viên', email:profile?.email || user?.email || '',
        code:profile?.studentCode, subtitle:[profile?.studentCode,profile?.currentSemester != null ? `Kỳ ${profile.currentSemester}` : null].filter(Boolean).join(' - ') || 'Sinh viên',
        avatar:user?.avatar || '', department:profile?.program?.majorName,
      }} sidebarId={sidebar.id} sidebarOpen={sidebar.isOpenMobile} onOpenMobileMenu={onOpenMobile} onLogout={handleLogout}
        showSearch={false} />
      <main className="relative z-10 mx-auto w-full max-w-[1520px] flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <Suspense fallback={<p role="status" className="py-8 text-center text-sm text-slate-500">Đang tải trang…</p>}>
          <Outlet />
        </Suspense>
        <Footer />
      </main>
    </div>
    <ActionToastContainer containerId={studentToastContainerId} label="Thông báo thao tác Sinh viên" />
  </div>;
}

export default function StudentLayout() {
  return <StudentPortalProvider><StudentShell /></StudentPortalProvider>;
}
