import React from 'react';
import { useLocation } from 'react-router-dom';
import type { StudentProfile } from '@/types/student/studentDashboardTypes';
import { getStudentMenuItemById, getStudentMenuItemByPath } from '@/config/menus/studentMenu';

export interface BannerAction {
  label: string;
  onClick?: () => void;
  icon?: React.ReactNode;
  className?: string;
}

export interface PageBannerProps {
  /** Thông tin sinh viên dùng cho lời chào và nội dung cá nhân hóa. */
  student?: StudentProfile;
  /** ID menu dùng để lấy nội dung banner mặc định. */
  menuId?: string;
  /** Tiêu đề tùy chỉnh, được ưu tiên hơn tiêu đề trong cấu hình menu. */
  title?: React.ReactNode;
  /** Mô tả tùy chỉnh, được ưu tiên hơn mô tả trong cấu hình menu. */
  description?: React.ReactNode;
  /** Nội dung breadcrumb hiển thị phía trên tiêu đề. */
  breadcrumb?: React.ReactNode;
  /** Badge hiển thị cạnh tiêu đề. */
  badge?: React.ReactNode;
  /** Class tùy chỉnh cho badge cạnh tiêu đề. */
  badgeClassName?: string;
  /** Class tùy chỉnh cho vùng chứa nội dung trong banner. */
  contentClassName?: string;
  /** Nút hành động chính. */
  primaryAction?: BannerAction;
  /** Nút hành động phụ. */
  secondaryAction?: BannerAction;
  /** Bộ lọc hoặc nội dung mở rộng trong thanh thao tác dưới banner. */
  extra?: React.ReactNode;
  /** Nội dung bổ sung trong thanh thao tác dưới banner. */
  children?: React.ReactNode;
  /** Class CSS bổ sung cho banner. */
  className?: string;

  // Props cũ được giữ lại để tương thích với các màn hình hiện tại.
  onRegisterOjt?: () => void;
  onViewRoadmap?: () => void;
}

export const StudentBanner: React.FC<PageBannerProps> = ({
  student,
  menuId,
  title,
  description,
  breadcrumb,
  badge,
  badgeClassName,
  contentClassName,
  primaryAction,
  secondaryAction,
  extra,
  children,
  className = '',
  onRegisterOjt,
  onViewRoadmap,
}) => {
  const location = useLocation();

  // Lấy cấu hình theo menuId hoặc tự xác định từ đường dẫn hiện tại.
  const preset = menuId
    ? getStudentMenuItemById(menuId)
    : getStudentMenuItemByPath(location.pathname);
  const presetBanner = preset?.banner;

  // Rút gọn tên hiển thị, ưu tiên hai từ cuối trong họ tên.
  const displayName = student?.fullName
    ? (() => {
        const nameParts = student.fullName.trim().split(/\s+/);
        return nameParts.length > 1 ? nameParts.slice(-2).join(' ') : nameParts[0];
      })()
    : 'bạn';

  // Xác định tiêu đề hiển thị.
  const renderedTitle = title ?? (
    typeof presetBanner?.title === 'function'
      ? presetBanner.title(displayName)
      : (presetBanner?.title ?? `Chào mừng bạn trở lại, ${displayName}!`)
  );

  // Xác định mô tả hiển thị.
  const renderedDescription = description !== undefined ? description : presetBanner?.description;

  // Xác định badge hiển thị.
  const renderedBadge = badge !== undefined ? badge : (presetBanner?.badge || 'Sinh viên');

  // Xác định hành động chính theo độ ưu tiên: props, tương thích cũ, cấu hình menu.
  let resolvedPrimary: BannerAction | null = null;
  if (primaryAction) {
    resolvedPrimary = primaryAction;
  } else if (onRegisterOjt) {
    resolvedPrimary = {
      label: 'Đăng ký OJT',
      onClick: onRegisterOjt,
    };
  }

  // Xác định hành động phụ.
  let resolvedSecondary: BannerAction | null = null;
  if (secondaryAction) {
    resolvedSecondary = secondaryAction;
  } else if (onViewRoadmap) {
    resolvedSecondary = {
      label: 'Xem lộ trình',
      onClick: onViewRoadmap,
    };
  }

  return (
    <div className="space-y-4">
      <header className={`student-page-banner ${className}`}>
        <div className={contentClassName || 'min-w-0'}>
          {breadcrumb}
          <div className="student-banner-title">
            <h1>
              {renderedTitle}
            </h1>
            {renderedBadge && <span className={badgeClassName || 'student-banner-badge'}>{renderedBadge}</span>}
          </div>

          {renderedDescription && (
            <div className="student-banner-description">
              {renderedDescription}
            </div>
          )}
        </div>
      </header>

      {(resolvedPrimary || resolvedSecondary || extra || children) && (
        <div
          role="group"
          aria-label="Thao tác trang"
          className="student-panel flex flex-col gap-4 p-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between"
        >
          {(resolvedPrimary || resolvedSecondary) && (
            <div className="flex flex-wrap items-center gap-3">
              {resolvedPrimary && (
                <button
                  type="button"
                  onClick={resolvedPrimary.onClick}
                  className={`student-primary inline-flex items-center justify-center gap-2 text-sm ${resolvedPrimary.className || ''}`}
                >
                  {resolvedPrimary.icon}
                  <span>{resolvedPrimary.label}</span>
                </button>
              )}

              {resolvedSecondary && (
                <button
                  type="button"
                  onClick={resolvedSecondary.onClick}
                  className={`student-secondary inline-flex items-center justify-center gap-2 text-sm ${resolvedSecondary.className || ''}`}
                >
                  {resolvedSecondary.icon}
                  <span>{resolvedSecondary.label}</span>
                </button>
              )}
            </div>
          )}

          {extra && <div className="w-full sm:ml-auto sm:w-auto">{extra}</div>}
          {children && <div className="w-full">{children}</div>}
        </div>
      )}
    </div>
  );
};

export default StudentBanner;
