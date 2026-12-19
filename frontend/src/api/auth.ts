import apiClient from './client';
import {
  LoginPayload,
  ProfileUpdatePayload,
  RegisterPayload,
  TokenResponse,
  UserPublic,
} from '../types/auth';

/**
 * Register a new customer account.
 * Endpoint: POST /api/v1/auth/register
 */
export async function register(payload: RegisterPayload): Promise<UserPublic> {
  const { data } = await apiClient.post<UserPublic>('/auth/register', {
    full_name: payload.full_name.trim(),
    email: payload.email.trim().toLowerCase(),
    phone: payload.phone?.trim() || null,
    password: payload.password,
    password_confirmation: payload.password_confirmation,
  });
  return data;
}

/**
 * Log in with email and password to receive bearer token.
 * Endpoint: POST /api/v1/auth/login
 */
export async function login(payload: LoginPayload): Promise<TokenResponse> {
  const { data } = await apiClient.post<TokenResponse>('/auth/login', {
    email: payload.email.trim().toLowerCase(),
    password: payload.password,
  });
  return data;
}

/**
 * Revoke the current authenticated session on the backend.
 * Endpoint: POST /api/v1/auth/logout
 */
export async function logout(): Promise<void> {
  await apiClient.post('/auth/logout');
}

/**
 * Retrieve the current authenticated user profile.
 * Endpoint: GET /api/v1/auth/me
 */
export async function me(): Promise<UserPublic> {
  const { data } = await apiClient.get<UserPublic>('/auth/me');
  return data;
}

/**
 * Update the current authenticated user's profile or password.
 * Note: Changing password revokes all active backend sessions for this user.
 * Endpoint: PATCH /api/v1/auth/me
 */
export async function updateProfile(payload: ProfileUpdatePayload): Promise<UserPublic> {
  const body: ProfileUpdatePayload = {};

  if (payload.full_name !== undefined) {
    body.full_name = payload.full_name.trim();
  }
  if ('phone' in payload && payload.phone !== undefined) {
    body.phone = payload.phone ? payload.phone.trim() || null : null;
  }
  if (payload.current_password !== undefined) {
    body.current_password = payload.current_password;
  }
  if (payload.new_password !== undefined) {
    body.new_password = payload.new_password;
  }

  const { data } = await apiClient.patch<UserPublic>('/auth/me', body);
  return data;
}
