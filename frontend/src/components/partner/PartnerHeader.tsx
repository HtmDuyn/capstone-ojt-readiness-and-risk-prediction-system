import React, { useState, useRef, useEffect } from 'react';
import { SidebarMobileToggle } from '@/components/common/CollapsibleSidebar';
import { useNavigate, useLocation } from 'react-router-dom';
import { Building2, UserRound } from 'lucide-react';
import {
  LogoutIcon,
} from '@/components/common/icons/AppIcons';

export interface PartnerHeaderUserSummary {
  fullName: string;
  code?: string;
  subtitle?: string;
  email: string;
  avatar: string;
}

interface HeaderProps {
  user: PartnerHeaderUserSummary;
  sidebarId: string;
  sidebarOpen: boolean;
  onOpenMobileMenu: () => void;
  onLogout?: () => void;
  profilePath?: string;
}

export const PartnerHeader: React.FC<HeaderProps> = ({
  user,
  sidebarId,
  sidebarOpen,
  onOpenMobileMenu,
  onLogout,
  profilePath,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const isEnterprise = location.pathname.startsWith('/enterprise');

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="ojt-app-header">
      {/* Left: Mobile menu toggle + Search bar */}
      <div className="flex min-w-0 max-w-xl flex-1 items-center gap-3">
        <SidebarMobileToggle id={sidebarId} open={sidebarOpen} onOpen={onOpenMobileMenu} />

      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        {/* User Profile Info & Avatar */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            aria-expanded={profileOpen}
            aria-label={user.fullName}
            onClick={() => setProfileOpen(open => !open)}
            className="ojt-app-header-profile"
          >
            <div className="hidden min-w-0 max-w-48 text-right md:block lg:max-w-64">
              <div className="truncate text-sm font-bold leading-tight">
                {user.fullName}
              </div>
              <div className="truncate text-[11px] font-medium text-[var(--ojt-muted)]">
                {user.subtitle || user.code || user.email}
              </div>
            </div>

            <div className="relative shrink-0">
              {user.avatar?.trim() ? (
                <img
                  src={user.avatar}
                  alt={user.fullName}
                  className="ojt-app-header-avatar"
                />
              ) : (
                <span className="ojt-app-header-avatar" aria-label={user.fullName}>
                  {user.fullName.trim().charAt(0).toUpperCase() || '?'}
                </span>
              )}
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full ring-2 ring-white" />
            </div>
          </button>

          {/* Profile Dropdown */}
          {profileOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white/95 backdrop-blur-2xl rounded-2xl shadow-2xl border border-white/80 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="px-4 py-3 border-b border-slate-100">
                <div className="font-bold text-slate-900 text-sm">{user.fullName}</div>
                <div className="text-xs text-slate-500 truncate">{user.email}</div>
              </div>

              {/* Profile Link Option */}
              {isEnterprise && (
              <div className="p-1 border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    navigate('/enterprise/profile');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-orange-50 hover:text-orange-600 rounded-xl transition-colors cursor-pointer text-left"
                >
                  <Building2 size={16} className="text-orange-500" />
                  <span>Hồ sơ Doanh nghiệp</span>
                </button>
              </div>
              )}

              {profilePath && (
                <div className="border-b border-slate-100 p-1">
                  <button type="button" onClick={() => { setProfileOpen(false); navigate(profilePath); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-orange-50 hover:text-orange-600">
                    <UserRound size={16} className="text-orange-500" />
                    <span>Hồ sơ cá nhân</span>
                  </button>
                </div>
              )}

              {onLogout && (
                <div className="p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                  >
                    <LogoutIcon size={16} />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
