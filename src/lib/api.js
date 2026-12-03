async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request gagal (${response.status}).`);
  return data;
}

export const api = {
  getConfig: () => request('/config'),
  getAuth: () => request('/auth/me'),
  getProducts: () => request('/products'),
  getVoting: () => request('/voting'),
  getMe: () => request('/me'),
  auth: (mode, form) => request(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(form) }),
  forgotPassword: (email) => request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (token, password) => request('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  createOrder: (productId) => request('/orders', { method: 'POST', body: JSON.stringify({ productId }) }),
  getOrder: (orderId) => request(`/orders/${encodeURIComponent(orderId)}`),
  receiveOrder: (orderId) => request(`/orders/${encodeURIComponent(orderId)}/receive`, { method: 'PATCH' }),
  castVote: (categoryId, candidateId, amount) => request('/votes', { method: 'POST', body: JSON.stringify({ categoryId, candidateId, amount }) }),
};
