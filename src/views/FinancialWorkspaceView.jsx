import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useFinance } from '../context/FinanceContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { format } from 'date-fns';
import {
  Plus, Trash2, Copy, Star, Pin, Archive, FolderOpen, Save, FileText,
  Download, Upload, Search, Sparkles, AlertCircle, CheckCircle, ArrowLeft,
  MoreHorizontal, Settings, ChevronDown, Check, X, Calendar, Edit2, Play,
  ExternalLink, Printer, FileSpreadsheet, Lock
} from 'lucide-react';
import * as XLSX from 'xlsx';

// Formulas parser engine (defined in global scope for React Compiler compatibility)
const evaluateCell = (value, currentRow, allRows) => {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || !value.startsWith('=')) {
    return value;
  }

  const expr = value.substring(1).trim();

  // Aggregates: SUM(col_id), AVG(col_id), MIN(col_id), MAX(col_id), COUNT(col_id)
  const aggMatch = expr.match(/^(SUM|AVG|MIN|MAX|COUNT)\(([^)]+)\)$/i);
  if (aggMatch) {
    const func = aggMatch[1].toUpperCase();
    const colId = aggMatch[2].trim();
    const values = allRows
      .map(r => {
        const val = r.cells[colId];
        const resolved = (typeof val === 'string' && val.startsWith('=')) ? 0 : parseFloat(val);
        return resolved;
      })
      .filter(v => !isNaN(v));

    if (func === 'SUM') return values.reduce((sum, v) => sum + v, 0);
    if (func === 'AVG') return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0;
    if (func === 'MIN') return values.length ? Math.min(...values) : 0;
    if (func === 'MAX') return values.length ? Math.max(...values) : 0;
    if (func === 'COUNT') return values.length;
  }

  // Row-level computations: e.g., col_qty * col_price
  let evalExpr = expr;
  const sortedColIds = Object.keys(currentRow.cells || {}).sort((a, b) => b.length - a.length);

  // Basic functions replacements
  const mathFunctions = {
    'SUBTRACT': (a, b) => a - b,
    'MULTIPLY': (a, b) => a * b,
    'DIVIDE': (a, b) => b !== 0 ? a / b : 0,
    'POWER': (a, b) => Math.pow(a, b)
  };

  // Variable substitutions
  for (const colId of sortedColIds) {
    const val = parseFloat(currentRow.cells[colId]) || 0;
    const regex = new RegExp(`\\b${colId}\\b`, 'g');
    evalExpr = evalExpr.replace(regex, val);
  }

  // Evaluate basic math functions
  for (const [funcName, funcImpl] of Object.entries(mathFunctions)) {
    const funcRegex = new RegExp(`${funcName}\\s*\\(([^,)]+),([^)]+)\\)`, 'gi');
    evalExpr = evalExpr.replace(funcRegex, (_, arg1, arg2) => {
      const a = parseFloat(arg1.trim()) || 0;
      const b = parseFloat(arg2.trim()) || 0;
      return funcImpl(a, b);
    });
  }

  try {
    // Sanitize expression for basic math only
    const sanitizedExpr = evalExpr.replace(/[^0-9.+\-*/() ]/g, '');
    // Indirect eval call to avoid Rollup/Vite minifier and scoping warnings
    const result = (0, eval)(sanitizedExpr);
    return isNaN(result) ? 0 : result;
  } catch {
    return '#ERROR!';
  }
};

