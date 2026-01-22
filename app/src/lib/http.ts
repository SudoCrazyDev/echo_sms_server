import axios from 'axios'

const baseURL = import.meta.env.VITE_API_URL ?? 'http://localhost:3333'

export const http = axios.create({
  baseURL,
  timeout: 10000,
})

export const apiBaseUrl = baseURL
