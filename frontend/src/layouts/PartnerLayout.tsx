import React, { Suspense } from "react";
import { useLocation, useNavigate, Outlet } from "react-router-dom";
import { useAuth } from "@/hooks/shared/useAuth";
import { CollapsibleSidebar } from "@/components/common/CollapsibleSidebar";
import { useSidebar } from "@/hooks/shared/useSidebar";
import { PartnerHeader, type PartnerHeaderUserSummary } from "@/components/partner/PartnerHeader";
import { Footer } from "@/components/common/Footer";
import type { NavItem } from "@/types/common.types";

export interface PartnerLayoutProps {
  role: 'enterprise' | 'qhdn';
  navItems: NavItem[];
  homePath: string;
  brandTitle?: string;
  brandSubtitle?: string;
  userSummary?: PartnerHeaderUserSummary;
  children?: React.ReactNode;
}

export const PartnerLayout: React.FC<PartnerLayoutProps> = ({
  role,
  navItems,
  homePath,
  brandTitle = "FPT University",
  brandSubtitle = "Hệ thống quản lý",
  userSummary,
  children,
}) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { onOpenMobile, ...sidebar } = useSidebar(role);
  const isEnterprise = role === 'enterprise';
  const isEnterpriseDashboard = isEnterprise && location.pathname.replace(/\/$/, '') === homePath;
  const isQhdn = role === 'qhdn';

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const resolvedUserSummary: PartnerHeaderUserSummary = userSummary || {
    fullName: user?.name || 'Người dùng',
    email: user?.email || '',
    subtitle: role.toUpperCase(),
    avatar: user?.avatar || '',
  };

  return (
    <>
      <div className={`ojt-app-shell relative flex min-h-screen flex-col text-[var(--ojt-ink)] antialiased selection:text-white ${isEnterpriseDashboard ? 'enterprise-dashboard-shell selection:bg-[var(--ojt-accent)]' : 'selection:bg-orange-500'}`}>
        <div className="app-background" aria-hidden="true" />

        {/* Điều hướng Sidebar */}
        <CollapsibleSidebar
          {...sidebar}
          navItems={navItems}
          title={brandTitle}
          subtitle={brandSubtitle}
          homePath={homePath}
          onLogout={handleLogout}
        />

        {/* Khu vực nội dung chính */}
        <div inert={sidebar.isOpenMobile || undefined} className={`relative z-10 flex min-h-screen min-w-0 flex-1 flex-col transition-[padding-left] duration-300 ease-in-out motion-reduce:transition-none ${sidebar.desktopOpen ? 'lg:pl-[260px]' : 'lg:pl-14'}`}>
          {/* Header trên cùng */}
          <PartnerHeader
            user={resolvedUserSummary}
            profilePath={isQhdn ? '/qhdn/profile' : undefined}
            sidebarId={sidebar.id}
            sidebarOpen={sidebar.isOpenMobile}
            onOpenMobileMenu={onOpenMobile}
            onLogout={handleLogout}
          />

          {/* Container chính thống nhất qua Dashboard & Modules */}
          <main className={`relative z-10 flex-1 px-4 sm:px-6 lg:px-8 py-6 w-full max-w-[1520px] mx-auto space-y-6 ${isEnterprise ? 'enterprise-workspace' : isQhdn ? 'qhdn-workspace' : ''}`}>
            <div key={location.pathname} className={isQhdn ? 'qhdn-page-transition' : isEnterpriseDashboard ? undefined : 'enterprise-page-transition'}>
              {children || <Suspense fallback={<p role="status" className="py-8 text-center text-sm text-slate-500">Đang tải trang…</p>}><Outlet /></Suspense>}
            </div>

            {/* Footer của Dashboard */}
            <Footer />
          </main>
        </div>


      </div>
    </>
  );
};

export default PartnerLayout;
