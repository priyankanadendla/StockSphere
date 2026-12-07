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
3. Start both applications:
   ```bash
   npm run dev
   ```
4. Open http://localhost:5173

Backend API: http://localhost:4000/api  
Health check: http://localhost:4000/api/health

## Demo login
- Email: `admin@stocksphere.local`
- Password: `Admin123!`

The SQLite database is created automatically at `backend/data/stocksphere.db` and seeded on first launch.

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
