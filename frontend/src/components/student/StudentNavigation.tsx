import type { ComponentProps } from 'react';
import { CollapsibleSidebar } from '@/components/common/CollapsibleSidebar';
import type { StudentMenuItem } from '@/config/menus/studentMenu';

type SidebarState = Omit<ComponentProps<typeof CollapsibleSidebar>, 'navItems' | 'title' | 'subtitle' | 'homePath' | 'onLogout'>;

export function StudentNavigation({ items, sidebar, onLogout }: {
  items: StudentMenuItem[];
  sidebar: SidebarState;
  onLogout: () => void;
}) {
  return <CollapsibleSidebar {...sidebar} navItems={items} title="FPT University"
    subtitle="Cổng Sinh viên" homePath="/student/dashboard" onLogout={onLogout} />;
}
