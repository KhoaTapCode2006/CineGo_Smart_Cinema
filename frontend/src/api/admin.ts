import apiClient from './client';

export interface DashboardData {
  revenue: string;
  tickets_sold: number;
  paid_orders: number;
  occupancy_rate: string;
  revenue_by_day: { date: string; revenue: string; paid_orders: number }[];
}

export interface AdminShowtime {
  id: string;
  movie_id: string;
  movie_title: string;
  cinema_id: string;
  cinema_name: string;
  hall_id: string;
  hall_name: string;
  start_at: string;
  end_at: string;
  base_price: string;
  language: string | null;
  status: 'scheduled' | 'cancelled' | 'completed' | string;
  tickets_sold: number;
  capacity: number;
}

export interface AdminHall {
  id: string;
  cinema_id: string;
  cinema_name: string;
  name: string;
  hall_type: string;
  rows_count: number;
  columns_count: number;
  status: string;
  seat_count: number;
}

export type MovieStatus = 'now_showing' | 'coming_soon' | 'inactive';

export interface AdminMovie {
  id: string;
  title: string;
  description?: string | null;
  director?: string | null;
  casts?: string | null;
  genre?: string | null;
  duration_minutes: number;
  language: string | null;
  age_rating?: string | null;
  trailer_url?: string | null;
  poster_url: string | null;
  backdrop_url?: string | null;
  release_date?: string | null;
  vote_average?: number | null;
  status: MovieStatus | string;
}

export type MovieInput = Omit<AdminMovie, 'id'>;

export interface AdminFood {
  id: string;
  name: string;
  category: string;
  price: string;
  stock: number;
  image_url: string | null;
  status: 'active' | 'inactive' | string;
}

export type FoodInput = Omit<AdminFood, 'id' | 'price'> & { price: number };

export interface AdminVoucher {
  id: string;
  code: string;
  voucher_type: 'percent' | 'fixed' | string;
  value: string;
  min_order: string;
  max_discount: string;
  starts_at: string | null;
  ends_at: string | null;
  usage_limit: number | null;
  usage_count: number;
  status: 'active' | 'inactive' | string;
}

export interface VoucherInput {
  code: string;
  voucher_type: 'percent' | 'fixed';
  value: number;
  min_order: number;
  max_discount: number;
  starts_at: string | null;
  ends_at: string | null;
  usage_limit: number | null;
  status: 'active' | 'inactive';
}

export interface AdminCinema {
  id: string;
  name: string;
  address: string;
  status: string;
}

export interface ShowtimeCreateInput {
  movie_id: string;
  hall_id: string;
  start_at: string;
  end_at: string;
  base_price: number;
  language?: string | null;
}

export type ShowtimeUpdateInput = Partial<
  Pick<ShowtimeCreateInput, 'start_at' | 'end_at' | 'base_price' | 'language'>
>;

export async function getDashboard(params: {
  date_from?: string;
  date_to?: string;
  cinema_id?: string;
}) {
  const { data } = await apiClient.get<DashboardData>('/admin/dashboard', { params });
  return data;
}

export async function listAdminShowtimes(params: {
  date_from?: string;
  date_to?: string;
  cinema_id?: string;
  movie_id?: string;
  status?: string;
}) {
  const { data } = await apiClient.get<AdminShowtime[]>('/admin/showtimes', { params });
  return data;
}

export async function listAdminHalls(cinemaId?: string) {
  const { data } = await apiClient.get<AdminHall[]>('/admin/halls', {
    params: { cinema_id: cinemaId },
  });
  return data;
}

export async function listAdminMovies(status?: string) {
  const { data } = await apiClient.get<AdminMovie[]>('/admin/movies', { params: { status } });
  return data;
}

export async function createMovie(input: MovieInput) {
  const { data } = await apiClient.post<AdminMovie>('/admin/movies', input);
  return data;
}

export async function updateMovie(id: string, input: Partial<MovieInput>) {
  const { data } = await apiClient.patch<AdminMovie>(`/admin/movies/${id}`, input);
  return data;
}

export async function listAdminFood() {
  const { data } = await apiClient.get<AdminFood[]>('/admin/food');
  return data;
}

export async function createFood(input: FoodInput) {
  const { data } = await apiClient.post('/admin/food', input);
  return data;
}

export async function updateFood(id: string, input: Partial<FoodInput>) {
  const { data } = await apiClient.patch(`/admin/food/${id}`, input);
  return data;
}

export async function listAdminVouchers() {
  const { data } = await apiClient.get<AdminVoucher[]>('/admin/vouchers');
  return data;
}

export async function createVoucher(input: VoucherInput) {
  const { data } = await apiClient.post('/admin/vouchers', input);
  return data;
}

/** Code and type are fixed once a voucher exists (orders may already reference them). */
export async function updateVoucher(
  id: string,
  input: Partial<Omit<VoucherInput, 'code' | 'voucher_type'>>
) {
  const { data } = await apiClient.patch(`/admin/vouchers/${id}`, input);
  return data;
}

