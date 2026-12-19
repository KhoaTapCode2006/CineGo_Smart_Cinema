import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarClock,
  Film,
  LayoutDashboard,
  LogOut,
  Moon,
  Popcorn,
  Receipt,
  ScanLine,
  Store,
  Sun,
  TicketPercent,
  Users,
} from 'lucide-react';
import CineGoLogo from '../CineGoLogo';
import { useAuthStore } from '../../store/authStore';
import { useAdminTheme } from '../../store/adminThemeStore';
import { logout as apiLogout } from '../../api/auth';
import { checkSystemReady, listAdminShowtimes } from '../../api/admin';
import { getCinemaDate } from '../../utils/showtimes';
import { cn } from '../../utils/cn';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Not built yet: shown greyed out so the admin knows it is planned. */
  soon?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/admin', label: 'Tổng quan', icon: LayoutDashboard },
  { to: '/admin/showtimes', label: 'Suất chiếu', icon: CalendarClock },
  { to: '/admin/movies', label: 'Phim', icon: Film },
  { to: '/admin/cinemas', label: 'Rạp & phòng', icon: Store, soon: true },
  { to: '/admin/food', label: 'Bắp nước', icon: Popcorn },
  { to: '/admin/vouchers', label: 'Voucher', icon: TicketPercent },
  { to: '/admin/orders', label: 'Đơn hàng', icon: Receipt, soon: true },
  { to: '/admin/users', label: 'Người dùng', icon: Users, soon: true },
];

interface AdminLayoutProps {
  title: string;
  description?: string;
  /** Filters and actions for this page, shown in the top bar. */
  toolbar?: React.ReactNode;
  /** Small text or buttons at the right of the page title. */
  actions?: React.ReactNode;
  children: React.ReactNode;
}

/** Shell for admin screens: sidebar, top bar (page filters, system status, theme, account), content. */
export const AdminLayout: React.FC<AdminLayoutProps> = ({
  title,
  description,
  toolbar,
  actions,
  children,
}) => {
  const user = useAuthStore((s) => s.user);
  const storeLogout = useAuthStore((s) => s.logout);
  const { theme, toggle } = useAdminTheme();
  const navigate = useNavigate();
  const today = getCinemaDate(new Date());

  const { data: todayShowtimes } = useQuery({
    queryKey: ['admin-showtimes', today, today, '', 'scheduled'],
    queryFn: () => listAdminShowtimes({ date_from: today, date_to: today, status: 'scheduled' }),
  });
  const { data: systemReady } = useQuery({
    queryKey: ['system-ready'],
    queryFn: checkSystemReady,
    refetchInterval: 30_000,
  });

  const handleLogout = async () => {
    try {
      await apiLogout();
    } catch {
      // the local session is cleared either way
    } finally {
      storeLogout();
      navigate('/');
    }
  };

  const initials = (user?.full_name || 'A')
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

  return (
    <div
      data-theme={theme}
      className="admin-root relative z-10 min-h-screen flex flex-col md:flex-row bg-admin-bg text-admin-text"
    >
      {/* Sidebar */}
      <aside className="md:w-60 md:h-screen md:sticky md:top-0 shrink-0 border-b md:border-b-0 md:border-r border-admin-border bg-admin-surface flex md:flex-col">
        <div className="hidden md:block px-5 py-4 border-b border-admin-border">
          <Link
            to="/"
            aria-label="CineGo - Trang khách"
            className="inline-block rounded-md bg-[#070913] px-2 py-1"
          >
            <CineGoLogo className="h-7 w-auto" />
          </Link>
          <p className="mt-1.5 text-[10px] font-bold uppercase tracking-widest text-brand">
            Quản trị
          </p>
        </div>

        <nav
          aria-label="Quản trị"
          className="flex md:flex-col gap-1 p-2 md:p-3 overflow-x-auto flex-1"
        >
          {NAV_ITEMS.map(({ to, label, icon: Icon, soon }) =>
            soon ? (
              <span
                key={to}
                title="Sắp có"
                className="hidden md:flex items-center gap-2.5 px-3 py-2 rounded-btn text-sm text-admin-subtle cursor-not-allowed"
              >
                <Icon className="w-4 h-4" />
                <span className="flex-1">{label}</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-admin-raised">
                  Sắp có
                </span>
              </span>
            ) : (
              <NavLink
                key={to}
                to={to}
                end={to === '/admin'}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2.5 px-3 py-2 rounded-btn text-sm font-semibold whitespace-nowrap transition-colors',
                    isActive
                      ? 'bg-brand/10 text-brand shadow-[inset_3px_0_0_#E50914]'
                      : 'text-admin-muted hover:text-admin-text hover:bg-admin-raised'
                  )
                }
              >
                <Icon className="w-4 h-4" />
                <span className="flex-1">{label}</span>
                {to === '/admin/showtimes' && todayShowtimes && todayShowtimes.length > 0 && (
                  <span
                    title="Suất chiếu hôm nay"
                    className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-admin-raised text-admin-text tabular-nums"
                  >
                    {todayShowtimes.length}
                  </span>
                )}
              </NavLink>
            )
          )}
          <NavLink
            to="/staff/check-in"
            className="flex items-center gap-2.5 px-3 py-2 rounded-btn text-sm font-semibold whitespace-nowrap text-admin-muted hover:text-admin-text hover:bg-admin-raised md:mt-2"
          >
            <ScanLine className="w-4 h-4" />
            Soát vé
          </NavLink>
        </nav>

        <div className="hidden md:block p-3 border-t border-admin-border">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-btn text-sm font-semibold text-admin-bad hover:bg-admin-bad/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Đăng xuất
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <div className="sticky top-0 z-30 border-b border-admin-border bg-admin-surface/95 backdrop-blur">
          <div className="flex flex-wrap items-center gap-2 px-4 sm:px-6 py-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">{toolbar}</div>

            <span
              className={cn(
                'hidden lg:inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-1 rounded-full border',
                systemReady === false
                  ? 'border-admin-bad/40 text-admin-bad'
                  : 'border-admin-good/40 text-admin-good'
              )}
              title="Kiểm tra máy chủ và cơ sở dữ liệu mỗi 30 giây"
            >
              <span
                className={cn(
                  'w-1.5 h-1.5 rounded-full',
                  systemReady === false ? 'bg-admin-bad' : 'bg-admin-good animate-pulse'
                )}
              />
              {systemReady === undefined
                ? 'Đang kiểm tra'
                : systemReady
                  ? 'Hệ thống hoạt động'
                  : 'Mất kết nối CSDL'}
            </span>

            <button
              type="button"
              onClick={toggle}
              aria-label={
                theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'
              }
              title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
              className="w-9 h-9 inline-flex items-center justify-center rounded-btn border border-admin-border text-admin-muted hover:text-admin-text hover:bg-admin-raised cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="flex items-center gap-2 pl-1">
              <span className="w-8 h-8 rounded-full bg-brand/15 text-brand text-xs font-bold flex items-center justify-center">
                {initials}
              </span>
              <div className="hidden sm:block leading-tight">
                <p className="text-xs font-bold text-admin-text">{user?.full_name}</p>
                <p className="text-[11px] text-admin-muted">{user?.email}</p>
              </div>
            </div>
          </div>
        </div>

        <main className="flex-1 px-4 sm:px-6 py-5">
          <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold text-admin-text">{title}</h1>
              {description && <p className="mt-0.5 text-sm text-admin-muted">{description}</p>}
            </div>
            {actions}
          </header>
          {children}
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
