import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Eye, EyeOff, Pencil, Plus, Popcorn } from 'lucide-react';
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
  Thumb,
  fieldClass,
  orNull,
  tdClass,
  thClass,
  useNotice,
} from '../../components/admin/AdminUi';
import {
  AdminFood,
  FoodInput,
  createFood,
  describeAdminError,
  listAdminFood,
  updateFood,
} from '../../api/admin';
import { formatCurrencyVND } from '../../utils/formatters';

/** At or below this stock an item is flagged as running low. */
const LOW_STOCK = 20;

type Filter = 'all' | 'active' | 'low' | 'inactive';

const isLow = (f: AdminFood) => f.status === 'active' && f.stock <= LOW_STOCK;

export const AdminFoodPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { notice, ok, error, clear } = useNotice();
  const [filter, setFilter] = useState<Filter>('all');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<AdminFood | 'new' | null>(null);

  const {
    data: items = [],
    isLoading,
    isError,
  } = useQuery({ queryKey: ['admin-food'], queryFn: listAdminFood });

  const categories = useMemo(() => [...new Set(items.map((f) => f.category))].sort(), [items]);
  const counts = {
    all: items.length,
    active: items.filter((f) => f.status === 'active').length,
    low: items.filter(isLow).length,
    inactive: items.filter((f) => f.status !== 'active').length,
  };
  const visible = items.filter((f) => {
    const q = query.trim().toLowerCase();
    if (category && f.category !== category) return false;
    if (q && !f.name.toLowerCase().includes(q)) return false;
    if (filter === 'active') return f.status === 'active';
    if (filter === 'low') return isLow(f);
    if (filter === 'inactive') return f.status !== 'active';
    return true;
  });

  const toggle = useMutation({
    mutationFn: (f: AdminFood) =>
      updateFood(f.id, { status: f.status === 'active' ? 'inactive' : 'active' }),
    onSuccess: (_, f) => {
      queryClient.invalidateQueries({ queryKey: ['admin-food'] });
      ok(f.status === 'active' ? `Đã ngừng bán "${f.name}".` : `Đã mở bán lại "${f.name}".`);
    },
    onError: (err) => error(describeAdminError(err)),
  });

  return (
    <AdminLayout
      title="Bắp nước"
      description="Món ăn và đồ uống khách chọn kèm khi đặt vé."
      toolbar={
        <>
          <SearchBox value={query} onChange={setQuery} placeholder="Tìm món" />
          <select
            aria-label="Lọc theo nhóm"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-9 px-2.5 rounded-btn bg-admin-surface border border-admin-border text-sm text-admin-text"
          >
            <option value="">Tất cả nhóm</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <FilterTabs<Filter>
            label="Lọc theo trạng thái"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'Tất cả', count: counts.all },
              { value: 'active', label: 'Đang bán', count: counts.active },
              { value: 'low', label: 'Sắp hết', count: counts.low },
              { value: 'inactive', label: 'Ngừng bán', count: counts.inactive },
            ]}
          />
        </>
      }
      actions={
        <AddButton onClick={() => setEditing('new')}>
          <Plus className="w-4 h-4" /> Thêm món
        </AddButton>
      }
    >
      <Notice notice={notice} onClose={clear} />

      <TableShell minWidth="720px">
        <thead className="text-xs text-admin-muted text-left border-b border-admin-border">
          <tr>
            <th className={thClass}>Món</th>
            <th className={thClass}>Nhóm</th>
            <th className={`${thClass} text-right`}>Giá</th>
            <th className={`${thClass} text-right`}>Tồn kho</th>
            <th className={thClass}>Trạng thái</th>
            <th className={thClass}>
              <span className="sr-only">Thao tác</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-admin-border text-admin-text">
          {isLoading ? (
            <tr>
              <td colSpan={6} className={`${tdClass} text-admin-muted`}>
                Đang tải...
              </td>
            </tr>
          ) : isError ? (
            <tr>
              <td colSpan={6} className={`${tdClass} text-admin-bad`}>
                Không tải được danh sách món.
              </td>
            </tr>
          ) : visible.length === 0 ? (
            <tr>
              <td colSpan={6} className={`${tdClass} text-admin-muted`}>
                Không có món nào khớp bộ lọc.
              </td>
            </tr>
          ) : (
            visible.map((f) => (
              <tr key={f.id} className={f.status !== 'active' ? 'opacity-60' : undefined}>
                <td className={tdClass}>
                  <div className="flex items-center gap-3">
                    <Thumb url={f.image_url} icon={Popcorn} className="w-10 h-10 rounded-lg" />
                    <span className="font-semibold">{f.name}</span>
                  </div>
                </td>
                <td className={`${tdClass} text-admin-muted`}>{f.category}</td>
                <td className={`${tdClass} text-right tabular-nums`}>
                  {formatCurrencyVND(f.price)}
                </td>
                <td className={`${tdClass} text-right tabular-nums`}>
                  {f.stock === 0 ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-admin-bad">
                      <AlertTriangle className="w-3.5 h-3.5" /> Hết hàng
                    </span>
                  ) : isLow(f) ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-admin-warn">
                      <AlertTriangle className="w-3.5 h-3.5" /> {f.stock.toLocaleString('vi-VN')}
                    </span>
                  ) : (
                    f.stock.toLocaleString('vi-VN')
                  )}
                </td>
                <td className={tdClass}>
                  {f.status === 'active' ? (
                    <Chip tone="good">Đang bán</Chip>
                  ) : (
                    <Chip tone="muted">Ngừng bán</Chip>
                  )}
                </td>
                <td className={`${tdClass} text-right whitespace-nowrap`}>
                  <RowButton label={`Sửa ${f.name}`} onClick={() => setEditing(f)}>
                    <Pencil className="w-4 h-4" />
                  </RowButton>
                  <RowButton
                    label={f.status === 'active' ? `Ngừng bán ${f.name}` : `Mở bán ${f.name}`}
                    onClick={() => toggle.mutate(f)}
                  >
                    {f.status === 'active' ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </RowButton>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </TableShell>
      <p className="mt-2 text-xs text-admin-subtle">
        Món còn từ {LOW_STOCK} phần trở xuống được đánh dấu sắp hết.
      </p>

      {editing && (
        <FoodForm
          item={editing === 'new' ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={(text) => {
            setEditing(null);
            queryClient.invalidateQueries({ queryKey: ['admin-food'] });
            ok(text);
          }}
        />
      )}
    </AdminLayout>
  );
};

const FoodForm: React.FC<{
  item: AdminFood | null;
  categories: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
}> = ({ item, categories, onClose, onSaved }) => {
  const isNew = item === null;
  const [form, setForm] = useState({
    name: item?.name ?? '',
    category: item?.category ?? '',
    price: item ? String(Number(item.price)) : '',
    stock: item ? String(item.stock) : '',
    image_url: item?.image_url ?? '',
    status: (item?.status as 'active' | 'inactive') ?? 'active',
  });
  const [err, setErr] = useState<string | null>(null);
  const set =
    (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  const price = Number(form.price);
  const stock = Number(form.stock);
  const canSubmit =
    form.name.trim() !== '' &&
    form.category.trim() !== '' &&
    form.price !== '' &&
    price >= 0 &&
    form.stock !== '' &&
    Number.isInteger(stock) &&
    stock >= 0;

  const mutation = useMutation({
    mutationFn: () => {
      const input: FoodInput = {
        name: form.name.trim(),
        category: form.category.trim(),
        price,
        stock,
        image_url: orNull(form.image_url),
        status: form.status,
      };
      return isNew ? createFood(input) : updateFood(item.id, input);
    },
    onSuccess: () =>
      onSaved(isNew ? `Đã thêm "${form.name.trim()}".` : `Đã lưu "${form.name.trim()}".`),
    onError: (e) => setErr(describeAdminError(e)),
  });

  return (
    <FormDialog
      title={isNew ? 'Thêm món' : 'Sửa món'}
      onClose={onClose}
      onSubmit={() => {
        setErr(null);
        mutation.mutate();
      }}
      submitLabel={isNew ? 'Thêm món' : 'Lưu thay đổi'}
      canSubmit={canSubmit}
      pending={mutation.isPending}
      error={err}
    >
      <div className="flex gap-4">
        <Thumb url={orNull(form.image_url)} icon={Popcorn} className="w-24 h-24 rounded-lg" />
        <div className="flex-1 space-y-3">
          <Field id="fd-name" label="Tên món *" value={form.name} onChange={set('name')} />
          <Field
            id="fd-category"
            label="Nhóm *"
            list="fd-categories"
            placeholder="Bắp, Nước, Combo..."
            value={form.category}
            onChange={set('category')}
          />
          <datalist id="fd-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field
          id="fd-price"
          label="Giá (đ) *"
          type="number"
          min={0}
          step={1000}
          value={form.price}
          onChange={set('price')}
          hint={form.price !== '' && price >= 0 ? formatCurrencyVND(price) : undefined}
        />
        <Field
          id="fd-stock"
          label="Tồn kho *"
          type="number"
          min={0}
          step={1}
          value={form.stock}
          onChange={set('stock')}
        />
      </div>
      <Field
        id="fd-image"
        label="Link ảnh"
        type="url"
        value={form.image_url}
        onChange={set('image_url')}
      />
      <Field id="fd-status" label="Trạng thái">
        <select id="fd-status" value={form.status} onChange={set('status')} className={fieldClass}>
          <option value="active">Đang bán</option>
          <option value="inactive">Ngừng bán</option>
        </select>
      </Field>
    </FormDialog>
  );
};

export default AdminFoodPage;
