import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { FptLogoIcon, SignOutIcon } from '@/components/common/icons/AppIcons';
import type { NavItem } from '@/types/common.types';

interface SidebarProps {
  navItems: NavItem[];
  title: string;
  subtitle: string;
  homePath: string;
  id: string;
  desktopOpen: boolean;
  isOpenMobile: boolean;
  onCloseDesktop: () => void;
  onOpenDesktop: () => void;
  onCloseMobile: () => void;
  onLogout: () => void;
}

const desktopBreakpoint = '(min-width: 64rem)';
const focusClass = 'focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-300';
const toggleClass = 'size-11 shrink-0 items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 hover:text-white ' + focusClass;
const itemClass = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm leading-snug transition-colors ' + focusClass;
const matchesPath = (current: string, path: string) => !!path && (current === path || current.startsWith(path + '/'));

export function SidebarMobileToggle({ id, open, onOpen }: { id: string; open: boolean; onOpen: () => void }) {
  return <button id={`${id}-open-mobile`} type="button" onClick={onOpen}
    aria-label="Mở thanh điều hướng" aria-expanded={open} aria-controls={`${id}-navigation`} tabIndex={open ? -1 : undefined}
    className={`inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-[#111827] text-white hover:bg-slate-700 lg:hidden ${focusClass}`}>
    <PanelLeftOpen size={21} aria-hidden="true" />
  </button>;
}

