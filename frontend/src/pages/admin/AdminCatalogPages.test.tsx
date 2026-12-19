// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AdminMoviesPage from './AdminMoviesPage';
import AdminFoodPage from './AdminFoodPage';
import AdminVouchersPage, { voucherState } from './AdminVouchersPage';
import AdminUsersPage from './AdminUsersPage';
import * as adminApi from '../../api/admin';
import { useAuthStore } from '../../store/authStore';

vi.mock('../../api/admin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/admin')>()),
  checkSystemReady: vi.fn(),
  listAdminShowtimes: vi.fn(),
  listAdminMovies: vi.fn(),
  createMovie: vi.fn(),
  updateMovie: vi.fn(),
  listAdminFood: vi.fn(),
  createFood: vi.fn(),
  updateFood: vi.fn(),
  listAdminVouchers: vi.fn(),
  createVoucher: vi.fn(),
  updateVoucher: vi.fn(),
  listAdminUsers: vi.fn(),
  getAdminUserStats: vi.fn(),
  updateAdminUser: vi.fn(),
}));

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

const movie = (over: Partial<adminApi.AdminMovie>): adminApi.AdminMovie => ({
  id: 'm1',
  title: 'Dune: Part Two',
  genre: 'Khoa học viễn tưởng',
  duration_minutes: 166,
  language: 'Tiếng Anh',
  poster_url: null,
  release_date: '2026-11-01',
  vote_average: 8.2,
  age_rating: 'T13',
  status: 'now_showing',
  ...over,
});

const voucher = (over: Partial<adminApi.AdminVoucher>): adminApi.AdminVoucher => ({
  id: 'v1',
  code: 'GIAM20',
  voucher_type: 'percent',
  value: '20.00',
  min_order: '100000.00',
  max_discount: '50000.00',
  starts_at: null,
  ends_at: null,
  usage_limit: 100,
  usage_count: 12,
  status: 'active',
  ...over,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-20T03:00:00Z'));
  useAuthStore.setState({
    user: { id: 'a1', full_name: 'Admin', email: 'admin@example.com', role: 'admin' } as never,
  });
  vi.mocked(adminApi.checkSystemReady).mockResolvedValue(true);
  vi.mocked(adminApi.listAdminShowtimes).mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('AdminMoviesPage', () => {
  it('filters by status and search, and restores a hidden movie', async () => {
    vi.mocked(adminApi.listAdminMovies).mockResolvedValue([
      movie({}),
      movie({ id: 'm2', title: 'Avatar 3', status: 'coming_soon', release_date: '2026-12-25' }),
      movie({ id: 'm3', title: 'Old Film', status: 'inactive', release_date: '2020-01-01' }),
    ]);
    vi.mocked(adminApi.updateMovie).mockResolvedValue(movie({}));
    renderPage(<AdminMoviesPage />);

    expect(await screen.findByText('Dune: Part Two')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Đã ẩn (1)' })).toBeDefined();

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'avatar' } });
    expect(screen.queryByText('Dune: Part Two')).toBeNull();
    expect(screen.getByText('Avatar 3')).toBeDefined();

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đã ẩn (1)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hiện lại Old Film' }));
    // Released long ago, so it comes back as "now showing"
    await waitFor(() =>
      expect(adminApi.updateMovie).toHaveBeenCalledWith('m3', { status: 'now_showing' })
    );
    expect(await screen.findByText(/Đã hiện lại "Old Film"/)).toBeDefined();
  });

  it('creates a movie, sending empty optional fields as null', async () => {
    vi.mocked(adminApi.listAdminMovies).mockResolvedValue([]);
    vi.mocked(adminApi.createMovie).mockResolvedValue(movie({}));
    renderPage(<AdminMoviesPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Thêm phim/ }));
    const dialog = screen.getByRole('dialog', { name: 'Thêm phim' });
    const submit = within(dialog).getByRole('button', { name: 'Thêm phim' });
    expect((submit as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(within(dialog).getByLabelText('Tên phim *'), { target: { value: '  Mai  ' } });
    fireEvent.change(within(dialog).getByLabelText('Thời lượng (phút) *'), {
      target: { value: '131' },
    });
    fireEvent.click(submit);

    await waitFor(() => expect(adminApi.createMovie).toHaveBeenCalled());
    expect(vi.mocked(adminApi.createMovie).mock.calls[0][0]).toMatchObject({
      title: 'Mai',
      duration_minutes: 131,
      status: 'coming_soon',
      genre: null,
      vote_average: null,
      release_date: null,
    });
    expect(await screen.findByText('Đã thêm phim "Mai".')).toBeDefined();
  });
});

