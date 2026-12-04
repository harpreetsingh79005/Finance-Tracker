# Finance Tracker

A personal finance dashboard for tracking income, expenses, wallets, budgets, and money lent or borrowed. The app combines a React frontend with an Express API and MySQL database.

## Features

- **Dashboard and analytics** — review cash flow, balances, monthly summaries, and trends.
- **Income and expenses** — record, categorize, and review transactions.
- **Wallets and budgets** — track balances across wallets and set a monthly budget.
- **Debts and loans** — record money lent or borrowed, due dates, repayments, and settlement history.
- **Financial workspace** — create and manage custom tables, and import/export spreadsheet data.
- **AI assistant** — turn natural-language requests into finance actions. Gemini support is optional; without an API key the assistant uses its offline fallback.
- **Accounts** — register and sign in; API routes use bearer-token authentication.

## Tech stack

- React 19, React Router, Vite 8, Tailwind CSS
- Express 5, Node.js, MySQL
- JWT authentication
- Gemini API integration (optional)

## Requirements

- Node.js `^20.19.0` or `>=22.12.0` (Vite 8 requirement)
- npm
- MySQL for local backend development

## Run locally

1. Install frontend and backend dependencies from the repository root:

   ```sh
   npm install
   npm install --prefix backend
   ```

2. Create local environment files from the examples:

   ```sh
   # Windows PowerShell
   Copy-Item .env.example .env
   Copy-Item backend/.env.example backend/.env
   ```

   Set your local MySQL username/password in `backend/.env`. The backend creates the local database and tables when it starts. Keep real credentials and API keys in these ignored `.env` files, never in source control.

3. Start both services:

   ```sh
   npm run dev:all
   ```

   Open `http://localhost:5173/Finance-Tracker/`. The API listens on `http://localhost:5000`; its health endpoint is `http://localhost:5000/api/health`.

The frontend defaults to the local API URL. Set `VITE_API_URL` in the root `.env` when using a different backend. To enable Gemini-backed assistant responses, set `GEMINI_API_KEY` in `backend/.env`; this is optional.

## Useful commands

| Command | Description |
| --- | --- |
| `npm run dev:all` | Run the frontend and backend together |
| `npm run dev` | Run only the Vite frontend |
| `npm run dev:backend` | Run only the Express API |
| `npm run build` | Build the frontend |
| `npm run build:pages` | Build the frontend with a GitHub Pages fallback page |
| `npm run lint` | Run ESLint |

Deployment instructions for GitHub Pages and Railway are in [DEPLOY.md](./DEPLOY.md).

## Contributing

Issues and pull requests are welcome. For a useful contribution, describe the user-facing change, keep credentials and personal finance data out of commits, and run the relevant build or lint command before opening a pull request.

## Configuration and data

- `.env` and `backend/.env` are local-only and must not be committed.
- The checked-in `.env.example` files contain placeholders only. Copy them locally and replace the values as needed.
- Do not use real account credentials, private financial records, database passwords, JWT secrets, or API keys in examples, screenshots, tests, or commits.
