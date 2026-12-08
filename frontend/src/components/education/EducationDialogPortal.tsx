import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

// Keep education dialogs above the workspace's navigation and content stacking contexts.
export function EducationDialogPortal({ children, enabled = true }: { children: ReactNode; enabled?: boolean }) {
  return enabled ? createPortal(children, document.body) : children;
}
