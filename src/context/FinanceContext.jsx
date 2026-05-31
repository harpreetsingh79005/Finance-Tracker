import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { startOfMonth, endOfMonth, isWithinInterval } from 'date-fns';
import { useAuth } from './AuthContext';
import { api } from '../services/api';
import { loadUserData, saveUserData, loadLegacyMonthlyBudget } from '../services/userDataStore';
import { parseTransactionDate, isValidTransactionDate } from '../utils/parseTransactionDate';

const FinanceContext = createContext(undefined);

async function pushLocalTransactionsToServer(localTransactions) {
  for (const tx of localTransactions) {
    await api.addTransaction(tx);
  }
  return api.getTransactions();
}

export function FinanceProvider({ children }) {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [assets, setAssets] = useState([]);
  const [monthlyBudget, setMonthlyBudgetState] = useState(0);
  const [theme, setTheme] = useLocalStorage('finance_theme_v3', 'dark');
  const [selectedMonth, setSelectedMonth] = useState(new Date());
  const [saveError, setSaveError] = useState(null);
  const [dataReady, setDataReady] = useState(false);

  const applyLocalSnapshot = useCallback((snapshot) => {
    if (!snapshot) return;
    setTransactions(snapshot.transactions);
    setAssets(snapshot.assets);
    setMonthlyBudgetState(snapshot.monthlyBudget);
  }, []);

  const persistSnapshot = useCallback(
    (txs, asts, budget) => {
      if (!user?.id) return;
      saveUserData(user.id, {
        transactions: txs,
        assets: asts,
        monthlyBudget: budget,
      });
    },
    [user]
  );

  const setMonthlyBudget = (value) => {
    setMonthlyBudgetState((prev) => (typeof value === 'function' ? value(prev) : value));
  };

  const fetchData = useCallback(async () => {
    if (!user) {
      setTransactions([]);
      setAssets([]);
      setMonthlyBudgetState(0);
      setDataReady(false);
      setSaveError(null);
      return;
    }

    setDataReady(false);
    const local = loadUserData(user.id);
    const legacyBudget = loadLegacyMonthlyBudget();
    const initialBudget = local?.monthlyBudget || legacyBudget;

    if (local) {
      applyLocalSnapshot({ ...local, monthlyBudget: initialBudget });
    } else if (legacyBudget > 0) {
      setMonthlyBudgetState(legacyBudget);
    }

    try {
      const [serverTx, serverAssets] = await Promise.all([
        api.getTransactions(),
        api.getAssets(),
      ]);

      let mergedTx = serverTx;
      const localTx = local?.transactions || [];

      if (serverTx.length === 0 && localTx.length > 0) {
        mergedTx = await pushLocalTransactionsToServer(localTx);
      } else if (localTx.length > 0) {
        const serverIds = new Set(serverTx.map((t) => t.id));
        const unsynced = localTx.filter((t) => !serverIds.has(t.id));
        if (unsynced.length > 0) {
          try {
            await pushLocalTransactionsToServer(unsynced);
            mergedTx = await api.getTransactions();
          } catch (syncErr) {
            console.error('Partial sync failed:', syncErr);
            mergedTx = [...serverTx, ...unsynced];
          }
        }
      }

      const mergedAssets = serverAssets.length > 0 ? serverAssets : local?.assets || [];
      const budget = initialBudget;

      setTransactions(mergedTx);
      setAssets(mergedAssets);
      setMonthlyBudgetState(budget);
      persistSnapshot(mergedTx, mergedAssets, budget);
      setSaveError(null);
    } catch (error) {
      console.error('Error fetching data from server:', error);
      if (local) {
        setSaveError(
          'Showing your saved data from this device. Start the backend (`npm run dev:backend`) to sync with the database.'
        );
      } else {
        setSaveError(error.message || 'Could not load your data.');
      }
    } finally {
      setDataReady(true);
    }
  }, [user, applyLocalSnapshot, persistSnapshot]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!user?.id || !dataReady) return;
    persistSnapshot(transactions, assets, monthlyBudget);
  }, [transactions, assets, monthlyBudget, user, dataReady, persistSnapshot]);

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const addTransaction = async (transaction) => {
    if (!user) throw new Error('You must be logged in to save transactions.');

    const tempId = crypto.randomUUID();
    const optimistic = {
      ...transaction,
      id: tempId,
      date: transaction.date,
    };

    setTransactions((prev) => [optimistic, ...prev]);
    setSaveError(null);

    try {
      const saved = await api.addTransaction(transaction);
      setTransactions((prev) => prev.map((t) => (t.id === tempId ? saved : t)));
      return saved;
    } catch (error) {
      console.error('Error adding transaction:', error);
      setSaveError(error.message || 'Saved on this device only until the server is available.');
      return optimistic;
    }
  };

  const deleteTransaction = async (id) => {
    if (!user) return;
    const previous = transactions;
    setTransactions((prev) => prev.filter((t) => t.id !== id));

    try {
      await api.deleteTransaction(id);
      setSaveError(null);
    } catch (error) {
      console.error('Error deleting transaction:', error);
      setTransactions(previous);
      throw error;
    }
  };

  const addAsset = async (assetData) => {
    if (!user) return;
    try {
      const newAsset = await api.addAsset(assetData);
      setAssets((prev) => [...prev, newAsset]);
      setSaveError(null);
      return newAsset;
    } catch (error) {
      console.error('Error adding asset:', error);
      const localAsset = { ...assetData, id: crypto.randomUUID() };
      setAssets((prev) => [...prev, localAsset]);
      setSaveError(error.message || 'Asset saved on this device only.');
      return localAsset;
    }
  };

  const updateAsset = async (id, assetData) => {
    if (!user) return;
    const previous = assets;
    setAssets((prev) => prev.map((a) => (a.id === id ? { ...a, ...assetData } : a)));

    try {
      const updated = await api.updateAsset(id, assetData);
      setAssets((prev) => prev.map((a) => (a.id === id ? updated : a)));
      setSaveError(null);
      return updated;
    } catch (error) {
      console.error('Error updating asset:', error);
      setAssets(previous);
      throw error;
    }
  };

  const deleteAsset = async (id) => {
    if (!user) return;
    const previous = assets;
    setAssets((prev) => prev.filter((a) => a.id !== id));

    try {
      await api.deleteAsset(id);
      setSaveError(null);
    } catch (error) {
      console.error('Error deleting asset:', error);
      setAssets(previous);
      throw error;
    }
  };

  const walletAssets = assets.map((asset) => {
    const assetTransactions = transactions.filter((t) => t.walletId === asset.id);
    const income = assetTransactions
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + parseFloat(t.amount), 0);
    const expenses = assetTransactions
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + parseFloat(t.amount), 0);

    return {
      ...asset,
      balance: parseFloat(asset.amount) + income - expenses,
    };
  });

  const monthlyTransactions = transactions.filter((t) => {
    if (!isValidTransactionDate(t.date)) return false;
    const date = parseTransactionDate(t.date);
    return isWithinInterval(date, {
      start: startOfMonth(selectedMonth),
      end: endOfMonth(selectedMonth),
    });
  });

  const calculateTotals = (data) => {
    const income = data
      .filter((t) => t.type === 'income')
      .reduce((acc, curr) => acc + parseFloat(curr.amount), 0);
    const expenses = data
      .filter((t) => t.type === 'expense')
      .reduce((acc, curr) => acc + parseFloat(curr.amount), 0);
    return { income, expenses, balance: income - expenses };
  };

  const totals = calculateTotals(monthlyTransactions);
  const allTimeTotals = calculateTotals(transactions);

  const walletTotal = walletAssets.reduce((acc, curr) => acc + curr.balance, 0);
  const budgetUsage =
    monthlyBudget > 0 ? Math.min((totals.expenses / monthlyBudget) * 100, 100) : 0;
  const budgetRemaining = monthlyBudget - totals.expenses;
  const budgetStatus =
    monthlyBudget === 0 ? 'unset' : totals.expenses <= monthlyBudget ? 'on-track' : 'overspent';

  return (
    <FinanceContext.Provider
      value={{
        transactions,
        monthlyTransactions,
        addTransaction,
        deleteTransaction,
        assets,
        addAsset,
        updateAsset,
        deleteAsset,
        totals,
        allTimeTotals,
        walletAssets,
        walletTotal,
        monthlyBudget,
        setMonthlyBudget,
        budgetUsage,
        budgetRemaining,
        budgetStatus,
        theme,
        toggleTheme,
        selectedMonth,
        setSelectedMonth,
        refreshData: fetchData,
        saveError,
        dataReady,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance() {
  const context = useContext(FinanceContext);
  if (context === undefined) {
    throw new Error('useFinance must be used within a FinanceProvider');
  }
  return context;
}
