// Sunucuyu uçtan uca dener: `npx wrangler dev` açıkken `node test/relay.test.mjs [url]`
import assert from "node:assert";
import {
  generateCode,
  normalizeCode,
  formatCode,
  deriveRoom,
  seal,
  open,
  roomSocketUrl,
} from "../../spo-tauri/app/sync/cloud.js";

const BASE = process.argv[2] || "http://127.0.0.1:8787";

function connect(roomId, dev) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(roomSocketUrl(BASE, roomId, dev));
    const inbox = [];
    const waiters = [];
    ws.onmessage = (e) => {
      const m = e.data === "pong" ? { t: "pong" } : JSON.parse(e.data);
      const i = waiters.findIndex((w) => w.pred(m));
      if (i >= 0) waiters.splice(i, 1)[0].resolve(m);
      else inbox.push(m);
    };
    ws.next = (pred, ms = 3000) => {
      const i = inbox.findIndex(pred);
      if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
      return new Promise((res, rej) => {
        const w = { pred, resolve: res };
        waiters.push(w);
        setTimeout(() => rej(new Error("zaman aşımı: " + pred)), ms);
      });
    };
    ws.onopen = () => resolve(ws);
    ws.onerror = (e) => reject(e.error || new Error("ws hata"));
  });
}

// Kod biçimi
const code = generateCode();
assert.strictEqual(code.length, 10);
assert.strictEqual(normalizeCode(formatCode(code).toLowerCase()), code);
assert.strictEqual(normalizeCode("abc"), "");

const { roomId, key } = await deriveRoom(code);
const again = await deriveRoom(code);
assert.strictEqual(roomId, again.roomId);
assert.match(roomId, /^[0-9a-f]{64}$/);
const other = await deriveRoom(generateCode());
assert.notStrictEqual(roomId, other.roomId);

// Şifreleme: doğru anahtar açar, yanlış anahtar açamaz
const sealed = await seal(key, { hello: "dünya" });
assert.deepStrictEqual(await open(key, sealed), { hello: "dünya" });
await assert.rejects(open(other.key, sealed));

// Sunucu: PC bağlanır, durum ve liste bırakır
const pc = await connect(roomId, "pc");
await pc.next((m) => m.t === "presence");
pc.send(JSON.stringify({ t: "state", data: await seal(key, { playing: true, title: "X" }) }));
pc.send(JSON.stringify({ t: "lib", data: await seal(key, { playlists: [{ id: "pl_1" }] }) }));
await new Promise((r) => setTimeout(r, 300));

// Telefon sonradan bağlanır: PC'nin son durumunu ve listeleri alır
const phone = await connect(roomId, "phone");
const st = await phone.next((m) => m.t === "state");
assert.strictEqual(st.from, "pc");
assert.deepStrictEqual(await open(key, st.data), { playing: true, title: "X" });
const lib = await phone.next((m) => m.t === "lib");
assert.strictEqual((await open(key, lib.data)).playlists[0].id, "pl_1");
const pres = await pc.next((m) => m.t === "presence" && m.devs.length === 2);
assert.deepStrictEqual(pres.devs.sort(), ["pc", "phone"]);

// Komut: telefondan PC'ye anında gider, gönderene geri dönmez
phone.send(JSON.stringify({ t: "cmd", data: await seal(key, { action: "pause" }) }));
const cmd = await pc.next((m) => m.t === "cmd");
assert.deepStrictEqual(await open(key, cmd.data), { action: "pause" });

// Otomatik ping yanıtı
phone.send("ping");
await phone.next((m) => m.t === "pong");

// Geçersiz mesajlar yok sayılır
phone.send("{bozuk");
phone.send(JSON.stringify({ t: "kötü", data: "x" }));

// Telefon ayrılınca PC haberdar olur
phone.close();
const gone = await pc.next((m) => m.t === "presence" && m.devs.length === 1);
assert.deepStrictEqual(gone.devs, ["pc"]);
pc.close();

// Geçersiz oda adresi reddedilir
const r = await fetch(`${BASE}/v1/room/abc/ws?dev=pc`);
assert.strictEqual(r.status, 404);

console.log("bulut sunucu testleri: OK");
process.exit(0);