export function FinancialWorkspaceView() {
  const { user } = useAuth();
  const { addTransaction, updateAsset, walletAssets, assets } = useFinance();

  // Screens
  const [tables, setTables] = useState([]);
  const [activeTableId, setActiveTableId] = useState(null);
  const [activeTable, setActiveTable] = useState(null); // includes rows and columns
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState('Saved'); // 'Saving...', 'Saved', 'Error'

  // Modals / Dropdowns
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTableName, setNewTableName] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [isTransferExpenseOpen, setIsTransferExpenseOpen] = useState(false);
  const [isTransferAssetOpen, setIsTransferAssetOpen] = useState(false);

  // Grid Focus & Edit State
  const [focusedCell, setFocusedCell] = useState(null); // { rowIndex, colId }
  const [editingCell, setEditingCell] = useState(null); // { rowIndex, colId }
  const [selectedRows, setSelectedRows] = useState(new Set()); // rowIds
  const [draggedColId, setDraggedColId] = useState(null);
  const [draggedRowIndex, setDraggedRowIndex] = useState(null);
  const [columnMenuOpen, setColumnMenuOpen] = useState(null); // colId

  // Custom dropdown option input
  const [newDropdownOption, setNewDropdownOption] = useState('');

  // Transfer States
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDesc, setTransferDesc] = useState('');
  const [transferCat, setTransferCat] = useState('Grocery');
  const [transferWalletId, setTransferWalletId] = useState('');
  const [transferAssetId, setTransferAssetId] = useState('');

  // Auto-save debounce timer
  const autoSaveTimerRef = useRef(null);

  // Load tables on mount
  const loadTables = async () => {
    try {
      setLoading(true);
      const data = await api.getWorkspaceTables();
      setTables(data);
    } catch (err) {
      console.error('Error loading tables:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTables();
  }, []);

  // Fetch single table details (columns and rows)
  const openTable = async (id) => {
    try {
      setLoading(true);
      const data = await api.getWorkspaceTable(id);
      setActiveTable(data);
      setActiveTableId(id);
      setSelectedRows(new Set());
      setFocusedCell(null);
      setEditingCell(null);
    } catch (err) {
      console.error('Error opening table:', err);
    } finally {
      setLoading(false);
    }
  };

  const closeTable = () => {
    setActiveTableId(null);
    setActiveTable(null);
    loadTables();
  };

  // Auto-save helper
  const triggerAutoSave = (updatedTable) => {
    setSaveStatus('Saving...');
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);

    autoSaveTimerRef.current = setTimeout(async () => {
      try {
        // First sync table details
        await api.updateWorkspaceTable(updatedTable.id, {
          name: updatedTable.name,
          columns_config: updatedTable.columns_config,
          is_favorite: updatedTable.is_favorite,
          is_pinned: updatedTable.is_pinned,
          is_archived: updatedTable.is_archived
        });

        // Sync rows
        await api.bulkSaveWorkspaceRows(updatedTable.id, updatedTable.rows);
        setSaveStatus('Saved');
      } catch (err) {
        console.error('Auto save error:', err);
        setSaveStatus('Error');
      }
    }, 1000);
  };

  // Table CRUD Actions
  const handleCreateTable = async () => {
    try {
      setLoading(true);
      const newTable = await api.createWorkspaceTable({
        name: newTableName.trim() || undefined,
        templatePreset: selectedTemplate || undefined
      });
      setIsCreateModalOpen(false);
      setNewTableName('');
      setSelectedTemplate('');
      await openTable(newTable.id);
    } catch (err) {
      console.error('Create table error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDuplicateTable = async (id) => {
    try {
      setLoading(true);
      const duplicated = await api.duplicateWorkspaceTable(id);
      await loadTables();
      await openTable(duplicated.id);
    } catch (err) {
      console.error('Duplicate table error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleMetadata = async (field, currentVal) => {
    if (!activeTable) return;
    const updated = {
      ...activeTable,
      [field]: !currentVal
    };
    setActiveTable(updated);
    triggerAutoSave(updated);
  };

  const handleDeleteTable = async (id) => {
    if (!window.confirm('Are you sure you want to delete this table permanently?')) return;
    try {
      setLoading(true);
      await api.deleteWorkspaceTable(id);
      closeTable();
    } catch (err) {
      console.error('Delete table error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Spreadsheet Columns Actions
  const handleAddColumn = () => {
    if (!activeTable) return;
    const newColId = `col_${Date.now()}`;
    const newColumn = {
      id: newColId,
      name: `New Column`,
      type: 'text'
    };
    const updated = {
      ...activeTable,
      columns_config: [...activeTable.columns_config, newColumn]
    };
    setActiveTable(updated);
    triggerAutoSave(updated);
  };

  const handleUpdateColumn = (colId, field, value) => {
    if (!activeTable) return;
    const updatedCols = activeTable.columns_config.map(col => {
      if (col.id === colId) {
        return { ...col, [field]: value };
      }
      return col;
    });
    const updated = {
      ...activeTable,
      columns_config: updatedCols
    };
    setActiveTable(updated);
    triggerAutoSave(updated);
  };

  const handleDeleteColumn = (colId) => {
    if (!activeTable) return;
    if (activeTable.columns_config.length <= 1) {
      alert('A table must have at least one column.');
      return;
    }
    const updatedCols = activeTable.columns_config.filter(col => col.id !== colId);
    // Remove data for this column from all rows
    const updatedRows = activeTable.rows.map(row => {
      const { [colId]: _, ...remainingCells } = row.cells;
      return { ...row, cells: remainingCells };
    });

    const updated = {
      ...activeTable,
      columns_config: updatedCols,
      rows: updatedRows
    };
    setActiveTable(updated);
    triggerAutoSave(updated);
    setColumnMenuOpen(null);
  };

  const handleMoveColumn = (colId, direction) => {
    if (!activeTable) return;
    const cols = [...activeTable.columns_config];
    const idx = cols.findIndex(col => col.id === colId);
    if (idx === -1) return;
    const targetIdx = direction === 'left' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= cols.length) return;

    // Swap columns
    const temp = cols[idx];
    cols[idx] = cols[targetIdx];
    cols[targetIdx] = temp;

    const updated = {
      ...activeTable,
      columns_config: cols
    };
    setActiveTable(updated);
    triggerAutoSave(updated);
    setColumnMenuOpen(null);
  };

  // Spreadsheet Rows Actions
  const handleAddRow = () => {
    if (!activeTable) return;
    const newRowId = `row_${Date.now()}`;
    const newRow = {
      id: newRowId,
      table_id: activeTable.id,
      row_order: activeTable.rows.length,
      cells: {}
    };
    const updated = {
      ...activeTable,
      rows: [...activeTable.rows, newRow]
    };
    setActiveTable(updated);
    triggerAutoSave(updated);

    // Focus new row
    setTimeout(() => {
      setFocusedCell({ rowIndex: updated.rows.length - 1, colId: activeTable.columns_config[0].id });
    }, 100);
  };

  const handleDuplicateRow = (rowIndex) => {
    if (!activeTable) return;
    const srcRow = activeTable.rows[rowIndex];
    const newRowId = `row_${Date.now()}`;
    const newRow = {
      id: newRowId,
      table_id: activeTable.id,
      row_order: rowIndex + 1,
      cells: { ...srcRow.cells }
    };

    const nextRows = [...activeTable.rows];
    nextRows.splice(rowIndex + 1, 0, newRow);

    // Re-index row_orders
    const reindexedRows = nextRows.map((row, idx) => ({
      ...row,
      row_order: idx
    }));

    const updated = {
      ...activeTable,
      rows: reindexedRows
    };
    setActiveTable(updated);
    triggerAutoSave(updated);
  };

  const handleDeleteRow = (rowIndex) => {
    if (!activeTable) return;
    const nextRows = activeTable.rows.filter((_, idx) => idx !== rowIndex);
    const reindexedRows = nextRows.map((row, idx) => ({
      ...row,
      row_order: idx
    }));

    const updated = {
      ...activeTable,
      rows: reindexedRows
    };
    setActiveTable(updated);
    triggerAutoSave(updated);
    setFocusedCell(null);
    setEditingCell(null);
  };

  const handleBulkDeleteRows = () => {
    if (!activeTable || selectedRows.size === 0) return;
    if (!window.confirm(`Delete ${selectedRows.size} selected row(s)?`)) return;

    const nextRows = activeTable.rows.filter(row => !selectedRows.has(row.id));
    const reindexedRows = nextRows.map((row, idx) => ({
      ...row,
      row_order: idx
    }));

    const updated = {
      ...activeTable,
      rows: reindexedRows
    };
    setActiveTable(updated);
    triggerAutoSave(updated);
    setSelectedRows(new Set());
    setFocusedCell(null);
    setEditingCell(null);
  };

  // In-cell cell value updates
  const handleCellUpdate = (rowIndex, colId, value) => {
    if (!activeTable) return;
    const updatedRows = activeTable.rows.map((row, idx) => {
      if (idx === rowIndex) {
        return {
          ...row,
          cells: {
            ...row.cells,
            [colId]: value
          }
        };
      }
      return row;
    });

    const updated = {
      ...activeTable,
      rows: updatedRows
    };
    setActiveTable(updated);
    triggerAutoSave(updated);
  };

  // Keyboard navigation
  const handleKeyDown = (e) => {
    if (!focusedCell || !activeTable) return;
    const { rowIndex, colId } = focusedCell;
    const cols = activeTable.columns_config;
    const colIdx = cols.findIndex(c => c.id === colId);
    const rowCount = activeTable.rows.length;

    // Check if editing cell
    const isEditing = editingCell && editingCell.rowIndex === rowIndex && editingCell.colId === colId;

    if (isEditing) {
      if (e.key === 'Escape') {
        setEditingCell(null);
        e.preventDefault();
      } else if (e.key === 'Enter') {
        setEditingCell(null);
        e.preventDefault();
      }
      return;
    }

    // Grid navigation
    let nextRowIdx = rowIndex;
    let nextColIdx = colIdx;

    if (e.key === 'ArrowUp') {
      nextRowIdx = Math.max(0, rowIndex - 1);
      e.preventDefault();
    } else if (e.key === 'ArrowDown') {
      nextRowIdx = Math.min(rowCount - 1, rowIndex + 1);
      e.preventDefault();
    } else if (e.key === 'ArrowLeft') {
      nextColIdx = Math.max(0, colIdx - 1);
      e.preventDefault();
    } else if (e.key === 'ArrowRight') {
      nextColIdx = Math.min(cols.length - 1, colIdx + 1);
      e.preventDefault();
    } else if (e.key === 'Enter') {
      setEditingCell({ rowIndex, colId });
      e.preventDefault();
    } else if (e.key === 'Tab') {
      if (e.shiftKey) {
        nextColIdx = Math.max(0, colIdx - 1);
      } else {
        nextColIdx = Math.min(cols.length - 1, colIdx + 1);
      }
      e.preventDefault();
    }

    if (nextRowIdx !== rowIndex || nextColIdx !== colIdx) {
      setFocusedCell({ rowIndex: nextRowIdx, colId: cols[nextColIdx].id });
    }
  };

  // Multi-select row checklist
  const handleRowSelectToggle = (rowId) => {
    const nextSelected = new Set(selectedRows);
    if (nextSelected.has(rowId)) {
      nextSelected.delete(rowId);
    } else {
      nextSelected.add(rowId);
    }
    setSelectedRows(nextSelected);
  };

  const handleSelectAllToggle = () => {
    if (!activeTable) return;
    if (selectedRows.size === activeTable.rows.length) {
      setSelectedRows(new Set());
    } else {
      setSelectedRows(new Set(activeTable.rows.map(r => r.id)));
    }
  };

  // Validation engine for cell inputs
  const validateCellValue = (value, type) => {
    if (value === undefined || value === null || value === '') return true;
    if (typeof value === 'string' && value.startsWith('=')) return true; // skip formula validates

    switch (type) {
      case 'number':
      case 'currency':
      case 'percentage':
        return !isNaN(parseFloat(value));
      case 'email':
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
      case 'phone':
        return /^\+?[0-9\s\-()]{7,15}$/.test(value);
      case 'url':
        return /^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([/\w ._-]*)*\/?$/.test(value);
      default:
        return true;
    }
  };

  // Excel / CSV Export methods
  const handleExport = (formatType) => {
    if (!activeTable) return;

    // Build data structure
    const data = activeTable.rows.map(row => {
      const rowObj = {};
      activeTable.columns_config.forEach(col => {
        let val = row.cells[col.id];
        if (typeof val === 'string' && val.startsWith('=')) {
          val = evaluateCell(val, row, activeTable.rows);
        }
        rowObj[col.name] = val !== undefined ? val : '';
      });
      return rowObj;
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, activeTable.name.substring(0, 30));

    if (formatType === 'xlsx') {
      XLSX.writeFile(workbook, `${activeTable.name.replace(/\s+/g, '_')}.xlsx`);
    } else if (formatType === 'csv') {
      const csv = XLSX.utils.sheet_to_csv(worksheet);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `${activeTable.name.replace(/\s+/g, '_')}.csv`);
      link.click();
    }
  };

  // CSV Import parser
  const handleImportCSV = (e) => {
    if (!activeTable || !e.target.files?.length) return;
    const file = e.target.files[0];
    const reader = new FileReader();

    reader.onload = (event) => {
      try {
        const data = new Uint8Array(event.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rowsJson = XLSX.utils.sheet_to_json(sheet, { defval: '' });

        if (rowsJson.length === 0) {
          alert('CSV file is empty.');
          return;
        }

        // Map imported rows to columns
        const cols = activeTable.columns_config;
        const importedRows = rowsJson.map((rowObj, index) => {
          const cells = {};
          // Match keys by name or assign to corresponding index columns
          const keys = Object.keys(rowObj);
          cols.forEach((col, cIdx) => {
            const matchedKey = keys.find(k => k.trim().toLowerCase() === col.name.trim().toLowerCase());
            if (matchedKey) {
              cells[col.id] = rowObj[matchedKey];
            } else if (keys[cIdx]) {
              cells[col.id] = rowObj[keys[cIdx]];
            } else {
              cells[col.id] = '';
            }
          });

          return {
            id: `row_imported_${Date.now()}_${index}`,
            table_id: activeTable.id,
            row_order: activeTable.rows.length + index,
            cells
          };
        });

        const updated = {
          ...activeTable,
          rows: [...activeTable.rows, ...importedRows]
        };
        setActiveTable(updated);
        triggerAutoSave(updated);
      } catch (err) {
        alert('Failed to parse CSV file: ' + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = null; // reset input
  };

  // Print Table
  const handlePrint = () => {
    window.print();
  };

  // Drag & Reorder Actions
  const handleColDragStart = (colId) => {
    setDraggedColId(colId);
  };

  const handleColDragOver = (e, targetColId) => {
    e.preventDefault();
    if (!activeTable || !draggedColId || draggedColId === targetColId) return;

    const cols = [...activeTable.columns_config];
    const srcIdx = cols.findIndex(c => c.id === draggedColId);
    const targetIdx = cols.findIndex(c => c.id === targetColId);

    if (srcIdx === -1 || targetIdx === -1) return;

    // Swap columns array items
    const temp = cols[srcIdx];
    cols[srcIdx] = cols[targetIdx];
    cols[targetIdx] = temp;

    setActiveTable({
      ...activeTable,
      columns_config: cols
    });
  };

  const handleColDragEnd = () => {
    if (activeTable) triggerAutoSave(activeTable);
    setDraggedColId(null);
  };

  const handleRowDragStart = (rowIndex) => {
    setDraggedRowIndex(rowIndex);
  };

  const handleRowDragOver = (e, targetRowIndex) => {
    e.preventDefault();
    if (!activeTable || draggedRowIndex === null || draggedRowIndex === targetRowIndex) return;

    const rows = [...activeTable.rows];
    const temp = rows[draggedRowIndex];
    rows.splice(draggedRowIndex, 1);
    rows.splice(targetRowIndex, 0, temp);

    // Re-index row_orders
    const reindexedRows = rows.map((row, idx) => ({
      ...row,
      row_order: idx
    }));

    setActiveTable({
      ...activeTable,
      rows: reindexedRows
    });
  };

  const handleRowDragEnd = () => {
    if (activeTable) triggerAutoSave(activeTable);
    setDraggedRowIndex(null);
  };

  // Finance Integration Handlers
  const handleTransferToExpenses = async () => {
    if (!activeTable || !transferAmount || isNaN(parseFloat(transferAmount))) {
      alert('Please enter a valid transfer amount.');
      return;
    }

    if (!window.confirm(`Create a new expense transaction of ₹${transferAmount} under "${transferCat}"?`)) return;

    try {
      setLoading(true);
      await addTransaction({
        type: 'expense',
        amount: parseFloat(transferAmount),
        date: format(new Date(), 'yyyy-MM-dd HH:mm:ss'),
        source: 'Financial Workspace',
        description: transferDesc.trim() || `Transferred from Workspace Table: ${activeTable.name}`,
        category: transferCat,
        walletId: transferWalletId || undefined
      });
      alert('Transaction successfully transferred to Expenses.');
      setIsTransferExpenseOpen(false);
      setTransferAmount('');
      setTransferDesc('');
    } catch (err) {
      alert('Failed to add transaction: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTransferToAssets = async () => {
    if (!activeTable || !transferAmount || isNaN(parseFloat(transferAmount))) {
      alert('Please enter a valid transfer amount.');
      return;
    }
    if (!transferAssetId) {
      alert('Please select an asset to transfer values into.');
      return;
    }

    const selectedAsset = assets.find(a => a.id === transferAssetId);
    if (!selectedAsset) return;

    if (!window.confirm(`Add ₹${transferAmount} into Asset: "${selectedAsset.name}"? This will update the asset balance.`)) return;

    try {
      setLoading(true);
      const originalAmount = parseFloat(selectedAsset.amount) || 0;
      const newAmount = originalAmount + parseFloat(transferAmount);

      // Update asset balance
      await updateAsset(transferAssetId, { amount: newAmount });

      // Add audit adjustment transaction
      await addTransaction({
        type: 'adjustment',
        amount: parseFloat(transferAmount),
        date: format(new Date(), 'yyyy-MM-dd HH:mm:ss'),
        source: 'Financial Workspace',
        description: `Transferred from Workspace Table: ${activeTable.name}`,
        category: 'Investment',
        walletId: transferAssetId
      });

      alert('Asset updated and matching adjustment transaction created successfully.');
      setIsTransferAssetOpen(false);
      setTransferAmount('');
      setTransferAssetId('');
    } catch (err) {
      alert('Failed to update asset: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // Dashboard calculations for categories
  const filteredTables = useMemo(() => {
    return tables.filter(t => t.name.toLowerCase().includes(searchQuery.toLowerCase()) && !t.is_archived);
  }, [tables, searchQuery]);

  const favorites = useMemo(() => filteredTables.filter(t => t.is_favorite), [filteredTables]);
  const pinned = useMemo(() => filteredTables.filter(t => t.is_pinned), [filteredTables]);

  // Filter spreadsheet rows
  const [rowSearchQuery, setRowSearchQuery] = useState('');
  const [rowFilterColId, setRowFilterColId] = useState('');
  const [rowFilterValue, setRowFilterValue] = useState('');

  const displayedRows = useMemo(() => {
    if (!activeTable) return [];
    return activeTable.rows.filter(row => {
      // 1. Text Search Filter
      const matchesSearch = Object.values(row.cells).some(val =>
        String(val).toLowerCase().includes(rowSearchQuery.toLowerCase())
      ) || rowSearchQuery === '';

      // 2. Column Specific Filter
      if (rowFilterColId) {
        const val = row.cells[rowFilterColId];
        const filterVal = rowFilterValue.toLowerCase();

        if (filterVal) {
          const matchCol = String(val !== undefined ? val : '').toLowerCase().includes(filterVal);
          return matchesSearch && matchCol;
        }
      }

      return matchesSearch;
    });
  }, [activeTable, rowSearchQuery, rowFilterColId, rowFilterValue]);

  // Formatting helpers inside cells
  const renderCellDisplay = (val, col, row) => {
    const isFormula = typeof val === 'string' && val.startsWith('=');
    const displayVal = isFormula ? evaluateCell(val, row, activeTable.rows) : val;

    if (displayVal === '#ERROR!') {
      return <span className="text-red-500 text-xs font-semibold">{displayVal}</span>;
    }

    if (col.type === 'checkbox') {
      return (
        <input
          type="checkbox"
          checked={Boolean(displayVal)}
          onChange={(e) => handleCellUpdate(activeTable.rows.indexOf(row), col.id, e.target.checked)}
          className="w-4 h-4 rounded border-border text-primary focus:ring-primary/20 bg-background/50 cursor-pointer"
        />
      );
    }

    if (col.type === 'status') {
      const colors = {
        'done': 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
        'paid': 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
        'purchased': 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
        'completed': 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
        'active': 'bg-sky-500/10 text-sky-400 border-sky-500/20',
        'in progress': 'bg-amber-500/10 text-amber-400 border-amber-500/20',
        'todo': 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
        'pending': 'bg-rose-500/10 text-rose-400 border-rose-500/20',
        'cancelled': 'bg-muted/10 text-muted-foreground border-border/30',
        'paused': 'bg-muted/10 text-muted-foreground border-border/30',
        'upcoming': 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
      };
      const text = String(displayVal || '').toLowerCase();
      const badgeStyle = colors[text] || 'bg-muted/10 text-muted-foreground border-border/20';

      return (
        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${badgeStyle}`}>
          {displayVal || '—'}
        </span>
      );
    }

    if (col.type === 'currency') {
      const num = parseFloat(displayVal);
      return isNaN(num) ? '₹0.00' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(num);
    }

    if (col.type === 'percentage') {
      return displayVal !== undefined && displayVal !== '' ? `${displayVal}%` : '0%';
    }

    if (col.type === 'url') {
      return (
        <a
          href={String(displayVal).startsWith('http') ? displayVal : `https://${displayVal}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary hover:underline inline-flex items-center gap-1 text-xs"
        >
          {displayVal} <ExternalLink className="w-3 h-3" />
        </a>
      );
    }

    return String(displayVal || '');
  };

  return (
    <div className="min-h-[80vh] py-6 text-foreground space-y-6">

      {/* 1. Loader overlay */}
      {loading && (
        <div className="fixed inset-0 bg-background/60 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            <span className="text-sm font-semibold text-muted-foreground">Loading workspace...</span>
          </div>
        </div>
      )}

      {/* 2. Top Banner info / Saved state */}
      {!activeTableId && (
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-border/50 pb-6">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-white via-slate-200 to-purple-400 bg-clip-text text-transparent">
              📋 Financial Workspace
            </h1>
            <p className="text-muted-foreground mt-1">
              Organize budgets, track purchases, evaluate investment plans with spreadsheets.
            </p>
          </div>
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search tables..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm bg-card/40 border border-border/50 rounded-xl focus:outline-none focus:border-primary/50"
              />
            </div>
            <Button onClick={() => setIsCreateModalOpen(true)} className="flex items-center gap-2">
              <Plus className="w-4 h-4" /> Create Table
            </Button>
          </div>
        </div>
      )}

      {/* --- DASHBOARD SCREEN --- */}
      {!activeTableId && (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-3 duration-300">

          {/* Pinned list */}
          {pinned.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold flex items-center gap-2 text-purple-400">
                <Pin className="w-4 h-4 fill-purple-400 rotate-45" /> Pinned Tables
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {pinned.map(table => (
                  <Card key={table.id} className="cursor-pointer hover:shadow-lg transition-all" onClick={() => openTable(table.id)}>
                    <CardHeader className="flex flex-row justify-between items-start pb-2">
                      <CardTitle className="text-base font-semibold text-white group-hover:text-primary transition-colors flex items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4 text-primary" /> {table.name}
                      </CardTitle>
                      <button onClick={(e) => { e.stopPropagation(); handleToggleMetadata('is_pinned', table.is_pinned); }} className="text-purple-400 hover:text-white">
                        <Pin className="w-4 h-4 fill-purple-400 rotate-45" />
                      </button>
                    </CardHeader>
                    <CardContent>
                      <div className="text-xs text-muted-foreground flex justify-between items-center mt-4">
                        <span>Cols: {table.columns_config.length}</span>
                        <span>Modified: {format(new Date(table.updated_at), 'dd MMM yyyy')}</span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Favorites list */}
          {favorites.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold flex items-center gap-2 text-amber-400">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" /> Favorites
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {favorites.map(table => (
                  <Card key={table.id} className="cursor-pointer hover:shadow-lg transition-all" onClick={() => openTable(table.id)}>
                    <CardHeader className="flex flex-row justify-between items-start pb-2">
                      <CardTitle className="text-base font-semibold text-white group-hover:text-primary transition-colors flex items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4 text-primary" /> {table.name}
                      </CardTitle>
                      <button onClick={(e) => { e.stopPropagation(); handleToggleMetadata('is_favorite', table.is_favorite); }} className="text-amber-400 hover:text-white">
                        <Star className="w-4 h-4 fill-amber-400" />
                      </button>
                    </CardHeader>
                    <CardContent>
                      <div className="text-xs text-muted-foreground flex justify-between items-center mt-4">
                        <span>Cols: {table.columns_config.length}</span>
                        <span>Modified: {format(new Date(table.updated_at), 'dd MMM yyyy')}</span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* All Workspace Tables */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-white">Recent Workspaces</h2>

            {filteredTables.length === 0 ? (
              <div className="border border-dashed border-border/50 rounded-2xl p-12 text-center flex flex-col items-center justify-center gap-4 bg-card/10">
                <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center text-primary">
                  <FolderOpen className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-white">No active tables found</h3>
                  <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                    Create a blank table or launch a quick preset template to get started with financial spreadsheet planners.
                  </p>
                </div>
                <Button onClick={() => setIsCreateModalOpen(true)} className="mt-2">
                  Create Table
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {filteredTables.map(table => (
                  <Card key={table.id} className="cursor-pointer hover:shadow-lg transition-all" onClick={() => openTable(table.id)}>
                    <CardHeader className="flex flex-row justify-between items-start pb-2">
                      <CardTitle className="text-base font-semibold text-white group-hover:text-primary transition-colors flex items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4 text-primary" /> {table.name}
                      </CardTitle>
                      <div className="flex gap-2">
                        <button onClick={(e) => { e.stopPropagation(); openTable(table.id); }} className="text-muted-foreground hover:text-white">
                          <FolderOpen className="w-4 h-4" />
                        </button>
                        <button onClick={(e) => { e.stopPropagation(); handleToggleMetadata('is_favorite', table.is_favorite); }} className="text-muted-foreground hover:text-amber-400">
                          <Star className={`w-4 h-4 ${table.is_favorite ? 'fill-amber-400 text-amber-400' : ''}`} />
                        </button>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <p className="text-xs text-muted-foreground mt-1">
                        Dynamic columns config with flexible calculations.
                      </p>
                      <div className="text-xs text-muted-foreground flex justify-between items-center mt-6">
                        <span>Cols: {table.columns_config.length}</span>
                        <span>Modified: {format(new Date(table.updated_at), 'dd MMM yyyy')}</span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Templates Preset Section */}
          <div className="space-y-4 pt-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-400" /> Start from Premium Presets
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <Card
                className="cursor-pointer border-purple-500/20 hover:border-purple-500/50 bg-gradient-to-br from-card/30 to-purple-950/20"
                onClick={() => { setSelectedTemplate('grocery'); setIsCreateModalOpen(true); }}
              >
                <CardHeader>
                  <CardTitle className="text-sm font-bold text-purple-300">Grocery Tracker</CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Track domestic food bills. Compiles quantities, prices, and sum calculations instantly.
                </CardContent>
              </Card>

              <Card
                className="cursor-pointer border-purple-500/20 hover:border-purple-500/50 bg-gradient-to-br from-card/30 to-purple-950/20"
                onClick={() => { setSelectedTemplate('travel'); setIsCreateModalOpen(true); }}
              >
                <CardHeader>
                  <CardTitle className="text-sm font-bold text-sky-300">Travel Budget</CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Organize holiday expenses. Projects estimates vs actuals and computes variances.
                </CardContent>
              </Card>

              <Card
                className="cursor-pointer border-purple-500/20 hover:border-purple-500/50 bg-gradient-to-br from-card/30 to-purple-950/20"
                onClick={() => { setSelectedTemplate('emi'); setIsCreateModalOpen(true); }}
              >
                <CardHeader>
                  <CardTitle className="text-sm font-bold text-emerald-300">EMI Planner</CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Calculate monthly EMI payments using principal, rate, and tenure math formulas.
                </CardContent>
              </Card>

              <Card
                className="cursor-pointer border-purple-500/20 hover:border-purple-500/50 bg-gradient-to-br from-card/30 to-purple-950/20"
                onClick={() => { setSelectedTemplate('subscription'); setIsCreateModalOpen(true); }}
              >
                <CardHeader>
                  <CardTitle className="text-sm font-bold text-amber-300">Subscription Tracker</CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Track recurring software renewals, costs, billing intervals, and methods.
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* --- SPREADSHEET SCREEN --- */}
      {activeTableId && activeTable && (
        <div className="space-y-4 animate-in fade-in zoom-in-95 duration-200" onKeyDown={handleKeyDown}>

          {/* A. Toolbar Header */}
          <div className="flex flex-col gap-4 border-b border-border/50 pb-4">

            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              {/* Table Name (editable on double click) */}
              <div className="flex items-center gap-3">
                <button onClick={closeTable} className="w-8 h-8 rounded-lg bg-card border border-border/50 hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-white transition-colors">
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={activeTable.name}
                    onChange={(e) => {
                      const updated = { ...activeTable, name: e.target.value };
                      setActiveTable(updated);
                      triggerAutoSave(updated);
                    }}
                    className="text-2xl font-black bg-transparent border-b border-transparent hover:border-border focus:border-primary focus:outline-none text-white px-1 py-0.5 rounded transition-all w-64 md:w-80"
                  />

                  {/* Status Banner */}
                  <span className={`px-2 py-0.5 rounded text-xs font-medium border flex items-center gap-1.5 ${
                    saveStatus === 'Saving...' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                    saveStatus === 'Saved' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                    'bg-rose-500/10 text-rose-400 border-rose-500/20'
                  }`}>
                    {saveStatus === 'Saving...' && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />}
                    {saveStatus === 'Saved' && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                    {saveStatus}
                  </span>
                </div>
              </div>

              {/* Pin, Favorite, Duplicate, Delete buttons */}
              <div className="flex items-center gap-2 w-full md:w-auto">
                <button
                  onClick={() => handleToggleMetadata('is_pinned', activeTable.is_pinned)}
                  title="Pin Table"
                  className={`w-9 h-9 rounded-lg border border-border/50 flex items-center justify-center transition-all ${
                    activeTable.is_pinned ? 'bg-purple-500/10 text-purple-400 border-purple-500/30' : 'text-muted-foreground hover:text-white hover:bg-muted'
                  }`}
                >
                  <Pin className={`w-4 h-4 ${activeTable.is_pinned ? 'fill-purple-400 rotate-45' : ''}`} />
                </button>

                <button
                  onClick={() => handleToggleMetadata('is_favorite', activeTable.is_favorite)}
                  title="Favorite Table"
                  className={`w-9 h-9 rounded-lg border border-border/50 flex items-center justify-center transition-all ${
                    activeTable.is_favorite ? 'bg-amber-500/10 text-amber-400 border-amber-500/30' : 'text-muted-foreground hover:text-white hover:bg-muted'
                  }`}
                >
                  <Star className={`w-4 h-4 ${activeTable.is_favorite ? 'fill-amber-400 text-amber-400' : ''}`} />
                </button>

                <button
                  onClick={() => handleDuplicateTable(activeTable.id)}
                  title="Duplicate Table"
                  className="w-9 h-9 rounded-lg border border-border/50 text-muted-foreground hover:text-white hover:bg-muted flex items-center justify-center transition-colors"
                >
                  <Copy className="w-4 h-4" />
                </button>

                <button
                  onClick={() => handleToggleMetadata('is_archived', activeTable.is_archived)}
                  title="Archive Table"
                  className="w-9 h-9 rounded-lg border border-border/50 text-muted-foreground hover:text-white hover:bg-muted flex items-center justify-center transition-colors"
                >
                  <Archive className="w-4 h-4" />
                </button>

                <button
                  onClick={() => handleDeleteTable(activeTable.id)}
                  title="Delete Table"
                  className="w-9 h-9 rounded-lg border border-destructive/20 text-destructive hover:bg-destructive/10 flex items-center justify-center transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* B. Action Buttons & Import/Export */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-card/20 p-3 rounded-xl border border-border/50">
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={handleAddRow} size="sm" className="flex items-center gap-1 bg-primary text-white">
                  <Plus className="w-3.5 h-3.5" /> Row
                </Button>
                <Button onClick={handleAddColumn} size="sm" variant="outline" className="flex items-center gap-1 text-white border-border/50 hover:bg-primary/10">
                  <Plus className="w-3.5 h-3.5" /> Column
                </Button>

                {selectedRows.size > 0 && (
                  <Button onClick={handleBulkDeleteRows} size="sm" variant="destructive" className="flex items-center gap-1">
                    <Trash2 className="w-3.5 h-3.5" /> Delete Selected ({selectedRows.size})
                  </Button>
                )}

                <div className="h-6 w-px bg-border/50 mx-2 hidden md:block" />

                {/* Optional Financial Integrations */}
                <Button
                  onClick={() => setIsTransferExpenseOpen(true)}
                  size="sm"
                  variant="outline"
                  className="flex items-center gap-1 border-emerald-500/20 text-emerald-400 bg-emerald-500/5 hover:bg-emerald-500/10 hover:border-emerald-500/30"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Transfer to Expenses
                </Button>
                <Button
                  onClick={() => setIsTransferAssetOpen(true)}
                  size="sm"
                  variant="outline"
                  className="flex items-center gap-1 border-purple-500/20 text-purple-400 bg-purple-500/5 hover:bg-purple-500/10 hover:border-purple-500/30"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Transfer to Assets
                </Button>
              </div>

              {/* Data Import / Export */}
              <div className="flex items-center gap-2">
                <label className="h-9 px-3 rounded-lg border border-border/50 bg-background/50 hover:bg-primary/10 hover:border-primary/50 text-white cursor-pointer text-xs font-semibold flex items-center gap-1.5 transition-colors">
                  <Upload className="w-3.5 h-3.5" /> Import CSV
                  <input
                    type="file"
                    accept=".csv"
                    onChange={handleImportCSV}
                    className="hidden"
                  />
                </label>

                <div className="relative group">
                  <Button variant="outline" size="sm" className="flex items-center gap-1 text-white border-border/50">
                    <Download className="w-3.5 h-3.5" /> Export <ChevronDown className="w-3 h-3" />
                  </Button>
                  <div className="absolute right-0 mt-1 w-32 bg-card border border-border/50 rounded-lg shadow-xl hidden group-hover:block z-30">
                    <button onClick={() => handleExport('xlsx')} className="w-full text-left px-3 py-2 text-xs text-muted-foreground hover:text-white hover:bg-muted transition-colors">
                      Excel (.xlsx)
                    </button>
                    <button onClick={() => handleExport('csv')} className="w-full text-left px-3 py-2 text-xs text-muted-foreground hover:text-white hover:bg-muted transition-colors">
                      CSV (.csv)
                    </button>
                  </div>
                </div>

                <Button onClick={handlePrint} size="sm" variant="outline" className="text-white border-border/50">
                  <Printer className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            {/* C. Row Filters Bar */}
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Filter spreadsheet content..."
                  value={rowSearchQuery}
                  onChange={(e) => setRowSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs bg-card/30 border border-border/50 rounded-lg focus:outline-none focus:border-primary/50"
                />
              </div>
              <div className="flex gap-2">
                <select
                  value={rowFilterColId}
                  onChange={(e) => { setRowFilterColId(e.target.value); setRowFilterValue(''); }}
                  className="bg-card border border-border/50 rounded-lg px-3 py-2 text-xs text-muted-foreground focus:outline-none"
                >
                  <option value="">No Filter Column</option>
                  {activeTable.columns_config.map(col => (
                    <option key={col.id} value={col.id}>{col.name}</option>
                  ))}
                </select>
                {rowFilterColId && (
                  <input
                    type="text"
                    placeholder="Value..."
                    value={rowFilterValue}
                    onChange={(e) => setRowFilterValue(e.target.value)}
                    className="bg-card border border-border/50 rounded-lg px-3 py-2 text-xs text-muted-foreground focus:outline-none w-32"
                  />
                )}
              </div>
            </div>
          </div>

          {/* D. Main Spreadsheet Grid Wrapper */}
          <div className="w-full overflow-x-auto border border-border/50 rounded-2xl bg-card/25 backdrop-blur-md max-h-[500px]">
            <table className="min-w-full border-collapse select-none text-left table-fixed">

              {/* Headers */}
              <thead className="sticky top-0 bg-card/85 backdrop-blur-xl border-b border-border/50 z-20">
                <tr>
                  {/* Select All Checkbox */}
                  <th className="w-12 text-center p-3 border-r border-border/20">
                    <input
                      type="checkbox"
                      checked={activeTable.rows.length > 0 && selectedRows.size === activeTable.rows.length}
                      onChange={handleSelectAllToggle}
                      className="w-4 h-4 rounded border-border text-primary focus:ring-primary/20 bg-background/50 cursor-pointer"
                    />
                  </th>
                  {/* Row drag & Index */}
                  <th className="w-12 text-center p-3 text-xs font-semibold text-muted-foreground border-r border-border/20">
                    #
                  </th>

                  {/* Dynamic Headers */}
                  {activeTable.columns_config.map((col, index) => (
                    <th
                      key={col.id}
                      draggable
                      onDragStart={() => handleColDragStart(col.id)}
                      onDragOver={(e) => handleColDragOver(e, col.id)}
                      onDragEnd={handleColDragEnd}
                      className="p-3 text-xs font-semibold text-white border-r border-border/20 relative group cursor-grab active:cursor-grabbing hover:bg-muted/30 transition-all select-none"
                      style={{ width: col.width ? `${col.width}px` : '180px' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        {/* Header text / Rename Input */}
                        <input
                          type="text"
                          value={col.name}
                          onChange={(e) => handleUpdateColumn(col.id, 'name', e.target.value)}
                          className="bg-transparent border-b border-transparent hover:border-border focus:border-primary focus:outline-none text-white text-xs font-semibold py-0.5 w-full"
                        />

                        {/* Settings menu dropdown */}
                        <div className="relative">
                          <button
                            onClick={() => setColumnMenuOpen(columnMenuOpen === col.id ? null : col.id)}
                            className="text-muted-foreground hover:text-white opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded transition-all"
                          >
                            <Settings className="w-3.5 h-3.5" />
                          </button>

                          {columnMenuOpen === col.id && (
                            <div className="absolute right-0 mt-2 w-48 bg-card border border-border/50 rounded-xl shadow-2xl p-2 z-30 text-left">
                              <span className="text-[10px] uppercase font-bold text-muted-foreground px-2 pb-1.5 block border-b border-border/20">
                                Column Settings
                              </span>

                              {/* Data type selector */}
                              <div className="p-1">
                                <label className="text-[10px] text-muted-foreground block py-1 font-semibold">Data Type</label>
                                <select
                                  value={col.type}
                                  onChange={(e) => handleUpdateColumn(col.id, 'type', e.target.value)}
                                  className="w-full bg-background border border-border/50 rounded px-2 py-1 text-xs text-white focus:outline-none"
                                >
                                  <option value="text">Text</option>
                                  <option value="number">Number</option>
                                  <option value="currency">Currency (₹)</option>
                                  <option value="percentage">Percentage</option>
                                  <option value="date">Date</option>
                                  <option value="time">Time</option>
                                  <option value="checkbox">Checkbox</option>
                                  <option value="dropdown">Dropdown</option>
                                  <option value="status">Status Badge</option>
                                  <option value="email">Email</option>
                                  <option value="phone">Phone</option>
                                  <option value="url">URL Link</option>
                                  <option value="long_notes">Long Notes</option>
                                  <option value="formula">Formula</option>
                                </select>
                              </div>

                              {/* Dropdown Options manager */}
                              {(col.type === 'dropdown' || col.type === 'status') && (
                                <div className="p-1 border-t border-border/20">
                                  <label className="text-[10px] text-muted-foreground block py-1 font-semibold">List Options</label>
                                  <div className="flex gap-1">
                                    <input
                                      type="text"
                                      placeholder="Add..."
                                      value={newDropdownOption}
                                      onChange={(e) => setNewDropdownOption(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' && newDropdownOption.trim()) {
                                          const prevOptions = col.options || [];
                                          handleUpdateColumn(col.id, 'options', [...prevOptions, newDropdownOption.trim()]);
                                          setNewDropdownOption('');
                                          e.stopPropagation();
                                          e.preventDefault();
                                        }
                                      }}
                                      className="w-full bg-background border border-border/50 rounded px-1.5 py-0.5 text-xs text-white"
                                    />
                                  </div>
                                  <div className="flex flex-wrap gap-1 mt-1 max-h-16 overflow-y-auto">
                                    {(col.options || []).map(opt => (
                                      <span key={opt} className="px-1.5 py-0.5 rounded bg-muted/65 text-[10px] text-white flex items-center gap-1 border border-border/20">
                                        {opt}
                                        <button
                                          onClick={() => handleUpdateColumn(col.id, 'options', col.options.filter(o => o !== opt))}
                                          className="text-red-400 hover:text-white"
                                        >
                                          ×
                                        </button>
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Formula Settings */}
                              {col.type === 'formula' && (
                                <div className="p-1 border-t border-border/20">
                                  <label className="text-[10px] text-muted-foreground block py-1 font-semibold">Formula Expression</label>
                                  <input
                                    type="text"
                                    placeholder="col_qty * col_price"
                                    value={col.formula || ''}
                                    onChange={(e) => handleUpdateColumn(col.id, 'formula', e.target.value)}
                                    className="w-full bg-background border border-border/50 rounded px-1.5 py-1 text-xs text-white"
                                  />
                                  <span className="text-[9px] text-muted-foreground block py-0.5 leading-tight">
                                    Use column IDs to run math (e.g. `col_qty * col_price`)
                                  </span>
                                </div>
                              )}

                              {/* Column resize settings */}
                              <div className="p-1 border-t border-border/20">
                                <label className="text-[10px] text-muted-foreground block py-1 font-semibold">Column Width</label>
                                <input
                                  type="number"
                                  min="80"
                                  max="500"
                                  value={col.width || 180}
                                  onChange={(e) => handleUpdateColumn(col.id, 'width', parseInt(e.target.value) || 180)}
                                  className="w-full bg-background border border-border/50 rounded px-1.5 py-1 text-xs text-white"
                                />
                              </div>

                              <div className="p-1 border-t border-border/20 flex flex-col gap-1">
                                <button onClick={() => handleMoveColumn(col.id, 'left')} disabled={index === 0} className="w-full text-left px-2 py-1 text-xs hover:bg-muted text-muted-foreground hover:text-white rounded disabled:opacity-50">
                                  Move Left
                                </button>
                                <button onClick={() => handleMoveColumn(col.id, 'right')} disabled={index === activeTable.columns_config.length - 1} className="w-full text-left px-2 py-1 text-xs hover:bg-muted text-muted-foreground hover:text-white rounded disabled:opacity-50">
                                  Move Right
                                </button>
                                <button onClick={() => handleDeleteColumn(col.id)} className="w-full text-left px-2 py-1 text-xs hover:bg-destructive/20 text-destructive rounded mt-1 border-t border-border/20 pt-1">
                                  Delete Column
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Column Resize Handle */}
                      <div
                        onMouseDown={(e) => {
                          const startX = e.clientX;
                          const startWidth = col.width || 180;
                          const doDrag = (moveEvent) => {
                            const newWidth = Math.max(80, startWidth + (moveEvent.clientX - startX));
                            handleUpdateColumn(col.id, 'width', newWidth);
                          };
                          const stopDrag = () => {
                            document.removeEventListener('mousemove', doDrag);
                            document.removeEventListener('mouseup', stopDrag);
                          };
                          document.addEventListener('mousemove', doDrag);
                          document.addEventListener('mouseup', stopDrag);
                        }}
                        className="absolute right-0 top-0 bottom-0 w-1 bg-transparent hover:bg-primary/50 cursor-col-resize z-10"
                      />
                    </th>
                  ))}
                </tr>
              </thead>

              {/* Rows */}
              <tbody>
                {displayedRows.length === 0 ? (
                  <tr>
                    <td colSpan={activeTable.columns_config.length + 2} className="p-8 text-center text-muted-foreground text-xs">
                      No rows match filters or table is empty. Click "+ Row" to insert data.
                    </td>
                  </tr>
                ) : (
                  displayedRows.map((row, rowIndex) => (
                    <tr
                      key={row.id}
                      draggable={draggedColId === null}
                      onDragStart={() => handleRowDragStart(rowIndex)}
                      onDragOver={(e) => handleRowDragOver(e, rowIndex)}
                      onDragEnd={handleRowDragEnd}
                      className={`border-b border-border/10 hover:bg-muted/10 transition-colors ${
                        selectedRows.has(row.id) ? 'bg-primary/5 border-l-2 border-l-primary' : ''
                      }`}
                    >
                      {/* Checklist cell */}
                      <td className="text-center p-3 border-r border-border/10">
                        <input
                          type="checkbox"
                          checked={selectedRows.has(row.id)}
                          onChange={() => handleRowSelectToggle(row.id)}
                          className="w-4 h-4 rounded border-border text-primary focus:ring-primary/20 bg-background/50 cursor-pointer"
                        />
                      </td>

                      {/* Row drag handle & order */}
                      <td className="text-center p-3 text-xs text-muted-foreground border-r border-border/10 cursor-grab active:cursor-grabbing font-medium select-none">
                        {rowIndex + 1}
                      </td>

                      {/* Cell renderers */}
                      {activeTable.columns_config.map(col => {
                        const cellValue = row.cells[col.id];
                        const isFocused = focusedCell && focusedCell.rowIndex === rowIndex && focusedCell.colId === col.id;
                        const isEditing = editingCell && editingCell.rowIndex === rowIndex && editingCell.colId === col.id;
                        const isValid = validateCellValue(cellValue, col.type);

                        return (
                          <td
                            key={col.id}
                            onClick={() => setFocusedCell({ rowIndex, colId: col.id })}
                            onDoubleClick={() => {
                              if (col.type !== 'checkbox') {
                                setEditingCell({ rowIndex, colId: col.id });
                              }
                            }}
                            className={`p-1.5 border-r border-border/10 align-middle transition-all relative ${
                              isFocused ? 'ring-1 ring-primary z-10' : ''
                            } ${!isValid ? 'bg-rose-500/5 ring-1 ring-rose-500/40' : ''}`}
                            style={{ width: col.width ? `${col.width}px` : '180px' }}
                          >

                            {/* Validation warning */}
                            {!isValid && (
                              <div className="absolute right-2 top-2 text-rose-400" title={`Invalid value for type: ${col.type}`}>
                                <AlertCircle className="w-3.5 h-3.5" />
                              </div>
                            )}

                            {/* Editing mode input */}
                            {isEditing ? (
                              col.type === 'dropdown' || col.type === 'status' ? (
                                <select
                                  value={cellValue || ''}
                                  onChange={(e) => handleCellUpdate(rowIndex, col.id, e.target.value)}
                                  onBlur={() => setEditingCell(null)}
                                  autoFocus
                                  className="w-full bg-background border border-primary rounded px-2 py-1 text-xs text-white focus:outline-none"
                                >
                                  <option value="">— Select —</option>
                                  {(col.options || []).map(opt => (
                                    <option key={opt} value={opt}>{opt}</option>
                                  ))}
                                </select>
                              ) : col.type === 'long_notes' ? (
                                <textarea
                                  value={cellValue || ''}
                                  onChange={(e) => handleCellUpdate(rowIndex, col.id, e.target.value)}
                                  onBlur={() => setEditingCell(null)}
                                  autoFocus
                                  rows={3}
                                  className="w-full bg-background border border-primary rounded px-2 py-1 text-xs text-white focus:outline-none resize-y"
                                />
                              ) : col.type === 'date' ? (
                                <input
                                  type="date"
                                  value={cellValue || ''}
                                  onChange={(e) => handleCellUpdate(rowIndex, col.id, e.target.value)}
                                  onBlur={() => setEditingCell(null)}
                                  autoFocus
                                  className="w-full bg-background border border-primary rounded px-2 py-1 text-xs text-white focus:outline-none"
                                />
                              ) : col.type === 'time' ? (
                                <input
                                  type="time"
                                  value={cellValue || ''}
                                  onChange={(e) => handleCellUpdate(rowIndex, col.id, e.target.value)}
                                  onBlur={() => setEditingCell(null)}
                                  autoFocus
                                  className="w-full bg-background border border-primary rounded px-2 py-1 text-xs text-white focus:outline-none"
                                />
                              ) : (
                                <input
                                  type="text"
                                  value={cellValue || ''}
                                  onChange={(e) => handleCellUpdate(rowIndex, col.id, e.target.value)}
                                  onBlur={() => setEditingCell(null)}
                                  autoFocus
                                  placeholder={col.type === 'formula' ? '=SUM(col_id)' : ''}
                                  className="w-full bg-background border border-primary rounded px-2 py-1 text-xs text-white focus:outline-none"
                                />
                              )
                            ) : (
                              /* Standard render display */
                              <div className="w-full h-8 px-2 flex items-center text-xs overflow-hidden text-ellipsis whitespace-nowrap text-white font-medium">
                                {renderCellDisplay(cellValue, col, row)}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* E. Totals Summary Footer Row */}
          <div className="flex flex-col md:flex-row justify-between items-center bg-card/10 border border-border/50 rounded-xl p-4 gap-4">
            <div className="text-xs text-muted-foreground flex flex-wrap gap-4">
              <span>Total Rows: {activeTable.rows.length}</span>
              <span>Filtered Rows: {displayedRows.length}</span>
            </div>

            {/* Quick Math aggregates summary */}
            <div className="flex gap-4">
              {activeTable.columns_config
                .filter(col => col.type === 'number' || col.type === 'currency')
                .map(col => {
                  const total = activeTable.rows
                    .map(r => {
                      const val = r.cells[col.id];
                      // Solve formula cells if any
                      const resolved = (typeof val === 'string' && val.startsWith('=')) ? 0 : parseFloat(val);
                      return resolved;
                    })
                    .filter(v => !isNaN(v))
                    .reduce((sum, v) => sum + v, 0);

                  return (
                    <div key={col.id} className="text-xs bg-muted/30 px-3 py-1.5 rounded-lg border border-border/20 flex gap-2">
                      <span className="text-muted-foreground">{col.name} SUM:</span>
                      <span className="text-white font-bold">
                        {col.type === 'currency'
                          ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(total)
                          : total}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* --- CREATE TABLE MODAL --- */}
      <Modal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} title="Create New Workspace Table">
        <div className="space-y-4 pt-2">
          <div>
            <label className="text-xs text-muted-foreground block pb-1.5 font-semibold">Table Title</label>
            <input
              type="text"
              placeholder="e.g. Travel Budget, Office Expenses"
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              className="w-full bg-background border border-border/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary/50"
            />
          </div>

          <div>
            <label className="text-xs text-muted-foreground block pb-1.5 font-semibold">Start from Template (Optional)</label>
            <select
              value={selectedTemplate}
              onChange={(e) => setSelectedTemplate(e.target.value)}
              className="w-full bg-background border border-border/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none"
            >
              <option value="">Blank Table (Custom layout)</option>
              <option value="grocery">Grocery Tracker Template</option>
              <option value="travel">Travel Budget Template</option>
              <option value="emi">EMI Loan Planner Template</option>
              <option value="subscription">Subscription Renewal Tracker Template</option>
              <option value="investment">Investment Portfolio Ideas Template</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button variant="outline" onClick={() => setIsCreateModalOpen(false)} className="text-white border-border/50">
              Cancel
            </Button>
            <Button onClick={handleCreateTable}>
              Create Workspace
            </Button>
          </div>
        </div>
      </Modal>

      {/* --- INTEGRATION: TRANSFER EXPENSE MODAL --- */}
      <Modal isOpen={isTransferExpenseOpen} onClose={() => setIsTransferExpenseOpen(false)} title="Transfer Workspace total to Expenses">
        <div className="space-y-4 pt-2">
          <p className="text-xs text-muted-foreground">
            Automatically create an Expense transaction inside your main wallet books using calculations from this table.
          </p>

          <div>
            <label className="text-xs text-muted-foreground block pb-1.5 font-semibold">Amount (₹)</label>
            <input
              type="number"
              placeholder="0.00"
              value={transferAmount}
              onChange={(e) => setTransferAmount(e.target.value)}
              className="w-full bg-background border border-border/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary/50"
            />
          </div>

          <div>
            <label className="text-xs text-muted-foreground block pb-1.5 font-semibold">Description / Notes</label>
            <input
              type="text"
              placeholder="e.g. Milk & Veggies list"
              value={transferDesc}
              onChange={(e) => setTransferDesc(e.target.value)}
              className="w-full bg-background border border-border/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary/50"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-muted-foreground block pb-1.5 font-semibold">Category</label>
              <select
                value={transferCat}
                onChange={(e) => setTransferCat(e.target.value)}
                className="w-full bg-background border border-border/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none"
              >
                <option value="Grocery">Grocery</option>
                <option value="Travel">Travel</option>
                <option value="Bills & Utilities">Bills & Utilities</option>
                <option value="Shopping">Shopping</option>
                <option value="Entertainment">Entertainment</option>
                <option value="Office">Office Expenses</option>
                <option value="Food & Dining">Food & Dining</option>
                <option value="Investment">Investment</option>
                <option value="Others">Others</option>
              </select>
            </div>

            <div>
              <label className="text-xs text-muted-foreground block pb-1.5 font-semibold">Wallet Source</label>
              <select
                value={transferWalletId}
                onChange={(e) => setTransferWalletId(e.target.value)}
                className="w-full bg-background border border-border/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none"
              >
                <option value="">Default Wallet</option>
                {walletAssets.map(asset => (
                  <option key={asset.id} value={asset.id}>{asset.name} (₹{asset.balance})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button variant="outline" onClick={() => setIsTransferExpenseOpen(false)} className="text-white border-border/50">
              Cancel
            </Button>
            <Button onClick={handleTransferToExpenses} className="bg-emerald-600 hover:bg-emerald-500 text-white">
              Confirm Transfer
            </Button>
          </div>
        </div>
      </Modal>

      {/* --- INTEGRATION: TRANSFER ASSET MODAL --- */}
      <Modal isOpen={isTransferAssetOpen} onClose={() => setIsTransferAssetOpen(false)} title="Transfer Workspace value to Assets">
        <div className="space-y-4 pt-2">
          <p className="text-xs text-muted-foreground">
            Update the balance of an Asset wallet (e.g. Mutual Funds, Bank savings) with investment data compiled in this table.
          </p>

          <div>
            <label className="text-xs text-muted-foreground block pb-1.5 font-semibold">Increment Amount (₹)</label>
            <input
              type="number"
              placeholder="0.00"
              value={transferAmount}
              onChange={(e) => setTransferAmount(e.target.value)}
              className="w-full bg-background border border-border/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary/50"
            />
          </div>

          <div>
            <label className="text-xs text-muted-foreground block pb-1.5 font-semibold">Target Asset Wallet</label>
            <select
              value={transferAssetId}
              onChange={(e) => setTransferAssetId(e.target.value)}
              className="w-full bg-background border border-border/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none"
            >
              <option value="">— Select Target Asset —</option>
              {walletAssets.map(asset => (
                <option key={asset.id} value={asset.id}>{asset.name} (Current: ₹{asset.balance})</option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button variant="outline" onClick={() => setIsTransferAssetOpen(false)} className="text-white border-border/50">
              Cancel
            </Button>
            <Button onClick={handleTransferToAssets} className="bg-purple-600 hover:bg-purple-500 text-white">
              Confirm Asset Transfer
            </Button>
          </div>
        </div>
      </Modal>

    </div>
  );
}
