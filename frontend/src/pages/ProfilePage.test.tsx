// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ProfilePage from './ProfilePage';
import LoginPage from './LoginPage';
import ProtectedRoute from '../components/auth/ProtectedRoute';
import AuthInitializer from '../components/auth/AuthInitializer';
import { useAuthStore } from '../store/authStore';
import { UserPublic } from '../types/auth';
import * as authApi from '../api/auth';
import { clearPostLogoutRedirect } from '../utils/profile';

vi.mock('../components/effects/AmbientEffects', () => ({ default: () => null }));
vi.mock('../components/layout/Navbar', () => ({ default: () => null }));
vi.mock('../components/layout/Footer', () => ({ default: () => null }));

vi.mock('../api/auth', () => ({
  me: vi.fn(),
  updateProfile: vi.fn(),
  logout: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
}));

const userA: UserPublic = {
  id: 'user-a-uuid',
  full_name: 'Nguyễn Văn An',
  email: 'an.nguyen@example.com',
  phone: '0901234567',
  role: 'customer',
  status: 'active',
  created_at: '2026-10-26T10:00:00Z',
};

const userB: UserPublic = {
  id: 'user-b-uuid',
  full_name: 'Trần Thị Bình',
  email: 'binh.tran@example.com',
  phone: null,
  role: 'staff',
  status: 'active',
  created_at: '2026-11-10T08:00:00Z',
};

function signIn(user: UserPublic, token = 'token-a') {
  useAuthStore.getState().login({
    access_token: token,
    token_type: 'bearer',
    expires_in: 1800,
    user,
  });
}

function createTestClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 60_000 },
    },
  });
}

