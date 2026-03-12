const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }
  return res.json();
}

export const api = {
  // Dashboard
  getDashboard: () => request('/dashboard'),

  // Accounts
  getAccounts: (params = {}) => request(`/accounts?${new URLSearchParams(params)}`),
  getAccount: (id) => request(`/accounts/${id}`),
  createAccount: (data) => request('/accounts', { method: 'POST', body: data }),
  updateAccount: (id, data) => request(`/accounts/${id}`, { method: 'PUT', body: data }),
  deleteAccount: (id) => request(`/accounts/${id}`, { method: 'DELETE' }),

  // Contacts
  getContacts: (params = {}) => request(`/contacts?${new URLSearchParams(params)}`),
  getContact: (id) => request(`/contacts/${id}`),
  createContact: (data) => request('/contacts', { method: 'POST', body: data }),
  updateContact: (id, data) => request(`/contacts/${id}`, { method: 'PUT', body: data }),
  deleteContact: (id) => request(`/contacts/${id}`, { method: 'DELETE' }),

  // Opportunities
  getOpportunities: (params = {}) => request(`/opportunities?${new URLSearchParams(params)}`),
  getOpportunity: (id) => request(`/opportunities/${id}`),
  getPipeline: () => request('/opportunities/pipeline'),
  createOpportunity: (data) => request('/opportunities', { method: 'POST', body: data }),
  updateOpportunity: (id, data) => request(`/opportunities/${id}`, { method: 'PUT', body: data }),
  deleteOpportunity: (id) => request(`/opportunities/${id}`, { method: 'DELETE' }),

  // Activities
  getActivities: (params = {}) => request(`/activities?${new URLSearchParams(params)}`),
  createActivity: (data) => request('/activities', { method: 'POST', body: data }),
  updateActivity: (id, data) => request(`/activities/${id}`, { method: 'PUT', body: data }),
  deleteActivity: (id) => request(`/activities/${id}`, { method: 'DELETE' }),

  // Products
  getProducts: (params = {}) => request(`/products?${new URLSearchParams(params)}`),
  getProduct: (id) => request(`/products/${id}`),
  createProduct: (data) => request('/products', { method: 'POST', body: data }),
  updateProduct: (id, data) => request(`/products/${id}`, { method: 'PUT', body: data }),
  deleteProduct: (id) => request(`/products/${id}`, { method: 'DELETE' }),
};
