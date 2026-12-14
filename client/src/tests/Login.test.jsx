import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Login from '../pages/Login.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';

vi.mock('../api/auth.js', () => ({
  authApi: {
    login: vi.fn(),
    register: vi.fn(),
    demo: vi.fn(),
    me: vi.fn(),
  },
}));

import { authApi } from '../api/auth.js';

function renderLogin() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <Login />
      </AuthProvider>
    </MemoryRouter>,
  );
}

function axiosError(status, message, details) {
  return {
    response: {
      status,
      data: { success: false, error: { code: 'ERROR', message, details } },
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  authApi.me.mockResolvedValue({ user: { id: 'u1', email: 'a@b.com' } });
});

describe('Login page', () => {
  it('valid submit calls api.login and stores the token on success', async () => {
    authApi.login.mockResolvedValue({
      user: { id: 'u1', email: 'ada@example.com' },
      token: 'jwt-123',
    });
    renderLogin();

    fireEvent.change(screen.getByTestId('field-email'), { target: { value: 'Ada@Example.com ' } });
    fireEvent.change(screen.getByTestId('field-password'), { target: { value: 'supersecret' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => expect(authApi.login).toHaveBeenCalledTimes(1));
    expect(authApi.login).toHaveBeenCalledWith({ email: 'ada@example.com', password: 'supersecret' });
    await waitFor(() => {
      expect(localStorage.getItem('pulsewatch_token')).toBe('jwt-123');
    });
  });

  it('server 401 shows the inline error and keeps the user on the page', async () => {
    authApi.login.mockRejectedValue(axiosError(401, 'Invalid email or password'));
    renderLogin();

    fireEvent.change(screen.getByTestId('field-email'), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByTestId('field-password'), { target: { value: 'wrong-password' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByTestId('error-banner')).toHaveTextContent(/Invalid email or password/i);
    expect(localStorage.getItem('pulsewatch_token')).toBeNull();
  });

  it('empty fields show client validation errors and never call the api', async () => {
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByTestId('error-email')).toBeInTheDocument();
    expect(screen.getByTestId('error-password')).toBeInTheDocument();
    expect(authApi.login).not.toHaveBeenCalled();
  });

  it('invalid email format shows a field error without calling the api', async () => {
    renderLogin();
    fireEvent.change(screen.getByTestId('field-email'), { target: { value: 'not-an-email' } });
    fireEvent.change(screen.getByTestId('field-password'), { target: { value: 'supersecret' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByTestId('error-email')).toHaveTextContent(/valid email/i);
    expect(authApi.login).not.toHaveBeenCalled();
  });

  it('Try Demo Account button calls demo login and stores the token', async () => {
    authApi.demo.mockResolvedValue({
      user: { id: 'demo1', email: 'demo@pulsewatch.dev' },
      token: 'demo-jwt',
      demo: true,
    });
    renderLogin();

    fireEvent.click(screen.getByTestId('demo-button'));

    await waitFor(() => expect(authApi.demo).toHaveBeenCalledTimes(1));
    await waitFor(() => {
      expect(localStorage.getItem('pulsewatch_token')).toBe('demo-jwt');
    });
  });

  it('demo failure shows an inline error', async () => {
    authApi.demo.mockRejectedValue(axiosError(500, 'Demo unavailable'));
    renderLogin();

    fireEvent.click(screen.getByTestId('demo-button'));

    expect(await screen.findByTestId('error-banner')).toHaveTextContent(/Demo unavailable/i);
  });
});
