# VortexChat

Simple Node.js chat app with sign up/login, friend requests, DMs, and call signaling (voice/video via WebRTC when supported).

## Features
- Sign up / log in (session cookie, stored in DB)
- Add friend by username
- Accept/decline friend requests
- Friend list -> open DM
- Realtime DM updates via Socket.IO
- Voice/video call request flow + WebRTC signaling (media works only on browsers that support WebRTC/getUserMedia)

## Env vars
Required:
- `DATABASE_URL` = PostgreSQL connection string (Supabase/Postgres)

Optional:
- `PORT` (default `3000`)
- `NODE_ENV` (`production` enables secure session cookies over HTTPS)

See `.env.example`.

## Setup
```bash
npm install
# set DATABASE_URL in .env
npm run db:push
npm run dev
```
Open http://localhost:3000

## Notes
- The frontend uses ES5 + XHR + polling Socket.IO for better compatibility with older browsers (including Android 4.4 Chrome).
- WebRTC voice/video is best-effort; Android 4.4 Chrome usually cannot do modern WebRTC media.
