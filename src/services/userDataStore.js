const STORAGE_PREFIX = 'finance_user_data_v1_';

export function loadUserData(userId) {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return {
      transactions: Array.isArray(data.transactions) ? data.transactions : [],
      assets: Array.isArray(data.assets) ? data.assets : [],
      monthlyBudget: Number(data.monthlyBudget) || 0,
      debts: Array.isArray(data.debts) ? data.debts : [],
      updatedAt: data.updatedAt || 0,
    };
  } catch (error) {
    console.warn('Failed to load local finance data:', error);
    return null;
  }
}

export function saveUserData(userId, { transactions, assets, monthlyBudget, debts }) {
  if (!userId) return;
  try {
    localStorage.setItem(
      `${STORAGE_PREFIX}${userId}`,
      JSON.stringify({
        transactions: transactions || [],
        assets: assets || [],
        monthlyBudget: Number(monthlyBudget) || 0,
        debts: debts || [],
        updatedAt: Date.now(),
      })
    );
  } catch (error) {
    console.warn('Failed to save local finance data:', error);
  }
}

/** Older builds stored budget globally — attach once per account. */
export function loadLegacyMonthlyBudget() {
  try {
    const raw = localStorage.getItem('finance_monthly_budget_v1');
    if (!raw) return 0;
    const value = JSON.parse(raw);
    return Number(value) || 0;
  } catch {
    return 0;
  }
}
