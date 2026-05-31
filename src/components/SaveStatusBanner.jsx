import React from 'react';
import { useFinance } from '../context/FinanceContext';

export function SaveStatusBanner() {
  const { saveError } = useFinance();
  if (!saveError) return null;

  return (
    <div
      role="status"
      className="mb-6 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
    >
      {saveError}
    </div>
  );
}
