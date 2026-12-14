import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useDialogBehavior } from '../ui/useDialogBehavior.js';
import { apiErrorMessage } from '../ui/ErrorBanner.jsx';

const DEFAULTS = {
  name: '',
  url: '',
  method: 'GET',
  expectedStatus: 200,
  timeoutMs: 5000,
  latencyThresholdMs: 1000,
  intervalSec: 60,
  failureThreshold: 2,
};

function validate(values) {
  const errors = {};
  if (!values.name.trim() || values.name.trim().length < 2) {
    errors.name = 'Name must be at least 2 characters';
  }
  if (!values.url.trim()) {
    errors.url = 'URL is required';
  } else {
    try {
      const parsed = new URL(values.url.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        errors.url = 'Only http:// and https:// URLs are allowed';
      }
    } catch {
      errors.url = 'Enter a valid URL (e.g. https://api.example.com/health)';
    }
  }
  if (!['GET', 'HEAD', 'POST'].includes(values.method)) {
    errors.method = 'Method must be GET, HEAD or POST';
  }
  const expected = Number(values.expectedStatus);
  if (!Number.isInteger(expected) || expected < 100 || expected > 599) {
    errors.expectedStatus = 'Expected status must be between 100 and 599';
  }
  const timeout = Number(values.timeoutMs);
  if (!Number.isInteger(timeout) || timeout < 500 || timeout > 15000) {
    errors.timeoutMs = 'Timeout must be between 500 and 15000 ms';
  }
  const latency = Number(values.latencyThresholdMs);
  if (!Number.isInteger(latency) || latency < 100) {
    errors.latencyThresholdMs = 'Latency threshold must be at least 100 ms';
  }
  if (![30, 60, 300].includes(Number(values.intervalSec))) {
    errors.intervalSec = 'Check interval must be 30s, 60s or 300s';
  }
  const failures = Number(values.failureThreshold);
  if (!Number.isInteger(failures) || failures < 1 || failures > 10) {
    errors.failureThreshold = 'Failure threshold must be between 1 and 10';
  }
  return errors;
}

function Field({ label, htmlFor, error, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-slate-700">
        {label}
      </label>
      {children}
      {error && (
        <p className="mt-1 text-xs text-red-600" data-testid={`error-${htmlFor}`}>
          {error}
        </p>
      )}
    </div>
  );
}

const inputClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500';

export default function MonitorForm({ open, initialValues, onClose, onSubmit }) {
  const [values, setValues] = useState(DEFAULTS);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const panelRef = useRef(null);
  const nameRef = useRef(null);
  const rawTitleId = useId();
  const titleId = `monitor-form-title-${rawTitleId.replace(/:/g, '')}`;
  const { backdropProps } = useDialogBehavior(open, onClose, panelRef, {
    initialFocusRef: nameRef,
  });

  useEffect(() => {
    if (open) {
      setValues({ ...DEFAULTS, ...(initialValues || {}) });
      setErrors({});
      setServerError('');
    }
  }, [open, initialValues]);

  if (!open) return null;

  const set = (field) => (e) => setValues((v) => ({ ...v, [field]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    const clientErrors = validate(values);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;

    const payload = {
      name: values.name.trim(),
      url: values.url.trim(),
      method: values.method,
      expectedStatus: Number(values.expectedStatus),
      timeoutMs: Number(values.timeoutMs),
      latencyThresholdMs: Number(values.latencyThresholdMs),
      intervalSec: Number(values.intervalSec),
      failureThreshold: Number(values.failureThreshold),
    };

    setSubmitting(true);
    setServerError('');
    try {
      await onSubmit(payload);
      onClose();
    } catch (err) {
      // Server field errors (Zod envelope details) map onto fields.
      const details = err?.response?.data?.error?.details;
      if (Array.isArray(details) && details.length) {
        const mapped = {};
        for (const d of details) mapped[d.path] = d.message;
        setErrors((prev) => ({ ...prev, ...mapped }));
      }
      setServerError(apiErrorMessage(err, 'Could not save the monitor. Please check the form and try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" data-testid="monitor-form-backdrop" {...backdropProps()}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl focus:outline-none">
        <div className="mb-4 flex items-center justify-between">
          <h2 id={titleId} className="text-lg font-semibold text-slate-900">
            {initialValues?._id ? 'Edit monitor' : 'New monitor'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate data-testid="monitor-form">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="name" error={errors.name}>
              <input ref={nameRef} id="name" data-testid="field-name" className={inputClass} value={values.name} onChange={set('name')} placeholder="Production API" />
            </Field>
            <Field label="URL" htmlFor="url" error={errors.url}>
              <input id="url" data-testid="field-url" className={inputClass} value={values.url} onChange={set('url')} placeholder="https://api.example.com/health" />
            </Field>
            <Field label="Method" htmlFor="method" error={errors.method}>
              <select id="method" data-testid="field-method" className={inputClass} value={values.method} onChange={set('method')}>
                <option value="GET">GET</option>
                <option value="HEAD">HEAD</option>
                <option value="POST">POST</option>
              </select>
            </Field>
            <Field label="Check interval" htmlFor="intervalSec" error={errors.intervalSec}>
              <select id="intervalSec" data-testid="field-intervalSec" className={inputClass} value={values.intervalSec} onChange={set('intervalSec')}>
                <option value={30}>Every 30 seconds</option>
                <option value={60}>Every 60 seconds</option>
                <option value={300}>Every 5 minutes</option>
              </select>
            </Field>
            <Field label="Expected status" htmlFor="expectedStatus" error={errors.expectedStatus}>
              <input id="expectedStatus" data-testid="field-expectedStatus" type="number" className={inputClass} value={values.expectedStatus} onChange={set('expectedStatus')} />
            </Field>
            <Field label="Timeout (ms)" htmlFor="timeoutMs" error={errors.timeoutMs}>
              <input id="timeoutMs" data-testid="field-timeoutMs" type="number" className={inputClass} value={values.timeoutMs} onChange={set('timeoutMs')} />
            </Field>
            <Field label="Latency threshold (ms)" htmlFor="latencyThresholdMs" error={errors.latencyThresholdMs}>
              <input id="latencyThresholdMs" data-testid="field-latencyThresholdMs" type="number" className={inputClass} value={values.latencyThresholdMs} onChange={set('latencyThresholdMs')} />
            </Field>
            <Field label="Failure threshold" htmlFor="failureThreshold" error={errors.failureThreshold}>
              <input id="failureThreshold" data-testid="field-failureThreshold" type="number" className={inputClass} value={values.failureThreshold} onChange={set('failureThreshold')} />
            </Field>
          </div>

          {serverError && (
            <p role="alert" data-testid="monitor-form-error" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {serverError}
            </p>
          )}

          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-500 disabled:opacity-60">
              {submitting ? 'Saving…' : 'Save monitor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
