import * as incidentService from '../services/incident.service.js';

export async function list(req, res, next) {
  try {
    const result = await incidentService.listIncidents(req.user.id, req.query);
    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}
