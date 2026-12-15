"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Music2 } from "lucide-react";
import { getCoverSources } from "../lib/utils";

const ARTWORK_RETRY_DELAYS = [2500, 8000];

export function TrackArtwork({ track, className = "w-11 h-11 rounded-xl", iconSize = 18 }) {
  const sources = getCoverSources(track);
  const sourcesKey = sources.join("|");

  // Durum hangi adres listesine ait olduğunu da taşır; liste değişince (başka şarkı) eski
  // durum otomatik geçersiz sayılır. Önceden sıfırlama bir useEffect'teydi: önbellekteki
  // görselin `load` olayı efektten ÖNCE gelirse efekt onu "yüklenmedi"ye geri çekiyor ve
  // görsel sonsuza dek görünmez kalıyordu (özellikle tam ekranda).
  const [state, setState] = useState({ key: sourcesKey, idx: 0, loadedSrc: "", retries: 0 });
  const current = state.key === sourcesKey ? state : { key: sourcesKey, idx: 0, loadedSrc: "", retries: 0 };
  const activeSrc = sources[current.idx] || "";
  const loaded = !!activeSrc && current.loadedSrc === activeSrc;
  const imgRef = useRef(null);

  const markLoaded = useCallback(
    (src) => setState((s) => ({ ...(s.key === sourcesKey ? s : current), key: sourcesKey, loadedSrc: src })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sourcesKey]
  );

  // Önbellekten gelen görsel, olay dinleyicisi bağlanmadan tamamlanmış olabilir
  useEffect(() => {
    const img = imgRef.current;
    if (img && activeSrc && img.complete && img.naturalWidth > 0 && !loaded) {
      markLoaded(activeSrc);
    }
  }, [activeSrc, loaded, markLoaded]);

  // Tüm adresler başarısız olduysa (ağ kesintisi / anlık sınırlama) birkaç kez yeniden dene
  const exhausted = sources.length > 0 && current.idx >= sources.length;
  useEffect(() => {
    if (!exhausted || current.retries >= ARTWORK_RETRY_DELAYS.length) return;
    const t = setTimeout(() => {
      setState((s) =>
        s.key === sourcesKey ? { ...s, idx: 0, loadedSrc: "", retries: s.retries + 1 } : s
      );
    }, ARTWORK_RETRY_DELAYS[current.retries]);
    return () => clearTimeout(t);
  }, [exhausted, current.retries, sourcesKey]);

  return (
    <div
      className={`relative overflow-hidden bg-zinc-800/80 border border-white/10 shrink-0 flex items-center justify-center ${className}`}
    >
      {!loaded && activeSrc && (
        <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-zinc-700/60 via-zinc-800/60 to-zinc-700/60" />
      )}
      {activeSrc ? (
        <img
          key={`${activeSrc}#${current.retries}`}
          ref={imgRef}
          src={activeSrc}
          alt={track?.title || "Kapak"}
          referrerPolicy="no-referrer"
          decoding="async"
          onLoad={() => markLoaded(activeSrc)}
          onError={() =>
            setState((s) => {
              const base = s.key === sourcesKey ? s : current;
              // Yalnızca hâlâ bu adresi gösteriyorsak bir sonrakine geç
              if (sources[base.idx] !== activeSrc) return base;
              return { ...base, key: sourcesKey, idx: base.idx + 1, loadedSrc: "" };
            })
          }
          className={`w-full h-full object-cover transition-opacity duration-200 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      ) : (
        <Music2 size={iconSize} className="text-orange-400/80" />
      )}
    </div>
  );
}

// Tam ekran gibi yerlerde bulanık arka plan: CSS background-image hata verdiğinde yedeğe
// geçemiyordu; bu bileşen kapakla aynı yedek zincirini kullanır, hiçbiri yüklenmezse gizlenir.
export function BlurredCoverBackdrop({ track, className = "" }) {
  const sources = getCoverSources(track);
  const sourcesKey = sources.join("|");
  const [failed, setFailed] = useState({ key: sourcesKey, idx: 0 });
  const idx = failed.key === sourcesKey ? failed.idx : 0;
  const src = sources[idx];
  if (!src) return null;
  return (
    <img
      key={src}
      src={src}
      alt=""
      aria-hidden="true"
      referrerPolicy="no-referrer"
      decoding="async"
      onError={() => setFailed({ key: sourcesKey, idx: idx + 1 })}
      className={`pointer-events-none absolute inset-0 w-full h-full object-cover ${className}`}
    />
  );
}

// ============================================================================
// Skeleton Yükleme Satırları
// ============================================================================
export function TrackSkeletonList({ count = 8 }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-4 px-4 py-3 rounded-2xl bg-white/[0.02] border border-white/[0.04] animate-pulse"
        >
          <div className="w-6 h-4 rounded bg-white/10" />
          <div className="w-12 h-12 rounded-xl bg-white/10 shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="h-3.5 w-48 max-w-[60%] rounded-full bg-white/15" />
            <div className="h-2.5 w-32 max-w-[40%] rounded-full bg-white/10" />
          </div>
          <div className="hidden md:block h-3 w-28 rounded-full bg-white/10" />
          <div className="h-3 w-12 rounded-full bg-white/10" />
        </div>
      ))}
    </div>
  );
}

// ============================================================================
// Ana Helios Uygulaması
// ============================================================================
