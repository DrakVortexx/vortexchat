# VortexChat

Simple real-time chat app built with Node.js, Express, Socket.IO, and Prisma (PostgreSQL).

## Files

- `index.html` - chat UI
- `server.js` - Express + Socket.IO server and API
- `package.json` - Node.js project config/scripts
- `schema.sql` - PostgreSQL schema (bootstrap without Prisma)
- `prisma/schema.prisma` - Prisma schema (same data model)

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create `.env` from `.env.example` and set `DATABASE_URL`.
3. Create/update the database schema:
   ```bash
   npm run db:push
   ```
   (Or run `schema.sql` directly on your Postgres database.)
4. Start the server:
   ```bash
   npm run dev
   ```
5. Open http://localhost:3000

## How it works

- On first load, the server bootstraps a default profile, server, and `#general` channel if they don't exist.
- Messages are stored in Postgres via Prisma.
- New messages are broadcast in realtime with Socket.IO.

## Notes

- This project uses a default local demo user (`vortex-default-user`) for simplicity.
- For production, add real authentication and authorization.
