import { useEffect, type ComponentProps } from 'react';
import { CollapsibleSidebar } from '@/components/partner/CollapsibleSidebar';
import type { StudentMenuItem } from '@/config/menus/studentMenu';

type SidebarState = Omit<ComponentProps<typeof CollapsibleSidebar>, 'navItems' | 'title' | 'subtitle' | 'homePath' | 'onLogout'>;

export function StudentNavigation({ items, sidebar, onLogout }: {
  items: StudentMenuItem[];
  sidebar: SidebarState;
  onLogout: () => void;
}) {
  const { isOpenMobile, onCloseMobile } = sidebar;

  useEffect(() => {
    if (!isOpenMobile) return;
    const previousOverflow = document.body.style.overflowY;
    document.body.style.overflowY = 'hidden';
    return () => { document.body.style.overflowY = previousOverflow; };
  }, [isOpenMobile]);

  useEffect(() => {
    if (!isOpenMobile) return;
    const desktop = window.matchMedia('(min-width: 64rem)');
    const closeOnDesktop = () => { if (desktop.matches) onCloseMobile(); };
    desktop.addEventListener('change', closeOnDesktop);
    closeOnDesktop();
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [isOpenMobile, onCloseMobile]);

  return <CollapsibleSidebar {...sidebar} navItems={items} title="FPT University"
    subtitle="Cổng Sinh viên" homePath="/student/dashboard" onLogout={onLogout} />;
}
