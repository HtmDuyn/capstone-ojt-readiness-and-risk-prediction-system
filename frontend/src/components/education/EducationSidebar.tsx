import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { FptLogoIcon, CloseIcon, SignOutIcon } from "@/components/common/icons/AppIcons";

import { ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import type { NavItem } from "@/types/common.types";

interface SidebarProps {
  id: string;
  navItems: NavItem[];
  title?: string;
  subtitle?: string;
  homePath?: string;
  isOpenMobile?: boolean;
  desktopOpen: boolean;
  onCloseDesktop: () => void;
  onOpenDesktop: () => void;
  onCloseMobile?: () => void;
  onLogout?: () => void;
}

export const EducationSidebar: React.FC<SidebarProps> = ({
  id,
  navItems,
  title = "FPT University",
  subtitle = "Hệ thống quản lý",
  homePath = "/student/dashboard",
  isOpenMobile = false,
  desktopOpen,
  onCloseDesktop,
  onOpenDesktop,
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
  const navigationId = `${id}-navigation`;
  const desktopToggleClass = "size-11 shrink-0 items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 hover:text-white";
  const navigationVisibility = desktopOpen ? '' : 'lg:hidden';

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

  const toggleGroup = (groupId: string, isOpen: boolean) => {
    setOpenGroups((prev) => ({
      ...prev,
      [groupId]: !isOpen,
    }));
  };

  return (
    <>
      {/* Lớp phủ trên thiết bị di động */}
      {isOpenMobile && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Đóng menu điều hướng"
          className="education-dialog-backdrop fixed inset-0 z-40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        id={navigationId}
        ref={sidebarRef}
        role={mobileDrawerOpen ? 'dialog' : undefined}
        aria-modal={mobileDrawerOpen || undefined}
        aria-label="Điều hướng Phòng Đào tạo"
        aria-hidden={isMobile && !isOpenMobile || undefined}
        inert={isMobile && !isOpenMobile}
        onKeyDown={event => {
          if (event.key === 'Escape' && !isMobile && desktopOpen) onCloseDesktop();
        }}
        onTransitionEnd={event => {
          if (mobileDrawerOpen && event.target === event.currentTarget && !event.currentTarget.contains(document.activeElement)) {
            closeButtonRef.current?.focus({ preventScroll: true });
          }
        }}
        className={`education-sidebar peer fixed inset-y-0 left-0 z-50 flex max-h-dvh flex-col text-slate-300 shadow-xl transition-transform duration-200 ease-out motion-reduce:transition-none lg:visible lg:translate-x-0 lg:pointer-events-auto ${
          isOpenMobile
            ? "visible translate-x-0"
            : "invisible -translate-x-full pointer-events-none"
        } w-[260px] max-w-[calc(100%_-_3rem)] lg:max-w-none ${desktopOpen ? 'lg:w-[260px]' : 'lg:w-14'}`}
      >
        {!desktopOpen && <button
          id={`${id}-open-desktop`}
          type="button"
          onClick={onOpenDesktop}
          aria-label="Mở thanh điều hướng"
          aria-expanded={false}
          aria-controls={navigationId}
          className={`mx-auto mt-3 hidden lg:inline-flex ${desktopToggleClass}`}
        >
          <PanelLeftOpen size={21} aria-hidden="true" />
        </button>}
        {/* Header Thương hiệu */}
        <div className={`flex min-h-[60px] shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2 ${navigationVisibility}`}>
          <button
            type="button"
            className="flex min-w-0 items-center gap-2.5 rounded-lg text-left"
            onClick={() => { onCloseMobile?.(); navigate(homePath); }}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/10">
              <FptLogoIcon size={28} />
            </span>
            <span className="min-w-0 break-words">
              <span className="block text-sm font-semibold leading-tight text-white">
                {title}
              </span>
              <span className="mt-0.5 block text-xs leading-tight text-slate-400">
                {subtitle}
              </span>
            </span>
          </button>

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
          {desktopOpen && <button
            id={`${id}-close-desktop`}
            type="button"
            onClick={onCloseDesktop}
            aria-label="Thu gọn thanh điều hướng"
            aria-expanded={true}
            aria-controls={navigationId}
            className={`hidden lg:inline-flex ${desktopToggleClass}`}
          >
            <PanelLeftClose size={21} aria-hidden="true" />
          </button>}
        </div>

        {/* Danh sách Điều hướng */}
        <nav aria-label="Điều hướng chính" className={`custom-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-2.5 py-3 ${navigationVisibility}`}>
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
                    onClick={() => {
                      toggleGroup(item.id, isGroupOpen);
                    }}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors active:bg-white/15 ${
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

                    <span className="min-w-0 break-words leading-5">
                      {item.label}
                    </span>

                    <span className="ml-auto shrink-0 text-slate-400" aria-hidden="true">
                      {isGroupOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </span>
                  </button>

                  {/* =========================
            MENU CON
        ========================= */}
                  {isGroupOpen && (
                    <div id={`education-nav-${item.id}`} className="ml-4 mt-1 space-y-1 border-l border-white/10 pl-2">
                      {item.children?.map((child) => {
                        const isChildActive = currentPath === child.path || currentPath.startsWith(`${child.path}/`);

                        return (
                          <button
                            key={child.id}
                            type="button"
                            title={child.label}
                            aria-current={isChildActive ? 'page' : undefined}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();

                              navigate(child.path);

                              if (onCloseMobile) {
                                onCloseMobile();
                              }
                            }}
                            className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors active:bg-white/15 ${
                              isChildActive
                                ? "font-semibold text-white"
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
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  if (onCloseMobile) onCloseMobile();
                  navigate(item.path);
                }}
                className={`relative flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors active:bg-white/15 ${
                  isActive
                    ? "font-semibold text-white"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span
                  className={`flex-shrink-0 w-6 h-6 flex items-center justify-center ${
                    isActive ? "text-white" : "text-slate-400"
                  }`}
                >
                  {item.icon}
                </span>

                <span className="min-w-0 break-words leading-5">
                  {item.label}
                </span>

                {item.hasBadge && (
                  <span className="ml-auto size-2 shrink-0 rounded-full bg-red-500" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Các hành động ở dưới cùng */}
        <div className={`space-y-2 overflow-hidden border-t border-white/10 p-2.5 ${navigationVisibility}`}>
          {/* Nút Đăng xuất */}
          <button
            type="button"
            onClick={onLogout}
            className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold text-rose-300 transition-colors hover:bg-rose-500/10 active:bg-rose-500/20"
          >
            <span className="grid size-6 shrink-0 place-items-center">
              <SignOutIcon size={18} />
            </span>
            <span className="min-w-0 break-words leading-5">Đăng xuất</span>
          </button>
        </div>
      </aside>
    </>
  );
};

export default EducationSidebar;
