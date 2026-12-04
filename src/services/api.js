const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const getHeaders = () => {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
  };
};

async function parseJson(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

async function apiFetch(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: { ...getHeaders(), ...options.headers },
    });
  } catch {
    throw new Error(
      'Cannot reach the API server. Run `npm run dev:backend` (or `npm run dev:all`). Your data is still saved on this device.'
    );
  }

  const data = await parseJson(response);
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

function toTransactionPayload(transaction) {
  return {
    type: transaction.type,
    amount: transaction.amount,
    date: transaction.date,
    source: transaction.source ?? null,
    description: transaction.description ?? null,
    category: transaction.category ?? null,
    walletId: transaction.walletId ?? null,
    debt_id: transaction.debt_id ?? null,
  };
}

export const api = {
  getTransactions: async (month) => {
    const query = month ? `?month=${encodeURIComponent(month)}` : '';
    return apiFetch(`/api/transactions${query}`);
  },

  getMonthlyStats: async () => apiFetch('/api/transactions/monthly'),

  addTransaction: async (transactionData) =>
    apiFetch('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(toTransactionPayload(transactionData)),
    }),

  deleteTransaction: async (id) =>
    apiFetch(`/api/transactions/${id}`, { method: 'DELETE' }),

  getAssets: async () => apiFetch('/api/assets'),

  addAsset: async (assetData) =>
    apiFetch('/api/assets', {
      method: 'POST',
      body: JSON.stringify(assetData),
    }),

  updateAsset: async (id, assetData) =>
    apiFetch(`/api/assets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(assetData),
    }),

  deleteAsset: async (id) => apiFetch(`/api/assets/${id}`, { method: 'DELETE' }),

  getGoals: async () => apiFetch('/api/goals'),

  addGoal: async (goalData) =>
    apiFetch('/api/goals', {
      method: 'POST',
      body: JSON.stringify(goalData),
    }),

  updateGoal: async (id, goalData) =>
    apiFetch(`/api/goals/${id}`, {
      method: 'PUT',
      body: JSON.stringify(goalData),
    }),

  deleteGoal: async (id) => apiFetch(`/api/goals/${id}`, { method: 'DELETE' }),

  getDebts: async () => apiFetch('/api/debts'),

  addDebt: async (debtData) =>
    apiFetch('/api/debts', {
      method: 'POST',
      body: JSON.stringify(debtData),
    }),

  updateDebt: async (id, debtData) =>
    apiFetch(`/api/debts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(debtData),
    }),

  deleteDebt: async (id) => apiFetch(`/api/debts/${id}`, { method: 'DELETE' }),

  repayDebt: async (id, walletId) =>
    apiFetch(`/api/debts/${id}/repay`, {
      method: 'POST',
      body: JSON.stringify({ walletId }),
    }),

  undoRepayDebt: async (id) =>
    apiFetch(`/api/debts/${id}/undo-repay`, {
      method: 'POST',
    }),

  updateSettings: async (settingsData) =>
    apiFetch('/api/users/settings', {
      method: 'PUT',
      body: JSON.stringify(settingsData),
    }),

  // Financial Workspace APIs
  getWorkspaceTables: async () => apiFetch('/api/workspace/tables'),

  getWorkspaceTable: async (id) => apiFetch(`/api/workspace/tables/${id}`),

  createWorkspaceTable: async (tableData) =>
    apiFetch('/api/workspace/tables', {
      method: 'POST',
      body: JSON.stringify(tableData),
    }),

  updateWorkspaceTable: async (id, tableData) =>
    apiFetch(`/api/workspace/tables/${id}`, {
      method: 'PUT',
      body: JSON.stringify(tableData),
    }),

  deleteWorkspaceTable: async (id) =>
    apiFetch(`/api/workspace/tables/${id}`, { method: 'DELETE' }),

  duplicateWorkspaceTable: async (id) =>
    apiFetch(`/api/workspace/tables/${id}/duplicate`, { method: 'POST' }),

  addWorkspaceRow: async (tableId, rowData) =>
    apiFetch(`/api/workspace/tables/${tableId}/rows`, {
      method: 'POST',
      body: JSON.stringify(rowData),
    }),

  updateWorkspaceRow: async (tableId, rowId, rowData) =>
    apiFetch(`/api/workspace/tables/${tableId}/rows/${rowId}`, {
      method: 'PUT',
      body: JSON.stringify(rowData),
    }),

  deleteWorkspaceRow: async (tableId, rowId) =>
    apiFetch(`/api/workspace/tables/${tableId}/rows/${rowId}`, {
      method: 'DELETE',
    }),

  bulkSaveWorkspaceRows: async (tableId, rows) =>
    apiFetch(`/api/workspace/tables/${tableId}/rows/bulk`, {
      method: 'PUT',
      body: JSON.stringify({ rows }),
    }),

  aiChat: async (message, context) =>
    apiFetch('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ message, context }),
    }),
};
