"use client";

import { useAuth } from '@/contexts/AuthContext';
import { canAccessMenu } from '@/lib/adminPermissions';
import {
    ChevronLeft,
    ChevronRight,
    Clock,
    GraduationCap,
    LogOut,
    Monitor,
    Building2,
    Sparkles,
    Users
} from 'lucide-react';
import { useRouter } from 'next/navigation';

interface MenuItem {
  id: string;
  label: string;
  icon: React.ElementType;
}

interface SidebarProps {
  activeItem: string;
  onMenuChange: (id: string) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export default function Sidebar({ activeItem, onMenuChange, isCollapsed, onToggleCollapse }: SidebarProps) {
  const router = useRouter();
  const { user, logout } = useAuth();
  const isAdminLike = user?.role === 'admin' || user?.role === 'head';

  const adminMenuItems: MenuItem[] = [
    { id: 'faculty-info', label: 'Teacher Info', icon: Users },
    { id: 'course-info', label: 'Course List', icon: GraduationCap },
    { id: 'course-allocation', label: 'Teacher & Course', icon: GraduationCap },
    { id: 'room-info', label: 'Room Info', icon: Building2 },
    { id: 'class-routine', label: 'Class Routine', icon: Clock },
    { id: 'tv-display', label: 'TV Display', icon: Monitor },
  ];

  const teacherMenuItems: MenuItem[] = [
    { id: 'tv-viewer', label: 'TV Display', icon: Monitor },
  ];

  const isTeacher = user?.role === 'teacher';
  const filteredMenuItems = isTeacher && !isAdminLike
    ? teacherMenuItems
    : adminMenuItems.filter((item) => canAccessMenu(user ?? null, item.id));

  const handleLogout = () => {
    logout();
    router.push('/auth/signin');
  };

  return (
    <aside 
      style={{ width: isCollapsed ? 80 : 260 }}
      className="bg-[#1A0F08] h-screen fixed left-0 top-0 flex flex-col z-40 transition-[width] duration-200"
    >
      {/* Header */}
      <div className={`p-4 border-b border-[#2C1810] ${isCollapsed ? 'px-3' : ''}`}>
        <div className="flex items-center justify-between">
          {!isCollapsed && (
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#4A2A1A] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[#E8D5C4]" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#F8E9D7]">KUET CSE</h2>
                <p className="text-[11px] font-medium text-[#CFB394]">Automation Portal</p>
              </div>
            </div>
          )}
          
          <button
            onClick={onToggleCollapse}
            className={`p-1.5 rounded-md bg-[#2C1810] text-[#E2C9A9] transition-colors hover:bg-[#4A2A1A] hover:text-[#FFF1DF] ${isCollapsed ? 'mx-auto' : ''}`}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* User Info */}
      <div className={`p-4 border-b border-[#2C1810] ${isCollapsed ? 'px-3' : ''}`}>
        <div className={`flex items-center gap-3 ${isCollapsed ? 'justify-center' : ''}`}>
          <div className="relative">
            <div className="w-9 h-9 rounded-full bg-[#4A2A1A] flex items-center justify-center text-[#F8E9D7] font-bold text-sm">
              {user?.name?.charAt(0) || 'U'}
            </div>
            <div className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#1A0F08] ${user?.role === 'admin' ? 'bg-emerald-400' : 'bg-[#D1B28F]'}`} />
          </div>
          {!isCollapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-[#F8E9D7] truncate">
                {user?.name || 'User'}
              </p>
              <p className="text-xs font-medium text-[#CFB394] capitalize">
                {user?.role || 'Guest'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Menu Items */}
      <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto [&::-webkit-scrollbar]:w-[3px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[#6E4229] [&::-webkit-scrollbar-thumb]:rounded-full">
        {filteredMenuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeItem === item.id;
          
          return (
            <button 
              key={item.id} 
              onClick={() => onMenuChange(item.id)}
              className="w-full"
            >
              <div
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-left transition-colors duration-100 relative group ${
                  isActive
                    ? 'bg-[#6E4229] text-[#FFF2E3] font-bold shadow-[inset_0_0_0_1px_rgba(255,233,215,0.08)]'
                    : 'text-[#E6CCAE] font-semibold hover:bg-[#2C1810] hover:text-[#FFF1DF]'
                } ${isCollapsed ? 'justify-center px-2' : ''}`}
              >
                <Icon className={`w-[18px] h-[18px] flex-shrink-0 ${isActive ? 'text-[#FFF2E3]' : 'text-[#DABD9C]'}`} />
                
                {!isCollapsed && (
                  <span className="text-[14px] font-semibold tracking-[0.01em] whitespace-nowrap overflow-hidden">
                    {item.label}
                  </span>
                )}

                {isActive && !isCollapsed && (
                  <div className="absolute right-2 w-1.5 h-1.5 rounded-full bg-gray-100" />
                )}

                {isCollapsed && (
                  <div className="absolute left-full ml-2 px-2 py-1 bg-[#1A0F08] border border-[#6E4229] text-[#FFF2E3] text-xs rounded-md opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity whitespace-nowrap z-50">
                    {item.label}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </nav>

      {/* Footer Actions */}
      {!user?.autoLogin && <div className={`p-2 border-t border-[#2C1810] space-y-0.5 ${isCollapsed ? 'px-2' : ''}`}>
        <button
          onClick={handleLogout}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-red-300 font-semibold transition-colors hover:bg-red-500/10 hover:text-red-200 ${isCollapsed ? 'justify-center px-2' : ''}`}
          title={isCollapsed ? 'Logout' : ''}
        >
          <LogOut className="w-[18px] h-[18px]" />
          {!isCollapsed && <span className="text-[14px] font-semibold">Logout</span>}
        </button>
      </div>}
    </aside>
  );
}
