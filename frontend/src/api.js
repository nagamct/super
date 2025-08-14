import axios from 'axios'

const API = axios.create({
  baseURL: 'http://localhost:4000',
  timeout: 15000
})

// Attach JWT
API.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export async function login(username, password) {
  const { data } = await API.post('/api/auth/login', { username, password })
  return data
}

export async function searchCustomers(q) {
  const { data } = await API.get('/api/search/customers', { params: { q } })
  return data
}

export async function searchItems(q) {
  const { data } = await API.get('/api/search/items', { params: { q } })
  return data
}

export async function createInvoice(payload) {
  const { data } = await API.post('/api/invoices', payload)
  return data
}
