// Mihon bulut eşitleme sunucusu (Cloudflare Worker + Durable Object)
//
// Her eşleştirme kodu bir "oda"dır. Oda kimliği, uygulamada koddan türetilen 64 haneli
// bir özettir; sunucu kodu hiç görmez. İçerik (çalan şarkı, komutlar, çalma listeleri)
// uygulamada AES-GCM ile şifrelenir, sunucu yalnızca şifreli metni aktarır ve son
// durumu saklar. 90 gün kullanılmayan odalar kendiliğinden silinir.

import { DurableObject } from "cloudflare:workers";

const DEVICES = ["pc", "phone"];
const MAX_MESSAGE = 1_000_000; // 1 MB
const IDLE_DELETE_MS = 90 * 24 * 60 * 60 * 1000;
const KINDS = new Set(["state", "cmd", "lib"]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/" || url.pathname === "/health") {
      return new Response("mihon-sync ok", { headers: { "content-type": "text/plain" } });
    }
    const m = url.pathname.match(/^\/v1\/room\/([0-9a-f]{64})\/ws$/);
    if (!m) return new Response("not found", { status: 404 });
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("expected websocket", { status: 426 });
    }
    if (!DEVICES.includes(url.searchParams.get("dev"))) {
      return new Response("bad device", { status: 400 });
    }
    const stub = env.ROOMS.get(env.ROOMS.idFromName(m[1]));
    return stub.fetch(request);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
    // "ping" mesajlarına odayı uyandırmadan yanıt ver (ücretsiz kotayı korur).
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  get(k) {
    const rows = this.sql.exec("SELECT v FROM kv WHERE k = ?", k).toArray();
    return rows.length ? rows[0].v : null;
  }

  put(k, v) {
    this.sql.exec("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)", k, v);
  }

  devOf(ws) {
    return this.ctx.getTags(ws)[0];
  }

  presence(exclude) {
    const devs = [
      ...new Set(
        this.ctx
          .getWebSockets()
          .filter((w) => w !== exclude && w.readyState === WebSocket.OPEN)
          .map((w) => this.devOf(w))
      ),
    ];
    const msg = JSON.stringify({ t: "presence", devs });
    for (const w of this.ctx.getWebSockets()) {
      if (w === exclude) continue;
      try {
        w.send(msg);
      } catch {
        /* kapanmış */
      }
    }
  }

  async touch() {
    await this.ctx.storage.setAlarm(Date.now() + IDLE_DELETE_MS);
  }

  async fetch(request) {
    const dev = new URL(request.url).searchParams.get("dev");
    const other = dev === "pc" ? "phone" : "pc";

    // Her cihazdan tek bağlantı: eskisini kapat.
    for (const old of this.ctx.getWebSockets(dev)) {
      try {
        old.close(4000, "replaced");
      } catch {
        /* yoksay */
      }
    }

    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [dev]);

    // Yeni bağlanana karşı tarafın son durumunu ve son çalma listelerini ver.
    const st = this.get(`state:${other}`);
    if (st) server.send(JSON.stringify({ t: "state", from: other, data: st }));
    const lib = this.get("lib");
    if (lib) server.send(JSON.stringify({ t: "lib", from: this.get("lib_from"), data: lib }));

    this.presence();
    await this.touch();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== "string" || raw.length > MAX_MESSAGE) return;
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (!m || !KINDS.has(m.t) || typeof m.data !== "string") return;

    const from = this.devOf(ws);
    const to = from === "pc" ? "phone" : "pc";
    if (m.t === "state") this.put(`state:${from}`, m.data);
    if (m.t === "lib") {
      this.put("lib", m.data);
      this.put("lib_from", from);
    }

    const out = JSON.stringify({ t: m.t, from, data: m.data });
    for (const w of this.ctx.getWebSockets(to)) {
      try {
        w.send(out);
      } catch {
        /* kapanmış */
      }
    }
    if (m.t !== "cmd") await this.touch();
  }

  async webSocketClose(ws) {
    this.presence(ws);
  }

  async webSocketError(ws) {
    this.presence(ws);
  }

  async alarm() {
    // Uzun süre kullanılmadı: odadaki her şeyi sil.
    await this.ctx.storage.deleteAll();
  }
}
