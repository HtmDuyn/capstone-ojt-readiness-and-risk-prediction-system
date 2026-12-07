import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import {
  FptLogoIcon,
  CloseIcon,
  SignOutIcon,
} from './icons/AppIcons';
import type { NavItem } from '@/types/common.types';

interface SidebarProps {
  navItems: NavItem[];
  title?: string;
  subtitle?: string;
  homePath?: string;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
  id?: string;
  desktopOpen?: boolean;
  onCloseDesktop?: () => void;
  onOpenDesktop?: () => void;
  onOpenMobile?: () => void;
  onLogout?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  navItems,
  title = 'FPT University',
  subtitle = 'Hệ thống quản lý',
  homePath = '/student/dashboard',
  isOpenMobile = false,
  onCloseMobile,
  id,
  desktopOpen,
  onCloseDesktop,
  onOpenDesktop,
  onOpenMobile,
  onLogout,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [expandedMenus, setExpandedMenus] = React.useState<Record<string, boolean>>({});

  const isExpanded = true;
  const collapsible = desktopOpen !== undefined;
  const closeAfterNavigation = collapsible ? undefined : onCloseMobile;
  const sidebarSize = collapsible ? [
    isOpenMobile ? 'h-[100dvh] w-[260px] translate-x-0 translate-y-0' : 'h-11 w-11 translate-x-3 translate-y-3 rounded-xl',
    desktopOpen ? 'lg:w-[260px]' : 'lg:w-14',
    'left-0 top-0 max-w-[calc(100%-2rem)] overflow-hidden lg:h-[100dvh] lg:max-w-none lg:translate-x-0 lg:translate-y-0 lg:rounded-none',
    'motion-safe:transition-[width,height,transform,border-radius] motion-safe:duration-[260ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]',
  ].join(' ') : 'inset-y-0 left-0 w-[260px] transition-all duration-300 ease-in-out';
  const navigationVisibility = collapsible ? [
    isOpenMobile ? 'flex' : 'hidden',
    desktopOpen ? 'lg:flex' : 'lg:hidden',
    'w-[260px] max-w-[calc(100dvw-2rem)] lg:max-w-none motion-safe:animate-[enterprise-sidebar-content_220ms_ease-out_both]',
  ].join(' ')
    : 'flex';
  const toggleClass = 'size-11 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-400';

