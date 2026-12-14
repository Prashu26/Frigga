export function health(req, res) {
  return res.json({ success: true, status: 'ok', timestamp: new Date().toISOString() });
}
