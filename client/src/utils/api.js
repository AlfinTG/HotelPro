import axios from 'axios';

const baseURL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? 'http://localhost:8001' : '');

const api = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('hotelpro_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('hotelpro_token');
      localStorage.removeItem('hotelpro_user');
    }
    return Promise.reject(error);
  }
);

/** Read a friendly error message from an API error. */
export function errorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (error && error.response && error.response.data && error.response.data.message) {
    return error.response.data.message;
  }
  if (error && error.code === 'ERR_NETWORK') {
    return 'Cannot reach the server. Check your connection and try again.';
  }
  return fallback;
}

export function fieldErrors(error) {
  return (error && error.response && error.response.data && error.response.data.errors) || {};
}

export default api;
