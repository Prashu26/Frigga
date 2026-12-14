import React from 'react';

export function SkeletonCard() {
  return (
    <div className="animate-pulse rounded-xl border border-slate-200 bg-white p-4" data-testid="skeleton-card">
      <div className="h-4 w-1/3 rounded bg-slate-200" />
      <div className="mt-3 h-3 w-2/3 rounded bg-slate-200" />
      <div className="mt-2 h-3 w-1/2 rounded bg-slate-200" />
    </div>
  );
}

export function SkeletonRow() {
  return (
    <div className="animate-pulse border-b border-slate-100 px-4 py-3" data-testid="skeleton-row">
      <div className="h-4 w-full rounded bg-slate-200" />
    </div>
  );
}

export default SkeletonCard;
