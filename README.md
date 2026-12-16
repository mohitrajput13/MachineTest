# Multi-Vendor Marketplace Backend

A REST API built with **Node.js, Express, TypeScript, MongoDB, Redis and BullMQ**.

## Tech Stack
- Node.js + Express + TypeScript
- MongoDB + Mongoose
- Redis + BullMQ
- JWT Authentication + Argon2
- Zod Validation + Pino Logging
- Jest Testing

## Getting Started

**Requirements:** Node.js 22+ and Docker Desktop.

```bash
npm install
cp .env.example .env
```

Configure your JWT secrets in `.env`, then start the services:

```bash
docker compose up --build
```

**API URL:** `http://localhost:4000/api`

**Health Check:** `GET /api/health`

## Main Features

- Customer, Vendor and Admin authentication with role-based access.
- JWT access and refresh token rotation.
- Product management, search and pagination.
- Multi-vendor checkout with inventory reservation.
- Order management and status validation.
- Idempotent checkout and transaction safety.
- Commission, tax and settlement ledger.
- Redis caching and BullMQ background jobs.
- Audit logs and centralized error handling.

## Testing

```bash
npm run typecheck
npm test
npm run test:concurrency
```

## API Documentation

Import the provided Postman collection to test authentication, products, inventory, orders and admin APIs.
