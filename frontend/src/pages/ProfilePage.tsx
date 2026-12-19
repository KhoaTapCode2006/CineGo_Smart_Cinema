import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  ScanLine,
  Ticket,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import AmbientEffects from '../components/effects/AmbientEffects';
import CineGoLogo from '../components/CineGoLogo';
import ErrorState from '../components/ui/ErrorState';
import { logout as apiLogout, me, updateProfile } from '../api/auth';
import { useAuthStore } from '../store/authStore';
import { UserPublic } from '../types/auth';
import { cn } from '../utils/cn';
import {
  clearProfileQueryCache,
  describeProfileError,
  formatMemberCode,
  formatMemberSince,
  getAccountStatusMeta,
  getRoleMeta,
  getUserInitials,
  PasswordFieldErrors,
  ProfileInfoFieldErrors,
  profileQueryKey,
  setPostLogoutRedirect,
  validatePasswordChange,
  validateProfileInfo,
} from '../utils/profile';

type ActiveAction = 'idle' | 'profile' | 'password' | 'logout';
type ProfileTab = 'info' | 'password';

const inputBaseClass =
  'w-full rounded-btn bg-[#070a18]/90 border px-3.5 py-2.5 text-sm text-white placeholder-cinema-muted/60 focus:outline-none focus:ring-2 transition-all disabled:opacity-55';
const inputNormalClass = 'border-white/15 focus:border-brand focus:ring-brand/40';
const inputErrorClass = 'border-red-500/80 focus:border-red-500 focus:ring-red-500/40';

