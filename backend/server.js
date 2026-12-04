import express from 'express';
import cors from 'cors';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { pool, initializeDatabase } from './db.js';

dotenv.config({ override: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in the backend environment.');
}

function dbErrorMessage(error) {
  if (error?.code === 'ENOTFOUND' || error?.code === 'ECONNREFUSED' || error?.code === 'ETIMEDOUT') {
    return 'Cannot reach the database. Check your internet connection and DB settings in backend/.env.';
  }
  return 'Server error. Please try again.';
}

const allowedOrigins = [
  'http://localhost:5173',
  'https://harpreetsingh79005.github.io',
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const isLocalhost = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
      const ok = isLocalhost || allowedOrigins.some(
        (allowed) => origin === allowed || origin.startsWith(`${allowed}/`)
      );
      callback(null, ok);
    },
  })
);
app.use(express.json());

// Initialize the database on startup
initializeDatabase();

// Middleware to verify JWT token
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: 'Access denied. No token provided.' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token.' });
    req.user = user;
    next();
  });
};

// --- Routes ---

app.get('/', (_req, res) => {
  res.json({
    ok: true,
    service: 'finance-tracker-api',
    health: '/api/health',
    version: '2',
  });
});

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, service: 'finance-tracker-api', database: 'connected' });
  } catch (error) {
    res.status(503).json({ ok: false, error: 'Database unavailable' });
  }
});

// Register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    // Check if user already exists
    const [existingUsers] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existingUsers.length > 0) {
      return res.status(400).json({ error: 'User with this email already exists.' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);
    
    const userId = crypto.randomUUID();

    // Insert user into DB
    await pool.query(
      'INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)',
      [userId, email, passwordHash]
    );

    // Insert default assets
    const defaultAssets = [
      { id: crypto.randomUUID(), name: 'Account Balance', type: 'bank' },
      { id: crypto.randomUUID(), name: 'Wallet (Cash)', type: 'cash' },
      { id: crypto.randomUUID(), name: 'Coins', type: 'coins' },
      { id: crypto.randomUUID(), name: 'Stocks', type: 'investment' },
      { id: crypto.randomUUID(), name: 'Mutual Funds', type: 'investment' }
    ];

    for (const asset of defaultAssets) {
      await pool.query(
        'INSERT INTO assets (id, user_id, name, type, amount) VALUES (?, ?, ?, ?, 0)',
        [asset.id, userId, asset.name, asset.type]
      );
    }

    // Generate JWT
    const token = jwt.sign({ id: userId, email }, JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({ token, user: { id: userId, email, monthly_budget: 0.00, theme: 'dark' } });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: dbErrorMessage(error) });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    // Find user by email
    const [users] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    const user = users[0];

    if (!user) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    // Compare passwords
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    // Generate JWT
    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });

    res.status(200).json({ token, user: { id: user.id, email: user.email, monthly_budget: user.monthly_budget, theme: user.theme } });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: dbErrorMessage(error) });
  }
});

// Get Current User (Me)
app.get('/api/auth/me', authenticateToken, async (req, res) => {
  try {
    const [users] = await pool.query('SELECT id, email, monthly_budget, theme, created_at FROM users WHERE id = ?', [req.user.id]);
    const user = users[0];

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    res.status(200).json({ user });
  } catch (error) {
    console.error('Fetch user error:', error);
    res.status(500).json({ error: 'Server error fetching user details.' });
  }
});

// --- Transactions ---

// Get monthly stats
app.get('/api/transactions/monthly', authenticateToken, async (req, res) => {
  try {
    const query = `
      SELECT 
        DATE_FORMAT(date, '%Y-%m') as month,
        SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as total_income,
        SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as total_expense
      FROM transactions
      WHERE user_id = ?
      GROUP BY DATE_FORMAT(date, '%Y-%m')
      ORDER BY month DESC
    `;
    const [rows] = await pool.query(query, [req.user.id]);
    res.status(200).json(rows);
  } catch (error) {
    console.error('Fetch monthly stats error:', error);
    res.status(500).json({ error: 'Server error fetching monthly stats.' });
  }
});

// Get all transactions for a user
app.get('/api/transactions', authenticateToken, async (req, res) => {
  try {
    const { month } = req.query;
    let query = 'SELECT * FROM transactions WHERE user_id = ?';
    const params = [req.user.id];

    if (month) {
      query += ' AND DATE_FORMAT(date, "%Y-%m") = ?';
      params.push(month);
    }
    
    query += ' ORDER BY date DESC';

    const [transactions] = await pool.query(query, params);
    res.status(200).json(transactions);
  } catch (error) {
    console.error('Fetch transactions error:', error);
    res.status(500).json({ error: 'Server error fetching transactions.' });
  }
});

