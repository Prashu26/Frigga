import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import StatusBadge from '../components/ui/StatusBadge.jsx';

describe('StatusBadge', () => {
  it.each([
    ['UP', 'Up'],
    ['DEGRADED', 'Degraded'],
    ['DOWN', 'Down'],
    ['PENDING', 'Pending'],
    ['OPEN', 'Open'],
    ['RESOLVED', 'Resolved'],
  ])('renders %s as "%s"', (status, label) => {
    render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByTestId(`status-badge-${status.toLowerCase()}`)).toBeInTheDocument();
  });

  it('falls back to Pending for missing status', () => {
    render(<StatusBadge status={undefined} />);
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });
});
