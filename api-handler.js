import { createHash, randomInt } from "node:crypto";
import { sql, withTransaction } from "./db.js";
import {
  advanceIfReady,
  applyPick,
  applyUndo,
  applyVote,
  createRoomState,
  deckForNewRoom,
  filtersFrom,
  makeCode,
  openPick,
  playerIndex,
  publicRoom,
  shuffle,
  sanitizeCode,
  sanitizeName,
  validDeviceId,
} from "./game.js";

function hashDevice(deviceId) {
  return createHash("sha256").update(deviceId).digest("hex");
}

function clientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req.socket?.remoteAddress || "unknown";
}

function sameSite(req) {
  const site = req.headers["sec-fetch-site"];
  if (site === "same-origin" || site === "none") return true;
  if (site) return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

async function hitLimit(key, max, windowMs) {
  const now = new Date();
  const rows = await sql("select count, window_start from rate_limits where key = $1", [key]);
  if (!rows.length || now - new Date(rows[0].window_start) > windowMs) {
    await sql(
      `insert into rate_limits (key, count, window_start) values ($1, 1, $2)
       on conflict (key) do update set count = 1, window_start = $2`,
      [key, now.toISOString()],
    );
    return false;
  }
  if (rows[0].count >= max) return true;
  await sql("update rate_limits set count = count + 1 where key = $1", [key]);
  return false;
}

async function loadRoom(query, code, lock) {
  const rows = await query(
    `select state from rooms where code = $1 and expires_at > now()${lock ? " for update" : ""}`,
    [code],
  );
  return rows[0]?.state || null;
}

async function saveRoom(query, room) {
  await query("update rooms set state = $2::jsonb, updated_at = now() where code = $1", [
    room.code,
    JSON.stringify(room),
  ]);
}

function requirePlayer(room, deviceHash) {
  const index = playerIndex(room, deviceHash);
  if (index < 0) throw new Error("Je zit niet in deze kamer.");
  return index;
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body) return JSON.parse(req.body);
  if (!req[Symbol.asyncIterator]) return {};
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 8000) throw new Error("Verzoek is te groot.");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export async function handleRoomApi(req, res) {
  const send = (status, body) => {
    res.statusCode = status;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    res.end(JSON.stringify(body));
  };

  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (req.method !== "GET" && !sameSite(req)) {
      send(403, { error: "Dit verzoek komt niet van het spel." });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/rooms") {
      if (await hitLimit(`create:${clientIp(req)}`, 8, 60 * 60 * 1000)) {
        send(429, { error: "Te veel nieuwe spellen. Probeer straks opnieuw." });
        return;
      }
      const body = await readBody(req);
      const name = sanitizeName(body.name);
      if (!name || !validDeviceId(body.deviceId)) {
        send(400, { error: "Vul je naam in." });
        return;
      }
      const filters = filtersFrom(body);
      const deck = deckForNewRoom(filters);
      await sql("delete from rooms where expires_at <= now()");
      let code = "";
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const candidate = makeCode(randomInt);
        const room = createRoomState({
          code: candidate,
          deviceHash: hashDevice(body.deviceId),
          name,
          filters,
          deck,
          now: Date.now(),
        });
        try {
          await sql(
            "insert into rooms (code, state, expires_at) values ($1, $2::jsonb, to_timestamp($3 / 1000.0))",
            [candidate, JSON.stringify(room), room.expiresAt],
          );
          code = candidate;
          break;
        } catch (error) {
          if (error.code !== "23505") throw error;
        }
      }
      if (!code) {
        send(503, { error: "Kon geen kamer maken. Probeer opnieuw." });
        return;
      }
      const room = await loadRoom(sql, code, false);
      send(200, publicRoom(room, 0, Date.now()));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/rooms/join") {
      if (await hitLimit(`join:${clientIp(req)}`, 30, 10 * 60 * 1000)) {
        send(429, { error: "Te veel pogingen. Wacht even." });
        return;
      }
      const body = await readBody(req);
      const code = sanitizeCode(body.code);
      const name = sanitizeName(body.name);
      if (code.length !== 6 || !name || !validDeviceId(body.deviceId)) {
        send(400, { error: "Vul een geldige code en je naam in." });
        return;
      }
      const deviceHash = hashDevice(body.deviceId);
      const view = await withTransaction(async (query) => {
        const room = await loadRoom(query, code, true);
        if (!room) throw Object.assign(new Error("Die kamer bestaat niet of is verlopen."), { status: 404 });
        const existing = playerIndex(room, deviceHash);
        if (existing >= 0) {
          room.players[existing].name = name;
          advanceIfReady(room, randomInt, Date.now());
          await saveRoom(query, room);
          return publicRoom(room, existing, Date.now());
        }
        if (room.players.length >= 2) throw Object.assign(new Error("Deze kamer is al vol."), { status: 409 });
        if (room.players[0].name.toLowerCase() === name.toLowerCase()) {
          throw Object.assign(new Error("Kies een andere naam dan je lief."), { status: 400 });
        }
        room.players.push({ deviceHash, name, votes: {}, order: [], done: false });
        room.phase = "swipe";
        room.round = 1;
        room.deck = shuffle(room.deck, randomInt);
        await saveRoom(query, room);
        return publicRoom(room, 1, Date.now());
      });
      send(200, view);
      return;
    }

    const match = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9]{6})(?:\/(vote|undo|pick|continue))?$/);
    if (!match) {
      send(404, { error: "Onbekend adres." });
      return;
    }
    const code = sanitizeCode(match[1]);
    const action = match[2] || "";
    const deviceId = String(req.headers["x-device-id"] || "");
    if (!validDeviceId(deviceId)) {
      send(401, { error: "Dit toestel is niet herkend." });
      return;
    }
    const deviceHash = hashDevice(deviceId);

    if (req.method === "GET" && !action) {
      const view = await withTransaction(async (query) => {
        const room = await loadRoom(query, code, true);
        if (!room) throw Object.assign(new Error("Die kamer bestaat niet of is verlopen."), { status: 404 });
        const index = requirePlayer(room, deviceHash);
        advanceIfReady(room, randomInt, Date.now());
        await saveRoom(query, room);
        return publicRoom(room, index, Date.now());
      });
      send(200, view);
      return;
    }

    if (req.method !== "POST" || !action) {
      send(405, { error: "Die actie kan niet." });
      return;
    }
    if (await hitLimit(`act:${deviceHash}`, 180, 60 * 1000)) {
      send(429, { error: "Even rustig aan." });
      return;
    }
    const body = await readBody(req);
    const view = await withTransaction(async (query) => {
      const room = await loadRoom(query, code, true);
      if (!room) throw Object.assign(new Error("Die kamer bestaat niet of is verlopen."), { status: 404 });
      const index = requirePlayer(room, deviceHash);
      if (action === "vote") applyVote(room, index, String(body.id || ""), Number(body.vote));
      else if (action === "undo") applyUndo(room, index);
      else if (action === "pick") applyPick(room, index, body.order);
      else if (action === "continue") {
        if (room.phase === "results") openPick(room);
        else if (room.phase !== "pick") throw new Error("De top 3 is er nog niet.");
      }
      advanceIfReady(room, randomInt, Date.now());
      await saveRoom(query, room);
      return publicRoom(room, index, Date.now());
    });
    send(200, view);
  } catch (error) {
    send(error.status || 400, { error: error.message || "Er ging iets mis." });
  }
}