function renderProfileApp(queryClient = createTestClient()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthInitializer>
        <MemoryRouter
          initialEntries={['/profile']}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<div>Home Page</div>} />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthInitializer>
    </QueryClientProvider>
  );
}

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearPostLogoutRedirect();
    useAuthStore.getState().logout();
    window.localStorage.clear();
  });

  afterEach(() => {
    clearPostLogoutRedirect();
    cleanup();
  });

  it('loads profile from GET /auth/me and renders account summary and form fields', async () => {
    signIn(userA, 'token-a');
    vi.mocked(authApi.me).mockResolvedValue(userA);

    renderProfileApp();

    expect(await screen.findByDisplayValue('Nguyễn Văn An')).toBeDefined();
    expect(screen.getByDisplayValue('an.nguyen@example.com')).toBeDefined();
    expect(screen.getByDisplayValue('0901234567')).toBeDefined();

    // Email field must be read-only / disabled
    const emailInput = screen.getByLabelText(/Email đăng nhập/i) as HTMLInputElement;
    expect(emailInput.disabled).toBe(true);

    // Role, status, member pass label, and Vietnam member-since date
    expect(screen.getByText('Thành viên')).toBeDefined();
    expect(screen.getByText('MEMBER PASS')).toBeDefined();
    expect(screen.getByText('Đang hoạt động')).toBeDefined();
    expect(screen.getByText('26/10/2026')).toBeDefined();
    expect(screen.getByText('CG-USERAUUI')).toBeDefined();

    // Staff check-in shortcut is hidden for customer role
    expect(screen.queryByText('Soát vé')).toBeNull();
    expect(screen.getByText('Vé của tôi')).toBeDefined();
  });

  it('shows staff shortcut for staff/admin users and handles GET /auth/me failure with retry', async () => {
    signIn(userB, 'token-b');
    // Both ProfilePage's useQuery and AuthInitializer call me() on initial mount
    vi.mocked(authApi.me)
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce(userB);

    renderProfileApp();

    expect(await screen.findByText('Không thể tải thông tin hồ sơ')).toBeDefined();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));

    expect(await screen.findByDisplayValue('Trần Thị Bình')).toBeDefined();
    expect(screen.getByText('Nhân viên')).toBeDefined();
    expect((screen.getByLabelText(/Số điện thoại/i) as HTMLInputElement).value).toBe('');
    expect(screen.getByText('Soát vé')).toBeDefined();
  });

  it('updates full_name and clears phone to null via PATCH /auth/me without password fields', async () => {
    signIn(userA, 'token-a');
    vi.mocked(authApi.me).mockResolvedValue(userA);

    const updatedUser: UserPublic = {
      ...userA,
      full_name: 'Nguyễn Minh An',
      phone: null,
    };
    vi.mocked(authApi.updateProfile).mockResolvedValueOnce(updatedUser);

    renderProfileApp();

    const nameInput = (await screen.findByLabelText(/Họ và tên/i)) as HTMLInputElement;
    const phoneInput = screen.getByLabelText(/Số điện thoại/i) as HTMLInputElement;
    const saveButton = screen.getByRole('button', { name: /Lưu thay đổi/i }) as HTMLButtonElement;

    // Save button is disabled while form is unchanged
    expect(saveButton.disabled).toBe(true);

    fireEvent.change(nameInput, { target: { value: '  Nguyễn Minh An  ' } });
    fireEvent.change(phoneInput, { target: { value: '   ' } });

    expect(saveButton.disabled).toBe(false);
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(authApi.updateProfile).toHaveBeenCalledWith({
        full_name: 'Nguyễn Minh An',
        phone: null,
      });
    });

    expect(await screen.findByText('Cập nhật thông tin cá nhân thành công.')).toBeDefined();
    expect(useAuthStore.getState().user?.full_name).toBe('Nguyễn Minh An');
    expect(useAuthStore.getState().user?.phone).toBeNull();
    expect(saveButton.disabled).toBe(true);
  });

  it('resets unsaved personal info changes when clicking Hủy thay đổi', async () => {
    signIn(userA, 'token-a');
    vi.mocked(authApi.me).mockResolvedValue(userA);

    renderProfileApp();

    const nameInput = (await screen.findByLabelText(/Họ và tên/i)) as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Tên tạm thời' } });
    expect(nameInput.value).toBe('Tên tạm thời');

    fireEvent.click(screen.getByRole('button', { name: /Hủy thay đổi/i }));
    expect(nameInput.value).toBe('Nguyễn Văn An');
    expect(screen.queryByRole('button', { name: /Hủy thay đổi/i })).toBeNull();
  });

  it('validates password form and handles 400 incorrect current password without logging out', async () => {
    signIn(userA, 'token-a');
    vi.mocked(authApi.me).mockResolvedValue(userA);
    vi.mocked(authApi.updateProfile).mockRejectedValueOnce(
      Object.assign(new Error('Current password is incorrect'), { status: 400 })
    );

    renderProfileApp();
    await screen.findByDisplayValue('Nguyễn Văn An');

    // Switch to the password tab
    fireEvent.click(screen.getByRole('tab', { name: /Đổi mật khẩu/i }));

    // Submit empty password form -> client validation
    fireEvent.click(screen.getByRole('button', { name: /Đổi mật khẩu/i }));
    expect(screen.getByText('Vui lòng nhập mật khẩu hiện tại.')).toBeDefined();
    expect(screen.getByText('Vui lòng nhập mật khẩu mới.')).toBeDefined();
    expect(authApi.updateProfile).not.toHaveBeenCalled();

    // Fill valid passwords but backend rejects current_password with 400
    fireEvent.change(screen.getByLabelText(/Mật khẩu hiện tại/i, { selector: 'input' }), {
      target: { value: 'WrongPassword123' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu mới/i, { selector: 'input' }), {
      target: { value: 'NewStrongPass123' },
    });
    fireEvent.change(screen.getByLabelText(/Xác nhận mật khẩu mới/i, { selector: 'input' }), {
      target: { value: 'NewStrongPass123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Đổi mật khẩu/i }));

    expect(
      await screen.findByText('Mật khẩu hiện tại không đúng. Vui lòng kiểm tra lại.')
    ).toBeDefined();
    // Session must remain active on 400
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it('changes password, logs out local session without calling POST /auth/logout, and redirects to /login?password_changed=1 with email prefilled', async () => {
    signIn(userA, 'token-a');
    vi.mocked(authApi.me).mockResolvedValue(userA);
    vi.mocked(authApi.updateProfile).mockResolvedValueOnce(userA);

    renderProfileApp();
    await screen.findByDisplayValue('Nguyễn Văn An');

    fireEvent.click(screen.getByRole('tab', { name: /Đổi mật khẩu/i }));

    fireEvent.change(screen.getByLabelText(/Mật khẩu hiện tại/i, { selector: 'input' }), {
      target: { value: 'OldStrongPass123' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu mới/i, { selector: 'input' }), {
      target: { value: 'NewStrongPass456' },
    });
    fireEvent.change(screen.getByLabelText(/Xác nhận mật khẩu mới/i, { selector: 'input' }), {
      target: { value: 'NewStrongPass456' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Đổi mật khẩu/i }));

    await waitFor(() => {
      expect(authApi.updateProfile).toHaveBeenCalledWith({
        current_password: 'OldStrongPass123',
        new_password: 'NewStrongPass456',
      });
    });

    // Must not call POST /auth/logout because backend already revoked sessions
    expect(authApi.logout).not.toHaveBeenCalled();

    // Local auth state cleared and LoginPage shows password-changed banner + prefilled email
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(
      await screen.findByText(/Đổi mật khẩu thành công! Tất cả phiên đăng nhập trước đã được đăng xuất/i)
    ).toBeDefined();
    const loginEmailInput = screen.getByLabelText(/^Email$/i) as HTMLInputElement;
    expect(loginEmailInput.value).toBe('an.nguyen@example.com');
  });

  it('prevents duplicate PATCH /auth/me submissions on rapid double click', async () => {
    signIn(userA, 'token-a');
    vi.mocked(authApi.me).mockResolvedValue(userA);

    let resolveSave!: (user: UserPublic) => void;
    vi.mocked(authApi.updateProfile).mockImplementationOnce(
      () =>
        new Promise<UserPublic>((resolve) => {
          resolveSave = resolve;
        })
    );

    renderProfileApp();
    const nameInput = (await screen.findByLabelText(/Họ và tên/i)) as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Nguyễn Văn B' } });

    const saveButton = screen.getByRole('button', { name: /Lưu thay đổi/i });
    fireEvent.click(saveButton);
    fireEvent.click(saveButton);

    expect(authApi.updateProfile).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSave({ ...userA, full_name: 'Nguyễn Văn B' });
    });

    expect(await screen.findByText('Cập nhật thông tin cá nhân thành công.')).toBeDefined();
  });

  it('isolates cached profile data and clears unsaved edits when switching accounts', async () => {
    const queryClient = createTestClient();
    signIn(userA, 'token-a');
    vi.mocked(authApi.me).mockImplementation(async () => {
      return useAuthStore.getState().user?.id === userB.id ? userB : userA;
    });

    renderProfileApp(queryClient);

    const nameInput = (await screen.findByLabelText(/Họ và tên/i)) as HTMLInputElement;
    expect(nameInput.value).toBe('Nguyễn Văn An');

    // Start editing User A's name without saving
    fireEvent.change(nameInput, { target: { value: 'Bản nháp của User A' } });
    expect(nameInput.value).toBe('Bản nháp của User A');

    // Switch account to User B in the same browser
    await act(async () => {
      signIn(userB, 'token-b');
    });

    expect(await screen.findByDisplayValue('Trần Thị Bình')).toBeDefined();
    expect(screen.queryByDisplayValue('Bản nháp của User A')).toBeNull();
    expect(screen.queryByText('an.nguyen@example.com')).toBeNull();
  });

  it('logs out via POST /auth/logout and navigates away when clicking Đăng xuất', async () => {
    signIn(userA, 'token-a');
    vi.mocked(authApi.me).mockResolvedValue(userA);
    vi.mocked(authApi.logout).mockResolvedValueOnce(undefined);

    renderProfileApp();
    await screen.findByDisplayValue('Nguyễn Văn An');

    fireEvent.click(screen.getByRole('button', { name: /Đăng xuất/i }));

    await waitFor(() => {
      expect(authApi.logout).toHaveBeenCalledTimes(1);
      expect(useAuthStore.getState().isAuthenticated).toBe(false);
    });

    expect(await screen.findByText('Home Page')).toBeDefined();
  });
});
