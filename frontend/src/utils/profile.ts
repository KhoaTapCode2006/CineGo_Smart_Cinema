import type { Query, QueryClient } from '@tanstack/react-query';

const USER_SCOPED_QUERY_ROOTS = new Set([
  'auth-profile',
  'my-tickets',
  'my-orders',
  'order-detail',
]);

export function profileQueryKey(userId: string | null) {
  return ['auth-profile', userId] as const;
}

export interface PostLogoutRedirect {
  to: string;
  fromPath?: string;
  state?: { email?: string };
  passwordChanged?: boolean;
  createdAt: number;
}

const HANDOFF_TTL_MS = 5_000;
let pendingPostLogoutRedirect: PostLogoutRedirect | null = null;

/**
 * Record an intentional logout redirect so ProtectedRoute honors the target
 * route instead of overriding it with /login?redirect=... when React Router
 * v7_startTransition defers navigate().
 */
export function setPostLogoutRedirect(
  redirect: Omit<PostLogoutRedirect, 'createdAt'>
): void {
  pendingPostLogoutRedirect = { ...redirect, createdAt: Date.now() };
}

export function peekPostLogoutRedirect(currentPath?: string): PostLogoutRedirect | null {
  if (!pendingPostLogoutRedirect) return null;
  if (Date.now() - pendingPostLogoutRedirect.createdAt > HANDOFF_TTL_MS) {
    pendingPostLogoutRedirect = null;
    return null;
  }
  if (
    currentPath &&
    pendingPostLogoutRedirect.fromPath &&
    pendingPostLogoutRedirect.fromPath !== currentPath
  ) {
    return null;
  }
  return pendingPostLogoutRedirect;
}

export function clearPostLogoutRedirect(): void {
  pendingPostLogoutRedirect = null;
}

/**
 * Cancel in-flight queries and remove cached private user data.
 * Pass `keepUserId` when switching accounts so the newly signed-in user's
 * active query is not aborted while prior accounts' caches are evicted.
 */
export function clearProfileQueryCache(
  queryClient: QueryClient,
  keepUserId?: string | null
): void {
  const predicate = (query: Query) => {
    const key = query.queryKey;
    if (!Array.isArray(key) || typeof key[0] !== 'string') return false;
    if (!USER_SCOPED_QUERY_ROOTS.has(key[0])) return false;
    if (keepUserId && key[1] === keepUserId) return false;
    return true;
  };
  void queryClient.cancelQueries({ predicate });
  queryClient.removeQueries({ predicate });
}

export interface RoleMeta {
  label: string;
  passLabel: string;
  accentClassName: string;
  className: string;
}

export function getRoleMeta(role: string): RoleMeta {
  switch (role) {
    case 'admin':
      return {
        label: 'Quản trị viên',
        passLabel: 'ADMIN PASS',
        accentClassName: 'text-rose-300',
        className: 'bg-brand/15 text-rose-200 border border-brand/40',
      };
    case 'staff':
      return {
        label: 'Nhân viên',
        passLabel: 'STAFF PASS',
        accentClassName: 'text-sky-300',
        className: 'bg-sky-500/15 text-sky-200 border border-sky-400/35',
      };
    case 'customer':
      return {
        label: 'Thành viên',
        passLabel: 'MEMBER PASS',
        accentClassName: 'text-accent-gold',
        className: 'bg-accent-gold/15 text-amber-200 border border-accent-gold/35',
      };
    default:
      return {
        label: role || 'Thành viên',
        passLabel: 'MEMBER PASS',
        accentClassName: 'text-slate-300',
        className: 'bg-white/[0.06] text-slate-200 border border-white/15',
      };
  }
}

/**
 * Short cinema pass serial derived from user UUID, e.g. "CG-A1B2C3D4".
 */
export function formatMemberCode(userId: string | null | undefined): string {
  const cleaned = (userId || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (!cleaned) return 'CG-00000000';
  return `CG-${cleaned.slice(0, 8)}`;
}

export interface AccountStatusMeta {
  label: string;
  dotClassName: string;
  className: string;
}

export function getAccountStatusMeta(status: string): AccountStatusMeta {
  switch (status) {
    case 'active':
      return {
        label: 'Đang hoạt động',
        dotClassName: 'bg-emerald-400',
        className: 'text-emerald-300/90',
      };
    case 'locked':
      return {
        label: 'Tạm khóa',
        dotClassName: 'bg-amber-400',
        className: 'text-amber-300',
      };
    case 'inactive':
      return {
        label: 'Ngừng hoạt động',
        dotClassName: 'bg-slate-400',
        className: 'text-slate-400',
      };
    default:
      return {
        label: status || 'Không xác định',
        dotClassName: 'bg-slate-400',
        className: 'text-slate-400',
      };
  }
}

/**
 * Format an ISO timestamp to DD/MM/YYYY in Vietnam timezone (Asia/Ho_Chi_Minh).
 */
export function formatMemberSince(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '—';
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    const parts = formatter.formatToParts(date);
    const map: Record<string, string> = {};
    for (const part of parts) {
      map[part.type] = part.value;
    }
    if (!map.day || !map.month || !map.year) return '—';
    return `${map.day}/${map.month}/${map.year}`;
  } catch {
    return '—';
  }
}

