// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AdminDashboardPage from './AdminDashboardPage';
import AdminShowtimesPage from './AdminShowtimesPage';
import * as adminApi from '../../api/admin';
import { useAuthStore } from '../../store/authStore';

vi.mock('../../api/admin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/admin')>()),
  getDashboard: vi.fn(),
  getDashboardHalls: vi.fn(),
  checkSystemReady: vi.fn(),
  listAdminShowtimes: vi.fn(),
  listAdminCinemas: vi.fn(),
  listAdminHalls: vi.fn(),
  listAdminMovies: vi.fn(),
  createShowtime: vi.fn(),
  updateShowtime: vi.fn(),
  cancelShowtime: vi.fn(),
}));

const showtime: adminApi.AdminShowtime = {
  id: 's1',
  movie_id: 'm1',
  movie_title: 'Dune: Part Two',
  cinema_id: 'c1',
  cinema_name: 'CineGo Landmark 81',
  hall_id: 'h1',
  hall_name: 'Hall 1',
  start_at: '2026-12-20T12:00:00Z', // 19:00 in Vietnam
  end_at: '2026-12-20T14:45:00Z',
  base_price: '90000.00',
  language: 'Phụ đề Việt',
  status: 'scheduled',
  tickets_sold: 0,
  capacity: 55,
};

function renderPage(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-20T03:00:00Z')); // 10:00 on 20/12 in Vietnam
  useAuthStore.setState({
    user: { id: 'a1', full_name: 'Admin', email: 'admin@example.com', role: 'admin' } as never,
  });
  vi.mocked(adminApi.checkSystemReady).mockResolvedValue(true);
  vi.mocked(adminApi.getDashboardHalls).mockResolvedValue([]);
  vi.mocked(adminApi.listAdminCinemas).mockResolvedValue([
    { id: 'c1', name: 'CineGo Landmark 81', address: 'x', status: 'active' },
  ]);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('AdminDashboardPage', () => {
  it('compares with the previous period, and offers a table view of daily revenue', async () => {
    vi.mocked(adminApi.getDashboard).mockImplementation(async ({ date_from }) =>
      date_from === '2026-11-21'
        ? {
            revenue: '310000.00',
            tickets_sold: 3,
            paid_orders: 2,
            occupancy_rate: '12.5',
            revenue_by_day: [{ date: '2026-12-19', revenue: '310000.00', paid_orders: 2 }],
          }
        : {
            revenue: '200000.00',
            tickets_sold: 3,
            paid_orders: 4,
            occupancy_rate: '5',
            revenue_by_day: [],
          }
    );
    vi.mocked(adminApi.getDashboardHalls).mockResolvedValue([
      {
        hall_id: 'h1',
        hall_name: 'Hall 3',
        cinema_name: 'CineGo Landmark 81',
        showtimes: 2,
        seats_offered: 110,
        tickets_sold: 46,
        occupancy_rate: '41.8',
        revenue: '1850000',
      },
    ]);
    vi.mocked(adminApi.listAdminShowtimes).mockResolvedValue([showtime]);

    renderPage(<AdminDashboardPage />);

    expect(await screen.findByText('12,5%')).toBeDefined();
    expect(screen.getByRole('img', { name: /19\/12: 310\.000/ })).toBeDefined();
    // Current 30 days and the 30 days before them
    expect(adminApi.getDashboard).toHaveBeenCalledWith({
      date_from: '2026-11-21',
      date_to: '2026-12-20',
      cinema_id: undefined,
    });
    expect(adminApi.getDashboard).toHaveBeenCalledWith({
      date_from: '2026-10-22',
      date_to: '2026-11-20',
      cinema_id: undefined,
    });
    expect(await screen.findByText('+55%')).toBeDefined(); // revenue 310k vs 200k
    expect(screen.getByText('-50%')).toBeDefined(); // orders 2 vs 4
    expect(screen.getByText(/Thấp · cần tối ưu/)).toBeDefined();

    // Hall performance
    expect(await screen.findByText('CineGo Landmark 81 — Phòng 3')).toBeDefined();
    expect(screen.getByText(/46\/110 ghế · 2 suất/)).toBeDefined();

    // Orders view of the chart keeps the same days
    fireEvent.click(screen.getByRole('button', { name: 'Số đơn theo ngày' }));
    expect(screen.getByRole('img', { name: /19\/12: 310\.000.*2 đơn/ })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Xem dạng bảng' }));
    const table = screen.getByRole('table');
    expect(within(table).getByText('19/12')).toBeDefined();

    // Today's showtimes: 19:00 is still upcoming at 10:00
    expect(screen.getByText('Dune: Part Two')).toBeDefined();
    expect(screen.getByText('0/55 (0%)')).toBeDefined();
    expect(screen.getByRole('tab', { name: /Sắp chiếu \(1\)/ })).toBeDefined();
  });

  it('switches the admin area between dark and light', async () => {
    vi.mocked(adminApi.getDashboard).mockResolvedValue({
      revenue: '0',
      tickets_sold: 0,
      paid_orders: 0,
      occupancy_rate: '0',
      revenue_by_day: [],
    });
    vi.mocked(adminApi.listAdminShowtimes).mockResolvedValue([]);
    const { useAdminTheme } = await import('../../store/adminThemeStore');
    useAdminTheme.setState({ theme: 'dark' });

    const { container } = renderPage(<AdminDashboardPage />);
    const root = container.querySelector('.admin-root')!;
    expect(root.getAttribute('data-theme')).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: 'Chuyển sang giao diện sáng' }));
    expect(root.getAttribute('data-theme')).toBe('light');
    expect(screen.getByRole('button', { name: 'Chuyển sang giao diện tối' })).toBeDefined();
  });
});