describe('AdminFoodPage', () => {
  it('flags low and empty stock, and edits an item', async () => {
    vi.mocked(adminApi.listAdminFood).mockResolvedValue([
      {
        id: 'f1',
        name: 'Bắp rang bơ',
        category: 'Bắp',
        price: '55000.00',
        stock: 200,
        image_url: null,
        status: 'active',
      },
      {
        id: 'f2',
        name: 'Coca-Cola',
        category: 'Nước',
        price: '35000.00',
        stock: 8,
        image_url: null,
        status: 'active',
      },
      {
        id: 'f3',
        name: 'Nachos',
        category: 'Bắp',
        price: '65000.00',
        stock: 0,
        image_url: null,
        status: 'active',
      },
    ]);
    vi.mocked(adminApi.updateFood).mockResolvedValue({});
    renderPage(<AdminFoodPage />);

    expect(await screen.findByText('Bắp rang bơ')).toBeDefined();
    expect(screen.getByText('Hết hàng')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Sắp hết (2)' }));
    expect(screen.queryByText('Bắp rang bơ')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Sửa Coca-Cola' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa món' });
    fireEvent.change(within(dialog).getByLabelText('Tồn kho *'), { target: { value: '150' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() =>
      expect(adminApi.updateFood).toHaveBeenCalledWith('f2', {
        name: 'Coca-Cola',
        category: 'Nước',
        price: 35000,
        stock: 150,
        image_url: null,
        status: 'active',
      })
    );
  });
});

describe('AdminVouchersPage', () => {
  it('works out whether a voucher can be used right now', () => {
    const now = Date.parse('2026-12-20T03:00:00Z');
    expect(voucherState(voucher({}), now)).toBe('live');
    expect(voucherState(voucher({ status: 'inactive' }), now)).toBe('off');
    expect(voucherState(voucher({ ends_at: '2026-12-01T00:00:00Z' }), now)).toBe('expired');
    expect(voucherState(voucher({ starts_at: '2027-01-01T00:00:00Z' }), now)).toBe('scheduled');
    expect(voucherState(voucher({ usage_count: 100 }), now)).toBe('used_up');
  });

  it('lists vouchers and creates one with Vietnam-time dates', async () => {
    vi.mocked(adminApi.listAdminVouchers).mockResolvedValue([
      voucher({}),
      voucher({ id: 'v2', code: 'OLD10', ends_at: '2026-01-01T00:00:00Z' }),
    ]);
    vi.mocked(adminApi.createVoucher).mockResolvedValue({});
    renderPage(<AdminVouchersPage />);

    expect(await screen.findByText('GIAM20')).toBeDefined();
    expect(screen.getAllByText('Giảm 20%, tối đa 50.000 ₫').length).toBe(2);
    expect(screen.getByText('Hết hạn')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Tạo voucher/ }));
    const dialog = screen.getByRole('dialog', { name: 'Tạo voucher' });
    fireEvent.change(within(dialog).getByLabelText('Mã *'), { target: { value: 'tet 2027' } });
    fireEvent.change(within(dialog).getByLabelText('Loại giảm'), { target: { value: 'fixed' } });
    fireEvent.change(within(dialog).getByLabelText('Giảm (đ) *'), { target: { value: '30000' } });
    fireEvent.change(within(dialog).getByLabelText('Kết thúc (giờ VN)'), {
      target: { value: '2027-02-01T23:59' },
    });
    expect(within(dialog).getByText('Giảm 30.000 ₫', { exact: false })).toBeDefined();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo voucher' }));

    await waitFor(() =>
      expect(adminApi.createVoucher).toHaveBeenCalledWith({
        code: 'TET2027',
        voucher_type: 'fixed',
        value: 30000,
        max_discount: 0,
        min_order: 0,
        starts_at: null,
        ends_at: '2027-02-01T23:59:00+07:00',
        usage_limit: null,
        status: 'active',
      })
    );
    expect(await screen.findByText('Đã tạo mã TET2027.')).toBeDefined();
  });

  it('rejects a percentage above 100', async () => {
    vi.mocked(adminApi.listAdminVouchers).mockResolvedValue([]);
    renderPage(<AdminVouchersPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Tạo voucher/ }));
    const dialog = screen.getByRole('dialog', { name: 'Tạo voucher' });
    fireEvent.change(within(dialog).getByLabelText('Mã *'), { target: { value: 'BIG' } });
    fireEvent.change(within(dialog).getByLabelText('Giảm (%) *'), { target: { value: '150' } });
    expect(within(dialog).getByText('Từ 1 đến 100%.')).toBeDefined();
    expect(
      (within(dialog).getByRole('button', { name: 'Tạo voucher' }) as HTMLButtonElement).disabled
    ).toBe(true);
  });
});

