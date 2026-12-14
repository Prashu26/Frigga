import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Register from '../pages/Register.jsx';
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

function renderRegister() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <Register />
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

function fillValidForm() {
  fireEvent.change(screen.getByTestId('field-name'), { target: { value: 'Ada Lovelace' } });
  fireEvent.change(screen.getByTestId('field-email'), { target: { value: 'ada@example.com' } });
  fireEvent.change(screen.getByTestId('field-password'), { target: { value: 'supersecret1' } });
  fireEvent.change(screen.getByTestId('field-confirmPassword'), { target: { value: 'supersecret1' } });
}

describe('Register page', () => {
  it('valid submit calls api.register with trimmed/lowercased values', async () => {
    authApi.register.mockResolvedValue({
      user: { id: 'u9', email: 'ada@example.com' },
      token: 'jwt-reg',
    });
    renderRegister();

    fireEvent.change(screen.getByTestId('field-name'), { target: { value: ' Ada Lovelace ' } });
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => expect(authApi.register).toHaveBeenCalledTimes(1));
    expect(authApi.register).toHaveBeenCalledWith({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'supersecret1',
    });
    await waitFor(() => {
      expect(localStorage.getItem('pulsewatch_token')).toBe('jwt-reg');
    });
  });

  it('short password shows a field error and does not call the api', async () => {
    renderRegister();
    fireEvent.change(screen.getByTestId('field-name'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByTestId('field-email'), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByTestId('field-password'), { target: { value: 'short' } });
    fireEvent.change(screen.getByTestId('field-confirmPassword'), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByTestId('error-password')).toHaveTextContent(/at least 8/i);
    expect(authApi.register).not.toHaveBeenCalled();
  });

  it('mismatched passwords show an error on the confirm field', async () => {
    renderRegister();
    fireEvent.change(screen.getByTestId('field-name'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByTestId('field-email'), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByTestId('field-password'), { target: { value: 'supersecret1' } });
    fireEvent.change(screen.getByTestId('field-confirmPassword'), { target: { value: 'different123' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByTestId('error-confirmPassword')).toHaveTextContent(/do not match/i);
    expect(authApi.register).not.toHaveBeenCalled();
  });

  it('server 409 shows the banner error', async () => {
    authApi.register.mockRejectedValue(axiosError(409, 'An account with this email already exists'));
    renderRegister();
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByTestId('error-banner')).toHaveTextContent(/already exists/i);
  });

  it('empty form shows all required-field errors', async () => {
    renderRegister();
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByTestId('error-name')).toBeInTheDocument();
    expect(screen.getByTestId('error-email')).toBeInTheDocument();
    expect(screen.getByTestId('error-password')).toBeInTheDocument();
    expect(authApi.register).not.toHaveBeenCalled();
  });
});
