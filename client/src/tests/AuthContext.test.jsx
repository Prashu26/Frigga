import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from '../context/AuthContext.jsx';

vi.mock('../api/auth.js', () => ({
  authApi: {
    login: vi.fn(),
    register: vi.fn(),
    demo: vi.fn(),
    me: vi.fn(),
  },
}));

import { authApi } from '../api/auth.js';

function Probe() {
  const { user, loading, login, logout } = useAuth();
  if (loading) return <div data-testid="probe-loading">loading</div>;
  return (
    <div>
      <div data-testid="probe-user">{user ? user.email : 'anonymous'}</div>
      <button type="button" onClick={() => login({ email: 'ada@example.com', password: 'supersecret' })}>login</button>
      <button type="button" onClick={logout}>logout</button>
    </div>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe('AuthContext flow', () => {
  it('starts anonymous with no token and does not call /me', async () => {
    authApi.me.mockResolvedValue({ user: { id: 'u1' } });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    expect(await screen.findByTestId('probe-user')).toHaveTextContent('anonymous');
    expect(authApi.me).not.toHaveBeenCalled();
  });

  it('login sets the user and stores the token; logout clears both', async () => {
    authApi.login.mockResolvedValue({
      user: { id: 'u1', email: 'ada@example.com' },
      token: 'tok-1',
    });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    expect(await screen.findByTestId('probe-user')).toHaveTextContent('anonymous');

    fireEvent.click(screen.getByRole('button', { name: 'login' }));
    expect(await screen.findByTestId('probe-user')).toHaveTextContent('ada@example.com');
    expect(localStorage.getItem('pulsewatch_token')).toBe('tok-1');

    fireEvent.click(screen.getByRole('button', { name: 'logout' }));
    await waitFor(() => {
      expect(screen.getByTestId('probe-user')).toHaveTextContent('anonymous');
    });
    expect(localStorage.getItem('pulsewatch_token')).toBeNull();
  });

  it('restores the session from a stored token via /me', async () => {
    localStorage.setItem('pulsewatch_token', 'stored-jwt');
    authApi.me.mockResolvedValue({ user: { id: 'u2', email: 'restored@example.com' } });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(await screen.findByTestId('probe-user')).toHaveTextContent('restored@example.com');
    expect(authApi.me).toHaveBeenCalledTimes(1);
  });

  it('clears a stale token when /me fails', async () => {
    localStorage.setItem('pulsewatch_token', 'stale-jwt');
    authApi.me.mockRejectedValue(new Error('401'));
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(await screen.findByTestId('probe-user')).toHaveTextContent('anonymous');
    expect(localStorage.getItem('pulsewatch_token')).toBeNull();
  });
});
