# Haat — Multi-Vendor Marketplace

Many independent sellers, one unified cart. Customers can browse real product listings across verified stores, buy from multiple sellers in a single checkout, rate both stores and items with 1–5 star reviews, and track parcels live. Orders split automatically into one sub-order per seller, funds sit in escrow until delivery, and the admin runs idempotent payouts.

The backend is built as independent Node.js microservices communicating over RabbitMQ topic events with an Outbox relay and idempotent consumers.

## Features

### Customer
- Modern storefront with hero showcase, live search, category chips, store filtering, sorting (including **Top rated ★**), and wishlist (`♥ Saved`)
- Real local product photography served from the gateway
- **Star ratings & reviews** on both **items** (product modal & order history) and **seller stores** (dedicated storefront pages `#/stores` and `#/store/:vendorId`)
- Persistent cart per account (with automatic guest-to-customer cart merge on login), quantity controls, and working item removal
- Multi-seller checkout with idempotency protection, live order progress stepper (`Placed → Packing → Shipped → Delivered`), and parcel returns

### Seller
- Store onboarding with KYC document details and admin verification
- Live earnings dashboard (`Held`, `Ready for payout`, `Paid`) with a 7-day bar chart and store star ratings/reviews
- Order fulfilment workflow (`Ship` with inline tracking number, `Deliver`, `Cancel`)
- Full product management (create, edit title/price/stock/category/image with preset image gallery, hide/show)

### Admin
- **Stock & Inventory Access**: View all products across every seller, filter by low/out-of-stock or hidden status, update stock counts directly, and toggle product visibility
- **Customer & Login Activity**: View all registered customers and sellers, see **login count**, **last login timestamp**, total orders, spend, a live **Recent Login Activity** feed, and suspend/activate accounts
- **Seller Approvals & Commissions**: Approve or suspend stores, set per-seller commission percentages, view store ratings, and delete suspended stores
- **Platform Analytics, Orders & Settlement**: 7-day gross sales chart, all-orders monitor, idempotent payout settlement (`Run payouts now`), and live **System Health** + RabbitMQ queue depths

## Architecture

```mermaid
flowchart LR
  Browser --> Gateway
  Gateway --> Auth
  Gateway --> Catalogue
  Gateway --> Orders
  Gateway --> Payments
  Gateway --> Notifications
  Auth <--> MQ{{RabbitMQ}}
  Catalogue <--> MQ
  Orders <--> MQ
  Payments <--> MQ
  Notifications <--> MQ
```

| Service | Database | Responsibility |
|---|---|---|
| `gateway` | — | Serves SPA & product images, JWT auth check, rate limit, correlation ID, proxies `/api/*` |
| `auth` | `auth_db` | Register, login, login activity tracking, roles (`customer`, `vendor`, `admin`), admin user management |
| `catalogue` | `catalogue_db` | Vendor onboarding/approval, products, stock reservations, admin stock control, store & product star ratings/reviews |
| `orders` | `orders_db` | Checkout, `Idempotency-Key`, per-seller sub-orders, fulfilment, returns |
| `payments` | `payments_db` | Payment capture, commission split, escrow ledger, idempotent payouts |
| `notifications` | `notifications_db` | Event-driven alerts for customers and sellers |

## Quick Start (Docker)

Prerequisites: Docker & Docker Compose.

1. Copy the example environment file (and update `JWT_SECRET` & `ADMIN_PASSWORD` for production):
   ```bash
   cp .env.example .env
   ```
2. Build and start all services:
   ```bash
   docker compose up -d --build
   ```
3. Open **http://localhost:8080** (wait ~30 seconds on first boot for MongoDB & RabbitMQ).
   - RabbitMQ Management UI: **http://localhost:15672** (`guest` / `guest`)

### Demo Accounts
After logging in as Admin and clicking **Load demo data** on the Admin page (which seeds 3 verified stores, 12 products with real photos, and sample store/product ratings):

| Role | Email | Password |
|---|---|---|
| Admin | `admin@haat.local` | `admin123` |
| Customer | `customer@haat.demo` | `demo123` |
| Sellers | `seller1@haat.demo`, `seller2@haat.demo`, `seller3@haat.demo` | `demo123` |

One-click demo login buttons are also available on the Login page.

## Automated End-to-End Tests

With the stack running:

```bash
docker compose --profile test run --rm tests
```

This tests order splitting across sellers, idempotency keys, declined payments, stock contention (saga compensation & automatic refund), fulfilment transitions, authorization checks, commission math, idempotent payouts, and post-payout returns.

To clean up leftover test data after an interrupted run:

```bash
docker compose exec -T mongo mongosh --quiet < scripts/clean-test-data.js
```

## Deployment
See [DEPLOY.md](DEPLOY.md) for the step-by-step guide. In short: a small VPS, `docker-compose.prod.yml`, and Caddy for automatic HTTPS. Only ports 80 and 443 are public; MongoDB, RabbitMQ and the services stay on a private network, and the admin password, JWT secret and database passwords must be set in `.env.prod`.

## Tech Stack

Node.js 20, Express, MongoDB (Mongoose), RabbitMQ (`amqplib`), JWT, bcryptjs, Docker Compose, Vanilla JS + CSS SPA.
