import mysql from 'mysql2/promise';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '.env'), override: true });

const dbHost = process.env.DB_HOST || 'localhost';
const isLocalDb = ['localhost', '127.0.0.1'].includes(dbHost);
const useSsl =
  process.env.DB_SSL === 'true' ||
  (!isLocalDb && process.env.DB_SSL !== 'false');

// Create a connection pool to the database
export const pool = mysql.createPool({
  host: dbHost,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'finance_tracker',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: 'Z',
  ...(useSsl ? { ssl: { rejectUnauthorized: true } } : {}),
});

pool.on('error', (err) => {
  console.error('Database connection pool error:', err);
});

// Function to initialize the database and tables
export async function initializeDatabase() {
  try {
    // Managed hosts (e.g. Railway MySQL) already provide a database — skip CREATE DATABASE
    if (isLocalDb) {
      const connection = await mysql.createConnection({
        host: dbHost,
        port: Number(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
      });
      await connection.query(
        `CREATE DATABASE IF NOT EXISTS ${process.env.DB_NAME || 'finance_tracker'}`
      );
      await connection.end();
      console.log('Database checked/created successfully.');
    }

    // Create Tables
    const createUsersTable = `
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(36) PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `;

    const createTransactionsTable = `
      CREATE TABLE IF NOT EXISTS transactions (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        type ENUM('income', 'expense', 'adjustment', 'loan_settlement') NOT NULL,
        amount DECIMAL(10, 2) NOT NULL,
        date DATETIME NOT NULL,
        source VARCHAR(255),
        description VARCHAR(255),
        category VARCHAR(100),
        walletId VARCHAR(50),
        debt_id VARCHAR(36) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `;

    const createAssetsTable = `
      CREATE TABLE IF NOT EXISTS assets (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        name VARCHAR(255) NOT NULL,
        type ENUM('bank', 'cash', 'coins', 'investment') NOT NULL,
        amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `;

    const createGoalsTable = `
      CREATE TABLE IF NOT EXISTS goals (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        name VARCHAR(255) NOT NULL,
        target_amount DECIMAL(10, 2) NOT NULL,
        current_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        target_date DATE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `;

    await pool.query(createUsersTable);
    await pool.query(createTransactionsTable);

    // Alter transactions type column to include 'adjustment' and 'loan_settlement' if not already present
    try {
      await pool.query(
        "ALTER TABLE transactions MODIFY COLUMN type ENUM('income', 'expense', 'adjustment', 'loan_settlement') NOT NULL"
      );
    } catch (alterError) {
      console.warn('Failed to alter transactions type enum:', alterError.message);
    }

    try {
      await pool.query("ALTER TABLE transactions ADD COLUMN debt_id VARCHAR(36) NULL");
    } catch (err) {
      if (err.code !== 'ER_DUP_FIELDNAME') {
        console.warn('Failed to add debt_id column:', err.message);
      }
    }

    const createDebtsLoansTable = `
      CREATE TABLE IF NOT EXISTS debts_loans (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        type ENUM('receivable', 'payable') NOT NULL,
        person_name VARCHAR(255) NOT NULL,
        amount DECIMAL(10, 2) NOT NULL,
        date_given DATETIME NOT NULL,
        due_date DATE,
        notes VARCHAR(255),
        status ENUM('pending', 'repaid') NOT NULL DEFAULT 'pending',
        walletId VARCHAR(50),
        is_deleted TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `;

    const createWorkspaceTablesTable = `
      CREATE TABLE IF NOT EXISTS workspace_tables (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        name VARCHAR(255) NOT NULL,
        columns_config LONGTEXT NOT NULL,
        is_favorite TINYINT(1) DEFAULT 0,
        is_pinned TINYINT(1) DEFAULT 0,
        is_archived TINYINT(1) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `;

    const createWorkspaceRowsTable = `
      CREATE TABLE IF NOT EXISTS workspace_rows (
        id VARCHAR(36) PRIMARY KEY,
        table_id VARCHAR(36) NOT NULL,
        row_order INT NOT NULL,
        cells LONGTEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (table_id) REFERENCES workspace_tables(id) ON DELETE CASCADE
      )
    `;

    await pool.query(createAssetsTable);
    await pool.query(createGoalsTable);
    await pool.query(createDebtsLoansTable);
    await pool.query(createWorkspaceTablesTable);
    await pool.query(createWorkspaceRowsTable);

    // Alter tables for settings and repaid timestamp
    try {
      await pool.query("ALTER TABLE users ADD COLUMN monthly_budget DECIMAL(10, 2) NOT NULL DEFAULT 0.00");
    } catch (err) {
      if (err.code !== 'ER_DUP_FIELDNAME') {
        console.warn('Failed to add monthly_budget column:', err.message);
      }
    }
    try {
      await pool.query("ALTER TABLE users ADD COLUMN theme VARCHAR(20) NOT NULL DEFAULT 'dark'");
    } catch (err) {
      if (err.code !== 'ER_DUP_FIELDNAME') {
        console.warn('Failed to add theme column:', err.message);
      }
    }
    try {
      await pool.query("ALTER TABLE debts_loans ADD COLUMN repaid_at DATETIME");
    } catch (err) {
      if (err.code !== 'ER_DUP_FIELDNAME') {
        console.warn('Failed to add repaid_at column:', err.message);
      }
    }
    try {
      await pool.query("ALTER TABLE debts_loans ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0");
    } catch (err) {
      if (err.code !== 'ER_DUP_FIELDNAME') {
        console.warn('Failed to add is_deleted column:', err.message);
      }
    }

    // Seed a demo account for experimentation if it doesn't already exist.
    const demoEmail = 'demo@finance.com';
    const demoPassword = 'password123';
    const [existingDemo] = await pool.query('SELECT id FROM users WHERE email = ?', [demoEmail]);

    if (existingDemo.length === 0) {
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(demoPassword, salt);
      const demoUserId = crypto.randomUUID();

      await pool.query(
        'INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)',
        [demoUserId, demoEmail, passwordHash]
      );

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
          [asset.id, demoUserId, asset.name, asset.type]
        );
      }

      console.log(`Demo user created: ${demoEmail} / ${demoPassword}`);
    }

    console.log('Tables initialized successfully.');
  } catch (error) {
    console.error('Error initializing database:', error);
  }
}