/**
 * Build 1-2 uppercase initials for the profile avatar badge.
 */
export function getUserInitials(fullName: string | null | undefined): string {
  const cleaned = (fullName || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'U';
  const words = cleaned.split(' ');
  if (words.length === 1) {
    return words[0].charAt(0).toUpperCase();
  }
  const first = words[0].charAt(0);
  const last = words[words.length - 1].charAt(0);
  return `${first}${last}`.toUpperCase();
}

export interface ProfileInfoFieldErrors {
  fullName?: string;
  phone?: string;
}

export function validateProfileInfo(values: {
  fullName: string;
  phone: string;
}): ProfileInfoFieldErrors {
  const errors: ProfileInfoFieldErrors = {};

  const cleanName = values.fullName.trim();
  if (!cleanName) {
    errors.fullName = 'Vui lòng nhập họ và tên.';
  } else if (cleanName.length > 120) {
    errors.fullName = 'Họ và tên tối đa 120 ký tự.';
  }

  const cleanPhone = values.phone.trim();
  if (cleanPhone) {
    if (cleanPhone.length > 32) {
      errors.phone = 'Số điện thoại tối đa 32 ký tự.';
    } else if (!/^[0-9+\-()\s]+$/.test(cleanPhone)) {
      errors.phone = 'Số điện thoại chỉ được chứa chữ số và ký tự +, -, (), khoảng trắng.';
    } else {
      const digitCount = cleanPhone.replace(/\D/g, '').length;
      if (digitCount < 7) {
        errors.phone = 'Số điện thoại cần ít nhất 7 chữ số.';
      }
    }
  }

  return errors;
}

export interface PasswordFieldErrors {
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
}

export function validatePasswordChange(values: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): PasswordFieldErrors {
  const errors: PasswordFieldErrors = {};

  if (!values.currentPassword) {
    errors.currentPassword = 'Vui lòng nhập mật khẩu hiện tại.';
  } else if (values.currentPassword.length < 8) {
    errors.currentPassword = 'Mật khẩu hiện tại phải có ít nhất 8 ký tự.';
  } else if (values.currentPassword.length > 128) {
    errors.currentPassword = 'Mật khẩu hiện tại tối đa 128 ký tự.';
  }

  if (!values.newPassword) {
    errors.newPassword = 'Vui lòng nhập mật khẩu mới.';
  } else if (values.newPassword.length < 8) {
    errors.newPassword = 'Mật khẩu mới phải có ít nhất 8 ký tự.';
  } else if (values.newPassword.length > 128) {
    errors.newPassword = 'Mật khẩu mới tối đa 128 ký tự.';
  } else if (values.currentPassword && values.newPassword === values.currentPassword) {
    errors.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Vui lòng xác nhận mật khẩu mới.';
  } else if (values.confirmPassword !== values.newPassword) {
    errors.confirmPassword = 'Mật khẩu xác nhận không khớp.';
  }

  return errors;
}

/**
 * Translate backend / network errors on profile updates to friendly Vietnamese copy.
 */
export function describeProfileError(
  err: unknown,
  action: 'update_info' | 'change_password'
): string {
  const status = (err as { status?: number } | null)?.status;
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const lowered = rawMessage.toLowerCase();

  if (status === 401) {
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  }

  if (
    status === 400 ||
    lowered.includes('current password is incorrect')
  ) {
    return 'Mật khẩu hiện tại không đúng. Vui lòng kiểm tra lại.';
  }

  if (status === 422) {
    if (lowered.includes('full name cannot be blank')) {
      return 'Họ và tên không được để trống.';
    }
    if (lowered.includes('current password is required')) {
      return 'Vui lòng nhập mật khẩu hiện tại để đổi mật khẩu.';
    }
    return action === 'change_password'
      ? 'Thông tin mật khẩu chưa hợp lệ. Mật khẩu cần từ 8 đến 128 ký tự.'
      : 'Thông tin hồ sơ chưa hợp lệ. Vui lòng kiểm tra lại các trường đã nhập.';
  }

  if (typeof status === 'number' && status >= 500) {
    return 'Máy chủ đang bận. Vui lòng thử lại sau ít phút.';
  }

  if (
    lowered.includes('network error') ||
    lowered.includes('timeout') ||
    lowered.includes('failed to fetch')
  ) {
    return 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.';
  }

  return action === 'change_password'
    ? 'Không thể đổi mật khẩu lúc này. Vui lòng thử lại.'
    : 'Không thể cập nhật hồ sơ lúc này. Vui lòng thử lại.';
}
