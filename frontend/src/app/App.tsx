import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import HomePage from '../pages/HomePage';
import MovieDetailPage from '../pages/MovieDetailPage';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
import TicketsPage from '../pages/TicketsPage';
import SeatSelectionPage from '../pages/SeatSelectionPage';
import CheckoutPage from '../pages/CheckoutPage';
import StaffCheckInPage from '../pages/StaffCheckInPage';
import AdminDashboardPage from '../pages/admin/AdminDashboardPage';
import AdminShowtimesPage from '../pages/admin/AdminShowtimesPage';
import AdminMoviesPage from '../pages/admin/AdminMoviesPage';
import AdminFoodPage from '../pages/admin/AdminFoodPage';
import AdminVouchersPage from '../pages/admin/AdminVouchersPage';
import AdminUsersPage from '../pages/admin/AdminUsersPage';
import ProtectedRoute from '../components/auth/ProtectedRoute';
import RoleRoute from '../components/auth/RoleRoute';
import AuthInitializer from '../components/auth/AuthInitializer';
import ScrollToHash from './ScrollToHash';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000,
      retry: 1,
    },
  },
});

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthInitializer>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <ScrollToHash />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route
              path="/tickets"
              element={
                <ProtectedRoute>
                  <TicketsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/showtimes/:showtimeId/seats"
              element={
                <ProtectedRoute>
                  <SeatSelectionPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/checkout"
              element={
                <ProtectedRoute>
                  <CheckoutPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/staff/check-in"
              element={
                <RoleRoute roles={['staff', 'admin']}>
                  <StaffCheckInPage />
                </RoleRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <RoleRoute roles={['admin']}>
                  <AdminDashboardPage />
                </RoleRoute>
              }
            />
            <Route
              path="/admin/showtimes"
              element={
                <RoleRoute roles={['admin']}>
                  <AdminShowtimesPage />
                </RoleRoute>
              }
            />
            <Route
              path="/admin/movies"
              element={
                <RoleRoute roles={['admin']}>
                  <AdminMoviesPage />
                </RoleRoute>
              }
            />
            <Route
              path="/admin/food"
              element={
                <RoleRoute roles={['admin']}>
                  <AdminFoodPage />
                </RoleRoute>
              }
            />
            <Route
              path="/admin/vouchers"
              element={
                <RoleRoute roles={['admin']}>
                  <AdminVouchersPage />
                </RoleRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <RoleRoute roles={['admin']}>
                  <AdminUsersPage />
                </RoleRoute>
              }
            />
            <Route path="/movies/:id" element={<MovieDetailPage />} />
            <Route path="*" element={<HomePage />} />
          </Routes>
        </BrowserRouter>
      </AuthInitializer>
    </QueryClientProvider>
  );
};

export default App;
