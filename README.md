# Multi-Vendor Marketplace Backend

TypeScript backend for the machine test: Express, MongoDB replica set, Redis, BullMQ, Argon2, JWT refresh rotation, Zod, Pino and Jest.

## Run locally

Requirements: Docker Desktop and Node.js 22+.

```bash
cp .env.example .env
# Set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET to different random strings (32+ chars).
docker compose up --build
```

API base URL: `http://localhost:4000/api`; health endpoint: `GET /api/health`.

For local development outside Docker, change `MONGODB_URI` in `.env` to `mongodb://127.0.0.1:27017/marketplace?replicaSet=rs0` and `REDIS_URL` to `redis://127.0.0.1:6379`. Run MongoDB as a single-node replica set and Redis, then `npm install`, `npm run dev`, and in another terminal `npm run worker:dev`.

## Architecture

```mermaid
flowchart LR
  Client --> Express
  Express --> Middleware[Auth / RBAC / Validation / Rate limit]
  Middleware --> Services[Domain services]
  Services --> Mongo[(MongoDB replica set)]
  Services --> Redis[(Redis)]
  Services --> Queue[BullMQ]
  Queue --> Worker[Worker process]
  Worker --> Mongo
  Worker --> DLQ[Dead-letter queue]
```

## Routes

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Register customer/vendor |
| POST | `/auth/login` | Public | Login; refresh token is HttpOnly cookie |
| POST | `/auth/refresh` | Cookie/token | Rotate refresh token |
| POST | `/auth/logout` | Authenticated | Revoke current or all sessions (`{"all":true}`) |
| POST | `/products` | Vendor/Admin | Create product |
| GET | `/products` | Public | Filter, search, cursor pagination |
| GET | `/products/:slug` | Public | Product detail |
| PATCH | `/products/:id` | Vendor/Admin | Owner-only update |
| DELETE | `/products/:id` | Vendor/Admin | Owner-only soft delete |
| PATCH | `/inventory/:productId/stock` | Vendor/Admin | Audited stock adjustment |
| POST | `/orders` | Customer | Checkout; requires `Idempotency-Key` |
| GET | `/orders/my` | Customer/Admin | Customer orders |
| GET | `/orders/vendor` | Vendor/Admin | Only own vendor sub-orders |
| PATCH | `/orders/:subOrderId/status` | Vendor/Admin | State-machine transition |
| GET | `/admin/audit-logs` | Admin | Audit query |
| PATCH | `/admin/users/:userId/role` | Admin | Role change |
| POST | `/orders/webhooks/payment-simulation` | Local test only | Simulate verified payment callback |

## Inventory and order accounting

- `stock` is physical inventory. `reservedStock` is held inventory for unpaid checkouts.
- Checkout atomically increments `reservedStock` only when `stock - reservedStock >= quantity`, inside a MongoDB transaction.
- Successful payment atomically decrements both `stock` and `reservedStock`.
- Expiry/cancellation releases a reservation by decrementing `reservedStock` only. It must not add to physical stock because checkout did not deduct it.
- Commission/tax use basis points configured in `.env`. Client-submitted price, commission, tax and vendor payout are never trusted.
- A paid sub-order creates a unique settlement-ledger record. Actual bank payout integration is intentionally not simulated.

## Idempotency

`IdempotencyRecord` has a unique `(customerId,key)` index, SHA-256 request hash, processing/completed state and 24-hour TTL. Concurrent duplicate requests wait for the original response; a key reused with a different payload returns 409. A transaction reserves inventory and creates the order. A failed checkout removes its processing claim.

## Security notes

- Argon2id password hashes.
- Access token 15 minutes; refresh token 7 days; refresh token hashes stored in MongoDB.
- Refresh rotation consumes the prior token conditionally. Reuse revokes the token family.
- Access middleware checks session and family revocation in Redis.
- Vendor ownership checks are enforced in service/database queries.
- Helmet, explicit CORS allowlist, Zod validation, JSON body size limit and Redis-backed rate limiting.
- Refresh tokens are HttpOnly cookies. In production, use HTTPS, `COOKIE_SECURE=true`, CSRF protection, strict cookie-domain policy, and verify payment provider webhook signatures over the raw request body.
- MongoDB and Redis should not be exposed publicly in production. Use least-privilege database credentials and TLS.

## Queue and retries

Order-created and order-expiry jobs use BullMQ with exponential retry. Exhausted jobs are copied to `order-events-dlq`. Notification adapter is a logged placeholder; connect a real mail/SMS provider before production.

## Indexes and query plan

Product indexes cover unique SKU/slug, vendor status/time, category/price and text search. Orders index customer/time, vendor/time and expiry/payment status. Sessions and idempotency records use TTL indexes. Review production plans with:

```ts
const plan = await Product.find({ status: "active" })
  .sort({ _id: -1 }).limit(20).explain("executionStats");
console.dir(plan, { depth: 5 });
```

Text search, compound sorting and cursor filters may require separate indexes for the exact query patterns; validate with representative production data.

## Tests

```bash
npm test
npm run test:concurrency
npm run typecheck
```

The concurrency suite uses `MongoMemoryReplSet` and fires 20 independent checkouts for 5 available units. Expected: 5 successful orders, 15 HTTP-domain 409 errors, physical stock 5 and reserved stock 5. It also checks idempotency replay and payload mismatch. Run the tests in an environment where mongodb-memory-server can download/start its MongoDB binary.

## Scope and production caveats

This implements a working machine-test backend baseline, including checkout reservation, simulated payment confirmation, ledger creation and expiry. It is not a real payment processor or production marketplace launch: provider-specific webhook signature verification, actual disbursement, tax jurisdiction rules, CSRF protection, observability export, notification delivery and operational DLQ tooling require deployment-specific integration.
