import React, { Suspense, useCallback, useId, useState } from "react";
import { useLocation, useNavigate, Outlet } from "react-router-dom";
import { useAuth } from "@/hooks/shared/useAuth";
import { useSidebar } from "@/hooks/shared/useSidebar";
import { EducationSidebar } from "@/components/education/EducationSidebar";
import { Sidebar } from "@/components/common/Sidebar";
import { Header, type HeaderUserSummary } from "@/components/common/Header";
import { Footer } from "@/components/common/Footer";
import type { NavItem } from "@/types/common.types";

export interface BaseLayoutProps {
  navItems: NavItem[];
  homePath?: string;
  brandTitle?: string;
  brandSubtitle?: string;
  userSummary?: HeaderUserSummary;
  children?: React.ReactNode;
}

export const BaseLayout: React.FC<BaseLayoutProps> = ({
  navItems,
  homePath = "/student/dashboard",
  brandTitle = "FPT University",
  brandSubtitle = "Hệ thống quản lý",
  userSummary,
  children,
}) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const defaultSidebarId = useId();
  const { id: educationSidebarId, desktopOpen, onCloseDesktop, onOpenDesktop } = useSidebar('education');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);
  const isEducation = user?.role === 'education';
  const sidebarId = isEducation ? educationSidebarId : defaultSidebarId;
  const isEnterprise = user?.role === 'enterprise';
  const isQhdn = user?.role === 'qhdn';
  const isAdmin = user?.role === 'admin' || user?.roleCode === 'ADMIN';
  const hideHeaderTools = user?.role === 'enterprise' || user?.role === 'qhdn';
  const showNotifications = !isEducation && !isEnterprise && !isQhdn && user?.roleCode !== 'ADMIN' && user?.role !== 'admin';

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const sidebarProps = {
    navItems,
    title: brandTitle,
    subtitle: brandSubtitle,
    homePath,
    isOpenMobile: mobileMenuOpen,
    onCloseMobile: closeMobileMenu,
    onLogout: handleLogout,
  };
  const contentClass = isEducation
    ? `education-shell-content min-w-0 motion-safe:transition-[padding-left] motion-safe:duration-300 ${desktopOpen ? 'lg:pl-[260px]' : 'lg:pl-14'}`
    : 'lg:pl-[260px] transition-all duration-300';

  const resolvedUserSummary: HeaderUserSummary = userSummary || {
    fullName: user?.name || (isEducation ? 'Phòng Đào tạo' : 'Người dùng'),
    email: user?.email || '',
    code: user?.role === 'student' ? undefined : user?.id,
    subtitle: user?.role?.toUpperCase(),
    avatar: user?.avatar || '',
  };

  return (
    <>
      <div className={`relative flex min-h-screen flex-col antialiased selection:bg-orange-500 selection:text-white ${isEducation ? 'ojt-app-shell education-app-shell' : 'overflow-x-hidden bg-[#f7f9ff] text-slate-800'}`}>
        <div className="app-background" aria-hidden="true" />

        {/* Điều hướng Sidebar */}
        {isEducation
          ? <EducationSidebar {...sidebarProps} id={sidebarId} desktopOpen={desktopOpen} onCloseDesktop={onCloseDesktop} onOpenDesktop={onOpenDesktop} />
          : <Sidebar {...sidebarProps} id={`${sidebarId}-navigation`} />}

        {/* Khu vực nội dung chính */}
        <div className={`relative z-10 flex min-h-screen flex-1 flex-col ${contentClass}`}>
          {/* Header trên cùng */}
          <Header
            user={resolvedUserSummary}
            sidebarId={sidebarId}
            sidebarOpen={mobileMenuOpen}
            profilePath={
              user?.role === 'admin' ? '/admin/profile' :
              user?.role === 'qhdn' ? '/qhdn/profile' : undefined
            }
            showNotifications={showNotifications}
            showLanguage={!isAdmin && !isEducation && !hideHeaderTools}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onLogout={handleLogout}
            showSearch={
              !hideHeaderTools &&
              brandSubtitle !== "Phòng Đào tạo" &&
              brandSubtitle !== "Quản trị viên"
            }
          />

          {/* Container chính thống nhất qua Dashboard & Modules */}
          <main className={`relative z-10 flex-1 px-4 sm:px-6 lg:px-8 py-6 w-full max-w-[1520px] mx-auto space-y-6 ${isEnterprise ? 'enterprise-workspace' : isQhdn ? 'qhdn-workspace' : isEducation ? 'education-workspace min-w-0' : ''}`}>
            {isEnterprise || isQhdn
              ? <div key={location.pathname} className={isQhdn ? 'qhdn-page-transition' : 'enterprise-page-transition'}>{children || <Suspense fallback={<p role="status" className="py-8 text-center text-sm text-slate-500">Đang tải trang…</p>}><Outlet /></Suspense>}</div>
              : children || <Suspense fallback={<p role="status" className="py-8 text-center text-sm text-slate-500">Đang tải trang…</p>}><Outlet /></Suspense>}

            {/* Footer của Dashboard */}
            <Footer />
          </main>
        </div>


      </div>
    </>
  );
};

export default BaseLayout;
