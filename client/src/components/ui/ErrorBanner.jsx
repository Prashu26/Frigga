import React from 'react';
import { AlertTriangle } from 'lucide-react';

/** Extracts a human-readable message from an axios/API error envelope. */
export function apiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  const apiError = error?.response?.data?.error;
  if (apiError?.message) return apiError.message;
  if (error?.response?.status === 401) return 'Invalid email or password.';
  return fallback;
}

export default function ErrorBanner({ message, testId = 'error-banner' }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      data-testid={testId}
      className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
