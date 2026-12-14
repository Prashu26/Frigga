import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Activity, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import ErrorBanner, { apiErrorMessage } from '../components/ui/ErrorBanner.jsx';

export default function Login() {
  const { login, loginDemo } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoPending, setDemoPending] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const fieldErrors = {};
    if (!email.trim()) fieldErrors.email = 'Email is required';
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) fieldErrors.email = 'Enter a valid email address';
    if (!password) fieldErrors.password = 'Password is required';
    setErrors(fieldErrors);
    setServerError('');
    if (Object.keys(fieldErrors).length > 0) return;

    setSubmitting(true);
    try {
      await login({ email: email.trim().toLowerCase(), password });
      navigate(from, { replace: true });
    } catch (err) {
      setServerError(apiErrorMessage(err, 'Login failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemo() {
    setDemoPending(true);
    setServerError('');
    try {
      await loginDemo();
      navigate(from, { replace: true });
    } catch (err) {
      setServerError(apiErrorMessage(err, 'Could not start the demo account. Please try again.'));
    } finally {
      setDemoPending(false);
    }
  }

  const inputClass =
    'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500';

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        <div className="mb-6 flex items-center gap-2">
          <Activity className="h-7 w-7 text-indigo-600" aria-hidden="true" />
          <h1 className="text-2xl font-bold text-slate-900">PulseWatch</h1>
        </div>

        <h2 className="text-lg font-semibold text-slate-900">Sign in</h2>
        <p className="mt-1 text-sm text-slate-500">Monitor your APIs and get paged before your users do.</p>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4" data-testid="login-form">
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-slate-700">Email</label>
            <input id="email" data-testid="field-email" type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
            {errors.email && <p className="mt-1 text-xs text-red-600" data-testid="error-email">{errors.email}</p>}
          </div>
          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium text-slate-700">Password</label>
            <input id="password" data-testid="field-password" type="password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="••••••••" />
            {errors.password && <p className="mt-1 text-xs text-red-600" data-testid="error-password">{errors.password}</p>}
          </div>

          <ErrorBanner message={serverError} />

          <button type="submit" disabled={submitting} className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-500 disabled:opacity-60">
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
          <span className="h-px flex-1 bg-slate-200" /> or <span className="h-px flex-1 bg-slate-200" />
        </div>

        <button
          type="button"
          onClick={handleDemo}
          disabled={demoPending}
          data-testid="demo-button"
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-60"
        >
          <Zap className="h-4 w-4" aria-hidden="true" />
          {demoPending ? 'Starting demo…' : 'Try Demo Account'}
        </button>

        <p className="mt-6 text-center text-sm text-slate-500">
          No account yet?{' '}
          <Link to="/register" className="font-medium text-indigo-600 hover:text-indigo-500">Create one</Link>
        </p>
      </div>
    </div>
  );
}
