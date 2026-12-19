import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Pencil, Plus, X, XCircle } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import {
  AdminShowtime,
  cancelShowtime,
  createShowtime,
  describeAdminError,
  listAdminCinemas,
  listAdminHalls,
  listAdminMovies,
  listAdminShowtimes,
  updateShowtime,
  vnLocalToIso,
} from '../../api/admin';
import { formatCurrencyVND, formatHallName } from '../../utils/formatters';
import { formatDayHeading, getCinemaDate } from '../../utils/showtimes';
import { cn } from '../../utils/cn';

/** Gap after the film for ads and cleaning, used to suggest the end time. */
const CLEANING_MINUTES = 15;

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function vnTime(iso: string) {
  return new Date(iso).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}

/** Start + minutes, rounded up to the next 5 minutes. */
function endAfter(startIso: string, minutes: number) {
  const step = 5 * 60_000;
  const end = new Date(startIso).getTime() + minutes * 60_000;
  return new Date(Math.ceil(end / step) * step).toISOString();
}

const STATUS_LABEL: Record<string, { text: string; className: string }> = {
  scheduled: {
    text: 'Đang bán',
    className: 'text-admin-good border-admin-good/40',
  },
  cancelled: { text: 'Đã hủy', className: 'bg-admin-raised text-admin-subtle border-admin-border' },
  completed: {
    text: 'Đã chiếu',
    className: 'bg-admin-raised text-admin-muted border-admin-border',
  },
};

