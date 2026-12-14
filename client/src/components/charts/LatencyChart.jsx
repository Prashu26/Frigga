import React from 'react';
import {
  CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

/**
 * Response-time line chart for a monitor.
 * series: [{ time: ISO string, avgResponseTimeMs, maxResponseTimeMs, checks }]
 */
export default function LatencyChart({ series = [], thresholdMs }) {
  const data = series.map((point) => ({
    ...point,
    label: new Date(point.time).toLocaleString([], {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    }),
  }));

  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-300 text-sm text-slate-500" data-testid="latency-chart-empty">
        No latency data yet — run a check to see response times here.
      </div>
    );
  }

  return (
    <div className="h-64 w-full" data-testid="latency-chart">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94a3b8" />
          <YAxis tick={{ fontSize: 11 }} stroke="#94a3b8" unit="ms" width={56} />
          <Tooltip
            formatter={(value, name) => [`${value} ms`, name === 'avgResponseTimeMs' ? 'Avg response' : 'Max response']}
            labelFormatter={(label) => label}
          />
          {thresholdMs != null && (
            <ReferenceLine y={thresholdMs} stroke="#f59e0b" strokeDasharray="6 3" label={{ value: `Threshold ${thresholdMs}ms`, position: 'insideTopRight', fontSize: 11, fill: '#b45309' }} />
          )}
          <Legend />
          <Line type="monotone" dataKey="avgResponseTimeMs" name="Avg response" stroke="#4f46e5" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
          <Line type="monotone" dataKey="maxResponseTimeMs" name="Max response" stroke="#94a3b8" strokeWidth={1} strokeDasharray="4 4" dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
