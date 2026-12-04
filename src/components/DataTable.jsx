import React from 'react';
import { format } from 'date-fns';
import { parseTransactionDate } from '../utils/parseTransactionDate';
import { Trash2 } from 'lucide-react';
import { cn } from '../utils/cn';
import { formatCurrency } from '../utils/format';

export function DataTable({ data, type, onDelete }) {
  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center border rounded-xl border-dashed">
        <p className="text-muted-foreground">No {type} transactions found.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto border-0 rounded-2xl bg-card/30 backdrop-blur-md shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
      <table className="w-full text-sm text-left border-collapse">
        <thead className="text-xs text-muted-foreground bg-black/20 uppercase border-b border-border/50">
          <tr>
            <th className="px-6 py-5 font-semibold tracking-wider">Date</th>
            <th className="px-6 py-5 font-semibold tracking-wider">{type === 'income' ? 'Source' : type === 'expense' ? 'Description' : 'Source/Desc'}</th>
            <th className="px-6 py-5 font-semibold tracking-wider">Category</th>
            <th className="px-6 py-5 font-semibold tracking-wider text-right">Amount</th>
            <th className="px-6 py-5 font-semibold tracking-wider text-right w-16"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/30">
          {data.map((row) => {
            const isIncome = row.type === 'income';
            const isExpense = row.type === 'expense';
            const isAdjustment = row.type === 'adjustment';
            const isLoanSettlement = row.type === 'loan_settlement';
            const amt = parseFloat(row.amount);

            let amountSign = '';
            let amountColor = 'text-foreground';

            if (isIncome) {
              amountSign = '+';
              amountColor = 'text-success drop-shadow-[0_0_8px_rgba(16,185,129,0.2)]';
            } else if (isExpense) {
              amountSign = '-';
              amountColor = 'text-foreground';
            } else if (isAdjustment) {
              amountSign = amt >= 0 ? '+' : '-';
              amountColor = amt >= 0
                ? 'text-blue-400 drop-shadow-[0_0_8px_rgba(96,165,250,0.2)]'
                : 'text-amber-500 drop-shadow-[0_0_8px_rgba(245,158,11,0.2)]';
            } else if (isLoanSettlement) {
              amountSign = amt >= 0 ? '+' : '-';
              amountColor = amt >= 0
                ? 'text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.2)]'
                : 'text-rose-500 drop-shadow-[0_0_8px_rgba(244,63,94,0.2)]';
            }

            return (
              <tr key={row.id} className="group hover:bg-white/[0.02] transition-colors duration-300">
                <td className="px-6 py-4 whitespace-nowrap text-muted-foreground relative">
                  <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary opacity-0 group-hover:opacity-100 transition-opacity shadow-[0_0_10px_rgba(139,92,246,0.8)]" />
                  {format(parseTransactionDate(row.date), 'MMM dd yyyy, HH:mm')}
                </td>
                <td className="px-6 py-4 font-medium text-foreground">
                  {row.type === 'income' ? row.source : row.description}
                </td>
                <td className="px-6 py-4">
                  <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-secondary text-secondary-foreground border border-primary/20">
                    {row.category}
                  </span>
                </td>
                <td className={cn(
                  "px-6 py-4 text-right font-medium tracking-wide",
                  amountColor
                )}>
                  {amountSign}{formatCurrency(Math.abs(amt))}
                </td>
              <td className="px-6 py-4 text-right">
                <button
                  onClick={() => onDelete(row.id)}
                  className="text-muted-foreground hover:text-destructive transition-colors p-2 rounded-md hover:bg-destructive/10"
                  aria-label="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
      </table>
    </div>
  );
}
