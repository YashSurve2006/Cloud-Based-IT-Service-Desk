import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

// In-memory access token storage ONLY (never localStorage or sessionStorage)
let inMemoryAccessToken = null;
let authFailureListener = null;
let inflightRefreshPromise = null;

export function setAccessToken(token) {
  inMemoryAccessToken = token || null;
}

export function getAccessToken() {
  return inMemoryAccessToken;
}

export function onAuthFailure(listener) {
  authFailureListener = listener;
  return () => {
    if (authFailureListener === listener) {
      authFailureListener = null;
    }
  };
}

export const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function requestTokenRefresh() {
  if (!inflightRefreshPromise) {
    inflightRefreshPromise = refreshClient
      .post('/auth/refresh')
      .then((res) => {
        const data = res.data?.data;
        if (data?.accessToken) {
          setAccessToken(data.accessToken);
        }
        return data;
      })
      .finally(() => {
        inflightRefreshPromise = null;
      });
  }
  return inflightRefreshPromise;
}

axiosClient.interceptors.request.use((config) => {
  if (inMemoryAccessToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const errorCode = error.response?.data?.error?.code;

    const isAuthEndpoint =
      originalRequest?.url?.includes('/auth/login') ||
      originalRequest?.url?.includes('/auth/refresh') ||
      originalRequest?.url?.includes('/auth/logout');

    if (
      status === 401 &&
      !originalRequest?._retry &&
      !isAuthEndpoint &&
      (errorCode === 'TOKEN_EXPIRED' || errorCode === 'UNAUTHENTICATED')
    ) {
      originalRequest._retry = true;
      try {
        const data = await requestTokenRefresh();
        if (data?.accessToken) {
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
          return axiosClient(originalRequest);
        }
      } catch (refreshErr) {
        setAccessToken(null);
        if (authFailureListener) {
          authFailureListener();
        }
        return Promise.reject(refreshErr);
      }
    }

    if (status === 401 && !isAuthEndpoint && originalRequest?._retry) {
      setAccessToken(null);
      if (authFailureListener) {
        authFailureListener();
      }
    }

    return Promise.reject(error);
  }
);
