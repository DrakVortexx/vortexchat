-- VortexChat Database Schema (PostgreSQL / Supabase)
-- Auth + friends + DMs + calls

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS "User" (
  "id"           TEXT NOT NULL DEFAULT uuid_generate_v4(),
  "username"     TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "avatarUrl"    TEXT NOT NULL,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "User_username_key" ON "User"("username");

CREATE TABLE IF NOT EXISTS "Session" (
  "id"        TEXT NOT NULL DEFAULT uuid_generate_v4(),
  "token"     TEXT NOT NULL,
  "userId"    TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Session_token_key" ON "Session"("token");
CREATE INDEX IF NOT EXISTS "Session_userId_idx" ON "Session"("userId");

CREATE TABLE IF NOT EXISTS "Friend" (
  "id"         TEXT NOT NULL DEFAULT uuid_generate_v4(),
  "fromUserId" TEXT NOT NULL,
  "toUserId"   TEXT NOT NULL,
  "status"     TEXT NOT NULL DEFAULT 'pending',
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Friend_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Friend_fromUserId_toUserId_key" ON "Friend"("fromUserId", "toUserId");
CREATE INDEX IF NOT EXISTS "Friend_fromUserId_idx" ON "Friend"("fromUserId");
CREATE INDEX IF NOT EXISTS "Friend_toUserId_idx" ON "Friend"("toUserId");

CREATE TABLE IF NOT EXISTS "DirectMessage" (
  "id"         TEXT NOT NULL DEFAULT uuid_generate_v4(),
  "fromUserId" TEXT NOT NULL,
  "toUserId"   TEXT NOT NULL,
  "content"    TEXT NOT NULL,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DirectMessage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "DirectMessage_fromUserId_idx" ON "DirectMessage"("fromUserId");
CREATE INDEX IF NOT EXISTS "DirectMessage_toUserId_idx" ON "DirectMessage"("toUserId");

CREATE TABLE IF NOT EXISTS "Call" (
  "id"         TEXT NOT NULL DEFAULT uuid_generate_v4(),
  "fromUserId" TEXT NOT NULL,
  "toUserId"   TEXT NOT NULL,
  "type"       TEXT NOT NULL,
  "status"     TEXT NOT NULL DEFAULT 'ringing',
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Call_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "Call_fromUserId_idx" ON "Call"("fromUserId");
CREATE INDEX IF NOT EXISTS "Call_toUserId_idx" ON "Call"("toUserId");