export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const authUser = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.access_token);
  const setUser = useAuthStore((state) => state.setUser);
  const storeLogout = useAuthStore((state) => state.logout);

  const userId = authUser?.id ?? null;

  const [activeTab, setActiveTab] = useState<ProfileTab>('info');

  // Personal info form state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [profileFieldErrors, setProfileFieldErrors] = useState<ProfileInfoFieldErrors>({});
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordFieldErrors, setPasswordFieldErrors] = useState<PasswordFieldErrors>({});
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Concurrency & lifecycle guards
  const [activeAction, setActiveAction] = useState<ActiveAction>('idle');
  const mutationInFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const isUserEditingRef = useRef(false);
  const syncedUserIdRef = useRef<string | null>(null);
  const activeContextRef = useRef({ userId, accessToken });
  activeContextRef.current = { userId, accessToken };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Reset local state when signed-in account changes
  useEffect(() => {
    isUserEditingRef.current = false;
    syncedUserIdRef.current = null;
    setActiveTab('info');
    setFullName('');
    setPhone('');
    setProfileFieldErrors({});
    setProfileError(null);
    setProfileSuccess(null);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setPasswordFieldErrors({});
    setPasswordError(null);
  }, [userId]);

  const {
    data: profile,
    isLoading,
    isError,
    refetch,
  } = useQuery<UserPublic>({
    queryKey: profileQueryKey(userId),
    queryFn: me,
    enabled: Boolean(userId && accessToken),
    staleTime: 30 * 1000,
  });

  // Hydrate form inputs and keep authStore in sync with authoritative GET /auth/me data
  useEffect(() => {
    if (!profile) return;
    if (
      activeContextRef.current.userId !== profile.id ||
      !activeContextRef.current.accessToken
    ) {
      return;
    }

    const storeChanged =
      !authUser ||
      authUser.full_name !== profile.full_name ||
      authUser.email !== profile.email ||
      (authUser.phone ?? null) !== (profile.phone ?? null) ||
      authUser.role !== profile.role ||
      authUser.status !== profile.status ||
      authUser.created_at !== profile.created_at;

    if (storeChanged) {
      setUser(profile);
    }

    if (syncedUserIdRef.current !== profile.id || !isUserEditingRef.current) {
      syncedUserIdRef.current = profile.id;
      isUserEditingRef.current = false;
      setFullName(profile.full_name);
      setPhone(profile.phone ?? '');
    }
  }, [profile, authUser, setUser]);

  const isAnyActionPending = activeAction !== 'idle';
  const savedName = profile?.full_name ?? '';
  const savedPhone = profile?.phone ?? '';
  const isProfileDirty =
    Boolean(profile) &&
    (fullName.trim() !== savedName.trim() || phone.trim() !== savedPhone.trim());

  const handleResetProfileForm = () => {
    if (!profile || isAnyActionPending) return;
    isUserEditingRef.current = false;
    setFullName(profile.full_name);
    setPhone(profile.phone ?? '');
    setProfileFieldErrors({});
    setProfileError(null);
    setProfileSuccess(null);
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mutationInFlightRef.current || !profile) return;

    setProfileError(null);
    setProfileSuccess(null);

    const errors = validateProfileInfo({ fullName, phone });
    setProfileFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    if (!isProfileDirty) return;

    const submittedUserId = profile.id;
    mutationInFlightRef.current = true;
    setActiveAction('profile');

    try {
      const updated = await updateProfile({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
      });

      if (!mountedRef.current || activeContextRef.current.userId !== submittedUserId) {
        return;
      }

      queryClient.setQueryData(profileQueryKey(updated.id), updated);
      setUser(updated);
      syncedUserIdRef.current = updated.id;
      isUserEditingRef.current = false;
      setFullName(updated.full_name);
      setPhone(updated.phone ?? '');
      setProfileFieldErrors({});
      setProfileSuccess('Cập nhật thông tin cá nhân thành công.');
    } catch (err) {
      if (!mountedRef.current || activeContextRef.current.userId !== submittedUserId) {
        return;
      }
      setProfileError(describeProfileError(err, 'update_info'));
    } finally {
      mutationInFlightRef.current = false;
      if (mountedRef.current) {
        setActiveAction('idle');
      }
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mutationInFlightRef.current || !profile) return;

    setPasswordError(null);

    const errors = validatePasswordChange({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    setPasswordFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const submittedUserId = profile.id;
    const submittedEmail = profile.email;
    mutationInFlightRef.current = true;
    setActiveAction('password');

    try {
      await updateProfile({
        current_password: currentPassword,
        new_password: newPassword,
      });

      // Backend immediately revokes every active session when password changes.
      if (mountedRef.current) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPasswordFieldErrors({});
      }

      if (activeContextRef.current.userId !== submittedUserId) {
        return;
      }

      setPostLogoutRedirect({
        to: '/login?password_changed=1',
        fromPath: location.pathname,
        state: { email: submittedEmail },
        passwordChanged: true,
      });
      clearProfileQueryCache(queryClient);
      storeLogout();
      navigate('/login?password_changed=1', {
        replace: true,
        state: { email: submittedEmail },
      });
    } catch (err) {
      if (!mountedRef.current || activeContextRef.current.userId !== submittedUserId) {
        return;
      }
      const message = describeProfileError(err, 'change_password');
      setPasswordError(message);
      const status = (err as { status?: number } | null)?.status;
      if (status === 400) {
        setPasswordFieldErrors((prev) => ({
          ...prev,
          currentPassword: 'Mật khẩu hiện tại không đúng.',
        }));
      }
    } finally {
      mutationInFlightRef.current = false;
      if (mountedRef.current) {
        setActiveAction('idle');
      }
    }
  };

  const handleLogout = async () => {
    if (mutationInFlightRef.current) return;
    mutationInFlightRef.current = true;
    setActiveAction('logout');
    try {
      await apiLogout();
    } catch {
      // Safe fallback even if token already expired on server
    } finally {
      setPostLogoutRedirect({
        to: '/',
        fromPath: location.pathname,
      });
      clearProfileQueryCache(queryClient);
      storeLogout();
      mutationInFlightRef.current = false;
      navigate('/', { replace: true });
    }
  };

  const isStaff = profile?.role === 'staff' || profile?.role === 'admin';
  const roleMeta = profile ? getRoleMeta(profile.role) : null;
  const statusMeta = profile ? getAccountStatusMeta(profile.status) : null;

  // Live preview of edited name & phone directly on the CineGo Pass
  const displayPassName = fullName.trim() || profile?.full_name || '';
  const displayPassPhone = phone.trim() || 'Chưa cập nhật';

  return (
    <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
      <AmbientEffects
        galaxy={{ nebulaOpacity: 0.85, starOpacity: 0.8 }}
        shootingStars={{ count: 4, angle: 32 }}
        cursorGlow={{ redOpacity: 0.06, indigoOpacity: 0.05, size: 480, easing: 0.08 }}
      />

      <Navbar />

      {/* Subtle film-strip accent matching TicketsPage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 w-screen max-w-7xl h-48 sm:h-56 overflow-hidden z-0 select-none opacity-15 sm:opacity-20"
      >
        <img
          src="/hero/film-strip-blur.webp"
          alt=""
          className="w-full h-full object-cover object-center mix-blend-screen hidden sm:block"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#070913]" />
      </div>

      <main className="relative z-10 flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 pb-14">
        {isLoading || !userId ? (
          <div aria-label="Đang tải hồ sơ" className="animate-pulse space-y-8">
            <div className="h-56 rounded-2xl bg-cinema-card/60 border border-white/10" />
            <div className="h-10 w-64 rounded bg-white/[0.06]" />
            <div className="h-72 rounded-2xl bg-cinema-card/50 border border-white/10" />
          </div>
        ) : isError || !profile ? (
          <ErrorState
            title="Không thể tải thông tin hồ sơ"
            message="Đã có lỗi xảy ra khi kết nối tới máy chủ. Vui lòng thử lại."
            retryText="Thử lại"
            onRetry={() => refetch()}
          />
        ) : (
          <div className="space-y-8">
            {/* CineGo Member Pass — physical ticket-stub silhouette matching TicketsPage */}
            <section aria-label="Thẻ thành viên CineGo" className="relative">
              <div className="relative rounded-2xl overflow-hidden bg-[#101426]/85 backdrop-blur-md border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.55)]">
                {/* Punched semi-circle ticket notches clipped cleanly to the card edges */}
                <div
                  aria-hidden="true"
                  className="hidden md:block absolute -top-3 right-[216px] w-6 h-6 rounded-full bg-[#070913] border border-white/15 z-20 pointer-events-none"
                />
                <div
                  aria-hidden="true"
                  className="hidden md:block absolute -bottom-3 right-[216px] w-6 h-6 rounded-full bg-[#070913] border border-white/15 z-20 pointer-events-none"
                />

                <div className="relative grid grid-cols-1 md:grid-cols-[1fr_228px]">
                  {/* Main Pass Body */}
                  <div className="p-6 sm:p-7 flex flex-col justify-between gap-6">
                    {/* Pass Brand Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <CineGoLogo className="h-6 w-auto opacity-95" />
                        <span aria-hidden="true" className="h-3.5 w-px bg-white/20" />
                        <span
                          className={cn(
                            'text-xs font-bold tracking-[0.14em] uppercase',
                            roleMeta?.accentClassName
                          )}
                        >
                          {roleMeta?.passLabel}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        {isProfileDirty && (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-300" />
                            Chưa lưu
                          </span>
                        )}
                        {statusMeta && (
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 text-xs font-medium',
                              statusMeta.className
                            )}
                          >
                            <span
                              className={cn(
                                'w-1.5 h-1.5 rounded-full',
                                statusMeta.dotClassName
                              )}
                              aria-hidden="true"
                            />
                            {statusMeta.label}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Holder Identity */}
                    <div className="flex items-center gap-4 min-w-0">
                      <div
                        aria-hidden="true"
                        className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-white/[0.07] border border-white/15 flex items-center justify-center text-xl sm:text-2xl font-black text-white tracking-tight shrink-0 select-none"
                      >
                        {getUserInitials(displayPassName)}
                      </div>

                      <div className="min-w-0">
                        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight truncate">
                          {displayPassName}
                        </h1>
                        <p className="text-sm text-cinema-muted truncate mt-0.5">{profile.email}</p>
                      </div>
                    </div>

                    {/* Printed Pass Details Strip */}
                    <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-3 pt-4 border-t border-white/10">
                      <div>
                        <dt className="text-xs font-medium text-cinema-muted">
                          Vai trò
                        </dt>
                        <dd className="mt-1 text-sm font-semibold text-white">
                          {roleMeta?.label}
                        </dd>
                      </div>

                      <div>
                        <dt className="text-xs font-medium text-cinema-muted">
                          Điện thoại
                        </dt>
                        <dd className="mt-1 text-sm font-semibold text-white truncate">
                          {displayPassPhone}
                        </dd>
                      </div>

                      <div>
                        <dt className="text-xs font-medium text-cinema-muted">
                          Tham gia từ
                        </dt>
                        <dd className="mt-1 text-sm font-semibold text-white">
                          {formatMemberSince(profile.created_at)}
                        </dd>
                      </div>

                      <div>
                        <dt className="text-xs font-medium text-cinema-muted">
                          Mã thẻ
                        </dt>
                        <dd className="mt-1 font-mono text-sm font-semibold text-white tracking-wide">
                          {formatMemberCode(profile.id)}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Perforated Right Stub: Quick Pass Actions */}
                  <div className="border-t md:border-t-0 md:border-l border-dashed border-white/15 bg-black/20 p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-300 hidden md:block mb-3">
                        Tiện ích nhanh
                      </p>

                      <Link
                        to="/tickets"
                        className="w-full inline-flex items-center justify-between px-3.5 py-2.5 rounded-btn bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 hover:border-white/25 text-xs font-semibold text-white transition-all"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Ticket className="w-3.5 h-3.5 text-brand" />
                          <span>Vé của tôi</span>
                        </span>
                        <span className="text-cinema-muted" aria-hidden="true">
                          ›
                        </span>
                      </Link>

                      {isStaff && (
                        <Link
                          to="/staff/check-in"
                          className="w-full inline-flex items-center justify-between px-3.5 py-2.5 rounded-btn bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 hover:border-white/25 text-xs font-semibold text-white transition-all"
                        >
                          <span className="inline-flex items-center gap-2">
                            <ScanLine className="w-3.5 h-3.5 text-sky-400" />
                            <span>Soát vé</span>
                          </span>
                          <span className="text-cinema-muted" aria-hidden="true">
                            ›
                          </span>
                        </Link>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isAnyActionPending}
                      onClick={handleLogout}
                      className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-btn text-xs font-semibold text-red-300/90 hover:text-red-200 bg-red-500/[0.08] hover:bg-red-500/20 border border-red-500/20 hover:border-red-500/40 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {activeAction === 'logout' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <LogOut className="w-3.5 h-3.5" />
                      )}
                      <span>{activeAction === 'logout' ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Tab Bar matching TicketsPage */}
            <div>
              <div
                role="tablist"
                aria-label="Cài đặt hồ sơ"
                className="flex items-center gap-1 border-b border-white/10 mb-6"
              >
                <button
                  type="button"
                  role="tab"
                  id="tab-profile-info"
                  aria-selected={activeTab === 'info'}
                  aria-controls="panel-profile-info"
                  disabled={isAnyActionPending}
                  onClick={() => setActiveTab('info')}
                  className={cn(
                    'px-4 py-3 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer disabled:cursor-not-allowed',
                    activeTab === 'info'
                      ? 'border-brand text-white'
                      : 'border-transparent text-cinema-muted hover:text-white'
                  )}
                >
                  Thông tin cá nhân
                  {isProfileDirty && (
                    <span
                      aria-label="Có thay đổi chưa lưu"
                      className="ml-2 inline-block w-1.5 h-1.5 rounded-full bg-amber-300 align-middle"
                    />
                  )}
                </button>

                <button
                  type="button"
                  role="tab"
                  id="tab-profile-password"
                  aria-selected={activeTab === 'password'}
                  aria-controls="panel-profile-password"
                  disabled={isAnyActionPending}
                  onClick={() => setActiveTab('password')}
                  className={cn(
                    'px-4 py-3 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer disabled:cursor-not-allowed',
                    activeTab === 'password'
                      ? 'border-brand text-white'
                      : 'border-transparent text-cinema-muted hover:text-white'
                  )}
                >
                  Đổi mật khẩu
                </button>
              </div>

              {/* Tab Panel 1: Personal Information */}
              {activeTab === 'info' && (
                <section
                  id="panel-profile-info"
                  role="tabpanel"
                  aria-labelledby="tab-profile-info"
                  className="rounded-2xl bg-[#0e1326]/85 backdrop-blur-md border border-white/12 p-6 sm:p-7 shadow-xl shadow-black/35"
                >
                  <div className="mb-6">
                    <h2 className="text-lg font-bold text-white tracking-tight">
                      Chỉnh sửa thông tin
                    </h2>
                    <p className="text-xs sm:text-sm text-cinema-muted mt-1">
                      Thay đổi sẽ được xem trước trực tiếp trên thẻ thành viên CineGo ở phía trên.
                    </p>
                  </div>

                  {profileSuccess && (
                    <div
                      role="status"
                      className="mb-5 px-4 py-3 rounded-btn bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2.5 animate-fade-in"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{profileSuccess}</span>
                    </div>
                  )}

                  {profileError && (
                    <div
                      role="alert"
                      className="mb-5 px-4 py-3 rounded-btn bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-start gap-2.5 animate-fade-in"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{profileError}</span>
                    </div>
                  )}

                  <form onSubmit={handleProfileSubmit} noValidate className="space-y-5">
                    <div>
                      <div className="flex items-baseline justify-between mb-1.5">
                        <label
                          htmlFor="profile-email"
                          className="text-sm font-medium text-slate-200"
                        >
                          Email đăng nhập
                        </label>
                        <span className="text-xs text-cinema-muted">Cố định</span>
                      </div>
                      <input
                        id="profile-email"
                        type="email"
                        value={profile.email}
                        readOnly
                        disabled
                        className="w-full rounded-btn bg-white/[0.03] border border-white/10 px-3.5 py-2.5 text-sm text-slate-400 cursor-not-allowed"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="profile-full-name"
                          className="block text-sm font-medium text-slate-200 mb-1.5"
                        >
                          Họ và tên <span className="text-brand">*</span>
                        </label>
                        <input
                          id="profile-full-name"
                          type="text"
                          autoComplete="name"
                          maxLength={120}
                          disabled={isAnyActionPending}
                          value={fullName}
                          aria-invalid={Boolean(profileFieldErrors.fullName)}
                          aria-describedby={
                            profileFieldErrors.fullName ? 'profile-full-name-error' : undefined
                          }
                          onChange={(e) => {
                            isUserEditingRef.current = true;
                            setFullName(e.target.value);
                            setProfileSuccess(null);
                            setProfileError(null);
                            if (profileFieldErrors.fullName) {
                              setProfileFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                            }
                          }}
                          placeholder="Nguyễn Văn A"
                          className={cn(
                            inputBaseClass,
                            profileFieldErrors.fullName ? inputErrorClass : inputNormalClass
                          )}
                        />
                        {profileFieldErrors.fullName && (
                          <p
                            id="profile-full-name-error"
                            className="mt-1.5 text-xs text-red-400"
                          >
                            {profileFieldErrors.fullName}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="profile-phone"
                          className="block text-sm font-medium text-slate-200 mb-1.5"
                        >
                          Số điện thoại
                        </label>
                        <input
                          id="profile-phone"
                          type="tel"
                          autoComplete="tel"
                          maxLength={32}
                          disabled={isAnyActionPending}
                          value={phone}
                          aria-invalid={Boolean(profileFieldErrors.phone)}
                          aria-describedby={
                            profileFieldErrors.phone
                              ? 'profile-phone-error'
                              : 'profile-phone-hint'
                          }
                          onChange={(e) => {
                            isUserEditingRef.current = true;
                            setPhone(e.target.value);
                            setProfileSuccess(null);
                            setProfileError(null);
                            if (profileFieldErrors.phone) {
                              setProfileFieldErrors((prev) => ({ ...prev, phone: undefined }));
                            }
                          }}
                          placeholder="0901234567"
                          className={cn(
                            inputBaseClass,
                            profileFieldErrors.phone ? inputErrorClass : inputNormalClass
                          )}
                        />
                        {profileFieldErrors.phone ? (
                          <p id="profile-phone-error" className="mt-1.5 text-xs text-red-400">
                            {profileFieldErrors.phone}
                          </p>
                        ) : (
                          <p id="profile-phone-hint" className="mt-1.5 text-xs text-cinema-muted">
                            Để trống nếu muốn xóa số điện thoại.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-white/10 flex items-center justify-end gap-2.5">
                      {isProfileDirty && (
                        <button
                          type="button"
                          disabled={isAnyActionPending}
                          onClick={handleResetProfileForm}
                          className="px-4 py-2.5 min-h-[42px] rounded-btn text-sm font-medium text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          Hủy thay đổi
                        </button>
                      )}

                      <button
                        type="submit"
                        disabled={!isProfileDirty || isAnyActionPending}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded-btn bg-brand hover:bg-brand-600 text-white text-sm font-semibold shadow-lg shadow-brand/25 transition-all disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
                      >
                        {activeAction === 'profile' && (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        )}
                        <span>{activeAction === 'profile' ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                      </button>
                    </div>
                  </form>
                </section>
              )}

              {/* Tab Panel 2: Change Password */}
              {activeTab === 'password' && (
                <section
                  id="panel-profile-password"
                  role="tabpanel"
                  aria-labelledby="tab-profile-password"
                  className="rounded-2xl bg-[#0e1326]/85 backdrop-blur-md border border-white/12 p-6 sm:p-7 shadow-xl shadow-black/35"
                >
                  <div className="mb-6">
                    <h2 className="text-lg font-bold text-white tracking-tight">
                      Cập nhật mật khẩu
                    </h2>
                    <p className="text-xs sm:text-sm text-cinema-muted mt-1">
                      Sau khi đổi mật khẩu, toàn bộ phiên đăng nhập sẽ tự động đăng xuất và bạn cần
                      đăng nhập lại bằng mật khẩu mới.
                    </p>
                  </div>

                  {passwordError && (
                    <div
                      role="alert"
                      className="mb-5 px-4 py-3 rounded-btn bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-start gap-2.5 animate-fade-in"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{passwordError}</span>
                    </div>
                  )}

                  <form onSubmit={handlePasswordSubmit} noValidate className="space-y-5">
                    <div>
                      <label
                        htmlFor="profile-current-password"
                        className="block text-sm font-medium text-slate-200 mb-1.5"
                      >
                        Mật khẩu hiện tại <span className="text-brand">*</span>
                      </label>
                      <div className="relative">
                        <input
                          id="profile-current-password"
                          type={showCurrentPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          disabled={isAnyActionPending}
                          value={currentPassword}
                          aria-invalid={Boolean(passwordFieldErrors.currentPassword)}
                          aria-describedby={
                            passwordFieldErrors.currentPassword
                              ? 'profile-current-password-error'
                              : undefined
                          }
                          onChange={(e) => {
                            setCurrentPassword(e.target.value);
                            setPasswordError(null);
                            if (passwordFieldErrors.currentPassword) {
                              setPasswordFieldErrors((prev) => ({
                                ...prev,
                                currentPassword: undefined,
                              }));
                            }
                          }}
                          placeholder="Nhập mật khẩu hiện tại"
                          className={cn(
                            inputBaseClass,
                            'pr-10',
                            passwordFieldErrors.currentPassword
                              ? inputErrorClass
                              : inputNormalClass
                          )}
                        />
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => setShowCurrentPassword((prev) => !prev)}
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-cinema-muted hover:text-white transition-colors cursor-pointer"
                          aria-label={
                            showCurrentPassword
                              ? 'Ẩn mật khẩu hiện tại'
                              : 'Hiện mật khẩu hiện tại'
                          }
                        >
                          {showCurrentPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      {passwordFieldErrors.currentPassword && (
                        <p
                          id="profile-current-password-error"
                          className="mt-1.5 text-xs text-red-400"
                        >
                          {passwordFieldErrors.currentPassword}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="profile-new-password"
                          className="block text-sm font-medium text-slate-200 mb-1.5"
                        >
                          Mật khẩu mới <span className="text-brand">*</span>
                        </label>
                        <div className="relative">
                          <input
                            id="profile-new-password"
                            type={showNewPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            disabled={isAnyActionPending}
                            value={newPassword}
                            aria-invalid={Boolean(passwordFieldErrors.newPassword)}
                            aria-describedby={
                              passwordFieldErrors.newPassword
                                ? 'profile-new-password-error'
                                : undefined
                            }
                            onChange={(e) => {
                              setNewPassword(e.target.value);
                              setPasswordError(null);
                              if (passwordFieldErrors.newPassword) {
                                setPasswordFieldErrors((prev) => ({
                                  ...prev,
                                  newPassword: undefined,
                                }));
                              }
                            }}
                            placeholder="Ít nhất 8 ký tự"
                            className={cn(
                              inputBaseClass,
                              'pr-10',
                              passwordFieldErrors.newPassword
                                ? inputErrorClass
                                : inputNormalClass
                            )}
                          />
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => setShowNewPassword((prev) => !prev)}
                            className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-cinema-muted hover:text-white transition-colors cursor-pointer"
                            aria-label={
                              showNewPassword ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'
                            }
                          >
                            {showNewPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                        {passwordFieldErrors.newPassword && (
                          <p
                            id="profile-new-password-error"
                            className="mt-1.5 text-xs text-red-400"
                          >
                            {passwordFieldErrors.newPassword}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="profile-confirm-password"
                          className="block text-sm font-medium text-slate-200 mb-1.5"
                        >
                          Xác nhận mật khẩu mới <span className="text-brand">*</span>
                        </label>
                        <div className="relative">
                          <input
                            id="profile-confirm-password"
                            type={showConfirmPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            disabled={isAnyActionPending}
                            value={confirmPassword}
                            aria-invalid={Boolean(passwordFieldErrors.confirmPassword)}
                            aria-describedby={
                              passwordFieldErrors.confirmPassword
                                ? 'profile-confirm-password-error'
                                : undefined
                            }
                            onChange={(e) => {
                              setConfirmPassword(e.target.value);
                              setPasswordError(null);
                              if (passwordFieldErrors.confirmPassword) {
                                setPasswordFieldErrors((prev) => ({
                                  ...prev,
                                  confirmPassword: undefined,
                                }));
                              }
                            }}
                            placeholder="Nhập lại mật khẩu mới"
                            className={cn(
                              inputBaseClass,
                              'pr-10',
                              passwordFieldErrors.confirmPassword
                                ? inputErrorClass
                                : inputNormalClass
                            )}
                          />
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => setShowConfirmPassword((prev) => !prev)}
                            className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-cinema-muted hover:text-white transition-colors cursor-pointer"
                            aria-label={
                              showConfirmPassword
                                ? 'Ẩn mật khẩu xác nhận'
                                : 'Hiện mật khẩu xác nhận'
                            }
                          >
                            {showConfirmPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                        {passwordFieldErrors.confirmPassword && (
                          <p
                            id="profile-confirm-password-error"
                            className="mt-1.5 text-xs text-red-400"
                          >
                            {passwordFieldErrors.confirmPassword}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-cinema-muted">
                        Mật khẩu tối thiểu 8 ký tự và khác mật khẩu hiện tại.
                      </p>

                      <button
                        type="submit"
                        disabled={isAnyActionPending}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded-btn bg-brand hover:bg-brand-600 text-white text-sm font-semibold shadow-lg shadow-brand/25 transition-all disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
                      >
                        {activeAction === 'password' && (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        )}
                        <span>
                          {activeAction === 'password' ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
                        </span>
                      </button>
                    </div>
                  </form>
                </section>
              )}
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default ProfilePage;
