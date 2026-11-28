import axios from "axios";

let clerkTokenGetter: (() => Promise<string | null>) | null = null;

export const setClerkTokenGetter = (getter: (() => Promise<string | null>) | null) => {
  clerkTokenGetter = getter;
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1",
});

api.interceptors.request.use(async (config) => {
  let token: string | null = null;
  if (clerkTokenGetter) {
    try {
      token = await clerkTokenGetter();
    } catch {
      token = null;
    }
  }
  if (!token) {
    token = localStorage.getItem("deepfake_token");
  }
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;