// Add a new transaction
app.post('/api/transactions', authenticateToken, async (req, res) => {
  try {
    console.log("Received POST /api/transactions payload:", req.body);
    const { type, amount, date, source, description, category, walletId } = req.body;
    
    if (!type || !amount || !date) {
      return res.status(400).json({ error: 'Type, amount, and date are required.' });
    }

    const transactionId = crypto.randomUUID();
    const mysqlDate = new Date(date).toISOString().slice(0, 19).replace('T', ' ');

    await pool.query(
      `INSERT INTO transactions (id, user_id, type, amount, date, source, description, category, walletId) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [transactionId, req.user.id, type, amount, mysqlDate, source || null, description || null, category || null, walletId || null]
    );

    // Return the inserted transaction
    const [newTx] = await pool.query('SELECT * FROM transactions WHERE id = ?', [transactionId]);
    res.status(201).json(newTx[0]);
  } catch (error) {
    console.error('Add transaction error:', error);
    res.status(500).json({ error: 'Server error adding transaction.' });
  }
});

// Delete a transaction
app.delete('/api/transactions/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    
    // Check if it belongs to user
    const [existing] = await pool.query('SELECT id FROM transactions WHERE id = ? AND user_id = ?', [id, req.user.id]);
    
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Transaction not found or access denied.' });
    }

    await pool.query('DELETE FROM transactions WHERE id = ?', [id]);
    res.status(200).json({ message: 'Transaction deleted successfully.' });
  } catch (error) {
    console.error('Delete transaction error:', error);
    res.status(500).json({ error: 'Server error deleting transaction.' });
  }
});

// --- Assets ---

// Get all assets for a user
app.get('/api/assets', authenticateToken, async (req, res) => {
  try {
    const [assets] = await pool.query(
      'SELECT * FROM assets WHERE user_id = ? ORDER BY created_at ASC',
      [req.user.id]
    );
    res.status(200).json(assets);
  } catch (error) {
    console.error('Fetch assets error:', error);
    res.status(500).json({ error: 'Server error fetching assets.' });
  }
});

// Add a new asset
app.post('/api/assets', authenticateToken, async (req, res) => {
  try {
    const { name, type, amount } = req.body;
    
    if (!name || !type) {
      return res.status(400).json({ error: 'Name and type are required.' });
    }

    const assetId = crypto.randomUUID();

    await pool.query(
      'INSERT INTO assets (id, user_id, name, type, amount) VALUES (?, ?, ?, ?, ?)',
      [assetId, req.user.id, name, type, amount || 0]
    );

    const [newAsset] = await pool.query('SELECT * FROM assets WHERE id = ?', [assetId]);
    res.status(201).json(newAsset[0]);
  } catch (error) {
    console.error('Add asset error:', error);
    res.status(500).json({ error: 'Server error adding asset.' });
  }
});

// Update an asset
app.put('/api/assets/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, type, amount } = req.body;

    const [existingAssetRows] = await pool.query(
      `SELECT
        a.name,
        a.amount AS base_amount,
        COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) AS total_income,
        COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS total_expense,
        COALESCE(SUM(CASE WHEN t.type = 'adjustment' THEN t.amount ELSE 0 END), 0) AS total_adjustment,
        COALESCE(SUM(CASE WHEN t.type = 'loan_settlement' THEN t.amount ELSE 0 END), 0) AS total_loan_settlement
      FROM assets a
      LEFT JOIN transactions t ON a.id = t.walletId
      WHERE a.id = ? AND a.user_id = ?
      GROUP BY a.id`,
      [id, req.user.id]
    );

    const assetRow = existingAssetRows[0];
    if (!assetRow) {
      return res.status(404).json({ error: 'Asset not found or access denied.' });
    }

    if (amount !== undefined) {
      const currentBalance = parseFloat(assetRow.base_amount) +
                             parseFloat(assetRow.total_income) -
                             parseFloat(assetRow.total_expense) +
                             parseFloat(assetRow.total_adjustment) +
                             parseFloat(assetRow.total_loan_settlement);
      const diff = parseFloat(amount) - currentBalance;
      if (Math.abs(diff) > 0.005) {
        const transactionId = crypto.randomUUID();
        const mysqlDate = new Date().toISOString().slice(0, 19).replace('T', ' ');

        const assetName = name || assetRow.name;
        const assetType = type || assetRow.type;
        let desc = 'Asset Balance Updated';
        if (assetName.toLowerCase().includes('wallet') || assetType === 'cash') {
          desc = 'Wallet Balance Updated';
        } else if (assetName.toLowerCase().includes('mutual fund')) {
          desc = 'Mutual Fund Value Updated';
        } else {
          desc = `${assetName} Balance Updated`;
        }

        await pool.query(
          `INSERT INTO transactions (id, user_id, type, amount, date, source, description, category, walletId)
           VALUES (?, ?, 'adjustment', ?, ?, 'Asset Reconciliation', ?, 'Adjustment', ?)`,
          [transactionId, req.user.id, diff, mysqlDate, desc, id]
        );
      }
    }

    await pool.query(
      'UPDATE assets SET name = COALESCE(?, name), type = COALESCE(?, type) WHERE id = ?',
      [name, type, id]
    );

    const [updatedAsset] = await pool.query('SELECT * FROM assets WHERE id = ?', [id]);
    res.status(200).json(updatedAsset[0]);
  } catch (error) {
    console.error('Update asset error:', error);
    res.status(500).json({ error: 'Server error updating asset.' });
  }
});

// Delete an asset
app.delete('/api/assets/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    
    const [existing] = await pool.query('SELECT id FROM assets WHERE id = ? AND user_id = ?', [id, req.user.id]);
    
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Asset not found or access denied.' });
    }

    await pool.query('DELETE FROM assets WHERE id = ?', [id]);
    res.status(200).json({ message: 'Asset deleted successfully.' });
  } catch (error) {
    console.error('Delete asset error:', error);
    res.status(500).json({ error: 'Server error deleting asset.' });
  }
});

// --- Goals ---

// Get all goals for a user
app.get('/api/goals', authenticateToken, async (req, res) => {
  try {
    const [goals] = await pool.query(
      'SELECT * FROM goals WHERE user_id = ? ORDER BY created_at ASC',
      [req.user.id]
    );
    res.status(200).json(goals);
  } catch (error) {
    console.error('Fetch goals error:', error);
    res.status(500).json({ error: 'Server error fetching goals.' });
  }
});

// Add a new goal
app.post('/api/goals', authenticateToken, async (req, res) => {
  try {
    const { name, target_amount, current_amount, target_date } = req.body;
    
    if (!name || !target_amount) {
      return res.status(400).json({ error: 'Name and target amount are required.' });
    }

    const goalId = crypto.randomUUID();

    await pool.query(
      'INSERT INTO goals (id, user_id, name, target_amount, current_amount, target_date) VALUES (?, ?, ?, ?, ?, ?)',
      [goalId, req.user.id, name, target_amount, current_amount || 0, target_date || null]
    );

    const [newGoal] = await pool.query('SELECT * FROM goals WHERE id = ?', [goalId]);
    res.status(201).json(newGoal[0]);
  } catch (error) {
    console.error('Add goal error:', error);
    res.status(500).json({ error: 'Server error adding goal.' });
  }
});

// Update a goal
app.put('/api/goals/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, target_amount, current_amount, target_date } = req.body;

    const [existing] = await pool.query('SELECT id FROM goals WHERE id = ? AND user_id = ?', [id, req.user.id]);
    
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Goal not found or access denied.' });
    }

    await pool.query(
      'UPDATE goals SET name = COALESCE(?, name), target_amount = COALESCE(?, target_amount), current_amount = COALESCE(?, current_amount), target_date = COALESCE(?, target_date) WHERE id = ?',
      [name, target_amount, current_amount, target_date, id]
    );

    const [updatedGoal] = await pool.query('SELECT * FROM goals WHERE id = ?', [id]);
    res.status(200).json(updatedGoal[0]);
  } catch (error) {
    console.error('Update goal error:', error);
    res.status(500).json({ error: 'Server error updating goal.' });
  }
});

// Delete a goal
app.delete('/api/goals/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    
    const [existing] = await pool.query('SELECT id FROM goals WHERE id = ? AND user_id = ?', [id, req.user.id]);
    
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Goal not found or access denied.' });
    }

    await pool.query('DELETE FROM goals WHERE id = ?', [id]);
    res.status(200).json({ message: 'Goal deleted successfully.' });
  } catch (error) {
    console.error('Delete goal error:', error);
    res.status(500).json({ error: 'Server error deleting goal.' });
  }
});

// --- Users Settings ---

// Update user budget and theme settings
app.put('/api/users/settings', authenticateToken, async (req, res) => {
  try {
    const { monthly_budget, theme } = req.body;
    const updates = [];
    const values = [];

    if (monthly_budget !== undefined) {
      updates.push('monthly_budget = ?');
      values.push(monthly_budget);
    }
    if (theme !== undefined) {
      updates.push('theme = ?');
      values.push(theme);
    }

    if (updates.length > 0) {
      values.push(req.user.id);
      await pool.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values);
    }

    res.status(200).json({ message: 'Settings updated successfully.' });
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ error: 'Server error updating settings.' });
  }
});

// --- Debts & Loans ---

// Get all debts for a user
app.get('/api/debts', authenticateToken, async (req, res) => {
  try {
    const [debts] = await pool.query(
      'SELECT * FROM debts_loans WHERE user_id = ? ORDER BY date_given DESC',
      [req.user.id]
    );
    res.status(200).json(debts);
  } catch (error) {
    console.error('Fetch debts error:', error);
    res.status(500).json({ error: 'Server error fetching debts.' });
  }
});

// Add a new debt
app.post('/api/debts', authenticateToken, async (req, res) => {
  try {
    const { type, person_name, amount, date_given, due_date, notes } = req.body;

    if (!type || !person_name || amount === undefined || !date_given) {
      return res.status(400).json({ error: 'Type, person name, amount, and date are required.' });
    }

    const debtId = crypto.randomUUID();
    const mysqlDate = new Date(date_given).toISOString().slice(0, 19).replace('T', ' ');
    const mysqlDueDate = due_date ? new Date(due_date).toISOString().slice(0, 10) : null;

    await pool.query(
      `INSERT INTO debts_loans (id, user_id, type, person_name, amount, date_given, due_date, notes, status, walletId)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL)`,
      [debtId, req.user.id, type, person_name, amount, mysqlDate, mysqlDueDate, notes || null]
    );

    const [newDebt] = await pool.query('SELECT * FROM debts_loans WHERE id = ?', [debtId]);
    res.status(201).json(newDebt[0]);
  } catch (error) {
    console.error('Add debt error:', error);
    res.status(500).json({ error: 'Server error adding debt/loan.' });
  }
});

// Update a debt details and handle settlement status transitions
app.put('/api/debts/:id', authenticateToken, async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const { id } = req.params;
    const { type, person_name, amount, date_given, due_date, notes, status, walletId } = req.body;

    const [existing] = await connection.query('SELECT * FROM debts_loans WHERE id = ? AND user_id = ?', [id, req.user.id]);
    const debt = existing[0];
    if (!debt) {
      await connection.rollback();
      return res.status(404).json({ error: 'Debt/loan not found or access denied.' });
    }

    const updates = [];
    const values = [];

    if (type !== undefined) { updates.push('type = ?'); values.push(type); }
    if (person_name !== undefined) { updates.push('person_name = ?'); values.push(person_name); }
    if (amount !== undefined) { updates.push('amount = ?'); values.push(amount); }
    if (date_given !== undefined) { updates.push('date_given = ?'); values.push(date_given ? new Date(date_given).toISOString().slice(0, 19).replace('T', ' ') : null); }
    if (due_date !== undefined) { updates.push('due_date = ?'); values.push(due_date ? new Date(due_date).toISOString().slice(0, 10) : null); }
    if (notes !== undefined) { updates.push('notes = ?'); values.push(notes || null); }
    if (status !== undefined) { updates.push('status = ?'); values.push(status); }

    // Repayment logic triggered via edit modal status transition
    if (status === 'repaid' && debt.status === 'pending') {
      if (!walletId) {
        await connection.rollback();
        return res.status(400).json({ error: 'Wallet/Asset ID is required to settle debt as repaid.' });
      }

      const [assetRows] = await connection.query(
        'SELECT * FROM assets WHERE id = ? AND user_id = ?',
        [walletId, req.user.id]
      );
      const asset = assetRows[0];
      if (!asset) {
        await connection.rollback();
        return res.status(404).json({ error: 'Selected Asset/Wallet not found.' });
      }

      const mysqlRepaidAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
      updates.push('repaid_at = ?');
      values.push(mysqlRepaidAt);

      updates.push('walletId = ?');
      values.push(walletId);

      const isReceivable = (type || debt.type) === 'receivable';
      const txAmount = parseFloat(amount !== undefined ? amount : debt.amount);

      const transactionId = crypto.randomUUID();
      const mysqlDate = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const source = isReceivable ? 'Loan Settlement' : 'Debt Settlement';
      const formattedAmount = `₹${txAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const description = isReceivable
        ? `Loan Settlement: ${(person_name || debt.person_name)} repaid ${formattedAmount} into ${asset.name}`
        : `Debt Settlement: Paid ${(person_name || debt.person_name)} ${formattedAmount} from ${asset.name}`;

      await connection.query(
        `INSERT INTO transactions (id, user_id, type, amount, date, source, description, category, walletId, debt_id)
         VALUES (?, ?, 'loan_settlement', ?, ?, ?, ?, 'Loan Settlement', ?, ?)`,
        [transactionId, req.user.id, (isReceivable ? txAmount : -txAmount), mysqlDate, source, description, walletId, id]
      );
    } else if (status === 'pending' && debt.status === 'repaid') {
      // Undo repayment triggered via edit modal status transition
      updates.push('repaid_at = NULL');
      updates.push('walletId = NULL');

      await connection.query(
        'DELETE FROM transactions WHERE debt_id = ? AND user_id = ?',
        [id, req.user.id]
      );
    } else if (walletId !== undefined) {
      updates.push('walletId = ?');
      values.push(walletId || null);
    }

    if (updates.length > 0) {
      values.push(id);
      await connection.query(`UPDATE debts_loans SET ${updates.join(', ')} WHERE id = ?`, values);
    }

    await connection.commit();

    const [updated] = await pool.query('SELECT * FROM debts_loans WHERE id = ?', [id]);
    res.status(200).json(updated[0]);
  } catch (error) {
    await connection.rollback();
    console.error('Update debt error:', error);
    res.status(500).json({ error: 'Server error updating debt/loan.' });
  } finally {
    connection.release();
  }
});

