import React, { useEffect } from 'react';
import { Navigate, useLocation, Outlet } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { clearPostLogoutRedirect, peekPostLogoutRedirect } from '../../utils/profile';

interface ProtectedRouteProps {
  children?: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const location = useLocation();
  const logoutRedirect = !isAuthenticated ? peekPostLogoutRedirect(location.pathname) : null;

  useEffect(() => {
    if (!isAuthenticated && logoutRedirect) {
      clearPostLogoutRedirect();
    }
  }, [isAuthenticated, logoutRedirect]);

  if (!isAuthenticated) {
    if (logoutRedirect) {
      return (
        <Navigate
          to={logoutRedirect.to}
          replace
          state={logoutRedirect.state}
        />
      );
    }

    const currentPath = encodeURIComponent(location.pathname + location.search + location.hash);
    return <Navigate to={`/login?redirect=${currentPath}`} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};

export default ProtectedRoute;
