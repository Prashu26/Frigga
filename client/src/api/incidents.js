import api from './client.js';

export const incidentsApi = {
  list: (params = {}) =>
    api.get('/api/incidents', { params }).then((r) => r.data.data),
};
