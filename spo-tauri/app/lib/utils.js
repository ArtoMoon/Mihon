// Arayüzün her yerinde kullanılan küçük yardımcılar (Tauri çağrısı, süre/boyut biçimleme, kapak adresleri).

export function splitArtists(artistStr) {
  if (!artistStr) return [];
  return artistStr
    .split(/\s*(?:,|&|\bve\b|\bfeat\.?|\bft\.?|•|\/|;)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
}


// ============================================================================
// Tauri Köprüsü ve Yardımcılar
// ============================================================================
export const searchMemoryCache = new Map();

export async function tauriInvoke(cmd, args = {}) {
  if (typeof window !== "undefined" && window.__TAURI__?.core?.invoke) {
    return window.__TAURI__.core.invoke(cmd, args);
  }
  throw new Error("Tauri arka ucu bulunamadı");
}

export function toAssetUrl(filePath) {
  if (typeof window !== "undefined" && window.__TAURI__?.core?.convertFileSrc) {
    return window.__TAURI__.core.convertFileSrc(filePath);
  }
  return filePath;
}

export function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

// prepare_track argümanları: YouTube'dan inmezse arka uç aynı şarkıyı Audius'ta arayabilsin diye
// şarkı adı/sanatçı/süre de gönderilir.
export function prepareArgs(track) {
  return {
    id: track.id,
    title: track.title || null,
    artist: track.artist || null,
    durationSec: Number(track.duration_sec) > 0 ? Math.round(Number(track.duration_sec)) : null,
  };
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(0)} MB`;
}

export function parseLrcLyrics(lrcText) {
  if (!lrcText || typeof lrcText !== "string") return [];
  const lines = lrcText.split(/\r?\n/);
  const parsed = [];
  const tagRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const rawLine of lines) {
    const timestamps = [];
    let match;
    tagRegex.lastIndex = 0;
    while ((match = tagRegex.exec(rawLine)) !== null) {
      const mins = parseInt(match[1], 10);
      const secs = parseInt(match[2], 10);
      const fracStr = match[3] || "0";
      const frac =
        parseInt(fracStr, 10) / Math.pow(10, fracStr.length);
      timestamps.push(mins * 60 + secs + frac);
    }
    const text = rawLine.replace(tagRegex, "").trim();
    if (timestamps.length > 0 && text.length > 0) {
      for (const time of timestamps) {
        parsed.push({ time, text });
      }
    }
  }
  return parsed.sort((a, b) => a.time - b.time);
}

export function getTrackCover(track) {
  if (!track) return "";
  if (track.thumbnail && track.thumbnail.trim().length > 0) {
    return track.thumbnail;
  }
  if (track.id && track.id.length === 11 && !track.id.startsWith("sp:")) {
    return `https://i.ytimg.com/vi/${track.id}/hqdefault.jpg`;
  }
  return "";
}

// ============================================================================
// Albüm Kapağı Bileşeni (Skeleton + Yedek Kapak + Fallback İkon Destekli)
// ============================================================================
// Bir parça için denenecek kapak adresleri, en iyiden en güvenliye
export function getCoverSources(track) {
  const list = [];
  const push = (u) => {
    if (u && !list.includes(u)) list.push(u);
  };
  push(getTrackCover(track));
  if (track?.id && track.id.length === 11 && !track.id.startsWith("sp:")) {
    push(`https://i.ytimg.com/vi/${track.id}/hqdefault.jpg`);
    push(`https://i.ytimg.com/vi/${track.id}/mqdefault.jpg`);
  }
  return list;
}
