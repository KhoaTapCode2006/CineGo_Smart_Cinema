import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Power, PowerOff } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import {
  AddButton,
  Chip,
  Field,
  FilterTabs,
  FormDialog,
  Notice,
  RowButton,
  SearchBox,
  TableShell,
  fieldClass,
  tdClass,
  thClass,
  useNotice,
} from '../../components/admin/AdminUi';
import {
  AdminVoucher,
  VoucherInput,
  createVoucher,
  describeAdminError,
  listAdminVouchers,
  updateVoucher,
} from '../../api/admin';
import { formatCurrencyVND } from '../../utils/formatters';
import { cn } from '../../utils/cn';

type VoucherState = 'live' | 'scheduled' | 'expired' | 'used_up' | 'off';
type Filter = 'all' | 'live' | 'not_live';

const STATE: Record<VoucherState, { label: string; tone: 'good' | 'info' | 'warn' | 'muted' }> = {
  live: { label: 'Đang áp dụng', tone: 'good' },
  scheduled: { label: 'Chưa bắt đầu', tone: 'info' },
  expired: { label: 'Hết hạn', tone: 'muted' },
  used_up: { label: 'Hết lượt', tone: 'warn' },
  off: { label: 'Đã tắt', tone: 'muted' },
};

/** Same rules as the checkout uses to accept a voucher (minus the order minimum). */
export function voucherState(v: AdminVoucher, now = Date.now()): VoucherState {
  if (v.status !== 'active') return 'off';
  if (v.ends_at && Date.parse(v.ends_at) < now) return 'expired';
  if (v.starts_at && Date.parse(v.starts_at) > now) return 'scheduled';
  if (v.usage_limit !== null && v.usage_count >= v.usage_limit) return 'used_up';
  return 'live';
}

export function describeDiscount(v: Pick<AdminVoucher, 'voucher_type' | 'value' | 'max_discount'>) {
  const value = Number(v.value);
  if (v.voucher_type === 'percent') {
    const cap = Number(v.max_discount);
    return `Giảm ${value.toLocaleString('vi-VN')}%${cap > 0 ? `, tối đa ${formatCurrencyVND(cap)}` : ''}`;
  }
  return `Giảm ${formatCurrencyVND(value)}`;
}

/** ISO instant -> "YYYY-MM-DDTHH:mm" in Vietnam time, for datetime-local inputs. */
function toVnLocal(iso: string | null) {
  if (!iso) return '';
  return new Date(iso)
    .toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false })
    .replace(' ', 'T')
    .slice(0, 16);
}
const fromVnLocal = (local: string) => (local ? `${local}:00+07:00` : null);

