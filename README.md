# StockSphere – Inventory & Supply Management

A working full-stack starter application with product, supplier and stock management.

## Requirements
- Node.js 20+
- npm 10+

## Setup
1. Extract the ZIP and open a terminal in the `StockSphere` folder.
2. Install dependencies:
   ```bash
   npm install
   npm install -w backend
   npm install -w frontend
   ```
3. Configure environment files (optional for local defaults):
   - Copy `backend/.env.example` to `backend/.env` and set a strong 32+ character `JWT_SECRET` (and `CLIENT_ORIGIN` if needed).
   - Copy `frontend/.env.example` to `frontend/.env` if overriding the default `/api` Vite dev proxy target (`VITE_API_URL`).
4. Run database migrations and seed development/demo data (first-time setup):
   ```bash
   npm run migrate -w backend
   npm run seed -w backend
   ```
   To inspect migration status: `npm run migrate:status -w backend` (set `DB_PATH` to target a custom SQLite file).
5. Start both applications:
   ```bash
   npm run dev
   ```
6. Open http://localhost:5173

Backend API: http://localhost:4000/api  
Health check: http://localhost:4000/api/health

## Verification
- Backend tests:
  ```bash
  npm test -w backend
  ```
- Frontend typecheck & production build:
  ```bash
  npm exec -w frontend -- tsc --noEmit
  npm run build
  ```

## Demo login (Local Development Only)
> **Local Development Only:** These seeded credentials are strictly for local development and testing—never use them in production environments.

- Email: `admin@stocksphere.local`
- Password: `Admin123!`

The SQLite database is stored at `backend/data/stocksphere.db` (override via `DB_PATH`), initialized via versioned SQL migrations in `backend/src/db/migrations/`, and populated for local development using `npm run seed -w backend`.

## Architecture
- **Backend (`backend/src/`):** Layered Express architecture with `config/env.js`, `db.js`, `db/` (`connection.js`, `migrator.js`, `migrate.js`, `seed.js`, `migrations/`), `app.js`, `server.js`, `routes/`, `controllers/`, `services/`, `middleware/` (`auth.js`, `errorHandler.js`), and `utils/` (`errors.js`, `asyncHandler.js`).
- **Frontend (`frontend/src/`):** React + TypeScript + Vite SPA communicating via `/api` proxy.

## Features
- JWT authentication and protected API routes
- Dashboard summary and low-stock indicators
- Product CRUD and search
- Supplier CRUD
- Stock adjustment with transaction history
- Input validation and centralized API errors
- Responsive React interface

## Notes
This is a development/demo baseline. Change the JWT secret and demo password before deployment. Use HTTPS, rate limiting, backups and a production database configuration before public deployment.

## Inventory reports and procurement planning

StockSphere includes protected APIs for inventory valuation, ABC analysis, stock health, demand-based replenishment, supplier purchase planning, and CSV exports. See [Inventory Reports](docs/INVENTORY_REPORTS.md) for endpoint details, query parameters, and forecast assumptions.
