import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Film, Pencil, Plus, Star } from 'lucide-react';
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
  AdminMovie,
  MovieInput,
  MovieStatus,
  createMovie,
  describeAdminError,
  listAdminMovies,
  updateMovie,
} from '../../api/admin';
import { tmdbImage } from '../../utils/tmdbImage';
import { getCinemaDate } from '../../utils/showtimes';

const STATUS: Record<MovieStatus, { label: string; tone: 'good' | 'info' | 'muted' }> = {
  now_showing: { label: 'Đang chiếu', tone: 'good' },
  coming_soon: { label: 'Sắp chiếu', tone: 'info' },
  inactive: { label: 'Đã ẩn', tone: 'muted' },
};

type Filter = 'all' | MovieStatus;

function formatDate(iso?: string | null) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export const AdminMoviesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { notice, ok, error, clear } = useNotice();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<AdminMovie | 'new' | null>(null);

  const {
    data: movies = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['admin-movies', 'all'],
    queryFn: () => listAdminMovies(),
  });

  const counts = useMemo(() => {
    const c: Record<Filter, number> = {
      all: movies.length,
      now_showing: 0,
      coming_soon: 0,
      inactive: 0,
    };
    movies.forEach((m) => {
      if (m.status in c) c[m.status as MovieStatus] += 1;
    });
    return c;
  }, [movies]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return movies.filter(
      (m) =>
        (filter === 'all' || m.status === filter) &&
        (!q || m.title.toLowerCase().includes(q) || (m.genre ?? '').toLowerCase().includes(q))
    );
  }, [movies, filter, query]);

  const toggle = useMutation({
    mutationFn: ({ movie, status }: { movie: AdminMovie; status: MovieStatus }) =>
      updateMovie(movie.id, { status }),
    onSuccess: (_, { movie, status }) => {
      queryClient.invalidateQueries({ queryKey: ['admin-movies'] });
      ok(
        status === 'inactive'
          ? `Đã ẩn "${movie.title}".`
          : `Đã hiện lại "${movie.title}" (${STATUS[status].label}).`
      );
    },
    onError: (err) => error(describeAdminError(err)),
  });

  const hide = (m: AdminMovie) => {
    if (window.confirm(`Ẩn phim "${m.title}"? Khách hàng sẽ không thấy phim này nữa.`)) {
      toggle.mutate({ movie: m, status: 'inactive' });
    }
  };
  const restore = (m: AdminMovie) => {
    const released = !m.release_date || m.release_date <= getCinemaDate(new Date());
    toggle.mutate({ movie: m, status: released ? 'now_showing' : 'coming_soon' });
  };

  return (
    <AdminLayout
      title="Phim"
      description="Thông tin phim khách thấy khi đặt vé. Phim bị ẩn không hiện ở trang khách."
      toolbar={
        <>
          <SearchBox value={query} onChange={setQuery} placeholder="Tìm theo tên hoặc thể loại" />
          <FilterTabs<Filter>
            label="Lọc theo trạng thái"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'Tất cả', count: counts.all },
              { value: 'now_showing', label: 'Đang chiếu', count: counts.now_showing },
              { value: 'coming_soon', label: 'Sắp chiếu', count: counts.coming_soon },
              { value: 'inactive', label: 'Đã ẩn', count: counts.inactive },
            ]}
          />
        </>
      }
      actions={
        <AddButton onClick={() => setEditing('new')}>
          <Plus className="w-4 h-4" /> Thêm phim
        </AddButton>
      }
    >
      <Notice notice={notice} onClose={clear} />

      <TableShell minWidth="820px">
        <thead className="text-xs text-admin-muted text-left border-b border-admin-border">
          <tr>
            <th className={thClass}>Phim</th>
            <th className={thClass}>Thời lượng</th>
            <th className={thClass}>Khởi chiếu</th>
            <th className={thClass}>Phân loại</th>
            <th className={thClass}>Điểm</th>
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
                Không tải được danh sách phim.
              </td>
            </tr>
          ) : visible.length === 0 ? (
            <tr>
              <td colSpan={7} className={`${tdClass} text-admin-muted`}>
                Không có phim nào khớp bộ lọc.
              </td>
            </tr>
          ) : (
            visible.map((m) => {
              const status = STATUS[m.status as MovieStatus] ?? STATUS.inactive;
              return (
                <tr key={m.id} className={m.status === 'inactive' ? 'opacity-60' : undefined}>
                  <td className={tdClass}>
                    <div className="flex items-center gap-3 min-w-[14rem]">
                      <Thumb
                        url={tmdbImage(m.poster_url, 'w92')}
                        icon={Film}
                        className="w-9 h-[54px] rounded"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{m.title}</p>
                        <p className="text-xs text-admin-muted truncate">
                          {m.genre || 'Chưa có thể loại'}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className={`${tdClass} tabular-nums whitespace-nowrap`}>
                    {m.duration_minutes} phút
                  </td>
                  <td className={`${tdClass} tabular-nums whitespace-nowrap`}>
                    {formatDate(m.release_date)}
                  </td>
                  <td className={tdClass}>{m.age_rating || '—'}</td>
                  <td className={`${tdClass} tabular-nums whitespace-nowrap`}>
                    {m.vote_average ? (
                      <span className="inline-flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 text-admin-warn" />
                        {m.vote_average.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={tdClass}>
                    <Chip tone={status.tone}>{status.label}</Chip>
                  </td>
                  <td className={`${tdClass} text-right whitespace-nowrap`}>
                    <RowButton label={`Sửa ${m.title}`} onClick={() => setEditing(m)}>
                      <Pencil className="w-4 h-4" />
                    </RowButton>
                    {m.status === 'inactive' ? (
                      <RowButton label={`Hiện lại ${m.title}`} onClick={() => restore(m)}>
                        <Eye className="w-4 h-4" />
                      </RowButton>
                    ) : (
                      <RowButton label={`Ẩn ${m.title}`} onClick={() => hide(m)}>
                        <EyeOff className="w-4 h-4" />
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
        <MovieForm
          movie={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(text) => {
            setEditing(null);
            queryClient.invalidateQueries({ queryKey: ['admin-movies'] });
            ok(text);
          }}
        />
      )}
    </AdminLayout>
  );
};

const MovieForm: React.FC<{
  movie: AdminMovie | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}> = ({ movie, onClose, onSaved }) => {
  const isNew = movie === null;
  const [form, setForm] = useState({
    title: movie?.title ?? '',
    status: (movie?.status as MovieStatus) ?? 'coming_soon',
    duration_minutes: movie ? String(movie.duration_minutes) : '',
    release_date: movie?.release_date ?? '',
    genre: movie?.genre ?? '',
    language: movie?.language ?? '',
    age_rating: movie?.age_rating ?? '',
    director: movie?.director ?? '',
    vote_average: movie?.vote_average != null ? String(movie.vote_average) : '',
    casts: movie?.casts ?? '',
    description: movie?.description ?? '',
    poster_url: movie?.poster_url ?? '',
    backdrop_url: movie?.backdrop_url ?? '',
    trailer_url: movie?.trailer_url ?? '',
  });
  const [err, setErr] = useState<string | null>(null);
  const set =
    (key: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  const duration = Number(form.duration_minutes);
  const vote = form.vote_average === '' ? null : Number(form.vote_average);
  const durationOk = Number.isInteger(duration) && duration > 0 && duration <= 600;
  const voteOk = vote === null || (vote >= 0 && vote <= 10);
  const canSubmit = form.title.trim() !== '' && durationOk && voteOk;

  const mutation = useMutation({
    mutationFn: () => {
      const input: MovieInput = {
        title: form.title.trim(),
        status: form.status,
        duration_minutes: duration,
        release_date: form.release_date || null,
        genre: orNull(form.genre),
        language: orNull(form.language),
        age_rating: orNull(form.age_rating),
        director: orNull(form.director),
        vote_average: vote,
        casts: orNull(form.casts),
        description: orNull(form.description),
        poster_url: orNull(form.poster_url),
        backdrop_url: orNull(form.backdrop_url),
        trailer_url: orNull(form.trailer_url),
      };
      return isNew ? createMovie(input) : updateMovie(movie.id, input);
    },
    onSuccess: () =>
      onSaved(isNew ? `Đã thêm phim "${form.title.trim()}".` : `Đã lưu "${form.title.trim()}".`),
    onError: (e) => setErr(describeAdminError(e)),
  });

  return (
    <FormDialog
      title={isNew ? 'Thêm phim' : 'Sửa phim'}
      onClose={onClose}
      onSubmit={() => {
        setErr(null);
        mutation.mutate();
      }}
      submitLabel={isNew ? 'Thêm phim' : 'Lưu thay đổi'}
      canSubmit={canSubmit}
      pending={mutation.isPending}
      error={err}
      wide
    >
      <div className="grid sm:grid-cols-[1fr_7rem] gap-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field
            id="mv-title"
            label="Tên phim *"
            className="sm:col-span-2"
            value={form.title}
            onChange={set('title')}
          />
          <Field id="mv-status" label="Trạng thái">
            <select
              id="mv-status"
              value={form.status}
              onChange={set('status')}
              className={fieldClass}
            >
              <option value="now_showing">Đang chiếu</option>
              <option value="coming_soon">Sắp chiếu</option>
              <option value="inactive">Ẩn</option>
            </select>
          </Field>
          <Field
            id="mv-duration"
            label="Thời lượng (phút) *"
            type="number"
            min={1}
            max={600}
            value={form.duration_minutes}
            onChange={set('duration_minutes')}
            hint={form.duration_minutes && !durationOk ? 'Từ 1 đến 600 phút.' : undefined}
          />
          <Field
            id="mv-release"
            label="Ngày khởi chiếu"
            type="date"
            value={form.release_date}
            onChange={set('release_date')}
          />
          <Field
            id="mv-genre"
            label="Thể loại"
            placeholder="Hành động, Khoa học viễn tưởng"
            value={form.genre}
            onChange={set('genre')}
          />
          <Field
            id="mv-language"
            label="Ngôn ngữ"
            placeholder="Tiếng Anh"
            value={form.language}
            onChange={set('language')}
          />
          <Field
            id="mv-age"
            label="Phân loại độ tuổi"
            placeholder="T13, T16, P..."
            value={form.age_rating}
            onChange={set('age_rating')}
          />
          <Field
            id="mv-director"
            label="Đạo diễn"
            value={form.director}
            onChange={set('director')}
          />
          <Field
            id="mv-vote"
            label="Điểm đánh giá (0–10)"
            type="number"
            min={0}
            max={10}
            step={0.1}
            value={form.vote_average}
            onChange={set('vote_average')}
            hint={!voteOk ? 'Điểm từ 0 đến 10.' : undefined}
          />
        </div>
        <div className="hidden sm:block">
          <p className="text-xs font-semibold text-admin-muted mb-1">Poster</p>
          <Thumb
            url={tmdbImage(orNull(form.poster_url), 'w185')}
            icon={Film}
            alt="Xem trước poster"
            className="w-28 aspect-[2/3] rounded-lg"
          />
        </div>
      </div>
      <Field id="mv-casts" label="Diễn viên">
        <textarea
          id="mv-casts"
          rows={2}
          value={form.casts}
          onChange={set('casts')}
          className={`${fieldClass} h-auto py-2`}
        />
      </Field>
      <Field id="mv-desc" label="Mô tả">
        <textarea
          id="mv-desc"
          rows={4}
          value={form.description}
          onChange={set('description')}
          className={`${fieldClass} h-auto py-2`}
        />
      </Field>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field
          id="mv-poster"
          label="Link poster"
          type="url"
          value={form.poster_url}
          onChange={set('poster_url')}
        />
        <Field
          id="mv-backdrop"
          label="Link ảnh nền"
          type="url"
          value={form.backdrop_url}
          onChange={set('backdrop_url')}
        />
        <Field
          id="mv-trailer"
          label="Link trailer"
          type="url"
          value={form.trailer_url}
          onChange={set('trailer_url')}
        />
      </div>
    </FormDialog>
  );
};

export default AdminMoviesPage;
