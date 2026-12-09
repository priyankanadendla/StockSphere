# StockSphere 100-PR Development Progress Tracker

Baseline branch: `develop`  
Existing merged PR: **PR #1** (`feature/owner-auth-security`) — Authentication hardening and security tests.

## Summary

| Status | Count |
| --- | --- |
| Merged | 3 (PR #1 – PR #3) |
| Ready for Review | 1 (PR #4) |
| Planned | 97 (PR #5 – PR #101) |

## Pull Request Tracker

| PR # | Module | Feature Name | Branch | Status |
| --- | --- | --- | --- | --- |
| #1 | Baseline | Authentication and Security | `feature/owner-auth-security` | Merged |
| #2 | 1. Architecture & Security | Baseline Bug Fixes, TS Strictness & Git Hygiene | `feature/baseline-fixes-hygiene` | Merged |
| #3 | 1. Architecture & Security | Modular Backend Architecture & Error Handling Layer | `feature/modular-backend-architecture` | Merged |
| #4 | 1. Architecture & Security | Versioned Database Migration Runner & Seed CLI | `feature/database-migration-seed-cli` | Ready for PR |
| #5 | 1. Architecture & Security | Security Hardening, Rate Limiting & Schema Validation | — | Planned |
| #6 | 1. Architecture & Security | Frontend Modularization, Routing & Shared UI System | — | Planned |
| #7 | 2. Auth & Authorization | Session Hydration (`/api/me`), Active User Check & Password Change | — | Planned |
| #8 | 2. Auth & Authorization | Refresh Token Rotation & Server-Side Logout | — | Planned |
| #9 | 2. Auth & Authorization | Self-Service User Registration & Email Verification | — | Planned |
| #10 | 2. Auth & Authorization | Password Reset Flow & Account Lockout Protection | — | Planned |
| #11 | 2. Auth & Authorization | Role-Based Access Control (RBAC) Middleware & UI Guards | — | Planned |
| #12 | 3. User & Role Management | Admin User Directory & Account Lifecycle Management | — | Planned |
| #13 | 3. User & Role Management | Dynamic Roles & Granular Permission Matrix | — | Planned |
| #14 | 3. User & Role Management | Admin User Invitations & Onboarding Workflow | — | Planned |
| #15 | 3. User & Role Management | System Security & Activity Audit Log | — | Planned |
| #16 | 3. User & Role Management | Active Sessions Management & Warehouse Access Scoping | — | Planned |
| #17 | 4. Product Management | Product Detail Page, Inline Validation & Integer Enforcement | — | Planned |
| #18 | 4. Product Management | Product Lifecycle Status, Cost Price & Margin Tracking | — | Planned |
| #19 | 4. Product Management | Product Variants & Attribute Matrix | — | Planned |
| #20 | 4. Product Management | Product Images & Spec Sheet Attachments | — | Planned |
| #21 | 4. Product Management | Bulk Product CSV Import & Batch Update Actions | — | Planned |
| #22 | 5. Category Management | Normalized Categories Table & CRUD Management | — | Planned |
| #23 | 5. Category Management | Hierarchical Sub-Categories & Tree Navigation | — | Planned |
| #24 | 5. Category Management | Category Default Policies (Reorder, Tax & Valuation) | — | Planned |
| #25 | 5. Category Management | Category Merge & Safe Reassignment | — | Planned |
| #26 | 5. Category Management | Category Stock Distribution & Health Analytics | — | Planned |
| #27 | 6. Inventory Management | Inventory Cost Layers & Valuation Engine (FIFO / WAC) | — | Planned |
| #28 | 6. Inventory Management | Structured Adjustment Reasons, Approvals & Bulk Adjust | — | Planned |
| #29 | 6. Inventory Management | Cycle Counting & Physical Stock Reconciliation | — | Planned |
| #30 | 6. Inventory Management | Lot / Batch Tracking & Expiry Date Management | — | Planned |
| #31 | 6. Inventory Management | Safety Stock, Min/Max Thresholds & Reorder Calculator | — | Planned |
| #32 | 7. Supplier Management | Complete Supplier CRUD, Extended Fields & Detail View | — | Planned |
| #33 | 7. Supplier Management | Supplier Multi-Contact Address Book | — | Planned |
| #34 | 7. Supplier Management | Supplier Product Catalog, Costing & MOQ Mapping | — | Planned |
| #35 | 7. Supplier Management | Supplier Performance Scorecard & Reliability Metrics | — | Planned |
| #36 | 7. Supplier Management | Supplier Approval Status, Compliance Docs & Purchasing Guard | — | Planned |
| #37 | 8. Purchase Orders | Purchase Order Schema & Draft Creation | — | Planned |
| #38 | 8. Purchase Orders | PO Approval Workflow, Submission & Cancellation | — | Planned |
| #39 | 8. Purchase Orders | Goods Receipt Notes (GRN) & Partial Receiving | — | Planned |
| #40 | 8. Purchase Orders | Purchase Returns & Vendor Debit Tracking | — | Planned |
| #41 | 8. Purchase Orders | Low-Stock Reorder Suggestions to Draft POs | — | Planned |
| #42 | 9. Sales Orders | Customer Directory & Sales Order Creation | — | Planned |
| #43 | 9. Sales Orders | Sales Order Confirmation, Reservation & Pick/Pack Flow | — | Planned |
| #44 | 9. Sales Orders | Order Fulfillment, Shipment Dispatch & Carrier Tracking | — | Planned |
| #45 | 9. Sales Orders | Sales Returns (RMA) & Restock Disposition | — | Planned |
| #46 | 9. Sales Orders | Order Invoicing & Payment Status Tracking | — | Planned |
| #47 | 10. Warehouse Management | Multi-Warehouse Registry & Stock Migration | — | Planned |
| #48 | 10. Warehouse Management | Warehouse Storage Zones, Aisles & Bin Locations | — | Planned |
| #49 | 10. Warehouse Management | Warehouse Capacity Utilization & Operational KPIs | — | Planned |
| #50 | 10. Warehouse Management | Warehouse-Aware Product Breakdown & Stock Routing | — | Planned |
| #51 | 10. Warehouse Management | Dock Scheduling & Inbound/Outbound Queue | — | Planned |
| #52 | 11. Transfers & Reservations | Inter-Warehouse Stock Transfer Requests & Approval | — | Planned |
| #53 | 11. Transfers & Reservations | In-Transit Tracking & Transfer Receipt Reconciliation | — | Planned |
| #54 | 11. Transfers & Reservations | Atomic Stock Reservation Engine | — | Planned |
| #55 | 11. Transfers & Reservations | Quarantine & Quality Hold Management | — | Planned |
| #56 | 11. Transfers & Reservations | Reservations & Transfers Ledger with Manual Release Controls | — | Planned |
| #57 | 12. Transaction History | Enriched Append-Only Stock Ledger Schema | — | Planned |
| #58 | 12. Transaction History | Paginated & Filterable Movement History API/UI | — | Planned |
| #59 | 12. Transaction History | Product Stock Card & Movement Timeline | — | Planned |
| #60 | 12. Transaction History | Corrective Reversal Journal Entries | — | Planned |
| #61 | 12. Transaction History | Daily Inventory Snapshots & Ledger Integrity Verifier | — | Planned |
| #62 | 13. Notifications & Alerts | In-App Notification Center & Unread Feed | — | Planned |
| #63 | 13. Notifications & Alerts | Configurable Low-Stock & Out-of-Stock Alert Rules | — | Planned |
| #64 | 13. Notifications & Alerts | Expiry, Overstock & Overdue PO Alert Triggers | — | Planned |
| #65 | 13. Notifications & Alerts | User Notification Preferences & Digest Settings | — | Planned |
| #66 | 13. Notifications & Alerts | Signed Outbound Webhooks for External Integrations | — | Planned |
| #67 | 14. Dashboard & Analytics | Operational Dashboard Overhaul & Recent Activity Feed | — | Planned |
| #68 | 14. Dashboard & Analytics | Interactive Stock Movement & Value Trend Charts | — | Planned |
| #69 | 14. Dashboard & Analytics | ABC Inventory Classification & Turnover Analytics | — | Planned |
| #70 | 14. Dashboard & Analytics | Sales Revenue, PO Spend & Gross Margin Analytics | — | Planned |
| #71 | 14. Dashboard & Analytics | Dead Stock, Slow-Moving SKU & Carrying Cost Report | — | Planned |
| #72 | 15. Reporting & Exports | Safe CSV Export Engine Across Core Entities | — | Planned |
| #73 | 15. Reporting & Exports | Branded PDF Generator for Orders, GRNs & Invoices | — | Planned |
| #74 | 15. Reporting & Exports | Inventory Valuation & Stock Aging Reports (CSV/PDF) | — | Planned |
| #75 | 15. Reporting & Exports | Saved Custom Report Builder & Column Presets | — | Planned |
| #76 | 15. Reporting & Exports | Export History & Download Artifact Center | — | Planned |
| #77 | 16. Barcode & QR | Barcode Schema & Server-Side Code128 / QR Code Generator | — | Planned |
| #78 | 16. Barcode & QR | Printable Barcode & QR Label Sheet Designer | — | Planned |
| #79 | 16. Barcode & QR | Fast Barcode Lookup & Hardware Scanner Mode | — | Planned |
| #80 | 16. Barcode & QR | Browser Camera QR/Barcode Scanner | — | Planned |
| #81 | 16. Barcode & QR | Scan-to-Receive (PO) & Scan-to-Pick (SO) Verification | — | Planned |
| #82 | 17. Demand Forecasting | Historical Demand Aggregation Pipeline | — | Planned |
| #83 | 17. Demand Forecasting | Moving Average & Exponential Smoothing Forecast Engine | — | Planned |
| #84 | 17. Demand Forecasting | Seasonal Trend Detection & Multi-Horizon Forecast Chart | — | Planned |
| #85 | 17. Demand Forecasting | Days-of-Stock-Remaining & Projected Stockout Alerts | — | Planned |
| #86 | 17. Demand Forecasting | Forecast-Driven Replenishment Planner | — | Planned |
| #87 | 18. Search & Filtering | Server-Side Pagination, Sorting & SQLite FTS5 Search | — | Planned |
| #88 | 18. Search & Filtering | Multi-Faceted Filter Drawer & URL Query Sync | — | Planned |
| #89 | 18. Search & Filtering | Global Command Palette (`Ctrl+K`) Unified Search | — | Planned |
| #90 | 18. Search & Filtering | Saved Filter Views & Quick Preset Chips | — | Planned |
| #91 | 18. Search & Filtering | Fuzzy Typo-Tolerant Search & Recently Viewed Bar | — | Planned |
| #92 | 19. Background Jobs | Persistent SQLite Job Queue & Worker Engine | — | Planned |
| #93 | 19. Background Jobs | Automated Scheduled Tasks (Alerts, Expiry & Reservation Cleanup) | — | Planned |
| #94 | 19. Background Jobs | Asynchronous Heavy Exports, Imports & Forecast Jobs | — | Planned |
| #95 | 19. Background Jobs | Event-Driven Supply Chain Automation Rules Engine | — | Planned |
| #96 | 19. Background Jobs | Background Jobs & Automation Monitoring Console | — | Planned |
| #97 | 20. Testing & Release | Comprehensive Backend Integration & Concurrency Test Suite | — | Planned |
| #98 | 20. Testing & Release | Frontend Unit (Vitest) & End-to-End (Playwright) Test Suite | — | Planned |
| #99 | 20. Testing & Release | Performance Profiling, DB Indexing & Frontend Bundle Optimization | — | Planned |
| #100 | 20. Testing & Release | OpenAPI 3.1 Documentation & Architecture Runbooks | — | Planned |
| #101 | 20. Testing & Release | Dockerization, GitHub Actions CI/CD & Production Hardening | — | Planned |


## Batch 1 implementation status

- [x] Product Categories Management — branch `feature/product-category-management`; normalized categories table, legacy category backfill, protected CRUD API, product category selector, management screen, and service tests.
- [x] Server-side Product Pagination — branch `feature/server-side-product-pagination`; database-backed search pagination, total counts, low-stock filtering, responsive page controls, and service regression tests.
- [x] Bulk Product CSV Import — branch `feature/bulk-product-csv-import`; authenticated CSV endpoint, quoted-field parsing, row validation and duplicate reporting, transactional product/stock-ledger inserts, upload UI, and regression tests.
- [ ] Cycle Counting & Stock Reconciliation — branch `feature/cycle-count-stock-reconciliation`; immutable snapshot quantities, physical count entry, variance review, guarded reconciliation, stock ledger adjustments, and regression tests (PR in progress).
- [ ] Batch and Expiry Management — branch `feature/batch-expiry-management`; legacy-stock backfill, batch receipts/issues/disposals, expiry filters, product/batch quantity consistency, frontend register, and regression tests (PR in progress).
