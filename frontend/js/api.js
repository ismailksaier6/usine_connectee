const API_URL = "/api";

async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || `Erreur HTTP ${response.status}`);
  }

  return response.json();
}

const plcAPI = {
  getAll: () => apiRequest("/plcs"),

  create: (data) =>
    apiRequest("/plcs", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    apiRequest(`/plcs/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  delete: (id) =>
    apiRequest(`/plcs/${id}`, {
      method: "DELETE",
    }),
};