export type UserRole = 'customer' | 'staff' | 'admin';

export interface AdminUserRow {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: UserRole | string;
  status: 'active' | 'inactive' | 'locked' | string;
  created_at: string;
  locked_until: string | null;
  paid_orders: number;
  total_spent: string;
}

export interface AdminUserStats {
  total: number;
  customer: number;
  staff: number;
  admin: number;
  blocked: number;
}

export const USERS_PAGE_SIZE = 50;

export async function listAdminUsers(params: {
  q?: string;
  role?: UserRole;
  status?: 'active' | 'blocked';
  page?: number;
}) {
  const { data } = await apiClient.get<AdminUserRow[]>('/admin/users', {
    params: { ...params, q: params.q || undefined, page_size: USERS_PAGE_SIZE },
  });
  return data;
}

export async function getAdminUserStats() {
  const { data } = await apiClient.get<AdminUserStats>('/admin/users/stats');
  return data;
}

export async function updateAdminUser(
  id: string,
  input: { role?: UserRole; status?: 'active' | 'locked' }
) {
  const { data } = await apiClient.patch<AdminUserRow>(`/admin/users/${id}`, input);
  return data;
}

export async function listAdminCinemas() {
  const { data } = await apiClient.get<AdminCinema[]>('/admin/cinemas');
  return data;
}

export async function createShowtime(input: ShowtimeCreateInput) {
  const { data } = await apiClient.post('/admin/showtimes', input);
  return data;
}

export async function updateShowtime(id: string, input: ShowtimeUpdateInput) {
  const { data } = await apiClient.patch(`/admin/showtimes/${id}`, input);
  return data;
}

export async function cancelShowtime(id: string) {
  await apiClient.patch(`/admin/showtimes/${id}/cancel`);
}

/** Vietnamese text for the backend's English error details on admin actions. */
export function describeAdminError(err: unknown): string {
  const response = (err as { response?: { status?: number; data?: { detail?: unknown } } })
    ?.response;
  if (!response) return 'Không kết nối được máy chủ.';
  const detail = typeof response.data?.detail === 'string' ? response.data.detail : '';
  const known: Record<string, string> = {
    'Showtime overlaps an existing screening in this hall':
      'Trùng giờ với một suất khác trong phòng này.',
    'Showtime must be scheduled in the future': 'Giờ chiếu phải ở tương lai.',
    'Cannot move a showtime that already has tickets': 'Suất đã có vé bán, không thể đổi giờ.',
    'Cannot cancel a showtime with issued tickets': 'Suất đã có vé bán, không thể hủy.',
    'Only upcoming scheduled showtimes can be edited': 'Chỉ sửa được suất chưa chiếu và chưa hủy.',
    'Create the hall seat layout before scheduling a showtime': 'Phòng này chưa có sơ đồ ghế.',
    'Active movie and hall are required': 'Phim hoặc phòng không còn hoạt động.',
    'Voucher code already exists': 'Mã voucher này đã tồn tại.',
    'Percentage voucher value cannot exceed 100': 'Voucher phần trăm không được vượt quá 100%.',
    'Voucher end must be after start': 'Ngày kết thúc phải sau ngày bắt đầu.',
    'Movie not found': 'Không tìm thấy phim.',
    'User not found': 'Không tìm thấy người dùng.',
    'Administrators cannot disable or demote themselves':
      'Bạn không thể tự khoá hoặc hạ quyền tài khoản của chính mình.',
    'Food item not found': 'Không tìm thấy món.',
    'Voucher not found': 'Không tìm thấy voucher.',
  };
  if (known[detail]) return known[detail];
  if (response.status === 403) return 'Tài khoản không có quyền quản trị.';
  if (response.status === 422) return 'Dữ liệu chưa hợp lệ, hãy kiểm tra lại.';
  return detail || 'Có lỗi xảy ra, vui lòng thử lại.';
}

/** "2026-12-24" + "19:30" in Vietnam time -> ISO instant with offset. */
export function vnLocalToIso(date: string, time: string): string {
  return `${date}T${time}:00+07:00`;
}

export interface HallPerformance {
  hall_id: string;
  hall_name: string;
  cinema_name: string;
  showtimes: number;
  seats_offered: number;
  tickets_sold: number;
  occupancy_rate: string;
  revenue: string;
}

export async function getDashboardHalls(params: {
  date_from?: string;
  date_to?: string;
  cinema_id?: string;
}) {
  const { data } = await apiClient.get<HallPerformance[]>('/admin/dashboard/halls', { params });
  return data;
}

/** True when the backend answers its readiness probe (database reachable). */
export async function checkSystemReady(): Promise<boolean> {
  const origin = new URL(
    apiClient.defaults.baseURL || window.location.origin,
    window.location.origin
  ).origin;
  try {
    const res = await fetch(`${origin}/health/ready`, { cache: 'no-store' });
    return res.ok;
  } catch {
    return false;
  }
}
