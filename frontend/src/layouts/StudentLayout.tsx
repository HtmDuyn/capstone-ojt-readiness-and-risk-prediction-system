import { Suspense, useEffect } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/shared/useAuth';
import { useSidebar } from '@/hooks/shared/useSidebar';
import { StudentPortalProvider, useStudentPortal } from '@/contexts/StudentPortalContext';
import { StudentNavigation } from '@/components/student/StudentNavigation';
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
  return <div className="student-shell" data-sidebar-expanded={sidebar.desktopOpen}>
    <div className="app-background" aria-hidden="true" />
    <StudentNavigation items={navItems} sidebar={sidebar} onLogout={handleLogout} />
    <div className="student-workspace" inert={sidebar.isOpenMobile || undefined}>
      <StudentHeader user={{
        fullName:profile?.fullName || user?.name || 'Sinh viên', email:profile?.email || user?.email || '',
        code:profile?.studentCode, subtitle:[profile?.studentCode,profile?.currentSemester != null ? `Kỳ ${profile.currentSemester}` : null].filter(Boolean).join(' - ') || 'Sinh viên',
        avatar:user?.avatar || '', department:profile?.program?.majorName,
      }} onOpenMobileMenu={onOpenMobile} onLogout={handleLogout}
        sidebarId={sidebar.id} mobileMenuOpen={sidebar.isOpenMobile} showSearch={false} />
      <main className="student-main">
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
