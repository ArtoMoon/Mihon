//! Telefon ↔ PC eşitleme merkezi.
//!
//! PC, yerel ağda küçük bir HTTP sunucusu (TCP 47800) ve bir keşif yanıtlayıcısı
//! (UDP 47801) çalıştırır. Mihon Mobil her saniye `POST /mihon/sync` ile kendi çalma
//! durumunu, PC'ye gönderdiği komutları ve (değiştiyse) çalma listelerini yollar;
//! yanıtta PC'nin durumunu, telefona bekleyen komutları ve PC'nin listelerini alır.
//! PC arayüzü de aynı merkezle `sync_exchange` komutuyla konuşur, böylece iki taraf
//! da aynı veri biçimini görür.

use serde_json::{json, Value};
use std::collections::VecDeque;
use std::io::{Read, Write};
use std::net::{IpAddr, SocketAddr, TcpListener, TcpStream, UdpSocket};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

pub const HTTP_PORT: u16 = 47800;
pub const DISCOVERY_PORT: u16 = 47801;
const DISCOVERY_MAGIC: &[u8] = b"MIHON_DISCOVER";
/// Telefondan bu süre içinde istek geldiyse çevrim içi sayılır.
const PEER_TIMEOUT: Duration = Duration::from_secs(4);
const MAX_BODY: usize = 16 * 1024 * 1024;
const MAX_QUEUE: usize = 32;

#[derive(Default)]
struct Hub {
    local_state: Value,
    peer_state: Value,
    peer_name: String,
    peer_seen: Option<Instant>,
    to_peer_cmds: VecDeque<Value>,
    to_local_cmds: VecDeque<Value>,
    to_peer_library: Option<Value>,
    to_local_library: Option<Value>,
}

impl Hub {
    fn peer_online(&self) -> bool {
        self.peer_seen.is_some_and(|t| t.elapsed() < PEER_TIMEOUT)
    }
}

static HUB: LazyLock<Mutex<Hub>> = LazyLock::new(|| Mutex::new(Hub::default()));

fn device_name() -> String {
    std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .ok()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "PC".to_string())
}

fn push_capped(q: &mut VecDeque<Value>, items: Vec<Value>) {
    for item in items {
        if q.len() >= MAX_QUEUE {
            q.pop_front();
        }
        q.push_back(item);
    }
}

fn as_vec(v: Option<&Value>) -> Vec<Value> {
    v.and_then(Value::as_array).cloned().unwrap_or_default()
}

fn non_null(v: Option<&Value>) -> Option<Value> {
    v.filter(|x| !x.is_null()).cloned()
}

/// Yalnızca yerel ağdan (özel/loopback/link-local) gelen bağlantıları kabul et.
fn is_local_peer(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => v4.is_private() || v4.is_loopback() || v4.is_link_local(),
        IpAddr::V6(v6) => {
            v6.is_loopback()
                || (v6.segments()[0] & 0xfe00) == 0xfc00 // unique local
                || (v6.segments()[0] & 0xffc0) == 0xfe80 // link-local
                || v6.to_ipv4_mapped().is_some_and(|v4| v4.is_private() || v4.is_loopback())
        }
    }
}

/// Telefondan gelen bir eşitleme isteğini işle, PC'nin yanıtını döndür.
fn handle_peer_payload(payload: &Value) -> Value {
    let mut hub = HUB.lock().unwrap_or_else(|e| e.into_inner());
    hub.peer_seen = Some(Instant::now());
    hub.peer_name = payload
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or("Telefon")
        .chars()
        .take(40)
        .collect();
    hub.peer_state = payload.get("state").cloned().unwrap_or(Value::Null);
    let cmds = as_vec(payload.get("commands"));
    push_capped(&mut hub.to_local_cmds, cmds);
    if let Some(lib) = non_null(payload.get("library")) {
        hub.to_local_library = Some(lib);
    }
    json!({
        "app": "mihon",
        "name": device_name(),
        "state": hub.local_state.clone(),
        "commands": hub.to_peer_cmds.drain(..).collect::<Vec<_>>(),
        "library": hub.to_peer_library.take(),
    })
}

