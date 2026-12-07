import React, { Suspense, useState } from "react";
import { useLocation, useNavigate, Outlet } from "react-router-dom";
import { useAuth } from "@/hooks/shared/useAuth";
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

const enterpriseSidebarId = 'enterprise-sidebar';
const enterpriseSidebarStorageKey = 'ojt.enterprise.sidebar';
type SidebarSize = 'desktop' | 'mobile';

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [enterpriseSidebar, setEnterpriseSidebar] = useState(() => {
    try {
      return {
        desktop: localStorage.getItem(`${enterpriseSidebarStorageKey}.desktop`) !== 'closed',
        mobile: localStorage.getItem(`${enterpriseSidebarStorageKey}.mobile`) === 'open',
      };
    } catch {
      return { desktop: true, mobile: false };
    }
  });
  const isEducation = user?.role === 'education';
  const isEnterprise = user?.role === 'enterprise';
  const isEnterpriseDashboard = isEnterprise && location.pathname.replace(/\/$/, '') === homePath;
  const isQhdn = user?.role === 'qhdn';
  const isAdmin = user?.role === 'admin' || user?.roleCode === 'ADMIN';
  const hideHeaderTools = user?.role === 'enterprise' || user?.role === 'qhdn';
  const showNotifications = !isEducation && !isEnterprise && !isQhdn && user?.roleCode !== 'ADMIN' && user?.role !== 'admin';
  const RoleSidebar = isEducation ? EducationSidebar : Sidebar;

  const changeEnterpriseSidebar = (size: SidebarSize, open: boolean) => {
    setEnterpriseSidebar(current => ({ ...current, [size]: open }));
    try {
      localStorage.setItem(`${enterpriseSidebarStorageKey}.${size}`, open ? 'open' : 'closed');
    } catch {
      // The sidebar remains usable when browser storage is unavailable.
    }
    requestAnimationFrame(() => {
      document.getElementById(`${enterpriseSidebarId}-${open ? 'close' : 'open'}-${size}`)?.focus({ preventScroll: true });
    });
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const resolvedUserSummary: HeaderUserSummary = userSummary || {
    fullName: user?.name || (isEducation ? 'Phòng Đào tạo' : 'Người dùng'),
    email: user?.email || '',
    code: user?.role === 'student' ? undefined : user?.id,
    subtitle: user?.role?.toUpperCase(),
    avatar: user?.avatar || '',
  };

  return (
    <>
      <div className={`relative flex min-h-screen flex-col antialiased selection:text-white ${isEnterprise ? 'enterprise-shell overflow-x-clip text-[var(--ojt-ink)]' : 'overflow-x-hidden bg-[#f7f9ff] text-slate-800'} ${isEnterpriseDashboard ? 'enterprise-dashboard-shell selection:bg-[var(--ojt-accent)]' : 'selection:bg-orange-500'}`}>
        {!isEnterprise && <div className="app-background" aria-hidden="true" />}

        {/* Điều hướng Sidebar */}
        <RoleSidebar
          navItems={navItems}
          title={brandTitle}
          subtitle={brandSubtitle}
          homePath={homePath}
          isOpenMobile={isEnterprise ? enterpriseSidebar.mobile : mobileMenuOpen}
          onCloseMobile={() => isEnterprise ? changeEnterpriseSidebar('mobile', false) : setMobileMenuOpen(false)}
          onLogout={handleLogout}
          {...(isEnterprise ? {
            id: enterpriseSidebarId,
            desktopOpen: enterpriseSidebar.desktop,
            onCloseDesktop: () => changeEnterpriseSidebar('desktop', false),
            onOpenDesktop: () => changeEnterpriseSidebar('desktop', true),
            onOpenMobile: () => changeEnterpriseSidebar('mobile', true),
          } : {})}
        />

        {/* Khu vực nội dung chính */}
        <div className={`relative z-10 flex min-h-screen min-w-0 flex-1 flex-col ${!isEnterprise || enterpriseSidebar.desktop ? 'lg:pl-[260px]' : 'lg:pl-14'} ${isEnterprise ? 'motion-safe:lg:transition-[padding-left] motion-safe:lg:duration-[260ms] motion-safe:lg:ease-[cubic-bezier(0.22,1,0.36,1)]' : 'transition-all duration-300'}`}>
          {/* Header trên cùng */}
          <Header
            user={resolvedUserSummary}
            profilePath={
              user?.role === 'admin' ? '/admin/profile' :
              user?.role === 'qhdn' ? '/qhdn/profile' : undefined
            }
            showNotifications={showNotifications}
            showLanguage={!isAdmin && !isEducation && !hideHeaderTools}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            sticky={!isEnterprise}
            showMobileMenu={!isEnterprise}
            onLogout={handleLogout}
            showSearch={
              !hideHeaderTools &&
              brandSubtitle !== "Phòng Đào tạo" &&
              brandSubtitle !== "Quản trị viên"
            }
          />

          {/* Container chính thống nhất qua Dashboard & Modules */}
          <main className={`relative z-10 flex-1 px-4 sm:px-6 lg:px-8 py-6 w-full max-w-[1520px] mx-auto space-y-6 ${isEnterprise ? 'enterprise-workspace' : isQhdn ? 'qhdn-workspace' : ''}`}>
            {isEnterprise || isQhdn
              ? <div key={location.pathname} className={isQhdn ? 'qhdn-page-transition' : isEnterpriseDashboard ? undefined : 'enterprise-page-transition'}>{children || <Suspense fallback={<p role="status" className="py-8 text-center text-sm text-slate-500">Đang tải trang…</p>}><Outlet /></Suspense>}</div>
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
