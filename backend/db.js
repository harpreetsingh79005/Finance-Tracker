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
        type ENUM('income', 'expense') NOT NULL,
        amount DECIMAL(10, 2) NOT NULL,
        date DATETIME NOT NULL,
        source VARCHAR(255),
        description VARCHAR(255),
        category VARCHAR(100),
        walletId VARCHAR(50),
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
    await pool.query(createAssetsTable);
    await pool.query(createGoalsTable);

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
