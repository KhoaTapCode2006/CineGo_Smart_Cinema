import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Armchair,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Download,
  MapPin,
  Receipt,
  RefreshCw,
  Ticket,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { MiniBars, Ring, Sparkline } from '../../components/admin/MiniCharts';
import {
  AdminShowtime,
  DashboardData,
  HallPerformance,
  getDashboard,
  getDashboardHalls,
  listAdminCinemas,
  listAdminShowtimes,
} from '../../api/admin';
import { formatCurrencyVND, formatHallName } from '../../utils/formatters';
import { getCinemaDate } from '../../utils/showtimes';
import { cn } from '../../utils/cn';

const PRESETS = [7, 30, 90];

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string) {
  return (
    Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1
  );
}

function shortDay(isoDate: string) {
  const [, m, d] = isoDate.split('-');
  return `${d}/${m}`;
}

function compactVnd(value: number) {
  if (value >= 1_000_000)
    return `${(value / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(value);
}

function vnTime(iso: string) {
  return new Date(iso).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}

/** Round axis: a 1/2/5 x 10^n step giving about four intervals, and the max as a whole number of steps. */
function niceScale(value: number): { max: number; ticks: number[] } {
  if (value <= 0) return { max: 1, ticks: [0, 1] };
  const raw = value / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 5, 10].find((m) => m * power >= raw) ?? 10) * power;
  const max = Math.ceil(value / step) * step;
  const ticks: number[] = [];
  for (let t = 0; t <= max + step / 2; t += step) ticks.push(t);
  return { max, ticks };
}

interface DayRow {
  date: string;
  revenue: number;
  orders: number;
}

/** One row per calendar day so days without sales are visible as zero. */
function fillDays(from: string, to: string, rows: DashboardData['revenue_by_day']): DayRow[] {
  const byDate = new Map(rows.map((r) => [r.date, r]));
  const out: DayRow[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const r = byDate.get(d);
    out.push({ date: d, revenue: r ? Number(r.revenue) : 0, orders: r ? r.paid_orders : 0 });
  }
  return out;
}

function exportCsv(
  from: string,
  to: string,
  cinemaLabel: string,
  data: DashboardData,
  days: DayRow[]
) {
  const lines: (string | number)[][] = [
    ['Báo cáo CineGo', `${from} đến ${to}`, cinemaLabel],
    [],
    ['Doanh thu (VND)', Number(data.revenue)],
    ['Vé đã bán', data.tickets_sold],
    ['Đơn đã thanh toán', data.paid_orders],
    ['Tỉ lệ lấp đầy (%)', Number(data.occupancy_rate).toFixed(1)],
    [],
    ['Ngày', 'Doanh thu (VND)', 'Số đơn'],
    ...days.map((d) => [d.date, d.revenue, d.orders]),
  ];
  const csv = lines
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  // BOM so Excel reads Vietnamese text as UTF-8
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `bao-cao-cinego_${from}_${to}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const AdminDashboardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const today = getCinemaDate(new Date());
  const [preset, setPreset] = useState<number | 'custom'>(30);
  const [custom, setCustom] = useState({ from: addDays(today, -6), to: today });
  const [cinemaId, setCinemaId] = useState('');

  const from = preset === 'custom' ? custom.from : addDays(today, -(preset - 1));
  const to = preset === 'custom' ? custom.to : today;
  const length = Math.max(1, daysBetween(from, to));
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(length - 1));
  const cinema = cinemaId || undefined;

  const { data: cinemas = [] } = useQuery({
    queryKey: ['admin-cinemas'],
    queryFn: listAdminCinemas,
  });
  const current = useQuery({
    queryKey: ['admin-dashboard', from, to, cinemaId],
    queryFn: () => getDashboard({ date_from: from, date_to: to, cinema_id: cinema }),
  });
  const previous = useQuery({
    queryKey: ['admin-dashboard', prevFrom, prevTo, cinemaId],
    queryFn: () => getDashboard({ date_from: prevFrom, date_to: prevTo, cinema_id: cinema }),
  });
  const halls = useQuery({
    queryKey: ['admin-dashboard-halls', from, to, cinemaId],
    queryFn: () => getDashboardHalls({ date_from: from, date_to: to, cinema_id: cinema }),
  });
  const todayShowtimes = useQuery({
    queryKey: ['admin-showtimes', today, today, cinemaId, 'scheduled'],
    queryFn: () =>
      listAdminShowtimes({
        date_from: today,
        date_to: today,
        cinema_id: cinema,
        status: 'scheduled',
      }),
  });

  const data = current.data;
  const days = useMemo(() => fillDays(from, to, data?.revenue_by_day ?? []), [from, to, data]);
  const cinemaLabel = cinemas.find((c) => c.id === cinemaId)?.name ?? 'Tất cả rạp';
  const updatedAt = current.dataUpdatedAt
    ? vnTime(new Date(current.dataUpdatedAt).toISOString())
    : null;
  const occupancy = data ? Number(data.occupancy_rate) : 0;
  const compareLabel = `so với ${length} ngày trước`;

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['admin-dashboard-halls'] });
    queryClient.invalidateQueries({ queryKey: ['admin-showtimes'] });
  };

  const pill = (activeNow: boolean) =>
    cn(
      'px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer',
      activeNow ? 'bg-admin-chart text-white' : 'text-admin-muted hover:text-admin-text'
    );

  const toolbar = (
    <>
      <label className="relative flex items-center">
        <MapPin className="absolute left-2.5 w-3.5 h-3.5 text-admin-muted pointer-events-none" />
        <select
          aria-label="Lọc theo rạp"
          value={cinemaId}
          onChange={(e) => setCinemaId(e.target.value)}
          className="h-9 max-w-[13rem] pl-8 pr-2.5 rounded-btn bg-admin-surface border border-admin-border text-sm text-admin-text truncate"
        >
          <option value="">Tất cả rạp</option>
          {cinemas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <div
        role="group"
        aria-label="Khoảng thời gian"
        className="flex rounded-btn border border-admin-border p-0.5"
      >
        {PRESETS.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={preset === d}
            onClick={() => setPreset(d)}
            className={pill(preset === d)}
          >
            {d} ngày
          </button>
        ))}
        <button
          type="button"
          aria-pressed={preset === 'custom'}
          onClick={() => setPreset('custom')}
          className={pill(preset === 'custom')}
        >
          Tùy chỉnh
        </button>
      </div>
      {preset === 'custom' && (
        <div className="flex items-center gap-1.5 text-xs text-admin-muted">
          <input
            type="date"
            aria-label="Từ ngày"
            value={custom.from}
            max={custom.to}
            onChange={(e) => e.target.value && setCustom((c) => ({ ...c, from: e.target.value }))}
            className="h-9 px-2 rounded-btn bg-admin-surface border border-admin-border text-admin-text"
          />
          –
          <input
            type="date"
            aria-label="Đến ngày"
            value={custom.to}
            min={custom.from}
            max={today}
            onChange={(e) => e.target.value && setCustom((c) => ({ ...c, to: e.target.value }))}
            className="h-9 px-2 rounded-btn bg-admin-surface border border-admin-border text-admin-text"
          />
        </div>
      )}
    </>
  );

  return (
    <AdminLayout
      title="Tổng quan"
      description="Doanh thu, vé bán và tỉ lệ lấp đầy theo khoảng thời gian."
      toolbar={toolbar}
      actions={
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={refreshAll}
            className="inline-flex items-center gap-1.5 text-xs text-admin-muted hover:text-admin-text cursor-pointer"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', current.isFetching && 'animate-spin')} />
            {updatedAt ? `Cập nhật lúc ${updatedAt}` : 'Đang tải...'}
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={() => data && exportCsv(from, to, cinemaLabel, data, days)}
            className="h-9 px-3 inline-flex items-center gap-1.5 rounded-btn border border-admin-border text-sm font-semibold text-admin-text hover:bg-admin-raised disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Xuất báo cáo
          </button>
        </div>
      }
    >
      {current.isError ? (
        <p className="text-sm text-admin-bad">Không tải được số liệu. Hãy thử tải lại trang.</p>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-5">
            <section
              aria-label="Chỉ số chính"
              className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-3"
            >
              <StatTile
                icon={Banknote}
                label="Doanh thu"
                value={data ? formatCurrencyVND(data.revenue) : '—'}
                current={data ? Number(data.revenue) : undefined}
                previous={previous.data ? Number(previous.data.revenue) : undefined}
                compareLabel={compareLabel}
                loading={current.isLoading}
              >
                <Sparkline values={days.map((d) => d.revenue)} className="w-full h-8" />
              </StatTile>
              <StatTile
                icon={Ticket}
                label="Vé đã bán"
                hint="Vé của các suất chiếu diễn ra trong kỳ"
                value={data ? data.tickets_sold.toLocaleString('vi-VN') : '—'}
                current={data?.tickets_sold}
                previous={previous.data?.tickets_sold}
                compareLabel={compareLabel}
                loading={current.isLoading}
              />
              <StatTile
                icon={Receipt}
                label="Đơn đã thanh toán"
                value={data ? data.paid_orders.toLocaleString('vi-VN') : '—'}
                current={data?.paid_orders}
                previous={previous.data?.paid_orders}
                compareLabel={compareLabel}
                loading={current.isLoading}
              >
                <MiniBars values={days.map((d) => d.orders)} className="h-8" />
              </StatTile>
              <StatTile
                icon={Armchair}
                label="Tỉ lệ lấp đầy"
                hint="Vé bán / tổng ghế của các suất trong kỳ"
                value={
                  data ? `${occupancy.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%` : '—'
                }
                loading={current.isLoading}
                aside={data ? <Ring percent={occupancy} /> : undefined}
              >
                {data && <OccupancyStatus percent={occupancy} />}
              </StatTile>
            </section>

            <DailyChart days={days} loading={current.isLoading} />

            <HallPerformanceList rows={halls.data ?? []} loading={halls.isLoading} />
          </div>

          <TodayShowtimes
            showtimes={todayShowtimes.data ?? []}
            loading={todayShowtimes.isLoading}
          />
        </div>
      )}
    </AdminLayout>
  );
};

