import api from './client.js';

export const monitorsApi = {
  list: (params = {}) =>
    api.get('/api/monitors', { params }).then((r) => r.data.data),
  get: (id) => api.get(`/api/monitors/${id}`).then((r) => r.data.data),
  create: (data) => api.post('/api/monitors', data).then((r) => r.data.data),
  update: (id, data) => api.put(`/api/monitors/${id}`, data).then((r) => r.data.data),
  remove: (id) => api.delete(`/api/monitors/${id}`).then((r) => r.data.data),
  pause: (id) => api.post(`/api/monitors/${id}/pause`, {}).then((r) => r.data.data),
  resume: (id) => api.post(`/api/monitors/${id}/resume`, {}).then((r) => r.data.data),
  checkNow: (id) => api.post(`/api/monitors/${id}/check-now`, {}).then((r) => r.data.data),
  logs: (id, params = {}) =>
    api.get(`/api/monitors/${id}/logs`, { params }).then((r) => r.data.data),
  analytics: (id, range = '24h') =>
    api.get(`/api/monitors/${id}/analytics`, { params: { range } }).then((r) => r.data.data),
  summary: () => api.get('/api/monitors/summary').then((r) => r.data.data),
};
