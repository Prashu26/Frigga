import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import ErrorBanner, { apiErrorMessage } from '../components/ui/ErrorBanner.jsx';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const fieldErrors = {};
    if (!name.trim() || name.trim().length < 2) fieldErrors.name = 'Name must be at least 2 characters';
    if (!email.trim()) fieldErrors.email = 'Email is required';
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) fieldErrors.email = 'Enter a valid email address';
    if (!password || password.length < 8) fieldErrors.password = 'Password must be at least 8 characters';
    if (password !== confirmPassword) fieldErrors.confirmPassword = 'Passwords do not match';
    setErrors(fieldErrors);
    setServerError('');
    if (Object.keys(fieldErrors).length > 0) return;

    setSubmitting(true);
    try {
      await register({ name: name.trim(), email: email.trim().toLowerCase(), password });
      navigate('/', { replace: true });
    } catch (err) {
      setServerError(apiErrorMessage(err, 'Registration failed. Please try again.'));
    } finally {
      setSubmitting(false);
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

        <h2 className="text-lg font-semibold text-slate-900">Create your account</h2>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4" data-testid="register-form">
          <div>
            <label htmlFor="name" className="mb-1 block text-sm font-medium text-slate-700">Name</label>
            <input id="name" data-testid="field-name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Ada Lovelace" />
            {errors.name && <p className="mt-1 text-xs text-red-600" data-testid="error-name">{errors.name}</p>}
          </div>
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-slate-700">Email</label>
            <input id="email" data-testid="field-email" type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
            {errors.email && <p className="mt-1 text-xs text-red-600" data-testid="error-email">{errors.email}</p>}
          </div>
          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium text-slate-700">Password</label>
            <input id="password" data-testid="field-password" type="password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder="At least 8 characters" />
            {errors.password && <p className="mt-1 text-xs text-red-600" data-testid="error-password">{errors.password}</p>}
          </div>
          <div>
            <label htmlFor="confirmPassword" className="mb-1 block text-sm font-medium text-slate-700">Confirm password</label>
            <input id="confirmPassword" data-testid="field-confirmPassword" type="password" className={inputClass} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" placeholder="Repeat your password" />
            {errors.confirmPassword && <p className="mt-1 text-xs text-red-600" data-testid="error-confirmPassword">{errors.confirmPassword}</p>}
          </div>

          <ErrorBanner message={serverError} />

          <button type="submit" disabled={submitting} className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-500 disabled:opacity-60">
            {submitting ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-indigo-600 hover:text-indigo-500">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