const Delta: React.FC<{ current?: number; previous?: number; label: string }> = ({
  current,
  previous,
  label,
}) => {
  if (current === undefined || previous === undefined) return <p className="text-xs">&nbsp;</p>;
  if (previous === 0) {
    return (
      <p className="text-xs text-admin-muted">
        {current > 0 ? 'Kỳ trước chưa có số liệu' : 'Chưa có số liệu'}
      </p>
    );
  }
  const change = ((current - previous) / previous) * 100;
  const up = change >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <p className="text-xs text-admin-muted flex flex-wrap items-center gap-1">
      <span
        className={cn(
          'inline-flex items-center gap-0.5 font-bold',
          up ? 'text-admin-good' : 'text-admin-bad'
        )}
      >
        <Icon className="w-3.5 h-3.5" />
        {up ? '+' : ''}
        {change.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%
      </span>
      {label}
    </p>
  );
};

const StatTile: React.FC<{
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  hint?: string;
  loading?: boolean;
  current?: number;
  previous?: number;
  compareLabel?: string;
  aside?: React.ReactNode;
  children?: React.ReactNode;
}> = ({
  icon: Icon,
  label,
  value,
  hint,
  loading,
  current,
  previous,
  compareLabel,
  aside,
  children,
}) => (
  <div
    className="rounded-2xl bg-admin-surface border border-admin-border p-4 flex flex-col gap-1.5"
    title={hint}
  >
    <p className="text-xs font-semibold text-admin-muted flex items-center gap-1.5">
      <Icon className="w-3.5 h-3.5" /> {label}
    </p>
    <div className="flex items-center justify-between gap-2">
      <p
        className={cn(
          'text-2xl font-extrabold tabular-nums',
          loading ? 'animate-pulse text-admin-subtle' : 'text-admin-text'
        )}
      >
        {value}
      </p>
      {aside}
    </div>
    {compareLabel && <Delta current={current} previous={previous} label={compareLabel} />}
    {children && <div className="mt-auto pt-1">{children}</div>}
  </div>
);