describe('AdminShowtimesPage', () => {
  it('lists the day, and adds a showtime with an end time from the film length', async () => {
    vi.mocked(adminApi.listAdminShowtimes).mockResolvedValue([showtime]);
    vi.mocked(adminApi.listAdminMovies).mockResolvedValue([
      {
        id: 'm2',
        title: 'Wicked',
        duration_minutes: 160,
        language: null,
        status: 'now_showing',
        poster_url: null,
      },
      {
        id: 'm3',
        title: 'Old Film',
        duration_minutes: 90,
        language: null,
        status: 'inactive',
        poster_url: null,
      },
    ]);
    vi.mocked(adminApi.listAdminHalls).mockResolvedValue([
      {
        id: 'h1',
        cinema_id: 'c1',
        cinema_name: 'CineGo Landmark 81',
        name: 'Hall 1',
        hall_type: 'standard',
        rows_count: 6,
        columns_count: 10,
        status: 'active',
        seat_count: 55,
      },
    ]);
    vi.mocked(adminApi.createShowtime).mockResolvedValue({});

    renderPage(<AdminShowtimesPage />);

    expect(await screen.findByText('Dune: Part Two')).toBeDefined();
    expect(screen.getByText('CineGo Landmark 81 — Phòng 1')).toBeDefined();
    expect(adminApi.listAdminShowtimes).toHaveBeenCalledWith({
      date_from: '2026-12-20',
      date_to: '2026-12-20',
      cinema_id: undefined,
    });

    fireEvent.click(screen.getByRole('button', { name: /Thêm suất chiếu/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm suất chiếu' });
    await within(dialog).findByRole('option', { name: /Wicked/ });
    expect(within(dialog).queryByRole('option', { name: /Old Film/ })).toBeNull();

    fireEvent.change(within(dialog).getByLabelText('Phim'), { target: { value: 'm2' } });
    fireEvent.change(within(dialog).getByLabelText('Rạp — phòng'), { target: { value: 'h1' } });
    fireEvent.change(within(dialog).getByLabelText('Giờ bắt đầu'), { target: { value: '20:10' } });
    // 160 min + 15 min cleaning = 23:05
    expect(within(dialog).getByText(/Kết thúc dự kiến 23:05/)).toBeDefined();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm suất' }));
    await waitFor(() =>
      expect(adminApi.createShowtime).toHaveBeenCalledWith({
        movie_id: 'm2',
        hall_id: 'h1',
        start_at: '2026-12-20T20:10:00+07:00',
        end_at: '2026-12-20T16:05:00.000Z',
        base_price: 90000,
        language: null,
      })
    );
    expect(await screen.findByText(/Đã thêm suất 20:10 ngày 20\/12\/2026/)).toBeDefined();
  });

  it('only reprices a showtime that already has tickets', async () => {
    vi.mocked(adminApi.listAdminShowtimes).mockResolvedValue([{ ...showtime, tickets_sold: 4 }]);
    vi.mocked(adminApi.updateShowtime).mockResolvedValue({});

    renderPage(<AdminShowtimesPage />);

    // A sold showtime cannot be cancelled
    expect(
      (await screen.findByRole('button', { name: /Hủy suất 19:00/ })).hasAttribute('disabled')
    ).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Sửa suất 19:00/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Sửa suất chiếu' });
    expect(within(dialog).getByLabelText('Giờ bắt đầu').hasAttribute('disabled')).toBe(true);

    fireEvent.change(within(dialog).getByLabelText('Giá vé cơ bản (đ)'), {
      target: { value: '95000' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() =>
      expect(adminApi.updateShowtime).toHaveBeenCalledWith('s1', {
        base_price: 95000,
        language: 'Phụ đề Việt',
      })
    );
  });

  it('shows the backend reason when an action is refused', async () => {
    vi.mocked(adminApi.listAdminShowtimes).mockResolvedValue([showtime]);
    vi.mocked(adminApi.cancelShowtime).mockRejectedValue({
      response: { status: 409, data: { detail: 'Cannot cancel a showtime with issued tickets' } },
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    renderPage(<AdminShowtimesPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Hủy suất 19:00/ }));
    expect(await screen.findByText('Suất đã có vé bán, không thể hủy.')).toBeDefined();
  });
});
