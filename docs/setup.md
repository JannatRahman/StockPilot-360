# Local setup

## Prerequisites

- Node.js and npm compatible with the installed Next.js 16 toolchain.
- PostgreSQL accessible to the app and Prisma CLI.
- Credentials for any integrations you intend to exercise (Google auth and Stripe are optional for basic local page/API work but required for those integrations).

## Install and configure

From the repository root:

```bash
npm ci
copy .env.example .env
```

On macOS/Linux, use `cp .env.example .env` instead of `copy`. Set the variables needed for your scenario in `.env`; do not commit secrets. `DATABASE_URL` and `BETTER_AUTH_SECRET` are needed for the database-backed/authenticated application. `BETTER_AUTH_URL` should match the local origin (the example uses `http://localhost:3000`). Google and Stripe variables are integration-specific. The complete variable-name list is in `.env.example`.

Generate the Prisma client and apply the committed migrations to the configured development database:

```bash
npx prisma generate
npx prisma migrate deploy
```

`prisma migrate deploy` applies migrations already present; it does not create a new migration. To create a development migration after an intentional schema change, use `npx prisma migrate dev --name <description>` only against a development database. Do not point migration commands at production as part of this setup guide. Seed source files exist in `prisma/seeds/` and `prisma/seed.ts`, but `package.json` does not currently define a seed script.

## Run

```bash
npm run dev
```

Open `http://localhost:3000`. Available package scripts:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create a production build using the configured Next.js bundler |
| `npm run start` | Serve a previously built production output |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest and the explicitly listed Node test suite |

Vitest is configured in `vitest.config.ts`; Node built-in tests run separately through the `test:node` script and `tests/node-test-loader.mjs`. Current counts and build scope are in [QA evidence](qa-and-limitations.md).

## Troubleshooting and boundaries

- Prisma CLI reads the datasource URL through `prisma.config.ts`; ensure `DATABASE_URL` is set before Prisma commands.
- Missing optional provider values prevent those provider flows from working; use test credentials and provider sandboxes as appropriate.
- Some dashboard areas display demo fixtures or explicitly unavailable states. Do not use demo figures as database verification; see [known limitations](qa-and-limitations.md).
- Production build verification used an isolated temporary project copy with Webpack so the existing `.next` directory was preserved; see [QA evidence](qa-and-limitations.md).
