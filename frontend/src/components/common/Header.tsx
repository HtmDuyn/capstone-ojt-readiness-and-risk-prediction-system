import React, { useState, useRef, useEffect } from 'react';
import { AccountNotificationBell } from './AccountNotificationBell';
import { useNavigate, useLocation } from 'react-router-dom';
import { Building2, UserRound } from 'lucide-react';
import {
  SearchIcon,
  GlobeIcon,
  MenuIcon,
  LogoutIcon,
} from './icons/AppIcons';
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
  onLogout?: () => void;
  profilePath?: string;
  showSearch?: boolean;
  showNotifications?: boolean;
  showLanguage?: boolean;
  sticky?: boolean;
  showMobileMenu?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  student,
  user,
  onOpenMobileMenu,
  onLogout,
  profilePath,
  showSearch = true,
  showNotifications = true,
  showLanguage = true,
  sticky = true,
  showMobileMenu = true,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);
  const [lang, setLang] = useState<'VI' | 'EN'>('VI');
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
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
    email: 'user@fpt.edu.vn',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=256&auto=format&fit=crop',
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
    <header className={`${sticky ? 'sticky top-0' : 'relative'} z-30 flex items-center justify-between gap-4 px-4 sm:px-8 py-3.5 bg-white/70 backdrop-blur-xl border-b border-white/60 shadow-xs text-slate-800`}>
      {/* Left: Mobile menu toggle + Search bar */}
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        {showMobileMenu && <button
          type="button"
          onClick={onOpenMobileMenu}
          className="p-2 rounded-xl text-slate-600 hover:bg-orange-50 lg:hidden focus:outline-none cursor-pointer"
          aria-label="Open menu"
        >
          <MenuIcon size={22} />
        </button>}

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
            className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-white/80 border border-orange-200/80 rounded-full placeholder-slate-400 text-slate-800 focus:outline-none focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition-all duration-200 shadow-2xs"
          />
        </div>
        )}
      </div>

      {/* Right: Notification, Language, User profile */}
      <div className="flex items-center gap-2 sm:gap-4">
        {/* Notification Bell */}
        {showNotifications && <AccountNotificationBell />}

        {/* Language selector */}
        {showLanguage && <button
          type="button"
          onClick={() => setLang((prev) => (prev === 'VI' ? 'EN' : 'VI'))}
          className="p-2 rounded-full text-slate-600 hover:text-slate-900 hover:bg-orange-50 transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer"
          title="Đổi ngôn ngữ"
        >
          <GlobeIcon size={18} />
          <span className="hidden sm:inline">{lang}</span>
        </button>}

        {(showNotifications || showLanguage) && <div className="h-6 w-px bg-slate-200/80 hidden sm:block" />}

        {/* User Profile Info & Avatar */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setProfileOpen(!profileOpen)}
            className="flex items-center gap-3 p-1 sm:px-2 sm:py-1 rounded-full sm:rounded-xl hover:bg-white/60 transition-all text-left cursor-pointer"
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
              {currentUser.avatar?.trim() ? (
                <img
                  src={currentUser.avatar}
                  alt={currentUser.fullName}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover ring-2 ring-orange-500/40 shadow-xs"
                />
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-100 text-sm font-bold text-orange-700 ring-2 ring-orange-500/40 shadow-xs sm:h-10 sm:w-10" aria-label={currentUser.fullName}>
                  {currentUser.fullName.trim().charAt(0).toUpperCase() || '?'}
                </span>
              )}
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full ring-2 ring-white" />
            </div>
          </button>

          {/* Profile Dropdown */}
          {profileOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white/95 backdrop-blur-2xl rounded-2xl shadow-2xl border border-white/80 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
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

export default Header;
