import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { FptLogoIcon, CloseIcon, SignOutIcon } from "@/components/common/icons/AppIcons";

import { ChevronDown, ChevronRight } from "lucide-react";
import type { NavItem } from "@/types/common.types";

interface SidebarProps {
  navItems: NavItem[];
  title?: string;
  subtitle?: string;
  homePath?: string;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
  onLogout?: () => void;
}

export const EducationSidebar: React.FC<SidebarProps> = ({
  navItems,
  title = "FPT University",
  subtitle = "Hệ thống quản lý",
  homePath = "/student/dashboard",
  isOpenMobile = false,
  onCloseMobile,
  onLogout,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>(
    {},
  );
  const [isMobile, setIsMobile] = React.useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches);
  const sidebarRef = React.useRef<HTMLElement>(null);
  const closeButtonRef = React.useRef<HTMLButtonElement>(null);
  const mobileDrawerOpen = isMobile && isOpenMobile;

  React.useEffect(() => {
    const query = window.matchMedia('(max-width: 1023px)');
    const update = () => {
      setIsMobile(query.matches);
      if (!query.matches) onCloseMobile?.();
    };
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [onCloseMobile]);

  React.useEffect(() => {
    if (!mobileDrawerOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusFrame = requestAnimationFrame(() => closeButtonRef.current?.focus({ preventScroll: true }));
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseMobile?.();
      }
      if (event.key !== 'Tab') return;
      const sidebar = sidebarRef.current;
      const controls = Array.from(sidebar?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex="0"]') ?? []).filter(element => element.getClientRects().length > 0);
      const first = controls[0], last = controls[controls.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || !sidebar?.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !sidebar?.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', handleKeyDown);
      if (previousFocus?.isConnected && window.matchMedia('(max-width: 1023px)').matches) previousFocus.focus();
    };
  }, [mobileDrawerOpen, onCloseMobile]);

  // Mở rộng nếu chuột đang hover (desktop) hoặc menu trên thiết bị di động được mở
  const isExpanded = true;
  const toggleGroup = (groupId: string, isOpen: boolean) => {
    setOpenGroups((prev) => ({
      ...prev,
      [groupId]: !isOpen,
    }));
  };

  return (
    <>
      {/* Phông nền mờ trên thiết bị di động */}
      {isOpenMobile && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Đóng menu điều hướng"
          className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      {/* Container của Sidebar với Tương tác Hover Mở rộng / Thu gọn mượt mà */}
      <aside
        ref={sidebarRef}
        role={mobileDrawerOpen ? 'dialog' : undefined}
        aria-modal={mobileDrawerOpen || undefined}
        aria-label="Điều hướng Phòng Đào tạo"
        aria-hidden={isMobile && !isOpenMobile || undefined}
        inert={isMobile && !isOpenMobile}
        onTransitionEnd={event => {
          if (mobileDrawerOpen && event.target === event.currentTarget && !event.currentTarget.contains(document.activeElement)) {
            closeButtonRef.current?.focus({ preventScroll: true });
          }
        }}
        className={`peer fixed top-0 bottom-0 left-0 z-50 flex max-h-dvh flex-col bg-[#111827] text-slate-300 shadow-2xl transition-all duration-300 ease-in-out motion-reduce:transition-none lg:visible lg:translate-x-0 lg:pointer-events-auto ${
          isOpenMobile
            ? "visible translate-x-0"
            : "invisible -translate-x-full pointer-events-none"
        } w-[260px] max-w-[calc(100vw-3rem)] lg:max-w-none shadow-2xl shadow-black/70 ring-1 ring-white/10`}
      >
        {/* Header Thương hiệu */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 min-h-[73px] shrink-0">
          <div
            className="flex items-center gap-3 min-w-0 cursor-pointer"
            onClick={() => { onCloseMobile?.(); navigate(homePath); }}
          >
            <div className="w-10 h-10 rounded-xl bg-white/10 flex-shrink-0 flex items-center justify-center shadow-inner border border-white/10 transition-transform duration-300 hover:scale-105">
              <FptLogoIcon size={28} />
            </div>
            <div
              className={`min-w-0 break-words transition-all duration-300 ${
                isExpanded
                  ? "opacity-100 max-w-[180px] translate-x-0"
                  : "opacity-0 max-w-0 -translate-x-4 pointer-events-none"
              }`}
            >
              <div className="text-white font-bold text-base leading-tight tracking-tight font-outfit">
                {title}
              </div>
              <div className="text-[10px] uppercase font-semibold tracking-wider text-slate-400">
                {subtitle}
              </div>
            </div>
          </div>

          {/* Nút đóng trên thiết bị di động */}
          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Đóng menu Phòng Đào tạo"
            onClick={onCloseMobile}
            className="grid size-11 shrink-0 place-items-center rounded-xl text-slate-400 hover:text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400 lg:hidden cursor-pointer"
          >
            <CloseIcon size={20} />
          </button>
        </div>

        {/* Danh sách Điều hướng */}
        <div className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1.5 custom-scrollbar overflow-x-hidden">
          {navItems.map((item) => {
            const currentPath = location.pathname;
            const hasChildren = Boolean(item.children?.length);

            const isActive = currentPath === item.path || currentPath.startsWith(`${item.path}/`);

            const hasActiveChild = item.children?.some(
              (child) => child.path === currentPath || currentPath.startsWith(`${child.path}/`),
            );

            const isGroupOpen = openGroups[item.id] ?? Boolean(hasActiveChild);

            // =========================
            // MENU CHA
            // =========================
            if (hasChildren) {
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    aria-expanded={isGroupOpen}
                    aria-controls={`education-nav-${item.id}`}
                    title={!isExpanded ? item.label : undefined}
                    onClick={() => {
                      toggleGroup(item.id, isGroupOpen);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all duration-200 text-left relative overflow-hidden group/item cursor-pointer ${
                      hasActiveChild
                        ? "text-white bg-white/10"
                        : "text-slate-300 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span
                      className={`flex-shrink-0 w-6 h-6 flex items-center justify-center transition-transform duration-200 ${
                        hasActiveChild ? "text-orange-400" : "text-slate-400"
                      }`}
                    >
                      {item.icon}
                    </span>

                    <span
                      className={`min-w-0 break-words leading-5 transition-all duration-300 ${
                        isExpanded
                          ? "opacity-100 max-w-[180px] translate-x-0"
                          : "opacity-0 max-w-0 -translate-x-2 pointer-events-none"
                      }`}
                    >
                      {item.label}
                    </span>

                    {isExpanded && (
                      <span className="ml-auto flex-shrink-0 text-slate-400">
                        {isGroupOpen ? (
                          <ChevronDown size={17} />
                        ) : (
                          <ChevronRight size={17} />
                        )}
                      </span>
                    )}
                  </button>

                  {/* =========================
            MENU CON
        ========================= */}
                  {isGroupOpen && isExpanded && (
                    <div id={`education-nav-${item.id}`} className="ml-4 mt-1 space-y-1 border-l border-white/10 pl-2">
                      {item.children?.map((child) => {
                        const isChildActive = currentPath === child.path || currentPath.startsWith(`${child.path}/`);

                        return (
                          <button
                            key={child.id}
                            type="button"
                            title={child.label}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();

                              navigate(child.path);

                              if (onCloseMobile) {
                                onCloseMobile();
                              }
                            }}
                            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-all duration-200 text-left ${
                              isChildActive
                                ? "bg-[#ea580c] text-white shadow-lg shadow-orange-600/20 font-semibold"
                                : "text-slate-400 hover:bg-white/10 hover:text-white"
                            }`}
                          >
                            <span
                              className={`flex-shrink-0 w-5 h-5 flex items-center justify-center ${
                                isChildActive ? "text-white" : "text-slate-500"
                              }`}
                            >
                              {child.icon}
                            </span>

                            <span className="min-w-0 break-words leading-5">{child.label}</span>

                            {child.hasBadge && (
                              <span className="ml-auto h-2 w-2 rounded-full bg-red-500" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            // =========================
            // MENU KHÔNG CÓ CHILDREN
            // =========================
            return (
              <button
                key={item.id}
                type="button"
                title={!isExpanded ? item.label : undefined}
                onClick={() => {
                  if (onCloseMobile) onCloseMobile();
                  navigate(item.path);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all duration-200 text-left relative overflow-hidden group/item cursor-pointer ${
                  isActive
                    ? "bg-[#ea580c] text-white shadow-lg shadow-orange-600/30 font-semibold"
                    : "text-slate-300 hover:bg-white/10 hover:text-white hover:translate-x-1"
                }`}
              >
                <span
                  className={`flex-shrink-0 w-6 h-6 flex items-center justify-center transition-transform duration-200 group-hover/item:scale-110 ${
                    isActive ? "text-white" : "text-slate-400"
                  }`}
                >
                  {item.icon}
                </span>

                <span
                  className={`min-w-0 break-words leading-5 transition-all duration-300 ${
                    isExpanded
                      ? "opacity-100 max-w-[180px] translate-x-0"
                      : "opacity-0 max-w-0 -translate-x-2 pointer-events-none"
                  }`}
                >
                  {item.label}
                </span>

                {item.hasBadge && (
                  <span
                    className={`rounded-full bg-red-500 ring-2 ring-[#111827] animate-pulse transition-all duration-200 ${
                      isExpanded
                        ? "w-2 h-2 ml-auto relative"
                        : "w-2 h-2 absolute top-2 right-2"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Các hành động ở dưới cùng */}
        <div className="p-2.5 border-t border-white/10 space-y-2 overflow-hidden">
          {/* Nút Đăng xuất */}
          <button
            type="button"
            onClick={onLogout}
            title={!isExpanded ? "Đăng xuất" : undefined}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 text-xs sm:text-sm font-semibold transition-all duration-200 group overflow-hidden cursor-pointer"
          >
            <span className="flex-shrink-0 w-6 h-6 flex items-center justify-center group-hover:-translate-x-0.5 transition-transform">
              <SignOutIcon size={18} className="text-rose-400" />
            </span>
            <span
              className={`min-w-0 break-words leading-5 transition-all duration-300 ${
                isExpanded
                  ? "opacity-100 max-w-[180px] translate-x-0"
                  : "opacity-0 max-w-0 -translate-x-2 pointer-events-none"
              }`}
            >
              Đăng xuất
            </span>
          </button>
        </div>
      </aside>
    </>
  );
};

export default EducationSidebar;
