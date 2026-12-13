import { useCallback, useState } from 'react';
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

  const changeDesktop = useCallback((open: boolean) => {
    setDesktopOpen(open);
    try {
      localStorage.setItem(storageKey, open ? 'open' : 'closed');
    } catch {
      // Storage is optional for the current session.
    }
    requestAnimationFrame(() => {
      const target = document.getElementById(`${id}-${open ? 'close' : 'open'}-desktop`);
      if (target?.getClientRects().length) {
        target.focus({ preventScroll: true });
      } else {
        document.getElementById(`${id}-${desktopOpen ? 'close' : 'open'}-desktop`)?.focus({ preventScroll: true });
      }
    });
  }, [desktopOpen, id, storageKey]);

  const changeMobile = useCallback((open: boolean) => {
    setIsOpenMobile(open);
    requestAnimationFrame(() => {
      const target = document.getElementById(`${id}-${open ? 'close' : 'open'}-mobile`);
      if (target?.getClientRects().length) {
        target.focus({ preventScroll: true });
      } else if (!open) {
        document.getElementById(`${id}-${desktopOpen ? 'close' : 'open'}-desktop`)?.focus({ preventScroll: true });
      }
    });
  }, [desktopOpen, id]);

  const onCloseDesktop = useCallback(() => changeDesktop(false), [changeDesktop]);
  const onOpenDesktop = useCallback(() => changeDesktop(true), [changeDesktop]);
  const onCloseMobile = useCallback(() => changeMobile(false), [changeMobile]);
  const onOpenMobile = useCallback(() => changeMobile(true), [changeMobile]);

  return {
    id,
    desktopOpen,
    isOpenMobile,
    onCloseDesktop,
    onOpenDesktop,
    onCloseMobile,
    onOpenMobile,
  };
}
