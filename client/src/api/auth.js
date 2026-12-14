import api from './client.js';

export const authApi = {
  register: (data) => api.post('/api/auth/register', data).then((r) => r.data.data),
  login: (data) => api.post('/api/auth/login', data).then((r) => r.data.data),
  demo: () => api.post('/api/auth/demo', {}).then((r) => r.data.data),
  me: () => api.get('/api/auth/me').then((r) => r.data.data),
};
