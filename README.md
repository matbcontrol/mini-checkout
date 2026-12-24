# Offcut

A small shop that sells geometric art prints. You can browse the catalog, fill a cart, place an order, and then pay for it (simulated) or cancel it.

The server is Express with PostgreSQL, the web app is React with Vite, and all of it is TypeScript.

![The catalog page](docs/screenshot.png)

## Run it

You need Node 22.12 or newer. PostgreSQL comes with the npm packages, so there is nothing else to install.

```
npm install
npm run dev
```

Open http://localhost:3000. The first start takes a few seconds longer because it creates the database in `.data/dev`. Delete that folder to start over.

New versions of npm warn about the install scripts of some packages. The project works without those scripts.

Changes in `web/` appear in the browser at once. After a change in `server/` or `shared/`, restart the command.

If port 3000 is taken, copy `.env.example` to `.env` and change `PORT`. To use your own PostgreSQL, set `DATABASE_URL` in the same file. An empty database is enough: every start applies new migrations and adds missing products.

On Linux, run it as a normal user. PostgreSQL refuses to start as root.

With Docker, this builds and starts the production version with a separate database:

```
docker compose up --build
```

Without Docker, the production version is `npm run build` and then `npm start`. It needs `DATABASE_URL`.

## Tests

```
npm test
npm run lint
npm run typecheck
```

The API tests use a real PostgreSQL server that starts for the run and is removed after it. Each test file gets its own database. The parallel cases are in `test/concurrency.test.ts`: 20 customers for 5 prints, orders with the same prints in opposite order, a double click on the last print, one key with two different carts, and two cancellations at once.

To test against another server, set `DATABASE_URL` in the shell. The user must be allowed to create databases. The tests do not read `.env`.

## Layout

```
migrations/   SQL files, applied in name order
server/       the API. orders.ts has the transactions, quote.ts prices a cart
shared/       zod schemas, types and the shipping rule, used by both sides
web/          the React app. The prints are static SVG files in web/public/prints
test/         tests for both sides
```

## API

| Request                       | Answer                                                         |
| ----------------------------- | -------------------------------------------------------------- |
| `GET /api/products`           | the catalog                                                    |
| `POST /api/cart/quote`        | current prices, stock and totals for a cart                    |
| `POST /api/orders`            | places an order, needs an `Idempotency-Key` header with a UUID |
| `GET /api/orders/:id`         | one order                                                      |
| `POST /api/orders/:id/pay`    | marks a pending order as paid                                  |
| `POST /api/orders/:id/cancel` | cancels a pending order and returns the stock                  |
| `GET /api/health`             | checks the database connection                                 |

Errors always have the shape `{ "error": { "code", "message", ... } }`.

## How an order is placed

The cart page asks `POST /api/cart/quote` for names, prices and stock. Checkout sends product ids, quantities, the total that the customer saw and an idempotency key. `createOrder` in `server/orders.ts` does the rest in one transaction:

1. Add up repeated lines of the same product.
2. Lock the idempotency key, so requests with the same key run one after another. If this key already has an order, return it and stop.
3. Lock the product rows with `SELECT ... ORDER BY id FOR UPDATE`. Other orders for these prints wait here.
4. Check the stock. If a line is short, answer 409 `insufficient_stock` with a list of shortages.
5. Calculate the total from the locked rows. If it differs from the one the customer saw, answer 409 `price_changed` with a new quote. The page shows what changed and asks for a second click.
6. Take the stock, save the order with its items and commit.

An order starts as `pending` and becomes `paid` or `cancelled`. Cancelling returns the stock in the same transaction. A paid or cancelled order cannot change again.

## Decisions

### The cart lives in the browser

There are no accounts, so a cart on the server would need anonymous sessions and a cleanup job. `localStorage` keeps product ids and quantities only, and every price on the page comes from the server. The downside is that the cart stays on one device, and two open tabs can overwrite each other's cart.

### SQL without an ORM

The core of this project is one transaction with row locks, and it is easier to read and to check as SQL. In exchange, column names are mapped by hand, and the compiler does not see a typo in a query. The tests do.

### Row locks

The stock check and the stock update must see the same number. `FOR UPDATE` makes parallel orders for the same print wait for each other. The isolation level is READ COMMITTED, so an order that had to wait reads the stock that the other one left. Everybody locks products in id order, so orders cannot deadlock.

The cost is that orders for one popular print run one after another. One order takes a few milliseconds, so a small shop will not notice. `CHECK (stock >= 0)` stays in the schema in case other code forgets the lock.

### Integer cents

All amounts are integers, because sums of floating point numbers are not exact. The web app divides by 100 only to display a price. This works for one currency. A second one would need a currency column.

### An idempotency key for every checkout

The browser creates the key and sends it again when it repeats a failed request. After a double click or a lost answer the server returns the first order, and the stock is taken once.

This has limits. The server does not compare the two requests, so a client that reuses a key for a different cart also gets the first order. The page keeps the key in memory, and after a reload the next try counts as a new order. Browsers offer `crypto.randomUUID` only on localhost and over https, so checkout needs one of them.

### Order items copy the name and the price

An old order must not change when the product does. The cost is some repeated data.

### PostgreSQL from npm for development

The `embedded-postgres` package brings the real server, so development, tests and production use the same database. It adds about 100 MB to `node_modules`. Production does not need it, and `npm ci --omit=dev` leaves it out.

## Left out on purpose

- Accounts. Anyone who has the link to an order can open it, and the id in the link is random.
- Real payments. The pay button only changes the status.
- Expiry of unpaid orders. A pending order holds its stock until somebody cancels it. A real shop would cancel old pending orders with a scheduled job.
- An admin area. Prices and stock are changed in the database. `npm run dev` prints its address, so any PostgreSQL client can connect.
