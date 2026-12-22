import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { Server } from "socket.io";
import { PrismaClient } from "@prisma/client";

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
const SESSION_COOKIE = "sid";
const IS_PROD = process.env.NODE_ENV === "production";

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, "public")));

function parseCookies(req) {
  var header = req.headers.cookie || "";
  var out = {};
  header.split(";").forEach(function (part) {
    var idx = part.indexOf("=");
    if (idx === -1) return;
    var k = part.slice(0, idx).trim();
    var v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  });
  return out;
}

function setSessionCookie(res, token) {
  var parts = [
    SESSION_COOKIE + "=" + encodeURIComponent(token),
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=" + 60 * 60 * 24 * 30,
  ];
  if (IS_PROD) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

function clearSessionCookie(res) {
  var parts = [
    SESSION_COOKIE + "=",
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (IS_PROD) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

function hashPassword(password) {
  var salt = crypto.randomBytes(16).toString("hex");
  var hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return salt + ":" + hash;
}

function verifyPassword(password, stored) {
  var parts = String(stored || "").split(":");
  if (parts.length !== 2) return false;
  var salt = parts[0];
  var hash = parts[1];
  var test = crypto.scryptSync(password, salt, 64).toString("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(test, "hex"));
  } catch (e) {
    return false;
  }
}

function makeToken() {
  return crypto.randomBytes(32).toString("hex");
}

function cleanUsername(name) {
  return String(name || "").trim().toLowerCase();
}

function validUsername(name) {
  return /^[a-z0-9_]{3,20}$/.test(name);
}

function avatarFor(name) {
  return "https://api.dicebear.com/7.x/avataaars/svg?seed=" + encodeURIComponent(name);
}

function safeUser(u) {
  return { id: u.id, username: u.username, avatarUrl: u.avatarUrl };
}

async function getAuthUser(req) {
  var cookies = parseCookies(req);
  var token = cookies[SESSION_COOKIE];
  if (!token) return null;
  var session = await prisma.session.findUnique({
    where: { token: token },
    include: { user: true },
  });
  if (!session || !session.user) return null;
  return session.user;
}

async function requireAuth(req, res, next) {
  try {
    var user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

function emitToUser(userId, event, payload) {
  io.to("user:" + userId).emit(event, payload);
}

app.get("/api/health", function (_req, res) {
  res.json({ ok: true });
});

function dbErrorMessage(err, fallback) {
  if (err && err.code === "P2021") return "Database tables missing. Run npm run db:push.";
  if (err && err.code === "P2002") return "That value is already taken.";
  if (err && err.message && /does not exist/i.test(err.message)) return "Database schema not set up. Run npm run db:push.";
  return fallback;
}

app.post("/api/auth/signup", async function (req, res) {
  try {
    var username = cleanUsername(req.body && req.body.username);
    var password = String((req.body && req.body.password) || "");
    if (!validUsername(username)) {
      return res.status(400).json({ error: "Username must be 3-20 chars: a-z, 0-9, underscore." });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters." });
    }
    var existing = await prisma.user.findUnique({ where: { username: username } });
    if (existing) {
      return res.status(409).json({ error: "Username is already taken." });
    }
    var user = await prisma.user.create({
      data: {
        username: username,
        passwordHash: hashPassword(password),
        avatarUrl: avatarFor(username),
      },
    });
    var token = makeToken();
    await prisma.session.create({ data: { token: token, userId: user.id } });
    setSessionCookie(res, token);
    res.json({ user: safeUser(user) });
  } catch (err) {
    console.error("signup error", err);
    res.status(500).json({ error: dbErrorMessage(err, "Failed to sign up.") });
  }
});

app.post("/api/auth/login", async function (req, res) {
  try {
    var username = cleanUsername(req.body && req.body.username);
    var password = String((req.body && req.body.password) || "");
    if (!username || !password) {
      return res.status(400).json({ error: "Username and password are required." });
    }
    var user = await prisma.user.findUnique({ where: { username: username } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: "Invalid username or password." });
    }
    var token = makeToken();
    await prisma.session.create({ data: { token: token, userId: user.id } });
    setSessionCookie(res, token);
    res.json({ user: safeUser(user) });
  } catch (err) {
    console.error("login error", err);
    res.status(500).json({ error: "Failed to log in." });
  }
});

app.post("/api/auth/logout", async function (req, res) {
  try {
    var cookies = parseCookies(req);
    var token = cookies[SESSION_COOKIE];
    if (token) {
      await prisma.session.deleteMany({ where: { token: token } });
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  } catch (err) {
    console.error("logout error", err);
    clearSessionCookie(res);
    res.json({ ok: true });
  }
});

app.get("/api/me", async function (req, res) {
  try {
    var user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    res.json({ user: safeUser(user) });
  } catch (err) {
    console.error("me error", err);
    res.status(500).json({ error: "Failed to load user." });
  }
});

app.get("/api/friends", requireAuth, async function (req, res) {
  try {
    var me = req.user;
    var rows = await prisma.friend.findMany({
      where: {
        status: "accepted",
        OR: [{ fromUserId: me.id }, { toUserId: me.id }],
      },
      include: { fromUser: true, toUser: true },
      orderBy: { updatedAt: "desc" },
    });
    var friends = rows.map(function (r) {
      var other = r.fromUserId === me.id ? r.toUser : r.fromUser;
      return { id: r.id, user: safeUser(other) };
    });
    res.json(friends);
  } catch (err) {
    console.error("friends error", err);
    res.status(500).json({ error: "Failed to load friends." });
  }
});

app.get("/api/friends/requests", requireAuth, async function (req, res) {
  try {
    var me = req.user;
    var rows = await prisma.friend.findMany({
      where: { toUserId: me.id, status: "pending" },
      include: { fromUser: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(rows.map(function (r) {
      return { id: r.id, fromUser: safeUser(r.fromUser), createdAt: r.createdAt };
    }));
  } catch (err) {
    console.error("requests error", err);
    res.status(500).json({ error: "Failed to load requests." });
  }
});

app.post("/api/friends/request", requireAuth, async function (req, res) {
  try {
    var me = req.user;
    var username = cleanUsername(req.body && req.body.username);
    if (!username) return res.status(400).json({ error: "Username is required." });
    if (username === me.username) return res.status(400).json({ error: "You cannot add yourself." });
    var target = await prisma.user.findUnique({ where: { username: username } });
    if (!target) return res.status(404).json({ error: "User not found." });

    var existing = await prisma.friend.findFirst({
      where: {
        OR: [
          { fromUserId: me.id, toUserId: target.id },
          { fromUserId: target.id, toUserId: me.id },
        ],
      },
    });

    if (existing) {
      if (existing.status === "accepted") return res.status(409).json({ error: "Already friends." });
      if (existing.status === "pending") {
        if (existing.fromUserId === me.id) return res.status(409).json({ error: "Friend request already sent." });
        // They already requested us; accept it.
        var accepted = await prisma.friend.update({
          where: { id: existing.id },
          data: { status: "accepted" },
          include: { fromUser: true, toUser: true },
        });
        emitToUser(accepted.fromUserId, "friends:changed", {});
        emitToUser(accepted.toUserId, "friends:changed", {});
        return res.json({ ok: true, accepted: true });
      }
      // declined - allow re-request by resetting
      await prisma.friend.update({
        where: { id: existing.id },
        data: { status: "pending", fromUserId: me.id, toUserId: target.id },
      });
      emitToUser(target.id, "friends:changed", {});
      return res.json({ ok: true, requestSent: true });
    }

    var fr = await prisma.friend.create({
      data: { fromUserId: me.id, toUserId: target.id, status: "pending" },
    });
    emitToUser(target.id, "friends:changed", { requestId: fr.id });
    res.json({ ok: true, requestSent: true });
  } catch (err) {
    console.error("friend request error", err);
    res.status(500).json({ error: "Failed to send request." });
  }
});

app.post("/api/friends/respond", requireAuth, async function (req, res) {
  try {
    var me = req.user;
    var requestId = String((req.body && req.body.requestId) || "");
    var action = String((req.body && req.body.action) || "");
    if (!requestId || (action !== "accept" && action !== "decline")) {
      return res.status(400).json({ error: "Invalid request." });
    }
    var fr = await prisma.friend.findUnique({ where: { id: requestId } });
    if (!fr || fr.toUserId !== me.id || fr.status !== "pending") {
      return res.status(404).json({ error: "Friend request not found." });
    }
    var status = action === "accept" ? "accepted" : "declined";
    await prisma.friend.update({ where: { id: requestId }, data: { status: status } });
    emitToUser(fr.fromUserId, "friends:changed", {});
    emitToUser(fr.toUserId, "friends:changed", {});
    res.json({ ok: true, status: status });
  } catch (err) {
    console.error("friend respond error", err);
    res.status(500).json({ error: "Failed to respond to request." });
  }
});

async function areFriends(userA, userB) {
  var fr = await prisma.friend.findFirst({
    where: {
      status: "accepted",
      OR: [
        { fromUserId: userA, toUserId: userB },
        { fromUserId: userB, toUserId: userA },
      ],
    },
  });
  return !!fr;
}

app.get("/api/messages", requireAuth, async function (req, res) {
  try {
    var me = req.user;
    var otherId = String(req.query.userId || "");
    if (!otherId) return res.status(400).json({ error: "userId is required." });
    var ok = await areFriends(me.id, otherId);
    if (!ok) return res.status(403).json({ error: "Not friends." });

    var rows = await prisma.directMessage.findMany({
      where: {
        OR: [
          { fromUserId: me.id, toUserId: otherId },
          { fromUserId: otherId, toUserId: me.id },
        ],
      },
      include: { fromUser: true },
      orderBy: { createdAt: "asc" },
      take: 200,
    });
    res.json(rows.map(function (m) {
      return {
        id: m.id,
        fromUserId: m.fromUserId,
        toUserId: m.toUserId,
        content: m.content,
        createdAt: m.createdAt,
        fromUser: safeUser(m.fromUser),
      };
    }));
  } catch (err) {
    console.error("messages get error", err);
    res.status(500).json({ error: "Failed to load messages." });
  }
});

app.post("/api/messages", requireAuth, async function (req, res) {
  try {
    var me = req.user;
    var toUserId = String((req.body && req.body.toUserId) || "");
    var content = String((req.body && req.body.content) || "").trim();
    if (!toUserId || !content) return res.status(400).json({ error: "toUserId and content are required." });
    if (content.length > 2000) content = content.slice(0, 2000);
    var ok = await areFriends(me.id, toUserId);
    if (!ok) return res.status(403).json({ error: "Not friends." });

    var msg = await prisma.directMessage.create({
      data: { fromUserId: me.id, toUserId: toUserId, content: content },
      include: { fromUser: true },
    });
    var payload = {
      id: msg.id,
      fromUserId: msg.fromUserId,
      toUserId: msg.toUserId,
      content: msg.content,
      createdAt: msg.createdAt,
      fromUser: safeUser(msg.fromUser),
    };
    emitToUser(me.id, "dm:new", payload);
    emitToUser(toUserId, "dm:new", payload);
    res.status(201).json(payload);
  } catch (err) {
    console.error("messages post error", err);
    res.status(500).json({ error: "Failed to send message." });
  }
});

app.post("/api/calls/start", requireAuth, async function (req, res) {
  try {
    var me = req.user;
    var toUserId = String((req.body && req.body.toUserId) || "");
    var type = String((req.body && req.body.type) || "voice");
    if (type !== "voice" && type !== "video") type = "voice";
    if (!toUserId) return res.status(400).json({ error: "toUserId is required." });
    var ok = await areFriends(me.id, toUserId);
    if (!ok) return res.status(403).json({ error: "Not friends." });

    var call = await prisma.call.create({
      data: { fromUserId: me.id, toUserId: toUserId, type: type, status: "ringing" },
      include: { fromUser: true, toUser: true },
    });
    var payload = {
      id: call.id,
      type: call.type,
      status: call.status,
      fromUser: safeUser(call.fromUser),
      toUser: safeUser(call.toUser),
      fromUserId: call.fromUserId,
      toUserId: call.toUserId,
    };
    emitToUser(toUserId, "call:incoming", payload);
    emitToUser(me.id, "call:outgoing", payload);
    res.json(payload);
  } catch (err) {
    console.error("call start error", err);
    res.status(500).json({ error: "Failed to start call." });
  }
});

app.post("/api/calls/respond", requireAuth, async function (req, res) {
  try {
    var me = req.user;
    var callId = String((req.body && req.body.callId) || "");
    var action = String((req.body && req.body.action) || "");
    if (!callId || (action !== "accept" && action !== "decline")) {
      return res.status(400).json({ error: "Invalid request." });
    }
    var call = await prisma.call.findUnique({ where: { id: callId }, include: { fromUser: true, toUser: true } });
    if (!call || call.toUserId !== me.id || call.status !== "ringing") {
      return res.status(404).json({ error: "Call not found." });
    }
    var status = action === "accept" ? "active" : "declined";
    var updated = await prisma.call.update({
      where: { id: callId },
      data: { status: status },
      include: { fromUser: true, toUser: true },
    });
    var payload = {
      id: updated.id,
      type: updated.type,
      status: updated.status,
      fromUser: safeUser(updated.fromUser),
      toUser: safeUser(updated.toUser),
      fromUserId: updated.fromUserId,
      toUserId: updated.toUserId,
    };
    emitToUser(updated.fromUserId, "call:updated", payload);
    emitToUser(updated.toUserId, "call:updated", payload);
    res.json(payload);
  } catch (err) {
    console.error("call respond error", err);
    res.status(500).json({ error: "Failed to respond to call." });
  }
});

app.post("/api/calls/end", requireAuth, async function (req, res) {
  try {
    var me = req.user;
    var callId = String((req.body && req.body.callId) || "");
    var call = await prisma.call.findUnique({ where: { id: callId }, include: { fromUser: true, toUser: true } });
    if (!call) return res.status(404).json({ error: "Call not found." });
    if (call.fromUserId !== me.id && call.toUserId !== me.id) {
      return res.status(403).json({ error: "Forbidden." });
    }
    var status = call.status === "ringing" ? "missed" : "ended";
    var updated = await prisma.call.update({
      where: { id: callId },
      data: { status: status },
      include: { fromUser: true, toUser: true },
    });
    var payload = {
      id: updated.id,
      type: updated.type,
      status: updated.status,
      fromUser: safeUser(updated.fromUser),
      toUser: safeUser(updated.toUser),
      fromUserId: updated.fromUserId,
      toUserId: updated.toUserId,
    };
    emitToUser(updated.fromUserId, "call:updated", payload);
    emitToUser(updated.toUserId, "call:updated", payload);
    res.json(payload);
  } catch (err) {
    console.error("call end error", err);
    res.status(500).json({ error: "Failed to end call." });
  }
});

io.use(async function (socket, next) {
  try {
    var cookies = parseCookies(socket.request);
    var token = cookies[SESSION_COOKIE];
    if (!token) return next();
    var session = await prisma.session.findUnique({ where: { token: token } });
    if (session) {
      socket.data.userId = session.userId;
      socket.join("user:" + session.userId);
    }
    next();
  } catch (e) {
    next();
  }
});

io.on("connection", function (socket) {
  socket.on("auth:hello", async function () {
    // Compatibility no-op; auth is handled via cookie in middleware.
    if (socket.data.userId) socket.emit("auth:ok", { userId: socket.data.userId });
  });

  socket.on("call:signal", async function (data) {
    try {
      if (!data || !data.callId || !data.toUserId) return;
      var fromUserId = socket.data.userId;
      if (!fromUserId) return;
      var call = await prisma.call.findUnique({ where: { id: String(data.callId) } });
      if (!call) return;
      if (call.fromUserId !== fromUserId && call.toUserId !== fromUserId) return;
      if (call.toUserId !== String(data.toUserId) && call.fromUserId !== String(data.toUserId)) return;
      emitToUser(String(data.toUserId), "call:signal", {
        callId: call.id,
        fromUserId: fromUserId,
        kind: data.kind || null,
        payload: data.payload || null,
      });
    } catch (e) {
      console.error("call signal error", e);
    }
  });
});

app.get("*", function (_req, res) {
  res.sendFile(path.join(__dirname, "index.html"));
});

server.listen(PORT, function () {
  console.log("VortexChat running on http://localhost:" + PORT);
});

process.on("SIGINT", async function () {
  await prisma.$disconnect();
  process.exit(0);
});
