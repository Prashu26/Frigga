import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Dashboard from '../pages/Dashboard.jsx';

vi.mock('../api/monitors.js', () => ({
  monitorsApi: {
    list: vi.fn(),
    summary: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    checkNow: vi.fn(),
    analytics: vi.fn(),
    logs: vi.fn(),
    get: vi.fn(),
  },
}));

import { monitorsApi } from '../api/monitors.js';

const SUMMARY = {
  totalMonitors: 3, up: 1, degraded: 1, down: 1, pending: 0,
  uptime24hPct: 87.5, activeIncidents: 1,
};

const ITEMS = [
  { _id: 'm1', name: 'Healthy API', url: 'http://localhost:4000/api/mock/healthy', method: 'GET', currentStatus: 'UP', intervalSec: 60, isPaused: false, lastCheckedAt: new Date().toISOString() },
  { _id: 'm2', name: 'Slow API', url: 'http://localhost:4000/api/mock/slow', method: 'GET', currentStatus: 'DEGRADED', intervalSec: 60, isPaused: false, lastCheckedAt: new Date().toISOString() },
  { _id: 'm3', name: 'Down API', url: 'http://localhost:4000/api/mock/down', method: 'GET', currentStatus: 'DOWN', intervalSec: 300, isPaused: true, lastCheckedAt: new Date().toISOString() },
];

beforeEach(() => {
  vi.clearAllMocks();
  monitorsApi.summary.mockResolvedValue(SUMMARY);
  monitorsApi.list.mockResolvedValue({ items: ITEMS, total: 3, page: 1, limit: 100, totalPages: 1 });
});

function renderDashboard() {
  return render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>,
  );
}

describe('Dashboard', () => {
  it('shows KPI cards with counts, 24h uptime and active incidents', async () => {
    renderDashboard();

    expect(await screen.findByText('Healthy API')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-total')).toHaveTextContent('3');
    expect(screen.getByTestId('kpi-up')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-degraded')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-down')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-uptime')).toHaveTextContent('87.5%');
    expect(screen.getByTestId('kpi-active-incidents')).toHaveTextContent('1 active incident');
    expect(screen.getByTestId('monitor-grid')).toBeInTheDocument();
    expect(screen.getAllByTestId(/monitor-card-/)).toHaveLength(3);
  });

  it('renders status badges for each monitor state', async () => {
    renderDashboard();
    await screen.findByText('Healthy API');
    expect(screen.getByTestId('status-badge-up')).toBeInTheDocument();
    expect(screen.getByTestId('status-badge-degraded')).toBeInTheDocument();
    expect(screen.getByTestId('status-badge-down')).toBeInTheDocument();
  });

  it('empty state when there are no monitors', async () => {
    monitorsApi.summary.mockResolvedValue({ ...SUMMARY, totalMonitors: 0, up: 0, degraded: 0, down: 0, uptime24hPct: null, activeIncidents: 0 });
    monitorsApi.list.mockResolvedValue({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 });
    renderDashboard();

    expect(await screen.findByTestId('empty-state')).toHaveTextContent(/No monitors yet/i);
  });

  it('search input triggers a filtered list call', async () => {
    renderDashboard();
    await screen.findByText('Healthy API');

    monitorsApi.list.mockClear();
    monitorsApi.list.mockResolvedValue({ items: [ITEMS[0]], total: 1, page: 1, limit: 100, totalPages: 1 });
    fireEvent.change(screen.getByTestId('search-input'), { target: { value: 'Healthy' } });

    await waitFor(() => {
      expect(monitorsApi.list).toHaveBeenCalledWith(expect.objectContaining({ search: 'Healthy' }));
    });
  });

  it('status filter triggers a filtered list call', async () => {
    renderDashboard();
    await screen.findByText('Healthy API');

    monitorsApi.list.mockClear();
    monitorsApi.list.mockResolvedValue({ items: [ITEMS[2]], total: 1, page: 1, limit: 100, totalPages: 1 });
    fireEvent.change(screen.getByTestId('status-filter'), { target: { value: 'DOWN' } });

    await waitFor(() => {
      expect(monitorsApi.list).toHaveBeenCalledWith(expect.objectContaining({ status: 'DOWN' }));
    });
  });

  it('Check now button calls checkNow for that monitor', async () => {
    monitorsApi.checkNow.mockResolvedValue({ status: 'UP' });
    renderDashboard();
    await screen.findByText('Healthy API');

    const card = screen.getByTestId('monitor-card-m1');
    fireEvent.click(within(card).getByRole('button', { name: /check now/i }));

    await waitFor(() => expect(monitorsApi.checkNow).toHaveBeenCalledWith('m1'));
  });

  it('Pause button calls pause; paused monitor shows Resume', async () => {
    monitorsApi.pause.mockResolvedValue({});
    renderDashboard();
    await screen.findByText('Healthy API');

    const card = screen.getByTestId('monitor-card-m1');
    fireEvent.click(within(card).getByRole('button', { name: /^pause$/i }));
    await waitFor(() => expect(monitorsApi.pause).toHaveBeenCalledWith('m1'));

    const pausedCard = screen.getByTestId('monitor-card-m3');
    expect(within(pausedCard).getByRole('button', { name: /resume/i })).toBeInTheDocument();
  });

  it('Delete asks for confirmation: Cancel keeps the monitor, Confirm deletes it', async () => {
    monitorsApi.remove.mockResolvedValue({ deleted: true });
    renderDashboard();
    await screen.findByText('Healthy API');

    const card = screen.getByTestId('monitor-card-m1');
    fireEvent.click(within(card).getByRole('button', { name: /delete/i }));

    // Dialog appears, naming the monitor; API not called yet.
    expect(await screen.findByTestId('confirm-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('confirm-dialog')).toHaveTextContent('Healthy API');
    expect(monitorsApi.remove).not.toHaveBeenCalled();
    expect(screen.getByTestId('monitor-card-m1')).toBeInTheDocument();

    // Cancel: dialog closes, monitor stays.
    fireEvent.click(screen.getByTestId('confirm-cancel'));
    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument());
    expect(monitorsApi.remove).not.toHaveBeenCalled();
    expect(screen.getByTestId('monitor-card-m1')).toBeInTheDocument();

    // Confirm: API called and the card disappears (list reloads).
    monitorsApi.list.mockResolvedValue({ items: [ITEMS[1], ITEMS[2]], total: 2, page: 1, limit: 100, totalPages: 1 });
    fireEvent.click(within(screen.getByTestId('monitor-card-m1')).getByRole('button', { name: /delete/i }));
    fireEvent.click(await screen.findByTestId('confirm-ok'));

    await waitFor(() => expect(monitorsApi.remove).toHaveBeenCalledWith('m1'));
    await waitFor(() => expect(screen.queryByTestId('monitor-card-m1')).not.toBeInTheDocument());
  });

  it('New monitor opens the form modal', async () => {
    renderDashboard();
    await screen.findByText('Healthy API');

    fireEvent.click(screen.getByRole('button', { name: /new monitor/i }));
    expect(await screen.findByTestId('monitor-form')).toBeInTheDocument();
  });
});
