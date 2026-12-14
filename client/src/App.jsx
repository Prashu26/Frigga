import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, NavLink, useLocation } from 'react-router-dom';
import { Activity, LayoutDashboard, Siren, LogOut } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Dashboard from './pages/Dashboard.jsx';
import MonitorDetail from './pages/MonitorDetail.jsx';
import Incidents from './pages/Incidents.jsx';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500" data-testid="auth-loading">
        Loading session…
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return children;
}

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (!loading && user) return <Navigate to="/" replace />;
  return children;
}

function Layout({ children }) {
  const { user, logout } = useAuth();
  const linkClass = ({ isActive }) =>
    `flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium ${
      isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'
    }`;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <NavLink to="/" className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Activity className="h-6 w-6 text-indigo-600" aria-hidden="true" />
            PulseWatch
          </NavLink>
          <nav className="flex items-center gap-1" aria-label="Primary">
            <NavLink to="/" end className={linkClass}>
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> Dashboard
            </NavLink>
            <NavLink to="/incidents" className={linkClass}>
              <Siren className="h-4 w-4" aria-hidden="true" /> Incidents
            </NavLink>
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-500 sm:block" data-testid="header-user">{user?.email}</span>
            <button
              type="button"
              onClick={logout}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
            </button>
          </div>
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={(
              <PublicOnlyRoute>
                <Login />
              </PublicOnlyRoute>
            )}
          />
          <Route
            path="/register"
            element={(
              <PublicOnlyRoute>
                <Register />
              </PublicOnlyRoute>
            )}
          />
          <Route
            path="/"
            element={(
              <ProtectedRoute>
                <Layout><Dashboard /></Layout>
              </ProtectedRoute>
            )}
          />
          <Route
            path="/monitors/:id"
            element={(
              <ProtectedRoute>
                <Layout><MonitorDetail /></Layout>
              </ProtectedRoute>
            )}
          />
          <Route
            path="/incidents"
            element={(
              <ProtectedRoute>
                <Layout><Incidents /></Layout>
              </ProtectedRoute>
            )}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
