-- VortexChat Database Schema (PostgreSQL / Supabase)
-- Use this to bootstrap the database without Prisma.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS "Profile" (
  "id"        TEXT NOT NULL DEFAULT uuid_generate_v4(),
  "userId"    TEXT NOT NULL,
  "name"      TEXT NOT NULL,
  "imageUrl"  TEXT NOT NULL,
  "email"     TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Profile_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Profile_userId_key" ON "Profile"("userId");

CREATE TABLE IF NOT EXISTS "Server" (
  "id"         TEXT NOT NULL DEFAULT uuid_generate_v4(),
  "name"       TEXT NOT NULL,
  "imageUrl"   TEXT NOT NULL,
  "inviteCode" TEXT NOT NULL,
  "profileId"  TEXT NOT NULL,
  "isGroup"    BOOLEAN NOT NULL DEFAULT true,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Server_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Server_inviteCode_key" ON "Server"("inviteCode");
CREATE INDEX IF NOT EXISTS "Server_profileId_idx" ON "Server"("profileId");

CREATE TABLE IF NOT EXISTS "Member" (
  "id"        TEXT NOT NULL DEFAULT uuid_generate_v4(),
  "role"      TEXT NOT NULL DEFAULT 'GUEST',
  "profileId" TEXT NOT NULL,
  "serverId"  TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Member_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "Member_profileId_idx" ON "Member"("profileId");
CREATE INDEX IF NOT EXISTS "Member_serverId_idx" ON "Member"("serverId");

CREATE TABLE IF NOT EXISTS "Channel" (
  "id"        TEXT NOT NULL DEFAULT uuid_generate_v4(),
  "name"      TEXT NOT NULL,
  "type"      TEXT NOT NULL DEFAULT 'TEXT',
  "profileId" TEXT NOT NULL,
  "serverId"  TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Channel_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "Channel_profileId_idx" ON "Channel"("profileId");
CREATE INDEX IF NOT EXISTS "Channel_serverId_idx" ON "Channel"("serverId");

CREATE TABLE IF NOT EXISTS "Message" (
  "id"        TEXT NOT NULL DEFAULT uuid_generate_v4(),
  "content"   TEXT NOT NULL,
  "fileUrl"   TEXT,
  "memberId"  TEXT NOT NULL,
  "channelId" TEXT NOT NULL,
  "deleted"   BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "Message_memberId_idx" ON "Message"("memberId");
CREATE INDEX IF NOT EXISTS "Message_channelId_idx" ON "Message"("channelId");

CREATE TABLE IF NOT EXISTS "Conversation" (
  "id"          TEXT NOT NULL DEFAULT uuid_generate_v4(),
  "memberOneId" TEXT NOT NULL,
  "memberTwoId" TEXT NOT NULL,
  CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Conversation_memberOneId_memberTwoId_key" ON "Conversation"("memberOneId", "memberTwoId");
CREATE INDEX IF NOT EXISTS "Conversation_memberTwoId_idx" ON "Conversation"("memberTwoId");

CREATE TABLE IF NOT EXISTS "DirectMessage" (
  "id"             TEXT NOT NULL DEFAULT uuid_generate_v4(),
  "content"        TEXT NOT NULL,
  "fileUrl"        TEXT,
  "memberId"       TEXT NOT NULL,
  "conversationId" TEXT NOT NULL,
  "deleted"        BOOLEAN NOT NULL DEFAULT false,
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DirectMessage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "DirectMessage_memberId_idx" ON "DirectMessage"("memberId");
CREATE INDEX IF NOT EXISTS "DirectMessage_conversationId_idx" ON "DirectMessage"("conversationId");

CREATE TABLE IF NOT EXISTS "Friend" (
  "id"        TEXT NOT NULL DEFAULT uuid_generate_v4(),
  "userId"    TEXT NOT NULL,
  "friendId"  TEXT NOT NULL,
  "status"    TEXT NOT NULL DEFAULT 'pending',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Friend_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Friend_userId_friendId_key" ON "Friend"("userId", "friendId");
CREATE INDEX IF NOT EXISTS "Friend_userId_idx" ON "Friend"("userId");
CREATE INDEX IF NOT EXISTS "Friend_friendId_idx" ON "Friend"("friendId");
