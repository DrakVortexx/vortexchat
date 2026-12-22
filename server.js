import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { Server } from "socket.io";
import { PrismaClient } from "@prisma/client";
import { v4 as uuid } from "uuid";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  transports: ["polling", "websocket"],
  allowEIO3: true,
});
const prisma = new PrismaClient();

const PORT = process.env.PORT || 3000;
const DEFAULT_USER_ID = "vortex-default-user";

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

async function ensureBootstrap() {
  let profile = await prisma.profile.findUnique({ where: { userId: DEFAULT_USER_ID } });
  if (!profile) {
    profile = await prisma.profile.create({
      data: {
        userId: DEFAULT_USER_ID,
        name: "Vortex User",
        imageUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=vortex",
        email: "user@vortexchat.com",
      },
    });
  }

  let serverRec = await prisma.server.findFirst({
    where: { profileId: profile.id },
    include: { channels: true, members: true },
  });

  if (!serverRec) {
    serverRec = await prisma.server.create({
      data: {
        name: "VortexChat",
        imageUrl: "https://api.dicebear.com/7.x/shapes/svg?seed=vortexchat",
        inviteCode: uuid(),
        profileId: profile.id,
        members: { create: [{ profileId: profile.id, role: "ADMIN" }] },
        channels: { create: [{ name: "general", type: "TEXT", profileId: profile.id }] },
      },
      include: { channels: true, members: true },
    });
  } else if (serverRec.channels.length === 0) {
    await prisma.channel.create({
      data: { name: "general", type: "TEXT", profileId: profile.id, serverId: serverRec.id },
    });
    serverRec = await prisma.server.findUnique({
      where: { id: serverRec.id },
      include: { channels: true, members: true },
    });
  }

  const member =
    serverRec.members.find((m) => m.profileId === profile.id) ||
    (await prisma.member.create({
      data: { profileId: profile.id, serverId: serverRec.id, role: "ADMIN" },
    }));

  const channel = serverRec.channels.find((c) => c.name === "general") || serverRec.channels[0];

  return { profile, server: serverRec, member, channel };
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/bootstrap", async (_req, res) => {
  try {
    const data = await ensureBootstrap();
    res.json({
      profile: { id: data.profile.id, name: data.profile.name, imageUrl: data.profile.imageUrl },
      server: { id: data.server.id, name: data.server.name },
      channel: { id: data.channel.id, name: data.channel.name },
      member: { id: data.member.id },
    });
  } catch (err) {
    console.error("Bootstrap error:", err);
    res.status(500).json({ error: "Failed to bootstrap. Check DATABASE_URL and database schema." });
  }
});

app.get("/api/messages", async (req, res) => {
  try {
    const channelId = String(req.query.channelId || "");
    if (!channelId) return res.status(400).json({ error: "channelId is required" });

    const messages = await prisma.message.findMany({
      where: { channelId, deleted: false },
      include: { member: { include: { profile: true } } },
      orderBy: { createdAt: "asc" },
      take: 100,
    });

    res.json(
      messages.map((m) => ({
        id: m.id,
        content: m.content,
        createdAt: m.createdAt,
        member: {
          id: m.member.id,
          name: m.member.profile.name,
          imageUrl: m.member.profile.imageUrl,
        },
      }))
    );
  } catch (err) {
    console.error("Messages fetch error:", err);
    res.status(500).json({ error: "Failed to fetch messages" });
  }
});

app.post("/api/messages", async (req, res) => {
  try {
    const { channelId, memberId, content } = req.body || {};
    if (!channelId || !memberId || !content || !String(content).trim()) {
      return res.status(400).json({ error: "channelId, memberId, and content are required" });
    }

    const message = await prisma.message.create({
      data: { channelId, memberId, content: String(content).trim().slice(0, 2000) },
      include: { member: { include: { profile: true } } },
    });

    const payload = {
      id: message.id,
      content: message.content,
      createdAt: message.createdAt,
      channelId: message.channelId,
      member: {
        id: message.member.id,
        name: message.member.profile.name,
        imageUrl: message.member.profile.imageUrl,
      },
    };

    io.to(`channel:${channelId}`).emit("message:new", payload);
    res.status(201).json(payload);
  } catch (err) {
    console.error("Message create error:", err);
    res.status(500).json({ error: "Failed to create message" });
  }
});

io.on("connection", (socket) => {
  socket.on("channel:join", (channelId) => {
    if (typeof channelId === "string" && channelId) {
      socket.join(`channel:${channelId}`);
    }
  });

  socket.on("channel:leave", (channelId) => {
    if (typeof channelId === "string" && channelId) {
      socket.leave(`channel:${channelId}`);
    }
  });
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

server.listen(PORT, () => {
  console.log(`VortexChat running on http://localhost:${PORT}`);
});

process.on("SIGINT", async () => {
  await prisma.$disconnect();
  process.exit(0);
});
