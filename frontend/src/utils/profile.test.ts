import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  clearPostLogoutRedirect,
  describeProfileError,
  formatMemberCode,
  formatMemberSince,
  getAccountStatusMeta,
  getRoleMeta,
  getUserInitials,
  peekPostLogoutRedirect,
  setPostLogoutRedirect,
  validatePasswordChange,
  validateProfileInfo,
} from './profile';

describe('profile utils', () => {
  afterEach(() => {
    clearPostLogoutRedirect();
    vi.useRealTimers();
  });

  it('maps user roles and account statuses to Vietnamese labels', () => {
    expect(getRoleMeta('customer').label).toBe('Thành viên');
    expect(getRoleMeta('staff').label).toBe('Nhân viên');
    expect(getRoleMeta('admin').label).toBe('Quản trị viên');
    expect(getRoleMeta('custom_role').label).toBe('custom_role');

    expect(getAccountStatusMeta('active').label).toBe('Đang hoạt động');
    expect(getAccountStatusMeta('locked').label).toBe('Tạm khóa');
    expect(getAccountStatusMeta('inactive').label).toBe('Ngừng hoạt động');
  });

  it('formats member-since timestamps in Vietnam timezone', () => {
    // 2026-10-31T18:30:00Z is 01/11/2026 01:30 in Asia/Ho_Chi_Minh (UTC+7)
    expect(formatMemberSince('2026-10-31T18:30:00Z')).toBe('01/11/2026');
    expect(formatMemberSince(null)).toBe('—');
    expect(formatMemberSince('not-a-date')).toBe('—');
  });

  it('extracts clean user initials and pass serial codes', () => {
    expect(getUserInitials('Nguyễn Văn An')).toBe('NA');
    expect(getUserInitials('Balls')).toBe('B');
    expect(getUserInitials('   ')).toBe('U');
    expect(getUserInitials(null)).toBe('U');
    expect(formatMemberCode('8c75a6c5-c921-4ee7-9600-7c7ea2d8c55e')).toBe('CG-8C75A6C5');
    expect(formatMemberCode(null)).toBe('CG-00000000');
  });

  it('validates personal information fields', () => {
    expect(validateProfileInfo({ fullName: '   ', phone: '' }).fullName).toBeDefined();
    expect(validateProfileInfo({ fullName: 'A'.repeat(121), phone: '' }).fullName).toBeDefined();
    expect(validateProfileInfo({ fullName: 'Nguyễn An', phone: 'abc' }).phone).toBeDefined();
    expect(validateProfileInfo({ fullName: 'Nguyễn An', phone: '12345' }).phone).toBeDefined();
    expect(
      validateProfileInfo({ fullName: 'Nguyễn An', phone: '0'.repeat(33) }).phone
    ).toBeDefined();

    expect(validateProfileInfo({ fullName: 'Nguyễn An', phone: '' })).toEqual({});
    expect(validateProfileInfo({ fullName: 'Nguyễn An', phone: '+84 901 234 567' })).toEqual({});
    expect(validateProfileInfo({ fullName: 'Nguyễn An', phone: '0901234567' })).toEqual({});
  });

  it('validates password change fields', () => {
    const emptyErrors = validatePasswordChange({
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    });
    expect(emptyErrors.currentPassword).toBeDefined();
    expect(emptyErrors.newPassword).toBeDefined();
    expect(emptyErrors.confirmPassword).toBeDefined();

    const shortErrors = validatePasswordChange({
      currentPassword: 'short',
      newPassword: '123',
      confirmPassword: '123',
    });
    expect(shortErrors.currentPassword).toContain('8 ký tự');
    expect(shortErrors.newPassword).toContain('8 ký tự');

    const samePasswordErrors = validatePasswordChange({
      currentPassword: 'SamePassword123',
      newPassword: 'SamePassword123',
      confirmPassword: 'SamePassword123',
    });
    expect(samePasswordErrors.newPassword).toContain('khác mật khẩu hiện tại');

    const mismatchErrors = validatePasswordChange({
      currentPassword: 'OldPassword123',
      newPassword: 'NewPassword123',
      confirmPassword: 'DifferentPassword123',
    });
    expect(mismatchErrors.confirmPassword).toContain('không khớp');

    expect(
      validatePasswordChange({
        currentPassword: 'OldPassword123',
        newPassword: 'NewPassword123',
        confirmPassword: 'NewPassword123',
      })
    ).toEqual({});
  });

  it('maps API errors to clear Vietnamese messages', () => {
    expect(
      describeProfileError(
        Object.assign(new Error('Current password is incorrect'), { status: 400 }),
        'change_password'
      )
    ).toContain('Mật khẩu hiện tại không đúng');

    expect(
      describeProfileError(
        Object.assign(new Error('Unauthorized'), { status: 401 }),
        'update_info'
      )
    ).toContain('Phiên đăng nhập đã hết hạn');

    expect(
      describeProfileError(
        Object.assign(new Error('Full name cannot be blank'), { status: 422 }),
        'update_info'
      )
    ).toContain('Họ và tên không được để trống');

    expect(
      describeProfileError(
        Object.assign(new Error('Internal Server Error'), { status: 503 }),
        'change_password'
      )
    ).toContain('Máy chủ đang bận');

    expect(describeProfileError(new Error('Network Error'), 'update_info')).toContain(
      'Không thể kết nối'
    );
  });

  it('stores, scopes by fromPath, and expires post-logout redirects cleanly', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-19T12:00:00Z'));

    setPostLogoutRedirect({
      to: '/login?password_changed=1',
      fromPath: '/profile',
      state: { email: 'user@example.com' },
      passwordChanged: true,
    });
    expect(peekPostLogoutRedirect('/profile')?.state?.email).toBe('user@example.com');
    expect(peekPostLogoutRedirect('/tickets')).toBeNull();

    vi.advanceTimersByTime(6_000);
    expect(peekPostLogoutRedirect('/profile')).toBeNull();
  });
});