function formatVn(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AdminVouchersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { notice, ok, error, clear } = useNotice();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<AdminVoucher | 'new' | null>(null);

  const {
    data: vouchers = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['admin-vouchers'],
    queryFn: listAdminVouchers,
  });
  const rows = useMemo(() => vouchers.map((v) => ({ v, state: voucherState(v) })), [vouchers]);
  const liveCount = rows.filter((r) => r.state === 'live').length;
  const visible = rows.filter(
    ({ v, state }) =>
      (filter === 'all' || (filter === 'live') === (state === 'live')) &&
      v.code.toLowerCase().includes(query.trim().toLowerCase())
  );

  const toggle = useMutation({
    mutationFn: (v: AdminVoucher) =>
      updateVoucher(v.id, { status: v.status === 'active' ? 'inactive' : 'active' }),
    onSuccess: (_, v) => {
      queryClient.invalidateQueries({ queryKey: ['admin-vouchers'] });
      ok(v.status === 'active' ? `Đã tắt mã ${v.code}.` : `Đã bật lại mã ${v.code}.`);
    },
    onError: (err) => error(describeAdminError(err)),
  });

  const switchOff = (v: AdminVoucher) => {
    if (window.confirm(`Tắt mã ${v.code}? Khách sẽ không dùng được mã này nữa.`)) toggle.mutate(v);
  };

  return (
    <AdminLayout
      title="Voucher"
      description="Mã giảm giá khách nhập khi thanh toán."
      toolbar={
        <>
          <SearchBox value={query} onChange={setQuery} placeholder="Tìm mã" />
          <FilterTabs<Filter>
            label="Lọc theo hiệu lực"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'Tất cả', count: rows.length },
              { value: 'live', label: 'Đang áp dụng', count: liveCount },
              { value: 'not_live', label: 'Không áp dụng', count: rows.length - liveCount },
            ]}
          />
        </>
      }
      actions={
        <AddButton onClick={() => setEditing('new')}>
          <Plus className="w-4 h-4" /> Tạo voucher
        </AddButton>
      }
    >
      <Notice notice={notice} onClose={clear} />

      <TableShell minWidth="860px">
        <thead className="text-xs text-admin-muted text-left border-b border-admin-border">
          <tr>
            <th className={thClass}>Mã</th>
            <th className={thClass}>Ưu đãi</th>
            <th className={`${thClass} text-right`}>Đơn tối thiểu</th>
            <th className={thClass}>Thời hạn</th>
            <th className={thClass}>Đã dùng</th>
            <th className={thClass}>Trạng thái</th>
            <th className={thClass}>
              <span className="sr-only">Thao tác</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-admin-border text-admin-text">
          {isLoading ? (
            <tr>
              <td colSpan={7} className={`${tdClass} text-admin-muted`}>
                Đang tải...
              </td>
            </tr>
          ) : isError ? (
            <tr>
              <td colSpan={7} className={`${tdClass} text-admin-bad`}>
                Không tải được danh sách voucher.
              </td>
            </tr>
          ) : visible.length === 0 ? (
            <tr>
              <td colSpan={7} className={`${tdClass} text-admin-muted`}>
                Không có voucher nào khớp bộ lọc.
              </td>
            </tr>
          ) : (
            visible.map(({ v, state }) => {
              const pct =
                v.usage_limit === null
                  ? 0
                  : v.usage_limit === 0
                    ? 100
                    : Math.min(100, (v.usage_count / v.usage_limit) * 100);
              const from = formatVn(v.starts_at);
              const to = formatVn(v.ends_at);
              return (
                <tr key={v.id} className={state === 'live' ? undefined : 'opacity-70'}>
                  <td className={tdClass}>
                    <span className="font-mono font-bold tracking-wide">{v.code}</span>
                  </td>
                  <td className={tdClass}>{describeDiscount(v)}</td>
                  <td className={`${tdClass} text-right tabular-nums`}>
                    {Number(v.min_order) > 0 ? formatCurrencyVND(v.min_order) : '—'}
                  </td>
                  <td className={`${tdClass} text-xs text-admin-muted tabular-nums`}>
                    {from || to ? (
                      <>
                        <p>Từ: {from ?? 'ngay khi tạo'}</p>
                        <p>Đến: {to ?? 'không giới hạn'}</p>
                      </>
                    ) : (
                      'Không giới hạn'
                    )}
                  </td>
                  <td className={`${tdClass} tabular-nums`}>
                    <p className="text-xs">
                      {v.usage_count.toLocaleString('vi-VN')}
                      {v.usage_limit !== null
                        ? ` / ${v.usage_limit.toLocaleString('vi-VN')}`
                        : ' lượt'}
                    </p>
                    {v.usage_limit !== null && (
                      <div
                        className="mt-1 h-1.5 w-24 rounded-full bg-admin-raised overflow-hidden"
                        aria-hidden="true"
                      >
                        <div
                          className={cn(
                            'h-full rounded-full',
                            pct >= 100 ? 'bg-admin-warn' : 'bg-admin-chart'
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </td>
                  <td className={tdClass}>
                    <Chip tone={STATE[state].tone}>{STATE[state].label}</Chip>
                  </td>
                  <td className={`${tdClass} text-right whitespace-nowrap`}>
                    <RowButton label={`Sửa ${v.code}`} onClick={() => setEditing(v)}>
                      <Pencil className="w-4 h-4" />
                    </RowButton>
                    {v.status === 'active' ? (
                      <RowButton label={`Tắt ${v.code}`} onClick={() => switchOff(v)}>
                        <PowerOff className="w-4 h-4" />
                      </RowButton>
                    ) : (
                      <RowButton label={`Bật ${v.code}`} onClick={() => toggle.mutate(v)}>
                        <Power className="w-4 h-4" />
                      </RowButton>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </TableShell>

      {editing && (
        <VoucherForm
          voucher={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(text) => {
            setEditing(null);
            queryClient.invalidateQueries({ queryKey: ['admin-vouchers'] });
            ok(text);
          }}
        />
      )}
    </AdminLayout>
  );
};

const VoucherForm: React.FC<{
  voucher: AdminVoucher | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}> = ({ voucher, onClose, onSaved }) => {
  const isNew = voucher === null;
  const [form, setForm] = useState({
    code: voucher?.code ?? '',
    voucher_type: (voucher?.voucher_type as 'percent' | 'fixed') ?? 'percent',
    value: voucher ? String(Number(voucher.value)) : '',
    max_discount:
      voucher && Number(voucher.max_discount) > 0 ? String(Number(voucher.max_discount)) : '',
    min_order: voucher && Number(voucher.min_order) > 0 ? String(Number(voucher.min_order)) : '',
    starts_at: toVnLocal(voucher?.starts_at ?? null),
    ends_at: toVnLocal(voucher?.ends_at ?? null),
    usage_limit: voucher?.usage_limit != null ? String(voucher.usage_limit) : '',
    status: (voucher?.status as 'active' | 'inactive') ?? 'active',
  });
  const [err, setErr] = useState<string | null>(null);
  const set =
    (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  const percent = form.voucher_type === 'percent';
  const value = Number(form.value);
  const limit = form.usage_limit === '' ? null : Number(form.usage_limit);
  const problems: string[] = [];
  if (isNew && !/^[A-Za-z0-9_-]{3,40}$/.test(form.code)) problems.push('code');
  if (!(value > 0) || (percent && value > 100)) problems.push('value');
  if (limit !== null && !(Number.isInteger(limit) && limit >= 0)) problems.push('limit');
  if (form.starts_at && form.ends_at && form.ends_at <= form.starts_at) problems.push('dates');
  const canSubmit = problems.length === 0;

  const mutation = useMutation({
    mutationFn: () => {
      const common = {
        value,
        max_discount: percent && form.max_discount ? Number(form.max_discount) : 0,
        min_order: form.min_order ? Number(form.min_order) : 0,
        starts_at: fromVnLocal(form.starts_at),
        ends_at: fromVnLocal(form.ends_at),
        usage_limit: limit,
        status: form.status,
      };
      if (isNew) {
        const input: VoucherInput = {
          ...common,
          code: form.code.trim().toUpperCase(),
          voucher_type: form.voucher_type,
        };
        return createVoucher(input);
      }
      return updateVoucher(voucher.id, common);
    },
    onSuccess: () =>
      onSaved(
        isNew ? `Đã tạo mã ${form.code.trim().toUpperCase()}.` : `Đã lưu mã ${voucher?.code}.`
      ),
    onError: (e) => setErr(describeAdminError(e)),
  });

  return (
    <FormDialog
      title={isNew ? 'Tạo voucher' : `Sửa voucher ${voucher.code}`}
      onClose={onClose}
      onSubmit={() => {
        setErr(null);
        mutation.mutate();
      }}
      submitLabel={isNew ? 'Tạo voucher' : 'Lưu thay đổi'}
      canSubmit={canSubmit}
      pending={mutation.isPending}
      error={err}
    >
      {isNew ? (
        <div className="grid grid-cols-2 gap-3">
          <Field
            id="vc-code"
            label="Mã *"
            placeholder="TET2027"
            value={form.code}
            onChange={(e) =>
              setForm((f) => ({ ...f, code: e.target.value.toUpperCase().replace(/\s/g, '') }))
            }
            hint={
              form.code && problems.includes('code')
                ? '3–40 ký tự: chữ, số, gạch ngang hoặc gạch dưới.'
                : 'Không đổi được sau khi tạo.'
            }
          />
          <Field id="vc-type" label="Loại giảm">
            <select
              id="vc-type"
              value={form.voucher_type}
              onChange={set('voucher_type')}
              className={fieldClass}
            >
              <option value="percent">Theo phần trăm</option>
              <option value="fixed">Số tiền cố định</option>
            </select>
          </Field>
        </div>
      ) : (
        <p className="text-sm text-admin-muted">
          Loại giảm:{' '}
          <span className="text-admin-text font-semibold">
            {percent ? 'theo phần trăm' : 'số tiền cố định'}
          </span>{' '}
          (không đổi được sau khi tạo).
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field
          id="vc-value"
          label={percent ? 'Giảm (%) *' : 'Giảm (đ) *'}
          type="number"
          min={0}
          max={percent ? 100 : undefined}
          step={percent ? 1 : 1000}
          value={form.value}
          onChange={set('value')}
          hint={
            form.value && problems.includes('value')
              ? percent
                ? 'Từ 1 đến 100%.'
                : 'Phải lớn hơn 0.'
              : undefined
          }
        />
        {percent ? (
          <Field
            id="vc-cap"
            label="Giảm tối đa (đ)"
            type="number"
            min={0}
            step={1000}
            placeholder="Không giới hạn"
            value={form.max_discount}
            onChange={set('max_discount')}
          />
        ) : (
          <div />
        )}
        <Field
          id="vc-min"
          label="Đơn tối thiểu (đ)"
          type="number"
          min={0}
          step={1000}
          placeholder="Không yêu cầu"
          value={form.min_order}
          onChange={set('min_order')}
        />
        <Field
          id="vc-limit"
          label="Số lượt dùng tối đa"
          type="number"
          min={0}
          step={1}
          placeholder="Không giới hạn"
          value={form.usage_limit}
          onChange={set('usage_limit')}
          hint={voucher ? `Đã dùng ${voucher.usage_count} lượt.` : undefined}
        />
        <Field
          id="vc-start"
          label="Bắt đầu (giờ VN)"
          type="datetime-local"
          value={form.starts_at}
          onChange={set('starts_at')}
        />
        <Field
          id="vc-end"
          label="Kết thúc (giờ VN)"
          type="datetime-local"
          value={form.ends_at}
          onChange={set('ends_at')}
          hint={problems.includes('dates') ? 'Phải sau thời điểm bắt đầu.' : undefined}
        />
      </div>
      <Field id="vc-status" label="Trạng thái">
        <select id="vc-status" value={form.status} onChange={set('status')} className={fieldClass}>
          <option value="active">Bật</option>
          <option value="inactive">Tắt</option>
        </select>
      </Field>
      {value > 0 && !problems.includes('value') && (
        <p className="rounded-btn bg-admin-raised px-3 py-2 text-sm text-admin-muted">
          Khách sẽ thấy:{' '}
          <span className="font-semibold text-admin-text">
            {describeDiscount({
              voucher_type: form.voucher_type,
              value: String(value),
              max_discount: percent ? form.max_discount || '0' : '0',
            })}
            {form.min_order && Number(form.min_order) > 0
              ? ` cho đơn từ ${formatCurrencyVND(Number(form.min_order))}`
              : ''}
          </span>
        </p>
      )}
    </FormDialog>
  );
};

export default AdminVouchersPage;
