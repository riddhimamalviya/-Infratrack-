import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('infratrack_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const currentPath = window.location.pathname;
      if (!['/login', '/register', '/public'].includes(currentPath)) {
        localStorage.removeItem('infratrack_token');
        localStorage.removeItem('infratrack_user');
      }
    }
    return Promise.reject(error);
  }
);

export const extractErrorMessage = (err, fallback = 'An unexpected error occurred.') =>
  err?.response?.data?.details?.join(', ') ||
  err?.response?.data?.message ||
  err?.message ||
  fallback;

export default apiClient;
