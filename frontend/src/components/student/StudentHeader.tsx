import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Building2, User } from 'lucide-react';
import { SidebarMobileToggle } from '@/components/partner/CollapsibleSidebar';
import {
  SearchIcon,
  LogoutIcon,
} from '@/components/common/icons/AppIcons';
import type { StudentProfile } from '@/types/student/studentDashboardTypes';

export interface HeaderUserSummary {
  fullName: string;
  code?: string;
  subtitle?: string;
  email: string;
  avatar: string;
  department?: string;
}

interface HeaderProps {
  student?: StudentProfile;
  user?: HeaderUserSummary;
  onOpenMobileMenu: () => void;
  sidebarId: string;
  onLogout?: () => void;
  showSearch?: boolean;
  mobileMenuOpen?: boolean;
}

export const StudentHeader: React.FC<HeaderProps> = ({
  student,
  user,
  onOpenMobileMenu,
  sidebarId,
  onLogout,
  showSearch = true,
  mobileMenuOpen = false,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const profileButton = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const isEnterprise = location.pathname.startsWith('/enterprise');

  // Fallback user display
  const currentUser: HeaderUserSummary = user || (student ? {
    fullName: student.fullName,
    code: student.studentCode,
    subtitle: `${student.studentCode} - ${student.semester}`,
    email: student.email,
    avatar: student.avatar,
    department: student.major,
  } : {
    fullName: 'Người dùng',
    email: '',
    avatar: '',
  });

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
    <header className="student-topbar">
      {/* Left: Mobile menu toggle + Search bar */}
      <div className={showSearch ? "flex flex-1 max-w-xl items-center gap-3" : "flex items-center gap-3"}>
        <SidebarMobileToggle id={sidebarId} open={mobileMenuOpen} onOpen={onOpenMobileMenu} />

        {/* Search Input Bar */}
        {showSearch && (
        <div className="relative w-full max-w-md">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-slate-400">
            <SearchIcon size={18} />
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm kiếm thông tin, lộ trình, OJT..."
            className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-white/80 border border-orange-200/80 rounded-full placeholder-slate-500 text-slate-800 focus:outline-none focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition-colors duration-200"
          />
        </div>
        )}
      </div>

      {/* Right: User profile */}
      <div className="flex items-center gap-2 sm:gap-4">
        {/* User Profile Info & Avatar */}
        <div className="relative" ref={dropdownRef} onKeyDown={event => {
          if (event.key !== 'Escape' || !profileOpen) return;
          setProfileOpen(false);
          profileButton.current?.focus();
        }}>
          <button
            ref={profileButton}
            type="button"
            aria-label="Tài khoản sinh viên"
            aria-expanded={profileOpen}
            onClick={() => setProfileOpen(!profileOpen)}
            className="flex min-h-11 min-w-11 items-center gap-3 rounded-lg p-1 text-left hover:bg-slate-50 sm:px-2"
          >
            <div className="hidden md:block text-right">
              <div className="text-xs sm:text-sm font-bold text-slate-900 leading-tight">
                {currentUser.fullName}
              </div>
              <div className="text-[11px] text-slate-500 font-medium">
                {currentUser.subtitle || currentUser.code || currentUser.email}
              </div>
            </div>

            <div className="relative">
              {currentUser.avatar ? <img
                src={currentUser.avatar}
                alt={currentUser.fullName}
                className="size-10 rounded-full object-cover"
              /> : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-100 font-bold text-orange-700">{currentUser.fullName.slice(0, 1).toUpperCase()}</span>}
            </div>
          </button>

          {/* Profile Dropdown */}
          {profileOpen && (
            <div className="student-panel absolute right-0 z-50 mt-2 w-64 py-2">
              <div className="px-4 py-3 border-b border-slate-100">
                <div className="font-bold text-slate-900 text-sm">{currentUser.fullName}</div>
                <div className="text-xs text-slate-500 truncate">{currentUser.email}</div>
                {currentUser.department && (
                  <div className="mt-1.5 inline-block px-2 py-0.5 rounded-md bg-orange-50 text-[10px] font-semibold text-orange-600 border border-orange-200">
                    {currentUser.department}
                  </div>
                )}
              </div>

              {!isEnterprise && student && (
                <div className="px-2 py-1 border-b border-slate-100">
                  <div className="px-3 py-2 text-xs text-slate-600">
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">Mã số:</span>
                      <span className="font-semibold text-slate-700">{student.studentCode}</span>
                    </div>
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">Cơ sở:</span>
                      <span className="font-semibold text-slate-700">{student.campus}</span>
                    </div>
                  </div>
                </div>
              )}


              {/* Profile Link Option */}
              {(isEnterprise || location.pathname.startsWith('/student')) && (
              <div className="p-1 border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    navigate(isEnterprise ? '/enterprise/profile' : '/student/profile');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-orange-50 hover:text-orange-600 rounded-xl transition-colors cursor-pointer text-left"
                >
                  {isEnterprise ? <Building2 size={16} className="text-orange-500" /> : <User size={16} className="text-orange-500" />}
                  <span>{isEnterprise ? 'Hồ sơ Doanh nghiệp' : 'Hồ sơ cá nhân'}</span>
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

export default StudentHeader;