const person = (over: Partial<adminApi.AdminUserRow>): adminApi.AdminUserRow => ({
  id: 'u1',
  full_name: 'Nguyễn Văn An',
  email: 'an@example.com',
  phone: '0909123456',
  role: 'customer',
  status: 'active',
  created_at: '2026-11-02T03:00:00Z',
  locked_until: null,
  paid_orders: 3,
  total_spent: '450000.00',
  ...over,
});

describe('AdminUsersPage', () => {
  beforeEach(() => {
    vi.mocked(adminApi.getAdminUserStats).mockResolvedValue({
      total: 3,
      customer: 1,
      staff: 1,
      admin: 1,
      blocked: 1,
    });
    vi.mocked(adminApi.listAdminUsers).mockResolvedValue([
      person({}),
      person({
        id: 'u2',
        full_name: 'Trần Bình',
        email: 'binh@example.com',
        role: 'staff',
        status: 'locked',
        paid_orders: 0,
        total_spent: '0',
      }),
      person({ id: 'a1', full_name: 'Admin', email: 'admin@example.com', role: 'admin' }),
    ]);
  });

  it('shows spending and status, and hides actions on your own account', async () => {
    renderPage(<AdminUsersPage />);
    expect(await screen.findByText('Nguyễn Văn An')).toBeDefined();
    expect(screen.getAllByText('450.000 ₫')).toHaveLength(2);
    expect(screen.getByText('Đã khoá')).toBeDefined();
    expect(screen.getByText('(bạn)')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Khoá admin@example.com' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Nhân viên (1)' })).toBeDefined();
  });

  it('sends the search and role filter to the server', async () => {
    renderPage(<AdminUsersPage />);
    await screen.findByText('Nguyễn Văn An');
    fireEvent.click(screen.getByRole('button', { name: 'Nhân viên (1)' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: ' binh ' } });
    await waitFor(() =>
      expect(adminApi.listAdminUsers).toHaveBeenLastCalledWith({
        q: 'binh',
        role: 'staff',
        status: undefined,
        page: 1,
      })
    );
  });

  it('promotes a customer to staff and unlocks a locked account', async () => {
    vi.mocked(adminApi.updateAdminUser).mockResolvedValue(person({}));
    renderPage(<AdminUsersPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Đổi vai trò an@example.com' }));
    const dialog = screen.getByRole('dialog', { name: 'Đổi vai trò' });
    const save = within(dialog).getByRole('button', { name: 'Lưu vai trò' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true); // nothing changed yet
    fireEvent.click(within(dialog).getByLabelText(/Nhân viên/));
    fireEvent.click(save);
    await waitFor(() =>
      expect(adminApi.updateAdminUser).toHaveBeenCalledWith('u1', { role: 'staff' })
    );
    expect(await screen.findByText('Nguyễn Văn An giờ là nhân viên.')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Mở khoá binh@example.com' }));
    await waitFor(() =>
      expect(adminApi.updateAdminUser).toHaveBeenCalledWith('u2', { status: 'active' })
    );
  });
});
