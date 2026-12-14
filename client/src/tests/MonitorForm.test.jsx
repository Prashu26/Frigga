import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import MonitorForm from '../components/modals/MonitorForm.jsx';

function axiosError(status, message, details) {
  return {
    response: {
      status,
      data: { success: false, error: { code: 'VALIDATION_ERROR', message, details } },
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('MonitorForm', () => {
  it('renders defaults (GET, 60s interval, 200)', () => {
    render(<MonitorForm open onClose={vi.fn()} onSubmit={vi.fn()} />);
    expect(screen.getByTestId('field-method')).toHaveValue('GET');
    expect(screen.getByTestId('field-intervalSec')).toHaveValue('60');
    expect(screen.getByTestId('field-expectedStatus')).toHaveValue(200);
    expect(screen.getByTestId('field-timeoutMs')).toHaveValue(5000);
  });

  it('valid submit calls onSubmit with a typed payload and closes', async () => {
    const onSubmit = vi.fn(async () => {});
    const onClose = vi.fn();
    render(<MonitorForm open onClose={onClose} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByTestId('field-name'), { target: { value: 'Prod API' } });
    fireEvent.change(screen.getByTestId('field-url'), { target: { value: 'https://api.example.com/health' } });
    fireEvent.change(screen.getByTestId('field-intervalSec'), { target: { value: '300' } });
    fireEvent.click(screen.getByRole('button', { name: /save monitor/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Prod API',
      url: 'https://api.example.com/health',
      method: 'GET',
      expectedStatus: 200,
      timeoutMs: 5000,
      latencyThresholdMs: 1000,
      intervalSec: 300,
      failureThreshold: 2,
    });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('invalid URL shows inline error and does not submit', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<MonitorForm open onClose={vi.fn()} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByTestId('field-name'), { target: { value: 'Prod' } });
    fireEvent.change(screen.getByTestId('field-url'), { target: { value: 'not-a-url' } });
    fireEvent.click(screen.getByRole('button', { name: /save monitor/i }));

    expect(await screen.findByTestId('error-url')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('non-http scheme is rejected client-side', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<MonitorForm open onClose={vi.fn()} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByTestId('field-name'), { target: { value: 'Prod' } });
    fireEvent.change(screen.getByTestId('field-url'), { target: { value: 'ftp://example.com/file' } });
    fireEvent.click(screen.getByRole('button', { name: /save monitor/i }));

    expect(await screen.findByTestId('error-url')).toHaveTextContent(/http/i);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('server 400 maps field details onto the form and shows the banner', async () => {
    const onSubmit = vi.fn(async () => {
      throw axiosError(400, 'Validation failed', [
        { path: 'url', message: 'URL resolves to a private or reserved IP address' },
      ]);
    });
    render(<MonitorForm open onClose={vi.fn()} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByTestId('field-name'), { target: { value: 'Prod' } });
    fireEvent.change(screen.getByTestId('field-url'), { target: { value: 'http://169.254.169.254/' } });
    fireEvent.click(screen.getByRole('button', { name: /save monitor/i }));

    expect(await screen.findByTestId('error-url')).toHaveTextContent(/private or reserved/i);
    expect(screen.getByTestId('monitor-form-error')).toHaveTextContent(/Validation failed/i);
  });

  it('does not render when closed', () => {
    const { container } = render(<MonitorForm open={false} onClose={vi.fn()} onSubmit={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('prefills values when editing', () => {
    const initial = {
      _id: 'm1', name: 'Existing', url: 'https://example.com/health',
      method: 'HEAD', expectedStatus: 204, timeoutMs: 3000,
      latencyThresholdMs: 500, intervalSec: 30, failureThreshold: 3,
    };
    render(<MonitorForm open initialValues={initial} onClose={vi.fn()} onSubmit={vi.fn()} />);
    expect(screen.getByTestId('field-name')).toHaveValue('Existing');
    expect(screen.getByTestId('field-method')).toHaveValue('HEAD');
    expect(screen.getByTestId('field-intervalSec')).toHaveValue('30');
    expect(screen.getByTestId('field-expectedStatus')).toHaveValue(204);
  });
});
