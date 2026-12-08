import { useState } from 'react';
import type { UserRole } from '@/types/auth.types';

export function useSidebar(role: UserRole) {
  const id = `${role}-sidebar`;
  const storageKey = `ojt.${role}.sidebar.desktop`;
  const [desktopOpen, setDesktopOpen] = useState(() => {
    try {
      return localStorage.getItem(storageKey) !== 'closed';
    } catch {
      return true;
    }
  });
  const [isOpenMobile, setIsOpenMobile] = useState(false);

  const changeDesktop = (open: boolean) => {
    setDesktopOpen(open);
    try {
      localStorage.setItem(storageKey, open ? 'open' : 'closed');
    } catch {
      // Storage is optional for the current session.
    }
    requestAnimationFrame(() => document.getElementById(`${id}-${open ? 'close' : 'open'}-desktop`)?.focus({ preventScroll: true }));
  };

  const changeMobile = (open: boolean) => {
    setIsOpenMobile(open);
    requestAnimationFrame(() => document.getElementById(`${id}-${open ? 'close' : 'open'}-mobile`)?.focus({ preventScroll: true }));
  };

  return {
    id,
    desktopOpen,
    isOpenMobile,
    onCloseDesktop: () => changeDesktop(false),
    onOpenDesktop: () => changeDesktop(true),
    onCloseMobile: () => changeMobile(false),
    onOpenMobile: () => changeMobile(true),
  };
}
