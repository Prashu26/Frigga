import * as monitorService from '../services/monitor.service.js';
import * as analyticsService from '../services/analytics.service.js';
import { probeMonitor } from '../services/probe.service.js';
import { CheckLog } from '../models/CheckLog.js';
import { AppError } from '../utils/AppError.js';

export async function create(req, res, next) {
  try {
    const monitor = await monitorService.createMonitor(req.user.id, req.body);
    return res.status(201).json({ success: true, data: { monitor } });
  } catch (err) {
    return next(err);
  }
}

export async function list(req, res, next) {
  try {
    const result = await monitorService.listMonitors(req.user.id, req.query);
    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

export async function getOne(req, res, next) {
  try {
    const monitor = await monitorService.getMonitor(req.user.id, req.params.id);
    return res.json({ success: true, data: { monitor } });
  } catch (err) {
    return next(err);
  }
}

export async function update(req, res, next) {
  try {
    const monitor = await monitorService.updateMonitor(req.user.id, req.params.id, req.body);
    return res.json({ success: true, data: { monitor } });
  } catch (err) {
    return next(err);
  }
}

export async function remove(req, res, next) {
  try {
    const result = await monitorService.deleteMonitor(req.user.id, req.params.id);
    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

export async function pause(req, res, next) {
  try {
    const monitor = await monitorService.setPaused(req.user.id, req.params.id, true);
    return res.json({ success: true, data: { monitor } });
  } catch (err) {
    return next(err);
  }
}

export async function resume(req, res, next) {
  try {
    const monitor = await monitorService.setPaused(req.user.id, req.params.id, false);
    return res.json({ success: true, data: { monitor } });
  } catch (err) {
    return next(err);
  }
}

export async function checkNow(req, res, next) {
  try {
    const monitor = await monitorService.getMonitor(req.user.id, req.params.id);
    const result = await probeMonitor(monitor);
    return res.json({
      success: true,
      data: { status: result.status, probe: result.probe, monitor: result.monitor },
    });
  } catch (err) {
    return next(err);
  }
}

export async function logs(req, res, next) {
  try {
    const { page, limit } = req.query;
    const monitor = await monitorService.getMonitor(req.user.id, req.params.id);
    const [items, total] = await Promise.all([
      CheckLog.find({ monitorId: monitor._id })
        .sort({ checkedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      CheckLog.countDocuments({ monitorId: monitor._id }),
    ]);
    return res.json({
      success: true,
      data: { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    return next(err);
  }
}

export async function analytics(req, res, next) {
  try {
    const result = await analyticsService.getMonitorAnalytics(
      req.user.id,
      req.params.id,
      req.query.range || '24h',
    );
    if (!result) throw AppError.notFound('Monitor not found');
    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

export async function summary(req, res, next) {
  try {
    const result = await analyticsService.getDashboardSummary(req.user.id);
    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}