/// PC arayüzü: kendi durumunu bildirir, telefona komut/liste kuyruğa koyar ve
/// telefondan gelenleri alır.
#[tauri::command]
pub fn sync_exchange(payload: Value) -> Value {
    let mut hub = HUB.lock().unwrap_or_else(|e| e.into_inner());
    hub.local_state = payload.get("state").cloned().unwrap_or(Value::Null);
    let online = hub.peer_online();
    if online {
        let cmds = as_vec(payload.get("commands"));
        push_capped(&mut hub.to_peer_cmds, cmds);
    } else {
        // Telefon yokken verilen komutlar saatler sonra beklenmedik şekilde çalışmasın.
        hub.to_peer_cmds.clear();
    }
    if let Some(lib) = non_null(payload.get("library")) {
        hub.to_peer_library = Some(lib);
    }
    json!({
        "peer_online": online,
        "peer_name": hub.peer_name.clone(),
        "peer_state": if online { hub.peer_state.clone() } else { Value::Null },
        "commands": hub.to_local_cmds.drain(..).collect::<Vec<_>>(),
        "library": hub.to_local_library.take(),
        "self_name": device_name(),
        "addresses": local_addresses(),
    })
}

/// Bu PC'nin yerel ağ adresleri (telefonda elle bağlanmak için gösterilir).
fn local_addresses() -> Vec<String> {
    // Hiçbir yere paket göndermeden, varsayılan rotanın kullandığı yerel IP'yi öğren.
    let mut out = Vec::new();
    if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
        if sock.connect("8.8.8.8:80").is_ok() {
            if let Ok(addr) = sock.local_addr() {
                if !addr.ip().is_unspecified() {
                    out.push(addr.ip().to_string());
                }
            }
        }
    }
    out
}

