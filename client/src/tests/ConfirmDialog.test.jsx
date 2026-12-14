import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import MonitorForm from '../components/modals/MonitorForm.jsx';

describe('ConfirmDialog', () => {
  it('renders dialog semantics with the given labels', () => {
    render(
      <ConfirmDialog
        open
        title="Delete this monitor?"
        message="This cannot be undone."
        confirmLabel="Delete"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby');
    expect(screen.getByText('Delete this monitor?')).toBeInTheDocument();
    expect(screen.getByTestId('confirm-ok')).toHaveTextContent('Delete');
    expect(screen.getByTestId('confirm-cancel')).toHaveTextContent('Cancel');
  });

  it('Escape cancels without confirming; backdrop click cancels; inside click does not', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog open title="Sure?" onConfirm={onConfirm} onCancel={onCancel} />,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    onCancel.mockClear();
    fireEvent.mouseDown(screen.getByTestId('confirm-backdrop'));
    expect(onCancel).toHaveBeenCalledTimes(1);

    onCancel.mockClear();
    fireEvent.mouseDown(screen.getByTestId('confirm-dialog'));
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('Confirm button calls onConfirm', () => {
    const onConfirm = vi.fn();
    render(<ConfirmDialog open title="Sure?" onConfirm={onConfirm} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByTestId('confirm-ok'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('MonitorForm keyboard behaviour', () => {
  it('Escape closes without submitting; backdrop click closes', async () => {
    const onClose = vi.fn();
    const onSubmit = vi.fn(async () => {});
    render(<MonitorForm open onClose={onClose} onSubmit={onSubmit} />);

    await screen.findByTestId('monitor-form');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();

    onClose.mockClear();
    fireEvent.mouseDown(screen.getByTestId('monitor-form-backdrop'));
    expect(onClose).toHaveBeenCalled();
  });

  it('initial focus lands in the form (name field)', async () => {
    render(<MonitorForm open onClose={vi.fn()} onSubmit={vi.fn()} />);
    await screen.findByTestId('monitor-form');
    await waitFor(() => {
      expect(screen.getByTestId('field-name')).toHaveFocus();
    });
  });
});