export function CollapsibleSidebar({
  navItems, title, subtitle, homePath, id, desktopOpen, isOpenMobile,
  onCloseDesktop, onOpenDesktop, onCloseMobile, onLogout,
}: SidebarProps) {
  const { pathname } = useLocation();
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({});
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && !window.matchMedia(desktopBreakpoint).matches);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const mobileDrawerOpen = isMobile && isOpenMobile;
  const navigationHidden = isMobile ? !isOpenMobile : !desktopOpen;
  const closeAfterNavigation = () => {
    if (mobileDrawerOpen) onCloseMobile();
  };

  useEffect(() => {
    const query = window.matchMedia(desktopBreakpoint);
    const updateViewport = () => {
      const mobile = !query.matches;
      setIsMobile(mobile);
      if (!mobile && isOpenMobile) onCloseMobile();
    };
    updateViewport();
    query.addEventListener('change', updateViewport);
    return () => query.removeEventListener('change', updateViewport);
  }, [isOpenMobile, onCloseMobile]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusFrame = requestAnimationFrame(() => closeButtonRef.current?.focus({ preventScroll: true }));
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseMobile();
        return;
      }
      if (event.key !== 'Tab') return;
      const controls = Array.from(sidebarRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex="0"]') ?? [])
        .filter(control => control.getClientRects().length > 0);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || !sidebarRef.current?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !sidebarRef.current?.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileDrawerOpen, onCloseMobile]);

  return (
    <>
      <button type="button" tabIndex={-1} aria-hidden={!mobileDrawerOpen || undefined}
        aria-label="Đóng thanh điều hướng" disabled={!mobileDrawerOpen} onClick={onCloseMobile}
        className={`fixed inset-0 z-40 bg-slate-950/60 lg:hidden motion-safe:transition-opacity motion-safe:duration-300 motion-reduce:transition-none
          ${mobileDrawerOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`} />

      <aside id={id}
        ref={sidebarRef}
        role={mobileDrawerOpen ? 'dialog' : undefined}
        aria-modal={mobileDrawerOpen || undefined}
        aria-label="Điều hướng chính"
        aria-hidden={isMobile && !isOpenMobile || undefined}
        inert={isMobile && !isOpenMobile || undefined}
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-[260px] max-w-[calc(100%-1rem)] flex-col overflow-hidden border-r border-white/10 bg-[#111827] text-slate-300
          motion-safe:transition-[width,transform] motion-safe:duration-300 motion-safe:ease-in-out motion-reduce:transition-none lg:max-w-none lg:translate-x-0 lg:pointer-events-auto
          ${mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'}
          ${desktopOpen ? 'lg:w-[260px]' : 'lg:w-14'}`}
        >

        {!desktopOpen && <button id={`${id}-open-desktop`} type="button" onClick={onOpenDesktop}
          aria-label="Mở thanh điều hướng" aria-expanded={false} aria-controls={`${id}-navigation`}
          className={`mx-auto mt-3 hidden lg:inline-flex ${toggleClass}`}>
          <PanelLeftOpen size={21} aria-hidden="true" />
        </button>}

        <div id={`${id}-navigation`} aria-hidden={navigationHidden || undefined} inert={navigationHidden || undefined}
          className={`flex min-h-0 flex-1 flex-col ${desktopOpen ? '' : 'lg:hidden'}`}>
          <div className="flex min-h-[73px] shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-3">
            <Link to={homePath} onClick={closeAfterNavigation}
              className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-lg ${focusClass}`}>
              <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/10" aria-hidden="true">
                <FptLogoIcon size={28} />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold leading-tight text-white">{title}</span>
                <span className="mt-0.5 block text-[11px] leading-tight text-slate-300">{subtitle}</span>
              </span>
            </Link>
            <button ref={closeButtonRef} id={`${id}-close-mobile`} type="button" onClick={onCloseMobile}
              aria-label="Đóng thanh điều hướng" aria-expanded={true} aria-controls={`${id}-navigation`}
              className={`inline-flex lg:hidden ${toggleClass}`}>
              <PanelLeftClose size={21} aria-hidden="true" />
            </button>
            {desktopOpen && <button id={`${id}-close-desktop`} type="button" onClick={onCloseDesktop}
              aria-label="Thu gọn thanh điều hướng" aria-expanded={true} aria-controls={`${id}-navigation`}
              className={`hidden lg:inline-flex ${toggleClass}`}>
              <PanelLeftClose size={21} aria-hidden="true" />
            </button>}
          </div>

          <nav aria-label="Điều hướng chính" className="custom-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-2.5 py-3">
            {navItems.map(item => {
              const children = item.children;
              const active = matchesPath(pathname, item.path);
              if (children?.length) {
                const groupActive = active || children.some(child => matchesPath(pathname, child.path));
                const open = expandedMenus[item.id] ?? groupActive;
                const groupId = `${id}-group-${item.id}`;
                return <div key={item.id}>
                  <button type="button" aria-expanded={open} aria-controls={groupId}
                    onClick={() => setExpandedMenus(previous => ({ ...previous, [item.id]: !open }))}
                    className={`${itemClass} ${groupActive ? 'bg-white/10 font-semibold text-white' : 'hover:bg-white/10 hover:text-white'}`}>
                    <span className={`grid size-6 shrink-0 place-items-center ${groupActive ? 'text-orange-300' : 'text-slate-400'}`} aria-hidden="true">{item.icon}</span>
                    <span className="min-w-0 flex-1">{item.label}</span>
                    <ChevronDown size={16} aria-hidden="true" className={`shrink-0 ${open ? 'rotate-180' : ''}`} />
                  </button>
                  <div id={groupId} hidden={!open} className="ml-4 mt-1 space-y-1 border-l border-white/10 pl-2">
                    {children.map(child => <SidebarLink key={child.id} item={child} pathname={pathname} onNavigate={closeAfterNavigation} />)}
                  </div>
                </div>;
              }
              return <SidebarLink key={item.id} item={item} pathname={pathname} onNavigate={closeAfterNavigation} />;
            })}
          </nav>

          <div className="shrink-0 border-t border-white/10 p-2.5">
            <button type="button" onClick={onLogout} className={`${itemClass} font-semibold text-rose-300 hover:bg-rose-500/10`}>
              <span className="grid size-6 shrink-0 place-items-center" aria-hidden="true"><SignOutIcon size={18} /></span>
              Đăng xuất
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

function SidebarLink({ item, pathname, onNavigate }: { item: NavItem; pathname: string; onNavigate: () => void }) {
  const active = matchesPath(pathname, item.path);
  return <Link to={item.path} onClick={event => {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) onNavigate();
  }} aria-current={active ? 'page' : undefined}
    className={`${itemClass} ${active ? 'bg-orange-700 font-semibold text-white' : 'hover:bg-white/10 hover:text-white'}`}>
    <span className={`grid size-6 shrink-0 place-items-center ${active ? '' : 'text-slate-400'}`} aria-hidden="true">{item.icon}</span>
    <span className="min-w-0 flex-1">{item.label}</span>
    {item.hasBadge && <>
      <span className="size-2 shrink-0 rounded-full bg-rose-400" aria-hidden="true" />
      <span className="sr-only">Có thông báo chưa đọc</span>
    </>}
  </Link>;
}