// Delete a debt
app.delete('/api/debts/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const [existing] = await pool.query('SELECT * FROM debts_loans WHERE id = ? AND user_id = ?', [id, req.user.id]);
    const debt = existing[0];
    if (!debt) {
      return res.status(404).json({ error: 'Debt/loan not found or access denied.' });
    }
    if (debt.status === 'repaid') {
      // Soft delete settled debts to preserve historical audit data
      await pool.query('UPDATE debts_loans SET is_deleted = 1 WHERE id = ?', [id]);
    } else {
      await pool.query('DELETE FROM debts_loans WHERE id = ?', [id]);
    }
    res.status(200).json({ message: 'Debt deleted successfully.' });
  } catch (error) {
    console.error('Delete debt error:', error);
    res.status(500).json({ error: 'Server error deleting debt/loan.' });
  }
});

// Mark debt as repaid and adjust wallet balance (Smart Settlement)
app.post('/api/debts/:id/repay', authenticateToken, async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const { id } = req.params;
    const { walletId } = req.body;

    if (!walletId) {
      await connection.rollback();
      return res.status(400).json({ error: 'Wallet/Asset ID is required for repayment.' });
    }

    const [debtRows] = await connection.query(
      'SELECT * FROM debts_loans WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );
    const debt = debtRows[0];
    if (!debt) {
      await connection.rollback();
      return res.status(404).json({ error: 'Debt/loan not found or access denied.' });
    }

    if (debt.status === 'repaid') {
      await connection.rollback();
      return res.status(400).json({ error: 'Debt/loan is already repaid.' });
    }

    const [assetRows] = await connection.query(
      'SELECT * FROM assets WHERE id = ? AND user_id = ?',
      [walletId, req.user.id]
    );
    const asset = assetRows[0];
    if (!asset) {
      await connection.rollback();
      return res.status(404).json({ error: 'Selected Asset/Wallet not found.' });
    }

    const mysqlRepaidAt = new Date().toISOString().slice(0, 19).replace('T', ' ');

    await connection.query(
      'UPDATE debts_loans SET status = "repaid", walletId = ?, repaid_at = ? WHERE id = ?',
      [walletId, mysqlRepaidAt, id]
    );

    const isReceivable = debt.type === 'receivable';
    const txAmount = parseFloat(debt.amount);

    const transactionId = crypto.randomUUID();
    const mysqlDate = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const source = isReceivable ? 'Loan Settlement' : 'Debt Settlement';
    const formattedAmount = `₹${txAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const description = isReceivable
      ? `Loan Settlement: ${debt.person_name} repaid ${formattedAmount} into ${asset.name}`
      : `Debt Settlement: Paid ${debt.person_name} ${formattedAmount} from ${asset.name}`;

    await connection.query(
      `INSERT INTO transactions (id, user_id, type, amount, date, source, description, category, walletId, debt_id)
       VALUES (?, ?, 'loan_settlement', ?, ?, ?, ?, 'Loan Settlement', ?, ?)`,
      [transactionId, req.user.id, (isReceivable ? txAmount : -txAmount), mysqlDate, source, description, walletId, id]
    );

    await connection.commit();

    const [updatedDebt] = await pool.query('SELECT * FROM debts_loans WHERE id = ?', [id]);
    res.status(200).json({
      message: 'Debt/loan marked as repaid successfully.',
      debt: updatedDebt[0]
    });
  } catch (error) {
    await connection.rollback();
    console.error('Repay debt error:', error);
    res.status(500).json({ error: 'Server error processing repayment.' });
  } finally {
    connection.release();
  }
});

// Undo debt/loan repayment settlement
app.post('/api/debts/:id/undo-repay', authenticateToken, async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const { id } = req.params;

    const [debtRows] = await connection.query(
      'SELECT * FROM debts_loans WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );
    const debt = debtRows[0];
    if (!debt) {
      await connection.rollback();
      return res.status(404).json({ error: 'Debt/loan not found or access denied.' });
    }

    if (debt.status !== 'repaid') {
      await connection.rollback();
      return res.status(400).json({ error: 'Debt/loan is not settled yet.' });
    }

    // Reset status
    await connection.query(
      'UPDATE debts_loans SET status = "pending", walletId = NULL, repaid_at = NULL WHERE id = ?',
      [id]
    );

    // Delete associated transactions
    await connection.query(
      'DELETE FROM transactions WHERE debt_id = ? AND user_id = ?',
      [id, req.user.id]
    );

    await connection.commit();

    const [updatedDebt] = await pool.query('SELECT * FROM debts_loans WHERE id = ?', [id]);
    res.status(200).json({
      message: 'Debt/loan settlement undone successfully.',
      debt: updatedDebt[0]
    });
  } catch (error) {
    await connection.rollback();
    console.error('Undo repay error:', error);
    res.status(500).json({ error: 'Server error processing undo.' });
  } finally {
    connection.release();
  }
});

// --- Financial Workspace ---

// Get all workspace tables for user
app.get('/api/workspace/tables', authenticateToken, async (req, res) => {
  try {
    const [tables] = await pool.query(
      'SELECT * FROM workspace_tables WHERE user_id = ? ORDER BY updated_at DESC',
      [req.user.id]
    );

    const parsedTables = tables.map(table => ({
      ...table,
      columns_config: JSON.parse(table.columns_config || '[]'),
      is_favorite: Boolean(table.is_favorite),
      is_pinned: Boolean(table.is_pinned),
      is_archived: Boolean(table.is_archived),
    }));

    res.status(200).json(parsedTables);
  } catch (error) {
    console.error('Fetch workspace tables error:', error);
    res.status(500).json({ error: 'Server error fetching workspace tables.' });
  }
});

// Get a specific table and its rows
app.get('/api/workspace/tables/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const [tables] = await pool.query(
      'SELECT * FROM workspace_tables WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (tables.length === 0) {
      return res.status(404).json({ error: 'Workspace table not found or access denied.' });
    }

    const table = tables[0];
    table.columns_config = JSON.parse(table.columns_config || '[]');
    table.is_favorite = Boolean(table.is_favorite);
    table.is_pinned = Boolean(table.is_pinned);
    table.is_archived = Boolean(table.is_archived);

    const [rows] = await pool.query(
      'SELECT * FROM workspace_rows WHERE table_id = ? ORDER BY row_order ASC',
      [id]
    );

    const parsedRows = rows.map(row => ({
      ...row,
      cells: JSON.parse(row.cells || '{}')
    }));

    res.status(200).json({
      ...table,
      rows: parsedRows
    });
  } catch (error) {
    console.error('Fetch workspace table details error:', error);
    res.status(500).json({ error: 'Server error fetching table details.' });
  }
});

// Create a new workspace table
app.post('/api/workspace/tables', authenticateToken, async (req, res) => {
  try {
    const { name, columns_config, templatePreset } = req.body;
    const tableId = crypto.randomUUID();

    let finalName = name || 'Untitled Table';
    let finalColumns = columns_config || [];
    let defaultRows = [];

    if (templatePreset) {
      if (templatePreset === 'grocery') {
        finalName = name || 'Grocery Tracker';
        finalColumns = [
          { id: 'col_item', name: 'Item Name', type: 'text' },
          { id: 'col_qty', name: 'Quantity', type: 'number' },
          { id: 'col_price', name: 'Price (₹)', type: 'currency' },
          { id: 'col_total', name: 'Total', type: 'formula', formula: 'col_qty * col_price' },
          { id: 'col_status', name: 'Status', type: 'status', options: ['Pending', 'Purchased'] },
          { id: 'col_date', name: 'Purchased Date', type: 'date' }
        ];
        defaultRows = [
          { cells: { col_item: 'Milk', col_qty: 2, col_price: 30, col_status: 'Purchased', col_date: new Date().toISOString().split('T')[0] } },
          { cells: { col_item: 'Bread', col_qty: 1, col_price: 40, col_status: 'Pending', col_date: '' } }
        ];
      } else if (templatePreset === 'travel') {
        finalName = name || 'Travel Budget';
        finalColumns = [
          { id: 'col_exp', name: 'Expense Item', type: 'text' },
          { id: 'col_cat', name: 'Category', type: 'dropdown', options: ['Flights', 'Hotel', 'Food', 'Activities', 'Shopping'] },
          { id: 'col_est', name: 'Estimated Cost', type: 'currency' },
          { id: 'col_act', name: 'Actual Cost', type: 'currency' },
          { id: 'col_diff', name: 'Difference', type: 'formula', formula: 'col_est - col_act' },
          { id: 'col_status', name: 'Status', type: 'status', options: ['Planned', 'Paid', 'Cancelled'] }
        ];
        defaultRows = [
          { cells: { col_exp: 'Flight Tickets', col_cat: 'Flights', col_est: 12000, col_act: 11500, col_status: 'Paid' } },
          { cells: { col_exp: 'Hotel Booking', col_cat: 'Hotel', col_est: 8000, col_act: 0, col_status: 'Planned' } }
        ];
      } else if (templatePreset === 'emi') {
        finalName = name || 'EMI Planner';
        finalColumns = [
          { id: 'col_loan', name: 'Loan Name', type: 'text' },
          { id: 'col_principal', name: 'Principal (₹)', type: 'currency' },
          { id: 'col_rate', name: 'Annual Rate (%)', type: 'percentage' },
          { id: 'col_tenure', name: 'Tenure (Months)', type: 'number' },
          { id: 'col_emi', name: 'Monthly EMI', type: 'formula', formula: 'col_principal * (col_rate / 1200) * POWER(1 + (col_rate / 1200), col_tenure) / (POWER(1 + (col_rate / 1200), col_tenure) - 1)' },
          { id: 'col_status', name: 'Status', type: 'status', options: ['Active', 'Completed', 'Upcoming'] }
        ];
        defaultRows = [
          { cells: { col_loan: 'Home Loan', col_principal: 5000000, col_rate: 8.5, col_tenure: 240, col_status: 'Active' } },
          { cells: { col_loan: 'Car Loan', col_principal: 800000, col_rate: 9.2, col_tenure: 60, col_status: 'Active' } }
        ];
      } else if (templatePreset === 'subscription') {
        finalName = name || 'Subscription Tracker';
        finalColumns = [
          { id: 'col_service', name: 'Service Name', type: 'text' },
          { id: 'col_cost', name: 'Cost', type: 'currency' },
          { id: 'col_freq', name: 'Frequency', type: 'dropdown', options: ['Monthly', 'Quarterly', 'Annual'] },
          { id: 'col_next', name: 'Next Renewal', type: 'date' },
          { id: 'col_status', name: 'Status', type: 'status', options: ['Active', 'Paused', 'Cancelled'] },
          { id: 'col_pay', name: 'Payment Method', type: 'text' }
        ];
        defaultRows = [
          { cells: { col_service: 'Netflix', col_cost: 649, col_freq: 'Monthly', col_next: new Date().toISOString().split('T')[0], col_status: 'Active', col_pay: 'Credit Card' } },
          { cells: { col_service: 'Amazon Prime', col_cost: 1499, col_freq: 'Annual', col_next: new Date().toISOString().split('T')[0], col_status: 'Active', col_pay: 'UPI' } }
        ];
      } else if (templatePreset === 'investment') {
        finalName = name || 'Investment Ideas';
        finalColumns = [
          { id: 'col_asset', name: 'Asset Name', type: 'text' },
          { id: 'col_target', name: 'Target Amount', type: 'currency' },
          { id: 'col_expected', name: 'Expected Return (%)', type: 'percentage' },
          { id: 'col_risk', name: 'Risk Level', type: 'dropdown', options: ['Low', 'Medium', 'High'] },
          { id: 'col_status', name: 'Status', type: 'status', options: ['Researching', 'Buying', 'Holding', 'Sold'] },
          { id: 'col_notes', name: 'Notes', type: 'long_notes' }
        ];
        defaultRows = [
          { cells: { col_asset: 'Nifty 50 Index Fund', col_target: 50000, col_expected: 12, col_risk: 'Medium', col_status: 'Holding', col_notes: 'Invest monthly SIP' } },
          { cells: { col_asset: 'Gold BeES ETF', col_target: 10000, col_expected: 8, col_risk: 'Low', col_status: 'Researching', col_notes: 'Buy on dips' } }
        ];
      }
    }

    if (finalColumns.length === 0) {
      finalColumns = [
        { id: 'col_1', name: 'Item', type: 'text' },
        { id: 'col_2', name: 'Value', type: 'number' },
        { id: 'col_3', name: 'Status', type: 'status', options: ['Todo', 'Done'] }
      ];
    }

    await pool.query(
      'INSERT INTO workspace_tables (id, user_id, name, columns_config, is_favorite, is_pinned, is_archived) VALUES (?, ?, ?, ?, 0, 0, 0)',
      [tableId, req.user.id, finalName, JSON.stringify(finalColumns)]
    );

    if (defaultRows.length > 0) {
      for (let i = 0; i < defaultRows.length; i++) {
        const rowId = crypto.randomUUID();
        await pool.query(
          'INSERT INTO workspace_rows (id, table_id, row_order, cells) VALUES (?, ?, ?, ?)',
          [rowId, tableId, i, JSON.stringify(defaultRows[i].cells)]
        );
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const rowId = crypto.randomUUID();
        await pool.query(
          'INSERT INTO workspace_rows (id, table_id, row_order, cells) VALUES (?, ?, ?, ?)',
          [rowId, tableId, i, JSON.stringify({})]
        );
      }
    }

    const [newTable] = await pool.query('SELECT * FROM workspace_tables WHERE id = ?', [tableId]);
    const result = {
      ...newTable[0],
      columns_config: finalColumns,
      is_favorite: false,
      is_pinned: false,
      is_archived: false,
      rows: []
    };

    res.status(201).json(result);
  } catch (error) {
    console.error('Create workspace table error:', error);
    res.status(500).json({ error: 'Server error creating workspace table.' });
  }
});

// Update a workspace table's metadata/columns
app.put('/api/workspace/tables/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, columns_config, is_favorite, is_pinned, is_archived } = req.body;

    const [existing] = await pool.query(
      'SELECT id FROM workspace_tables WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: 'Workspace table not found or access denied.' });
    }

    const updates = [];
    const values = [];

    if (name !== undefined) {
      updates.push('name = ?');
      values.push(name);
    }
    if (columns_config !== undefined) {
      updates.push('columns_config = ?');
      values.push(JSON.stringify(columns_config));
    }
    if (is_favorite !== undefined) {
      updates.push('is_favorite = ?');
      values.push(is_favorite ? 1 : 0);
    }
    if (is_pinned !== undefined) {
      updates.push('is_pinned = ?');
      values.push(is_pinned ? 1 : 0);
    }
    if (is_archived !== undefined) {
      updates.push('is_archived = ?');
      values.push(is_archived ? 1 : 0);
    }

    if (updates.length > 0) {
      values.push(id);
      await pool.query(`UPDATE workspace_tables SET ${updates.join(', ')} WHERE id = ?`, values);
    }

    const [updated] = await pool.query('SELECT * FROM workspace_tables WHERE id = ?', [id]);
    const result = {
      ...updated[0],
      columns_config: JSON.parse(updated[0].columns_config || '[]'),
      is_favorite: Boolean(updated[0].is_favorite),
      is_pinned: Boolean(updated[0].is_pinned),
      is_archived: Boolean(updated[0].is_archived)
    };

    res.status(200).json(result);
  } catch (error) {
    console.error('Update workspace table error:', error);
    res.status(500).json({ error: 'Server error updating table metadata.' });
  }
});

// Delete a workspace table
app.delete('/api/workspace/tables/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const [existing] = await pool.query(
      'SELECT id FROM workspace_tables WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: 'Workspace table not found or access denied.' });
    }

    await pool.query('DELETE FROM workspace_tables WHERE id = ?', [id]);
    res.status(200).json({ message: 'Table deleted successfully.' });
  } catch (error) {
    console.error('Delete workspace table error:', error);
    res.status(500).json({ error: 'Server error deleting workspace table.' });
  }
});

// Duplicate a workspace table
app.post('/api/workspace/tables/:id/duplicate', authenticateToken, async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const { id } = req.params;

    const [tables] = await connection.query(
      'SELECT * FROM workspace_tables WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (tables.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Workspace table not found or access denied.' });
    }

    const srcTable = tables[0];
    const newTableId = crypto.randomUUID();
    const newTableName = `${srcTable.name} (Copy)`;

    await connection.query(
      'INSERT INTO workspace_tables (id, user_id, name, columns_config, is_favorite, is_pinned, is_archived) VALUES (?, ?, ?, ?, 0, 0, 0)',
      [newTableId, req.user.id, newTableName, srcTable.columns_config]
    );

    const [rows] = await connection.query(
      'SELECT * FROM workspace_rows WHERE table_id = ? ORDER BY row_order ASC',
      [id]
    );

    for (const row of rows) {
      const newRowId = crypto.randomUUID();
      await connection.query(
        'INSERT INTO workspace_rows (id, table_id, row_order, cells) VALUES (?, ?, ?, ?)',
        [newRowId, newTableId, row.row_order, row.cells]
      );
    }

    await connection.commit();

    const [duplicatedTable] = await pool.query('SELECT * FROM workspace_tables WHERE id = ?', [newTableId]);
    const result = {
      ...duplicatedTable[0],
      columns_config: JSON.parse(duplicatedTable[0].columns_config || '[]'),
      is_favorite: false,
      is_pinned: false,
      is_archived: false
    };

    res.status(201).json(result);
  } catch (error) {
    await connection.rollback();
    console.error('Duplicate workspace table error:', error);
    res.status(500).json({ error: 'Server error duplicating workspace table.' });
  } finally {
    connection.release();
  }
});

// Add a row to a workspace table
app.post('/api/workspace/tables/:id/rows', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { cells, row_order } = req.body;

    const [existingTable] = await pool.query(
      'SELECT id FROM workspace_tables WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (existingTable.length === 0) {
      return res.status(404).json({ error: 'Workspace table not found or access denied.' });
    }

    const rowId = crypto.randomUUID();
    let order = row_order;

    if (order === undefined) {
      const [maxOrder] = await pool.query(
        'SELECT MAX(row_order) as max_val FROM workspace_rows WHERE table_id = ?',
        [id]
      );
      order = (maxOrder[0].max_val !== null) ? maxOrder[0].max_val + 1 : 0;
    }

    const cellsData = cells ? JSON.stringify(cells) : '{}';

    await pool.query(
      'INSERT INTO workspace_rows (id, table_id, row_order, cells) VALUES (?, ?, ?, ?)',
      [rowId, id, order, cellsData]
    );

    res.status(201).json({
      id: rowId,
      table_id: id,
      row_order: order,
      cells: cells || {}
    });
  } catch (error) {
    console.error('Add row error:', error);
    res.status(500).json({ error: 'Server error adding row to table.' });
  }
});

// Update a row in a workspace table
app.put('/api/workspace/tables/:id/rows/:rowId', authenticateToken, async (req, res) => {
  try {
    const { id, rowId } = req.params;
    const { cells, row_order } = req.body;

    const [existingTable] = await pool.query(
      'SELECT id FROM workspace_tables WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (existingTable.length === 0) {
      return res.status(404).json({ error: 'Workspace table not found or access denied.' });
    }

    const updates = [];
    const values = [];

    if (cells !== undefined) {
      updates.push('cells = ?');
      values.push(JSON.stringify(cells));
    }
    if (row_order !== undefined) {
      updates.push('row_order = ?');
      values.push(row_order);
    }

    if (updates.length > 0) {
      values.push(rowId);
      values.push(id);
      await pool.query(
        `UPDATE workspace_rows SET ${updates.join(', ')} WHERE id = ? AND table_id = ?`,
        values
      );
    }

    res.status(200).json({
      id: rowId,
      table_id: id,
      row_order,
      cells
    });
  } catch (error) {
    console.error('Update row error:', error);
    res.status(500).json({ error: 'Server error updating row.' });
  }
});

// Delete a row in a workspace table
app.delete('/api/workspace/tables/:id/rows/:rowId', authenticateToken, async (req, res) => {
  try {
    const { id, rowId } = req.params;

    const [existingTable] = await pool.query(
      'SELECT id FROM workspace_tables WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (existingTable.length === 0) {
      return res.status(404).json({ error: 'Workspace table not found or access denied.' });
    }

    await pool.query(
      'DELETE FROM workspace_rows WHERE id = ? AND table_id = ?',
      [rowId, id]
    );

    res.status(200).json({ message: 'Row deleted successfully.' });
  } catch (error) {
    console.error('Delete row error:', error);
    res.status(500).json({ error: 'Server error deleting row.' });
  }
});

// Bulk Save / Reorder / Synchronize all rows
app.put('/api/workspace/tables/:id/rows/bulk', authenticateToken, async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const { id } = req.params;
    const { rows } = req.body;

    const [existingTable] = await connection.query(
      'SELECT id FROM workspace_tables WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (existingTable.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Workspace table not found or access denied.' });
    }

    await connection.query('DELETE FROM workspace_rows WHERE table_id = ?', [id]);

    for (const row of rows) {
      const rowId = row.id || crypto.randomUUID();
      await connection.query(
        'INSERT INTO workspace_rows (id, table_id, row_order, cells) VALUES (?, ?, ?, ?)',
        [rowId, id, row.row_order, JSON.stringify(row.cells || {})]
      );
    }

    await connection.commit();
    res.status(200).json({ message: 'Table rows synchronized successfully.' });
  } catch (error) {
    await connection.rollback();
    console.error('Bulk save rows error:', error);
    res.status(500).json({ error: 'Server error synchronizing rows.' });
  } finally {
    connection.release();
  }
});

// --- AI Assistant Endpoint ---
app.post('/api/ai/chat', authenticateToken, async (req, res) => {
  try {
    const { message, context } = req.body;
    if (!message) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const geminiApiKey = process.env.GEMINI_API_KEY;

    if (geminiApiKey) {
      try {
        // Prepare assets details for context
        const assetsContext = context?.assets || [];
        const assetsText = assetsContext.map(a => `- ${a.name} (ID: ${a.id}, type: ${a.type})`).join('\n');

        const systemInstruction = `
You are a helpful AI finance assistant. Your job is to understand user finance commands and translate them into actions.
You must output a JSON object only. No markdown formatting blocks around JSON, just pure JSON, like this:
{
  "response": "Conversational reply summarizing the action taken",
  "actions": [
    {
      "type": "add_transaction" | "add_debt" | "add_asset" | "set_budget",
      "data": { ... }
    }
  ]
}

If the query is conversational and does not involve creating entries (transactions, assets, debts, budgets), return empty "actions": [].

The user has the following wallets (assets):
${assetsText || '(None. Use standard defaults or ask them to add an asset)'}

Action Types and Data Specs:
1. "add_transaction":
   - type: "expense" | "income" | "adjustment" | "loan_settlement"
   - amount: number
   - date: "YYYY-MM-DD" (default to today's date if not specified)
   - description: string
   - category: string (e.g. Food, Transport, Utilities, Entertainment, Salary, Gift, Investments, Medical, Groceries, Shopping, Travel, etc.)
   - walletId: string (Select the ID of the wallet from the user's wallets list above if they mention one, or choose the most appropriate one, or null)
2. "add_debt":
   - type: "receivable" (someone owes user money) | "payable" (user owes someone money)
   - person_name: string
   - amount: number
   - date_given: "YYYY-MM-DD" (default to today's date if not specified)
   - due_date: "YYYY-MM-DD" (optional, format as YYYY-MM-DD)
   - notes: string
   - walletId: string (optional, mapping to wallet asset ID if repayment occurs, default null)
3. "add_asset":
   - name: string (e.g. Bank Account, Cash, Crypto, gold)
   - type: "bank" | "cash" | "coins" | "investment"
   - amount: number (initial balance, default 0)
4. "set_budget":
   - amount: number (monthly budget amount)

Today's date is: ${new Date().toISOString().split('T')[0]}

Be very accurate. Map wallet names like "cash", "cash wallet", "wallet" to the Cash asset ID if it exists. Map "bank", "account" to Bank asset ID if it exists. If they say "spent 20", that is an expense. If they say "got paid 100", that is an income.
`;

        const requestBody = {
          contents: [
            {
              role: 'user',
              parts: [{ text: `User message: ${message}` }]
            }
          ],
          systemInstruction: {
            parts: [{ text: systemInstruction }]
          },
          generationConfig: {
            responseMimeType: 'application/json'
          }
        };

        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiApiKey}`;
        const response = await fetch(geminiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
          throw new Error(`Gemini API returned status ${response.status}`);
        }

        const data = await response.json();
        const responseText = data.candidates?.[0]?.content?.parts?.[0]?.text;

        if (responseText) {
          const parsed = JSON.parse(responseText.trim());
          return res.status(200).json(parsed);
        } else {
          throw new Error('Empty response from Gemini');
        }
      } catch (geminiError) {
        console.error('Gemini API error, falling back to rule-based parser:', geminiError);
        // Fall back to rule-based parser
      }
    }

    // Rule-based Fallback Parser
    const cleaned = message.toLowerCase().trim();
    let responseText = "I couldn't quite understand that command. Try saying something like 'spent 50 on food' or 'earned 1000' or 'set budget 1500'. Note: to unlock advanced conversational features, please configure a GEMINI_API_KEY in the backend .env.";
    let actions = [];
    const todayStr = new Date().toISOString().split('T')[0];

    // Find wallet by checking context assets
    const findWalletId = (term) => {
      if (!context?.assets) return null;
      const match = context.assets.find(a => a.name.toLowerCase().includes(term.toLowerCase()));
      return match ? match.id : null;
    };

    // Try finding amount
    const amountMatch = cleaned.match(/\$?\s*(\d+(\.\d{1,2})?)/);
    const amount = amountMatch ? parseFloat(amountMatch[1]) : null;

    if (amount !== null && !isNaN(amount)) {
      // 1. Expense check: spent, buy, bought, paid, expense, coffee, food, lunch
      if (cleaned.includes('spent') || cleaned.includes('buy') || cleaned.includes('bought') || cleaned.includes('paid') || cleaned.includes('expense') || cleaned.includes('cost')) {
        let category = 'Expenses';
        if (cleaned.includes('food') || cleaned.includes('lunch') || cleaned.includes('coffee') || cleaned.includes('dinner') || cleaned.includes('groceries')) category = 'Food';
        else if (cleaned.includes('taxi') || cleaned.includes('fuel') || cleaned.includes('bus') || cleaned.includes('uber') || cleaned.includes('travel')) category = 'Transport';
        else if (cleaned.includes('movie') || cleaned.includes('game') || cleaned.includes('netflix') || cleaned.includes('show')) category = 'Entertainment';
        else if (cleaned.includes('bill') || cleaned.includes('rent') || cleaned.includes('electricity')) category = 'Utilities';

        let desc = 'Expense';
        const descMatch = cleaned.match(/(?:spent|buy|bought|paid|cost)\s+\$?\d+(?:\.\d+)?\s+(?:on|for)\s+([a-zA-Z0-9\s]+)/) || cleaned.match(/(?:spent|buy|bought|paid|cost)\s+([a-zA-Z0-9\s]+)\s+\$?\d+/);
        if (descMatch) desc = descMatch[1].trim();

        let walletId = findWalletId('cash') || findWalletId('wallet') || (context?.assets?.[0]?.id || null);
        if (cleaned.includes('bank') || cleaned.includes('card') || cleaned.includes('account')) {
          walletId = findWalletId('bank') || findWalletId('account') || walletId;
        }

        actions.push({
          type: 'add_transaction',
          data: {
            type: 'expense',
            amount,
            date: todayStr,
            description: desc,
            category,
            walletId
          }
        });
        responseText = `Recorded expense of $${amount} for "${desc}" under category "${category}".`;
      }
      // 2. Income check: earned, got paid, salary, income, received, won
      else if (cleaned.includes('earned') || cleaned.includes('paid') || cleaned.includes('salary') || cleaned.includes('income') || cleaned.includes('received') || cleaned.includes('gift')) {
        let category = 'Salary';
        if (cleaned.includes('gift')) category = 'Gift';
        else if (cleaned.includes('dividend') || cleaned.includes('interest')) category = 'Investments';

        let desc = 'Income';
        const descMatch = cleaned.match(/(?:earned|received|got)\s+\$?\d+(?:\.\d+)?\s+(?:from|for)\s+([a-zA-Z0-9\s]+)/);
        if (descMatch) desc = descMatch[1].trim();

        let walletId = findWalletId('bank') || findWalletId('account') || (context?.assets?.[0]?.id || null);
        if (cleaned.includes('cash') || cleaned.includes('wallet')) {
          walletId = findWalletId('cash') || findWalletId('wallet') || walletId;
        }

        actions.push({
          type: 'add_transaction',
          data: {
            type: 'income',
            amount,
            date: todayStr,
            description: desc,
            category,
            walletId
          }
        });
        responseText = `Recorded income of $${amount} from "${desc}".`;
      }
      // 3. Debts/Loans: lend, lend to, borrow, borrow from, owes me, owe
      else if (cleaned.includes('lend') || cleaned.includes('lent') || cleaned.includes('borrow') || cleaned.includes('borrowed') || cleaned.includes('owe')) {
        const isReceivable = cleaned.includes('lend') || cleaned.includes('lent') || cleaned.includes('owes');

        let person = 'Someone';
        const personMatch = cleaned.match(/(?:lend|lent|borrow|borrowed|owe)\s+\$?\d+(?:\.\d+)?\s+(?:to|from)\s+([a-zA-Z\s]+)/) || cleaned.match(/([a-zA-Z\s]+)\s+(?:owes|owe)/);
        if (personMatch) person = personMatch[1].trim();

        actions.push({
          type: 'add_debt',
          data: {
            type: isReceivable ? 'receivable' : 'payable',
            person_name: person,
            amount,
            date_given: todayStr,
            notes: isReceivable ? `Lent money to ${person}` : `Borrowed money from ${person}`
          }
        });
        responseText = isReceivable
          ? `Logged receivable: ${person} owes you $${amount}.`
          : `Logged payable: You owe ${person} $${amount}.`;
      }
      // 4. Budget check: budget 2000, set budget 500
      else if (cleaned.includes('budget')) {
        actions.push({
          type: 'set_budget',
          data: { amount }
        });
        responseText = `Updated your monthly budget to $${amount}.`;
      }
    }

    res.status(200).json({
      response: responseText,
      actions,
      isMock: true
    });
  } catch (error) {
    console.error('AI chat endpoint error:', error);
    res.status(500).json({ error: 'Server error processing your AI request.' });
  }
});

// Optional: serve frontend build when running API locally with `npm run build` in repo root
const buildPath = path.resolve(__dirname, '../build');
if (fs.existsSync(path.join(buildPath, 'index.html'))) {
  app.use(express.static(buildPath));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(buildPath, 'index.html'));
  });
}

// Start Server (0.0.0.0 required for Railway/Render/Docker)
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
