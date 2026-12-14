export function healthy(req, res) {
  return res.json({ status: 'healthy', timestamp: Date.now() });
}

export function slow(req, res) {
  setTimeout(() => {
    res.json({ status: 'slow-ok', delayMs: 1500, timestamp: Date.now() });
  }, 1500);
}

export function down(req, res) {
  return res.status(503).json({ status: 'down', error: 'Service unavailable (mock)', timestamp: Date.now() });
}

export function flaky(req, res) {
  const ok = Math.random() < 0.5;
  if (ok) {
    return res.json({ status: 'flaky-ok', timestamp: Date.now() });
  }
  return res.status(500).json({ status: 'flaky-error', timestamp: Date.now() });
}