  return (
    <>
      {/* Phông nền mờ trên thiết bị di động */}
      {(collapsible || isOpenMobile) && (
        <div
          aria-hidden="true"
          className={`fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm lg:hidden motion-safe:transition-opacity motion-safe:duration-[260ms] ${isOpenMobile ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
          onClick={closeAfterNavigation}
        />
      )}

      <aside
        id={id}
        className={`peer fixed z-50 flex flex-col bg-[#111827] text-slate-300 shadow-2xl shadow-black/70 ring-1 ring-white/10 ${sidebarSize}`}
        onKeyDown={!collapsible ? undefined : event => {
          if (event.key !== 'Escape') return;
          if (window.matchMedia('(min-width: 64rem)').matches) {
            if (desktopOpen) onCloseDesktop?.();
          } else if (isOpenMobile) onCloseMobile?.();
        }}
      >
        {collapsible && !isOpenMobile && <button
          id={`${id}-open-mobile`}
          type="button"
          onClick={onOpenMobile}
          aria-label="Mở thanh điều hướng"
          aria-expanded={false}
          aria-controls={`${id}-navigation`}
          className={`${toggleClass} inline-flex lg:hidden`}
        >
          <PanelLeftOpen aria-hidden="true" size={21} />
        </button>}
        {collapsible && !desktopOpen && <button
          id={`${id}-open-desktop`}
          type="button"
          onClick={onOpenDesktop}
          aria-label="Mở thanh điều hướng"
          aria-expanded={false}
          aria-controls={`${id}-navigation`}
          className={`${toggleClass} ml-1.5 mt-3 hidden lg:inline-flex`}
        >
          <PanelLeftOpen aria-hidden="true" size={21} />
        </button>}
        <div id={id ? `${id}-navigation` : undefined} className={`min-h-0 flex-1 flex-col ${navigationVisibility}`}>
          {/* Header Thương hiệu */}
          <div className="flex h-[73px] shrink-0 items-center justify-between gap-1 overflow-hidden border-b border-white/10 px-3 py-4 lg:px-4">
            <div
              className="flex items-center gap-3 min-w-0 cursor-pointer"
              onClick={() => navigate(homePath)}
            >
              <div className="w-10 h-10 rounded-xl bg-white/10 flex-shrink-0 flex items-center justify-center shadow-inner border border-white/10 transition-transform duration-300 hover:scale-105">
                <FptLogoIcon size={28} />
              </div>
              <div
                className={`min-w-0 transition-all duration-300 overflow-hidden whitespace-nowrap ${isExpanded
                  ? 'opacity-100 max-w-[180px] translate-x-0'
                  : 'opacity-0 max-w-0 -translate-x-4 pointer-events-none'
                }`}
              >
                <div className="truncate text-white font-bold text-base leading-tight tracking-tight font-outfit">
                  {title}
                </div>
                <div className="truncate text-[10px] uppercase font-semibold tracking-wider text-slate-400">
                  {subtitle}
                </div>
              </div>
            </div>

            <button
              id={id ? `${id}-close-mobile` : undefined}
              type="button"
              onClick={onCloseMobile}
              aria-label="Đóng thanh điều hướng"
              aria-expanded={id ? isOpenMobile : undefined}
              aria-controls={id ? `${id}-navigation` : undefined}
              className={collapsible ? `${toggleClass} inline-flex lg:hidden` : 'shrink-0 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 lg:hidden cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400'}
            >
              {collapsible ? <PanelLeftClose aria-hidden="true" size={21} /> : <CloseIcon size={20} />}
            </button>
            {onCloseDesktop && <button
              id={id ? `${id}-close-desktop` : undefined}
              type="button"
              onClick={onCloseDesktop}
              aria-label="Đóng thanh điều hướng"
              aria-expanded={desktopOpen}
              aria-controls={id ? `${id}-navigation` : undefined}
              className={`${toggleClass} hidden lg:inline-flex`}
            >
              <PanelLeftClose aria-hidden="true" size={21} />
            </button>}
          </div>

          {/* Danh sách Điều hướng */}
          <div className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1.5 custom-scrollbar overflow-x-hidden">
            {navItems.map((item) => {
              const currentPath = location.pathname;
              const hasChildren = Boolean(item.children && item.children.length > 0);
              const isChildActive = hasChildren && item.children!.some((c) => currentPath === c.path || currentPath.startsWith(c.path));
              const isActive = currentPath === item.path || isChildActive;
              const isMenuOpen = expandedMenus[item.id] ?? isChildActive;

              if (hasChildren) {
                return (
                  <div key={item.id} className="space-y-1">
                    <button
                      type="button"
                      title={!isExpanded ? item.label : undefined}
                      onClick={() => {
                        setExpandedMenus((prev) => ({ ...prev, [item.id]: !isMenuOpen }));
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all duration-200 text-left relative overflow-hidden group/item cursor-pointer ${
                        isActive && !isMenuOpen
                          ? 'bg-[#ea580c] text-white shadow-lg shadow-orange-600/30 font-semibold'
                          : isMenuOpen
                          ? 'bg-white/10 text-white font-semibold'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`flex-shrink-0 w-6 h-6 flex items-center justify-center transition-transform duration-200 group-hover/item:scale-110 ${
                            isActive ? 'text-white' : 'text-slate-400'
                          }`}
                        >
                          {item.icon}
                        </span>

                        <span
                          className={`truncate transition-all duration-300 whitespace-nowrap ${
                            isExpanded
                              ? 'opacity-100 max-w-[150px] translate-x-0'
                              : 'opacity-0 max-w-0 -translate-x-2 pointer-events-none'
                          }`}
                        >
                          {item.label}
                        </span>
                      </div>

                      {isExpanded && (
                        <ChevronDown
                          size={16}
                          className={`text-slate-400 transition-transform duration-200 shrink-0 ${
                            isMenuOpen ? 'rotate-180 text-orange-400' : ''
                          }`}
                        />
                      )}
                    </button>

                    {/* Submenu items list */}
                    {isExpanded && isMenuOpen && (
                      <div className="pl-4 pr-1 py-1 space-y-1 transition-all">
                        {item.children!.map((child) => {
                          const isSubActive = currentPath === child.path;
                          return (
                            <button
                              key={child.id}
                              type="button"
                              onClick={() => {
                                closeAfterNavigation?.();
                                navigate(child.path);
                              }}
                              className={`w-full flex items-center gap-2 pl-6 pr-3 py-2 rounded-lg text-xs font-medium transition-all duration-150 text-left cursor-pointer ${
                                isSubActive
                                  ? 'bg-[#ea580c] text-white font-semibold shadow-xs'
                                  : 'text-slate-400 hover:text-white hover:bg-white/5'
                              }`}
                            >
                              <span className="truncate">{child.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  title={!isExpanded ? item.label : undefined}
                  onClick={() => {
                    closeAfterNavigation?.();
                    navigate(item.path);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all duration-200 text-left relative overflow-hidden group/item cursor-pointer ${
                    isActive
                      ? 'bg-[#ea580c] text-white shadow-lg shadow-orange-600/30 font-semibold'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white hover:translate-x-1'
                  }`}
                >
                  <span
                    className={`flex-shrink-0 w-6 h-6 flex items-center justify-center transition-transform duration-200 group-hover/item:scale-110 ${
                      isActive ? 'text-white' : 'text-slate-400'
                    }`}
                  >
                    {item.icon}
                  </span>

                  <span
                    className={`truncate transition-all duration-300 whitespace-nowrap ${
                      isExpanded
                        ? 'opacity-100 max-w-[180px] translate-x-0'
                        : 'opacity-0 max-w-0 -translate-x-2 pointer-events-none'
                    }`}
                  >
                    {item.label}
                  </span>

                  {/* Chấm đỏ thông báo */}
                  {item.hasBadge && (
                    <span
                      className={`rounded-full bg-red-500 ring-2 ring-[#111827] animate-pulse transition-all duration-200 ${
                        isExpanded
                          ? 'w-2 h-2 ml-auto relative'
                          : 'w-2 h-2 absolute top-2 right-2'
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
              title={!isExpanded ? 'Đăng xuất' : undefined}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 text-xs sm:text-sm font-semibold transition-all duration-200 group overflow-hidden cursor-pointer"
            >
              <span className="flex-shrink-0 w-6 h-6 flex items-center justify-center group-hover:-translate-x-0.5 transition-transform">
                <SignOutIcon size={18} className="text-rose-400" />
              </span>
              <span
                className={`truncate transition-all duration-300 whitespace-nowrap ${isExpanded
                  ? 'opacity-100 max-w-[180px] translate-x-0'
                  : 'opacity-0 max-w-0 -translate-x-2 pointer-events-none'
                }`}
              >
                Đăng xuất
              </span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