fn write_response(stream: &mut TcpStream, status: &str, body: &str) {
    let resp = format!(
        "HTTP/1.1 {status}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(resp.as_bytes());
    let _ = stream.flush();
}

fn find_header_end(buf: &[u8]) -> Option<usize> {
    buf.windows(4).position(|w| w == b"\r\n\r\n").map(|p| p + 4)
}

fn handle_connection(mut stream: TcpStream, peer: SocketAddr) {
    if !is_local_peer(peer.ip()) {
        return;
    }
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(5)));

    let mut buf = Vec::with_capacity(4096);
    let mut chunk = [0u8; 8192];
    let header_end = loop {
        match stream.read(&mut chunk) {
            Ok(0) | Err(_) => return,
            Ok(n) => buf.extend_from_slice(&chunk[..n]),
        }
        if let Some(end) = find_header_end(&buf) {
            break end;
        }
        if buf.len() > 64 * 1024 {
            return;
        }
    };

    let head = String::from_utf8_lossy(&buf[..header_end]).to_string();
    let mut lines = head.lines();
    let request_line = lines.next().unwrap_or_default();
    let mut parts = request_line.split_whitespace();
    let method = parts.next().unwrap_or_default();
    let path = parts.next().unwrap_or_default();
    let content_length = lines
        .filter_map(|l| l.split_once(':'))
        .find(|(k, _)| k.trim().eq_ignore_ascii_case("content-length"))
        .and_then(|(_, v)| v.trim().parse::<usize>().ok())
        .unwrap_or(0);

    if content_length > MAX_BODY {
        write_response(&mut stream, "413 Payload Too Large", r#"{"error":"too large"}"#);
        return;
    }

    let mut body = buf[header_end..].to_vec();
    while body.len() < content_length {
        match stream.read(&mut chunk) {
            Ok(0) | Err(_) => return,
            Ok(n) => body.extend_from_slice(&chunk[..n]),
        }
    }
    body.truncate(content_length);

    match (method, path) {
        ("GET", "/mihon/ping") => {
            let body = json!({ "app": "mihon", "name": device_name() }).to_string();
            write_response(&mut stream, "200 OK", &body);
        }
        ("POST", "/mihon/sync") => match serde_json::from_slice::<Value>(&body) {
            Ok(payload) => {
                let resp = handle_peer_payload(&payload).to_string();
                write_response(&mut stream, "200 OK", &resp);
            }
            Err(_) => write_response(&mut stream, "400 Bad Request", r#"{"error":"bad json"}"#),
        },
        _ => write_response(&mut stream, "404 Not Found", r#"{"error":"not found"}"#),
    }
}

fn run_http_server() {
    let listener = match TcpListener::bind(("0.0.0.0", HTTP_PORT)) {
        Ok(l) => l,
        Err(e) => {
            eprintln!("[Sync] HTTP {HTTP_PORT} açılamadı: {e}");
            return;
        }
    };
    eprintln!("[Sync] Eşitleme sunucusu 0.0.0.0:{HTTP_PORT} üzerinde");
    for conn in listener.incoming() {
        let Ok(stream) = conn else { continue };
        let Ok(peer) = stream.peer_addr() else { continue };
        std::thread::spawn(move || handle_connection(stream, peer));
    }
}

fn run_discovery_responder() {
    let sock = match UdpSocket::bind(("0.0.0.0", DISCOVERY_PORT)) {
        Ok(s) => s,
        Err(e) => {
            eprintln!("[Sync] UDP {DISCOVERY_PORT} açılamadı: {e}");
            return;
        }
    };
    let mut buf = [0u8; 256];
    loop {
        let Ok((n, src)) = sock.recv_from(&mut buf) else { continue };
        if !is_local_peer(src.ip()) || !buf[..n].starts_with(DISCOVERY_MAGIC) {
            continue;
        }
        let reply = json!({ "app": "mihon", "name": device_name(), "port": HTTP_PORT }).to_string();
        let _ = sock.send_to(reply.as_bytes(), src);
    }
}

/// Uygulama açılırken bir kez çağrılır.
pub fn start() {
    std::thread::Builder::new()
        .name("mihon-sync-http".into())
        .spawn(run_http_server)
        .ok();
    std::thread::Builder::new()
        .name("mihon-sync-discovery".into())
        .spawn(run_discovery_responder)
        .ok();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_public_peers() {
        assert!(is_local_peer("192.168.1.42".parse().unwrap()));
        assert!(is_local_peer("10.0.0.5".parse().unwrap()));
        assert!(is_local_peer("127.0.0.1".parse().unwrap()));
        assert!(!is_local_peer("8.8.8.8".parse().unwrap()));
    }

    #[test]
    fn exchange_round_trip() {
        // PC durumu + telefona komut (telefon henüz yok → komut düşer)
        let r = sync_exchange(json!({ "state": { "playing": true }, "commands": [{ "action": "pause" }] }));
        assert_eq!(r["peer_online"], false);

        // Telefon bağlanır, PC'ye komut ve liste yollar
        let resp = handle_peer_payload(&json!({
            "name": "Telefon",
            "state": { "playing": true },
            "commands": [{ "action": "pause" }],
            "library": { "playlists": [] }
        }));
        assert_eq!(resp["state"]["playing"], true);
        assert_eq!(resp["commands"].as_array().unwrap().len(), 0);

        // PC telefondakini görür ve komutunu alır; şimdi telefona komut verebilir
        let r = sync_exchange(json!({ "state": { "playing": false }, "commands": [{ "action": "next" }] }));
        assert_eq!(r["peer_online"], true);
        assert_eq!(r["peer_name"], "Telefon");
        assert_eq!(r["commands"][0]["action"], "pause");
        assert!(r["library"].is_object());

        let resp = handle_peer_payload(&json!({ "name": "Telefon", "state": null, "commands": [] }));
        assert_eq!(resp["commands"][0]["action"], "next");
        assert_eq!(resp["state"]["playing"], false);
    }

    /// Gerçek soketlerle: keşif (UDP) + eşitleme isteği (HTTP).
    /// `cargo test --lib sync::tests::live_sockets -- --ignored`
    #[test]
    #[ignore]
    fn live_sockets() {
        start();
        std::thread::sleep(Duration::from_millis(300));

        let udp = UdpSocket::bind("127.0.0.1:0").unwrap();
        udp.set_read_timeout(Some(Duration::from_secs(2))).unwrap();
        udp.send_to(DISCOVERY_MAGIC, ("127.0.0.1", DISCOVERY_PORT)).unwrap();
        let mut buf = [0u8; 256];
        let (n, _) = udp.recv_from(&mut buf).unwrap();
        let v: Value = serde_json::from_slice(&buf[..n]).unwrap();
        assert_eq!(v["app"], "mihon");

        let body = json!({ "name": "Test", "state": { "playing": true }, "commands": [] }).to_string();
        let mut s = TcpStream::connect(("127.0.0.1", HTTP_PORT)).unwrap();
        write!(s, "POST /mihon/sync HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{}", body.len(), body).unwrap();
        let mut resp = String::new();
        s.read_to_string(&mut resp).unwrap();
        assert!(resp.starts_with("HTTP/1.1 200"), "{resp}");
        assert!(resp.contains("\"app\":\"mihon\""));
        let r = sync_exchange(json!({ "state": null }));
        assert_eq!(r["peer_name"], "Test");
    }
}
