import React, { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Lock, LockOpen, ShieldCheck, UserCog } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import {
  Chip,
  FilterTabs,
  FormDialog,
  Notice,
  RowButton,
  SearchBox,
  TableShell,
  tdClass,
  thClass,
  useNotice,
} from '../../components/admin/AdminUi';
import {
  AdminUserRow,
  USERS_PAGE_SIZE,
  UserRole,
  describeAdminError,
  getAdminUserStats,
  listAdminUsers,
  updateAdminUser,
} from '../../api/admin';
import { useAuthStore } from '../../store/authStore';
import { formatCurrencyVND } from '../../utils/formatters';
import { cn } from '../../utils/cn';

type RoleFilter = 'all' | UserRole;
type StatusFilter = '' | 'active' | 'blocked';

const ROLES: Record<UserRole, { label: string; tone: 'muted' | 'info' | 'warn'; help: string }> = {
  customer: { label: 'Khách hàng', tone: 'muted', help: 'Đặt vé, mua bắp nước, xem vé của mình.' },
  staff: { label: 'Nhân viên', tone: 'info', help: 'Thêm quyền soát vé tại rạp.' },
  admin: {
    label: 'Quản trị',
    tone: 'warn',
    help: 'Toàn quyền: suất chiếu, phim, giá, voucher, người dùng.',
  },
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (
    (parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')
  ).toUpperCase();
}

function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

/** Debounced copy of a value, so typing in the search box doesn't fire a request per key. */
function useDebounced<T>(value: T, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

const StatusCell: React.FC<{ u: AdminUserRow }> = ({ u }) => {
  if (u.status === 'locked') return <Chip tone="bad">Đã khoá</Chip>;
  if (u.status !== 'active') return <Chip tone="muted">Ngừng hoạt động</Chip>;
  if (u.locked_until && Date.parse(u.locked_until) > Date.now()) {
    return (
      <span
        title={`Đăng nhập sai nhiều lần, mở lại lúc ${new Date(u.locked_until).toLocaleTimeString('vi-VN')}`}
      >
        <Chip tone="warn">Tạm khoá đăng nhập</Chip>
      </span>
    );
  }
  return <Chip tone="good">Hoạt động</Chip>;
};

export const AdminUsersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const { notice, ok, error, clear } = useNotice();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<RoleFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('');
  const [page, setPage] = useState(1);
  const [changingRole, setChangingRole] = useState<AdminUserRow | null>(null);
  const q = useDebounced(search.trim());

  useEffect(() => setPage(1), [q, role, status]);

  const { data: stats } = useQuery({ queryKey: ['admin-user-stats'], queryFn: getAdminUserStats });
  const {
    data: users = [],
    isLoading,
    isError,
    isPlaceholderData,
  } = useQuery({
    queryKey: ['admin-users', q, role, status, page],
    queryFn: () =>
      listAdminUsers({
        q,
        role: role === 'all' ? undefined : role,
        status: status || undefined,
        page,
      }),
    placeholderData: keepPreviousData,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    queryClient.invalidateQueries({ queryKey: ['admin-user-stats'] });
  };

  const setLock = useMutation({
    mutationFn: ({ user, lock }: { user: AdminUserRow; lock: boolean }) =>
      updateAdminUser(user.id, { status: lock ? 'locked' : 'active' }),
    onSuccess: (_, { user, lock }) => {
      refresh();
      ok(lock ? `Đã khoá tài khoản ${user.email}.` : `Đã mở khoá tài khoản ${user.email}.`);
    },
    onError: (err) => error(describeAdminError(err)),
  });

  const lock = (u: AdminUserRow) => {
    if (
      window.confirm(
        `Khoá tài khoản ${u.email}? Người này sẽ bị đăng xuất và không đăng nhập được nữa.`
      )
    ) {
      setLock.mutate({ user: u, lock: true });
    }
  };

  return (
    <AdminLayout
      title="Người dùng"
      description="Tài khoản khách hàng và nhân viên: tìm kiếm, phân quyền, khoá tài khoản."
      toolbar={
        <>
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Tìm tên, email, số điện thoại"
          />
          <FilterTabs<RoleFilter>
            label="Lọc theo vai trò"
            value={role}
            onChange={setRole}
            options={[
              { value: 'all', label: 'Tất cả', count: stats?.total },
              { value: 'customer', label: 'Khách hàng', count: stats?.customer },
              { value: 'staff', label: 'Nhân viên', count: stats?.staff },
              { value: 'admin', label: 'Quản trị', count: stats?.admin },
            ]}
          />
          <select
            aria-label="Lọc theo trạng thái"
            value={status}
            onChange={(e) => setStatus(e.target.value as StatusFilter)}
            className="h-9 px-2.5 rounded-btn bg-admin-surface border border-admin-border text-sm text-admin-text"
          >
            <option value="">Mọi trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="blocked">Bị khoá{stats ? ` (${stats.blocked})` : ''}</option>
          </select>
        </>
      }
    >
      <Notice notice={notice} onClose={clear} />

      <div className={cn('transition-opacity', isPlaceholderData && 'opacity-60')}>
        <TableShell minWidth="900px">
          <thead className="text-xs text-admin-muted text-left border-b border-admin-border">
            <tr>
              <th className={thClass}>Người dùng</th>
              <th className={thClass}>Điện thoại</th>
              <th className={thClass}>Vai trò</th>
              <th
                className={`${thClass} text-right whitespace-nowrap`}
                title="Số đơn đã thanh toán"
              >
                Số đơn
              </th>
              <th className={`${thClass} text-right whitespace-nowrap`}>Tổng chi tiêu</th>
              <th className={thClass}>Ngày tạo</th>
              <th className={thClass}>Trạng thái</th>
              <th className={thClass}>
                <span className="sr-only">Thao tác</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-admin-border text-admin-text">
            {isLoading ? (
              <tr>
                <td colSpan={8} className={`${tdClass} text-admin-muted`}>
                  Đang tải...
                </td>
              </tr>
            ) : isError ? (
              <tr>
                <td colSpan={8} className={`${tdClass} text-admin-bad`}>
                  Không tải được danh sách người dùng.
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={8} className={`${tdClass} text-admin-muted`}>
                  Không có người dùng nào khớp bộ lọc.
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const isMe = u.id === me?.id;
                const roleInfo = ROLES[u.role as UserRole] ?? ROLES.customer;
                const blocked = u.status !== 'active';
                return (
                  <tr key={u.id} className={blocked ? 'opacity-70' : undefined}>
                    <td className={tdClass}>
                      <div className="flex items-center gap-3 min-w-[14rem]">
                        <span className="w-8 h-8 rounded-full bg-admin-raised text-admin-muted grid place-items-center text-xs font-bold shrink-0">
                          {initials(u.full_name)}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold truncate">
                            {u.full_name}
                            {isMe && (
                              <span className="ml-1.5 text-xs font-normal text-admin-muted">
                                (bạn)
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-admin-muted truncate">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className={`${tdClass} tabular-nums text-admin-muted`}>{u.phone || '—'}</td>
                    <td className={tdClass}>
                      <Chip tone={roleInfo.tone}>
                        {u.role === 'admin' && <ShieldCheck className="w-3 h-3" />}
                        {roleInfo.label}
                      </Chip>
                    </td>
                    <td className={`${tdClass} text-right tabular-nums`}>{u.paid_orders}</td>
                    <td className={`${tdClass} text-right tabular-nums`}>
                      {Number(u.total_spent) > 0 ? formatCurrencyVND(u.total_spent) : '—'}
                    </td>
                    <td className={`${tdClass} tabular-nums text-admin-muted`}>
                      {formatDay(u.created_at)}
                    </td>
                    <td className={tdClass}>
                      <StatusCell u={u} />
                    </td>
                    <td className={`${tdClass} text-right whitespace-nowrap`}>
                      {isMe ? (
                        <span
                          className="text-xs text-admin-subtle"
                          title="Không thể đổi quyền hoặc khoá chính mình"
                        >
                          —
                        </span>
                      ) : (
                        <>
                          <RowButton
                            label={`Đổi vai trò ${u.email}`}
                            onClick={() => setChangingRole(u)}
                          >
                            <UserCog className="w-4 h-4" />
                          </RowButton>
                          {blocked ? (
                            <RowButton
                              label={`Mở khoá ${u.email}`}
                              onClick={() => setLock.mutate({ user: u, lock: false })}
                            >
                              <LockOpen className="w-4 h-4" />
                            </RowButton>
                          ) : (
                            <RowButton label={`Khoá ${u.email}`} onClick={() => lock(u)}>
                              <Lock className="w-4 h-4" />
                            </RowButton>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </TableShell>
      </div>

      {(page > 1 || users.length === USERS_PAGE_SIZE) && (
        <nav aria-label="Phân trang" className="mt-3 flex items-center justify-end gap-2 text-sm">
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
            className="h-8 px-2.5 inline-flex items-center gap-1 rounded-btn border border-admin-border text-admin-text disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> Trước
          </button>
          <span className="text-admin-muted tabular-nums">Trang {page}</span>
          <button
            type="button"
            disabled={users.length < USERS_PAGE_SIZE}
            onClick={() => setPage((p) => p + 1)}
            className="h-8 px-2.5 inline-flex items-center gap-1 rounded-btn border border-admin-border text-admin-text disabled:opacity-40 cursor-pointer"
          >
            Sau <ChevronRight className="w-4 h-4" />
          </button>
        </nav>
      )}

      {changingRole && (
        <RoleDialog
          user={changingRole}
          onClose={() => setChangingRole(null)}
          onSaved={(text) => {
            setChangingRole(null);
            refresh();
            ok(text);
          }}
        />
      )}
    </AdminLayout>
  );
};

const RoleDialog: React.FC<{
  user: AdminUserRow;
  onClose: () => void;
  onSaved: (text: string) => void;
}> = ({ user, onClose, onSaved }) => {
  const [role, setRole] = useState<UserRole>((user.role as UserRole) ?? 'customer');
  const [err, setErr] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: () => updateAdminUser(user.id, { role }),
    onSuccess: () => onSaved(`${user.full_name} giờ là ${ROLES[role].label.toLowerCase()}.`),
    onError: (e) => setErr(describeAdminError(e)),
  });

  return (
    <FormDialog
      title="Đổi vai trò"
      onClose={onClose}
      onSubmit={() => {
        setErr(null);
        mutation.mutate();
      }}
      submitLabel="Lưu vai trò"
      canSubmit={role !== user.role}
      pending={mutation.isPending}
      error={err}
    >
      <p className="text-sm text-admin-muted">
        {user.full_name} · {user.email}
      </p>
      <fieldset className="space-y-2">
        <legend className="sr-only">Vai trò</legend>
        {(Object.keys(ROLES) as UserRole[]).map((r) => (
          <label
            key={r}
            className={cn(
              'flex gap-3 p-3 rounded-btn border cursor-pointer',
              role === r
                ? 'border-admin-chart bg-admin-chart/10'
                : 'border-admin-border hover:bg-admin-raised'
            )}
          >
            <input
              type="radio"
              name="role"
              value={r}
              checked={role === r}
              onChange={() => setRole(r)}
              className="mt-0.5 accent-[rgb(var(--a-chart))]"
            />
            <span>
              <span className="block text-sm font-semibold">{ROLES[r].label}</span>
              <span className="block text-xs text-admin-muted">{ROLES[r].help}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {role === 'admin' && user.role !== 'admin' && (
        <p className="text-xs text-admin-warn">Chỉ cấp quyền quản trị cho người bạn tin tưởng.</p>
      )}
    </FormDialog>
  );
};

export default AdminUsersPage;