export const AdminShowtimesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const today = getCinemaDate(new Date());
  const [day, setDay] = useState(today);
  const [cinemaId, setCinemaId] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);
  const [editing, setEditing] = useState<AdminShowtime | 'new' | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const { data: cinemas = [] } = useQuery({
    queryKey: ['admin-cinemas'],
    queryFn: listAdminCinemas,
  });
  const { data: showtimes = [], isLoading } = useQuery({
    queryKey: ['admin-showtimes', day, day, cinemaId, 'all'],
    queryFn: () =>
      listAdminShowtimes({ date_from: day, date_to: day, cinema_id: cinemaId || undefined }),
  });

  const visible = showCancelled ? showtimes : showtimes.filter((s) => s.status !== 'cancelled');
  const cancelledCount =
    showtimes.length - showtimes.filter((s) => s.status !== 'cancelled').length;

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-showtimes'] });

  const cancelMutation = useMutation({
    mutationFn: (s: AdminShowtime) => cancelShowtime(s.id),
    onSuccess: (_, s) => {
      setNotice({ kind: 'ok', text: `Đã hủy suất ${vnTime(s.start_at)} — ${s.movie_title}.` });
      refresh();
    },
    onError: (err) => setNotice({ kind: 'error', text: describeAdminError(err) }),
  });

  const handleCancel = (s: AdminShowtime) => {
    if (
      window.confirm(`Hủy suất ${vnTime(s.start_at)} — ${s.movie_title}? Ghế đang giữ sẽ được nhả.`)
    ) {
      cancelMutation.mutate(s);
    }
  };

  return (
    <AdminLayout
      title="Suất chiếu"
      description="Xem suất chiếu theo ngày, thêm suất mới, đổi giá hoặc giờ chiếu."
      actions={
        <button
          type="button"
          onClick={() => setEditing('new')}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-btn bg-brand text-white text-sm font-bold hover:bg-brand/90 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Thêm suất chiếu
        </button>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-btn border border-admin-border">
          <button
            type="button"
            aria-label="Ngày trước"
            onClick={() => setDay((d) => addDays(d, -1))}
            className="p-2 text-admin-muted hover:text-admin-text cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            aria-label="Ngày chiếu"
            value={day}
            onChange={(e) => e.target.value && setDay(e.target.value)}
            className="h-9 bg-transparent text-sm text-admin-text px-1"
          />
          <button
            type="button"
            aria-label="Ngày sau"
            onClick={() => setDay((d) => addDays(d, 1))}
            className="p-2 text-admin-muted hover:text-admin-text cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        {day !== today && (
          <button
            type="button"
            onClick={() => setDay(today)}
            className="h-9 px-3 rounded-btn border border-admin-border text-xs font-semibold text-admin-text hover:bg-admin-raised cursor-pointer"
          >
            Hôm nay
          </button>
        )}
        <select
          aria-label="Lọc theo rạp"
          value={cinemaId}
          onChange={(e) => setCinemaId(e.target.value)}
          className="h-9 px-2.5 rounded-btn bg-admin-surface border border-admin-border text-sm text-admin-text"
        >
          <option value="">Tất cả rạp</option>
          {cinemas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {cancelledCount > 0 && (
          <label className="flex items-center gap-1.5 text-xs text-admin-muted cursor-pointer">
            <input
              type="checkbox"
              checked={showCancelled}
              onChange={(e) => setShowCancelled(e.target.checked)}
            />
            Hiện {cancelledCount} suất đã hủy
          </label>
        )}
        <span className="ml-auto text-sm font-semibold text-admin-text">
          {formatDayHeading(day)}
        </span>
      </div>

      {notice && (
        <div
          role="status"
          className={cn(
            'mb-4 flex items-center gap-2 rounded-btn border px-3 py-2 text-sm',
            notice.kind === 'ok'
              ? 'border-admin-good/40 bg-admin-good/10 text-admin-good'
              : 'border-admin-bad/40 bg-admin-bad/10 text-admin-bad'
          )}
        >
          <span className="flex-1">{notice.text}</span>
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => setNotice(null)}
            className="cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="rounded-2xl bg-admin-surface border border-admin-border overflow-x-auto">
        <table className="w-full text-sm min-w-[760px]">
          <thead className="text-xs text-admin-muted text-left border-b border-admin-border">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Giờ</th>
              <th className="px-4 py-2.5 font-semibold">Phim</th>
              <th className="px-4 py-2.5 font-semibold">Rạp — phòng</th>
              <th className="px-4 py-2.5 font-semibold text-right">Giá vé</th>
              <th className="px-4 py-2.5 font-semibold">Đã bán</th>
              <th className="px-4 py-2.5 font-semibold">Trạng thái</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-admin-border">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-admin-muted">
                  Đang tải...
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-admin-muted">
                  Không có suất chiếu nào trong ngày này.
                </td>
              </tr>
            ) : (
              visible.map((s) => {
                const pct = s.capacity ? Math.round((s.tickets_sold / s.capacity) * 100) : 0;
                const ended = new Date(s.end_at) <= new Date();
                const status =
                  s.status === 'scheduled' && ended
                    ? STATUS_LABEL.completed
                    : (STATUS_LABEL[s.status] ?? STATUS_LABEL.completed);
                const started = new Date(s.start_at) <= new Date();
                const editable = s.status === 'scheduled' && !started;
                return (
                  <tr key={s.id} className={cn(s.status === 'cancelled' && 'opacity-50')}>
                    <td className="px-4 py-2.5 font-bold text-admin-text tabular-nums whitespace-nowrap">
                      {vnTime(s.start_at)}
                      <span className="font-normal text-admin-muted"> – {vnTime(s.end_at)}</span>
                    </td>
                    <td className="px-4 py-2.5 text-admin-text min-w-[11rem]">{s.movie_title}</td>
                    <td className="px-4 py-2.5 text-admin-muted whitespace-nowrap">
                      {s.cinema_name} — {formatHallName(s.hall_name)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-admin-text tabular-nums">
                      {formatCurrencyVND(s.base_price)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-16 h-1.5 rounded-full bg-admin-raised overflow-hidden"
                          aria-hidden="true"
                        >
                          <div
                            className="h-full rounded-full bg-admin-chart"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-xs text-admin-muted tabular-nums">
                          {s.tickets_sold}/{s.capacity}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={cn(
                          'inline-block px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap',
                          status.className
                        )}
                      >
                        {s.status === 'scheduled' && started && !ended ? 'Đang chiếu' : status.text}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      {editable && (
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setEditing(s)}
                            aria-label={`Sửa suất ${vnTime(s.start_at)} ${s.movie_title}`}
                            className="p-1.5 rounded text-admin-muted hover:text-admin-text hover:bg-admin-raised cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancel(s)}
                            disabled={s.tickets_sold > 0}
                            title={
                              s.tickets_sold > 0 ? 'Suất đã có vé bán, không thể hủy' : undefined
                            }
                            aria-label={`Hủy suất ${vnTime(s.start_at)} ${s.movie_title}`}
                            className="p-1.5 rounded text-admin-bad hover:bg-admin-bad/10 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <ShowtimeForm
          showtime={editing === 'new' ? null : editing}
          defaultDay={day}
          onClose={() => setEditing(null)}
          onSaved={(text, savedDay) => {
            setEditing(null);
            setNotice({ kind: 'ok', text });
            if (savedDay) setDay(savedDay);
            refresh();
          }}
        />
      )}
    </AdminLayout>
  );
};

interface ShowtimeFormProps {
  showtime: AdminShowtime | null;
  defaultDay: string;
  onClose: () => void;
  onSaved: (message: string, day?: string) => void;
}

const fieldClass =
  'w-full h-10 px-3 rounded-btn bg-admin-raised border border-admin-border text-sm text-admin-text focus:outline-none focus:border-brand disabled:opacity-50';
const labelClass = 'block text-xs font-semibold text-admin-muted mb-1';

const ShowtimeForm: React.FC<ShowtimeFormProps> = ({ showtime, defaultDay, onClose, onSaved }) => {
  const isNew = showtime === null;
  const { data: movies = [] } = useQuery({
    queryKey: ['admin-movies', 'bookable'],
    queryFn: () => listAdminMovies(),
    enabled: isNew,
  });
  const { data: halls = [] } = useQuery({
    queryKey: ['admin-halls'],
    queryFn: () => listAdminHalls(),
    enabled: isNew,
  });

  const [movieId, setMovieId] = useState('');
  const [hallId, setHallId] = useState('');
  const [day, setDay] = useState(showtime ? getCinemaDate(showtime.start_at) : defaultDay);
  const [time, setTime] = useState(showtime ? vnTime(showtime.start_at) : '19:00');
  const [price, setPrice] = useState(showtime ? String(Number(showtime.base_price)) : '90000');
  const [language, setLanguage] = useState(showtime?.language ?? '');
  const [error, setError] = useState<string | null>(null);

  const bookableMovies = movies.filter((m) => m.status !== 'inactive');
  const usableHalls = halls.filter((h) => h.status === 'active' && h.seat_count > 0);
  const movie = bookableMovies.find((m) => m.id === movieId);
  const timeLocked = !isNew && showtime.tickets_sold > 0;

  const startIso = day && time ? vnLocalToIso(day, time) : '';
  const lengthMinutes = useMemo(() => {
    if (showtime)
      return (new Date(showtime.end_at).getTime() - new Date(showtime.start_at).getTime()) / 60_000;
    return movie ? movie.duration_minutes + CLEANING_MINUTES : null;
  }, [showtime, movie]);
  const endIso = startIso && lengthMinutes ? endAfter(startIso, lengthMinutes) : '';

  const mutation = useMutation({
    mutationFn: async () => {
      const base_price = Number(price);
      if (isNew) {
        return createShowtime({
          movie_id: movieId,
          hall_id: hallId,
          start_at: startIso,
          end_at: endIso,
          base_price,
          language: language.trim() || null,
        });
      }
      const changes: Parameters<typeof updateShowtime>[1] = {
        base_price,
        language: language.trim() || null,
      };
      const timeChanged =
        day !== getCinemaDate(showtime.start_at) || time !== vnTime(showtime.start_at);
      if (!timeLocked && timeChanged) {
        changes.start_at = startIso;
        changes.end_at = endIso;
      }
      return updateShowtime(showtime.id, changes);
    },
    onSuccess: () =>
      onSaved(
        isNew
          ? `Đã thêm suất ${time} ngày ${day.split('-').reverse().join('/')} — ${movie?.title ?? ''}.`
          : `Đã lưu thay đổi cho suất ${showtime.movie_title}.`,
        day
      ),
    onError: (err) => setError(describeAdminError(err)),
  });

  const canSubmit =
    !mutation.isPending &&
    day &&
    time &&
    price !== '' &&
    Number(price) >= 0 &&
    (!isNew || (movieId && hallId && endIso));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isNew ? 'Thêm suất chiếu' : 'Sửa suất chiếu'}
      className="fixed inset-0 z-[100] flex items-start justify-center px-4 py-14 bg-black/75 overflow-y-auto"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          if (canSubmit) mutation.mutate();
        }}
        className="w-full max-w-md rounded-2xl bg-admin-surface border border-admin-border p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-admin-text">
            {isNew ? 'Thêm suất chiếu' : 'Sửa suất chiếu'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1 text-admin-muted hover:text-admin-text cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isNew ? (
          <>
            <div>
              <label htmlFor="st-movie" className={labelClass}>
                Phim
              </label>
              <select
                id="st-movie"
                value={movieId}
                onChange={(e) => setMovieId(e.target.value)}
                className={fieldClass}
              >
                <option value="">Chọn phim...</option>
                {bookableMovies.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({m.duration_minutes} phút)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="st-hall" className={labelClass}>
                Rạp — phòng
              </label>
              <select
                id="st-hall"
                value={hallId}
                onChange={(e) => setHallId(e.target.value)}
                className={fieldClass}
              >
                <option value="">Chọn phòng...</option>
                {usableHalls.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.cinema_name} — {formatHallName(h.name)} ({h.seat_count} ghế)
                  </option>
                ))}
              </select>
            </div>
          </>
        ) : (
          <div className="rounded-btn bg-admin-raised border border-admin-border px-3 py-2 text-sm">
            <p className="font-bold text-admin-text">{showtime.movie_title}</p>
            <p className="text-admin-muted">
              {showtime.cinema_name} — {formatHallName(showtime.hall_name)}
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="st-day" className={labelClass}>
              Ngày
            </label>
            <input
              id="st-day"
              type="date"
              value={day}
              disabled={timeLocked}
              onChange={(e) => setDay(e.target.value)}
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="st-time" className={labelClass}>
              Giờ bắt đầu
            </label>
            <input
              id="st-time"
              type="time"
              step={300}
              value={time}
              disabled={timeLocked}
              onChange={(e) => setTime(e.target.value)}
              className={fieldClass}
            />
          </div>
        </div>
        <p className="-mt-2 text-xs text-admin-muted">
          {timeLocked
            ? 'Suất đã có vé bán nên không đổi được giờ, chỉ đổi được giá và ngôn ngữ.'
            : endIso
              ? `Kết thúc dự kiến ${vnTime(endIso)}${isNew ? ` (thời lượng phim + ${CLEANING_MINUTES} phút dọn phòng)` : ''}.`
              : 'Chọn phim để tính giờ kết thúc.'}
        </p>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="st-price" className={labelClass}>
              Giá vé cơ bản (đ)
            </label>
            <input
              id="st-price"
              type="number"
              min={0}
              step={1000}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="st-lang" className={labelClass}>
              Ngôn ngữ
            </label>
            <input
              id="st-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              placeholder="VD: Phụ đề Việt"
              className={fieldClass}
            />
          </div>
        </div>
        {!isNew && (
          <p className="-mt-2 text-xs text-admin-muted">
            Giá mới chỉ áp dụng cho vé bán sau khi lưu.
          </p>
        )}

        {error && (
          <p role="alert" className="text-sm text-admin-bad">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-btn border border-admin-border text-sm font-semibold text-admin-text hover:bg-admin-raised cursor-pointer"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="h-10 px-4 rounded-btn bg-brand text-white text-sm font-bold hover:bg-brand/90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {mutation.isPending ? 'Đang lưu...' : isNew ? 'Thêm suất' : 'Lưu thay đổi'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default AdminShowtimesPage;