const OccupancyStatus: React.FC<{ percent: number }> = ({ percent }) => {
  if (percent < 30) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-admin-warn">
        <AlertTriangle className="w-3.5 h-3.5" /> Thấp · cần tối ưu lịch chiếu
      </span>
    );
  }
  if (percent < 60)
    return <span className="text-xs font-semibold text-admin-muted">Trung bình</span>;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-admin-good">
      <CheckCircle2 className="w-3.5 h-3.5" /> Tốt
    </span>
  );
};

type Metric = 'revenue' | 'orders';

const METRICS: [Metric, string][] = [
  ['revenue', 'Doanh thu theo ngày'],
  ['orders', 'Số đơn theo ngày'],
];

/**
 * Daily columns for one measure at a time (revenue or orders), switched by a toggle:
 * the two have different scales, so they never share one axis.
 */
const DailyChart: React.FC<{ days: DayRow[]; loading: boolean }> = ({ days, loading }) => {
  const [metric, setMetric] = useState<Metric>('revenue');
  const [showTable, setShowTable] = useState(false);
  const [active, setActive] = useState<number | null>(null);

  const values = days.map((d) => (metric === 'revenue' ? d.revenue : d.orders));
  const { max, ticks } = niceScale(Math.max(0, ...values));
  const labelEvery = Math.ceil(days.length / 8);
  const hasSales = days.some((d) => d.orders > 0);
  const fmtAxis = (v: number) => (metric === 'revenue' ? compactVnd(v) : v.toLocaleString('vi-VN'));

  return (
    <section className="rounded-2xl bg-admin-surface border border-admin-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div
          role="group"
          aria-label="Chỉ số của biểu đồ"
          className="flex rounded-btn bg-admin-raised p-0.5"
        >
          {METRICS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={metric === key}
              onClick={() => setMetric(key)}
              className={cn(
                'px-3 py-1.5 rounded-[6px] text-xs font-bold cursor-pointer',
                metric === key
                  ? 'bg-admin-surface text-admin-text shadow-sm'
                  : 'text-admin-muted hover:text-admin-text'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          className="text-xs font-semibold text-admin-chart hover:underline cursor-pointer"
        >
          {showTable ? 'Xem biểu đồ' : 'Xem dạng bảng'}
        </button>
      </div>

      {loading ? (
        <div className="h-56 rounded-lg bg-admin-raised animate-pulse" />
      ) : showTable ? (
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-admin-muted text-left">
              <tr>
                <th className="py-1.5 font-semibold">Ngày</th>
                <th className="py-1.5 font-semibold text-right">Doanh thu</th>
                <th className="py-1.5 font-semibold text-right">Đơn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-admin-border text-admin-text tabular-nums">
              {days
                .filter((d) => d.orders > 0)
                .map((d) => (
                  <tr key={d.date}>
                    <td className="py-1.5">{shortDay(d.date)}</td>
                    <td className="py-1.5 text-right">{formatCurrencyVND(d.revenue)}</td>
                    <td className="py-1.5 text-right">{d.orders}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          {!hasSales && (
            <p className="py-3 text-sm text-admin-muted">Không có đơn nào trong khoảng này.</p>
          )}
        </div>
      ) : (
        <div className="relative pt-3">
          {!hasSales && (
            <p className="absolute inset-0 flex items-center justify-center text-sm text-admin-muted z-10">
              Không có đơn nào trong khoảng này.
            </p>
          )}
          <div className="flex">
            <div className="relative w-12 h-56 shrink-0 text-[10px] text-admin-muted tabular-nums">
              {ticks.map((t) => (
                <span
                  key={t}
                  className="absolute right-2 -translate-y-1/2"
                  style={{ bottom: `${(t / max) * 100}%` }}
                >
                  {fmtAxis(t)}
                </span>
              ))}
            </div>
            <div className="relative flex-1 h-56" onMouseLeave={() => setActive(null)}>
              {ticks.map((t) => (
                <div
                  key={t}
                  aria-hidden="true"
                  className={cn(
                    'absolute inset-x-0 border-t',
                    t === 0 ? 'border-admin-subtle/60' : 'border-admin-border/70'
                  )}
                  style={{ bottom: `${(t / max) * 100}%` }}
                />
              ))}
              <div className="absolute inset-0 flex items-end gap-[2px]">
                {days.map((d, i) => (
                  <div
                    key={d.date}
                    tabIndex={0}
                    role="img"
                    aria-label={`${shortDay(d.date)}: ${formatCurrencyVND(d.revenue)}, ${d.orders} đơn`}
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    className="relative flex-1 h-full flex items-end justify-center outline-none focus-visible:bg-admin-raised"
                  >
                    <div
                      className="w-full max-w-[24px] rounded-t-[4px] bg-admin-chart transition-opacity"
                      style={{
                        height: `${(values[i] / max) * 100}%`,
                        opacity: active === null || active === i ? 1 : 0.45,
                      }}
                    />
                  </div>
                ))}
              </div>
              {active !== null && (
                <div
                  role="tooltip"
                  className="absolute z-20 -top-2 -translate-y-full -translate-x-1/2 whitespace-nowrap rounded-md bg-admin-surface border border-admin-border shadow-lg px-2.5 py-1.5 text-xs pointer-events-none"
                  style={{ left: `${((active + 0.5) / days.length) * 100}%` }}
                >
                  <p className="font-bold text-admin-text">{shortDay(days[active].date)}</p>
                  <p className="text-admin-text">{formatCurrencyVND(days[active].revenue)}</p>
                  <p className="text-admin-muted">{days[active].orders} đơn</p>
                </div>
              )}
            </div>
          </div>
          <div className="ml-12 mt-1.5 flex gap-[2px] text-[10px] text-admin-muted">
            {days.map((d, i) => (
              <span key={d.date} className="flex-1 text-center">
                {i % labelEvery === 0 ? shortDay(d.date) : ''}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

const HallPerformanceList: React.FC<{ rows: HallPerformance[]; loading: boolean }> = ({
  rows,
  loading,
}) => (
  <section className="rounded-2xl bg-admin-surface border border-admin-border p-4">
    <h2 className="text-sm font-bold text-admin-text">Hiệu suất phòng chiếu</h2>
    <p className="text-xs text-admin-muted mb-4">
      Tỉ lệ lấp đầy và doanh thu của các suất trong kỳ, xếp theo doanh thu.
    </p>
    {loading ? (
      <div className="h-24 rounded-lg bg-admin-raised animate-pulse" />
    ) : rows.length === 0 ? (
      <p className="text-sm text-admin-muted">Không có suất chiếu nào trong kỳ.</p>
    ) : (
      <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-4">
        {rows.map((h) => {
          const pct = Number(h.occupancy_rate);
          return (
            <li key={h.hall_id}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold text-admin-text truncate">
                  {h.cinema_name} — {formatHallName(h.hall_name)}
                </span>
                <span className="shrink-0 text-xs text-admin-muted tabular-nums">
                  <span className="font-bold text-admin-text">
                    {pct.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%
                  </span>
                </span>
              </div>
              <div
                className="mt-1.5 h-1.5 rounded-full bg-admin-raised overflow-hidden"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-admin-chart"
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-admin-subtle tabular-nums">
                {formatCurrencyVND(h.revenue)} · {h.tickets_sold}/{h.seats_offered} ghế ·{' '}
                {h.showtimes} suất
              </p>
            </li>
          );
        })}
      </ul>
    )}
  </section>
);

type ShowtimeState = 'live' | 'upcoming' | 'done';
type ShowtimeTab = 'all' | ShowtimeState;

const TABS: [ShowtimeTab, string][] = [
  ['all', 'Tất cả'],
  ['live', 'Đang chiếu'],
  ['upcoming', 'Sắp chiếu'],
  ['done', 'Đã xong'],
];

const STATE_CHIP: Record<ShowtimeState, { text: string; className: string }> = {
  live: { text: 'Đang chiếu', className: 'text-admin-good border-admin-good/40' },
  upcoming: { text: 'Sắp chiếu', className: 'text-admin-chart border-admin-chart/40' },
  done: { text: 'Đã kết thúc', className: 'text-admin-subtle border-admin-border' },
};

const TodayShowtimes: React.FC<{ showtimes: AdminShowtime[]; loading: boolean }> = ({
  showtimes,
  loading,
}) => {
  const [tab, setTab] = useState<ShowtimeTab>('all');
  const now = Date.now();
  const stateOf = (s: AdminShowtime): ShowtimeState =>
    Date.parse(s.end_at) <= now ? 'done' : Date.parse(s.start_at) <= now ? 'live' : 'upcoming';
  const counts: Record<ShowtimeTab, number> = {
    all: showtimes.length,
    live: 0,
    upcoming: 0,
    done: 0,
  };
  showtimes.forEach((s) => (counts[stateOf(s)] += 1));
  const visible = tab === 'all' ? showtimes : showtimes.filter((s) => stateOf(s) === tab);

  return (
    <aside className="rounded-2xl bg-admin-surface border border-admin-border p-4 xl:max-h-[calc(100vh-9rem)] xl:sticky xl:top-20 flex flex-col">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="text-sm font-bold text-admin-text flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-brand" /> Suất chiếu hôm nay
          <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-admin-raised text-admin-muted">
            {showtimes.length} suất
          </span>
        </h2>
        <Link
          to="/admin/showtimes"
          className="text-xs font-semibold text-admin-chart hover:underline"
        >
          Quản lý →
        </Link>
      </div>

      <div
        role="tablist"
        aria-label="Trạng thái suất chiếu"
        className="flex gap-1 mb-2 rounded-btn bg-admin-raised p-0.5"
      >
        {TABS.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              'flex-1 px-1.5 py-1.5 rounded-[6px] text-[11px] font-semibold cursor-pointer whitespace-nowrap',
              tab === key
                ? 'bg-admin-surface text-admin-text shadow-sm'
                : 'text-admin-muted hover:text-admin-text'
            )}
          >
            {label}
            {key !== 'all' && <span className="tabular-nums"> ({counts[key]})</span>}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-40 rounded-lg bg-admin-raised animate-pulse" />
      ) : visible.length === 0 ? (
        <p className="py-6 text-center text-sm text-admin-muted">Không có suất chiếu nào.</p>
      ) : (
        <ol className="overflow-y-auto -mr-2 pr-2 ml-1">
          {visible.map((s) => {
            const state = stateOf(s);
            const pct = s.capacity ? Math.round((s.tickets_sold / s.capacity) * 100) : 0;
            return (
              <li key={s.id} className="relative flex gap-3 py-2 pl-4 border-l border-admin-border">
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute -left-[4.5px] top-3.5 w-2 h-2 rounded-full',
                    state === 'live'
                      ? 'bg-admin-good'
                      : state === 'upcoming'
                        ? 'bg-admin-chart'
                        : 'bg-admin-subtle'
                  )}
                />
                <span className="w-11 shrink-0 text-sm font-bold text-admin-text tabular-nums">
                  {vnTime(s.start_at)}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-admin-text truncate">{s.movie_title}</p>
                  <p className="text-[11px] text-admin-muted truncate">
                    {s.cinema_name} — {formatHallName(s.hall_name)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[11px] text-admin-muted tabular-nums">
                    {s.tickets_sold}/{s.capacity} ({pct}%)
                  </p>
                  <span
                    className={cn(
                      'inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded border',
                      STATE_CHIP[state].className
                    )}
                  >
                    {STATE_CHIP[state].text}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
};

export default AdminDashboardPage;
