// Ana sayfa koleksiyonları, tür hapları, öne çıkan sanatçılar ve hızlı aramalar.
import { Flame, Headphones, Sparkles, Zap } from "lucide-react";

export const COLLECTIONS = [
  {
    id: "global-hits",
    title: "COSMIC DRIFT",
    subtitle: "Global Hit & Trend 2026",
    query: "top global hits 2026",
    gradient: "from-sky-500 via-indigo-600 to-purple-800",
    badge: "SMART PLAYLIST",
    icon: Flame,
    cover: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=500&q=80",
  },
  {
    id: "tr-pop",
    title: "NEON PULSE",
    subtitle: "Türkçe Pop & Hit",
    query: "türkçe pop hit şarkılar 2026",
    gradient: "from-cyan-500 via-purple-600 to-indigo-900",
    badge: "POPÜLER MİKS",
    icon: Sparkles,
    cover: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=500&q=80",
  },
  {
    id: "synthwave",
    title: "STARGAZER",
    subtitle: "Nightdrive Synthwave",
    query: "synthwave retrowave nightdrive mix",
    gradient: "from-fuchsia-600 via-purple-700 to-slate-900",
    badge: "RETROWAVE",
    icon: Zap,
    cover: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=500&q=80",
  },
  {
    id: "lofi-focus",
    title: "ASTRAL FOCUS",
    subtitle: "Lo-Fi Derin Odak",
    query: "lofi hip hop chill beats study",
    gradient: "from-teal-500 via-cyan-700 to-slate-900",
    badge: "CHILL AI",
    icon: Headphones,
    cover: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=500&q=80",
  },
];

export const GENRE_PILLS = [
  {
    id: "tr-pop",
    label: "Türkçe Pop",
    query: "türkçe pop hit şarkılar 2026",
    style:
      "border-sky-400/60 bg-sky-500/15 text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.28)] hover:bg-sky-500/25 hover:border-sky-300",
  },
  {
    id: "alt-rock",
    label: "Alternatif Rock",
    query: "türkçe alternatif rock en iyiler",
    style:
      "border-purple-400/60 bg-purple-500/15 text-purple-100 shadow-[0_0_16px_rgba(168,85,247,0.28)] hover:bg-purple-500/25 hover:border-purple-300",
  },
  {
    id: "tr-rap",
    label: "Türkçe Rap",
    query: "türkçe rap hit şarkılar",
    style:
      "border-pink-400/60 bg-pink-500/15 text-pink-100 shadow-[0_0_16px_rgba(244,114,182,0.28)] hover:bg-pink-500/25 hover:border-pink-300",
  },
  {
    id: "synthwave",
    label: "Synthwave",
    query: "synthwave retrowave nightdrive mix",
    style:
      "border-indigo-400/60 bg-indigo-500/15 text-indigo-100 shadow-[0_0_16px_rgba(129,140,248,0.28)] hover:bg-indigo-500/25 hover:border-indigo-300",
  },
  {
    id: "anadolu-rock",
    label: "Anadolu Rock",
    query: "anadolu rock efsaneleri",
    style:
      "border-emerald-400/60 bg-emerald-500/15 text-emerald-100 shadow-[0_0_18px_rgba(52,211,153,0.32)] hover:bg-emerald-500/25 hover:border-emerald-300",
  },
  {
    id: "lofi",
    label: "Lo-Fi Chill",
    query: "lofi hip hop chill beats",
    style:
      "border-cyan-400/50 bg-cyan-500/15 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.25)] hover:bg-cyan-500/25 hover:border-cyan-300",
  },
  {
    id: "acoustic",
    label: "Akustik",
    query: "türkçe akustik şarkılar",
    style:
      "border-violet-400/50 bg-violet-500/15 text-violet-100 shadow-[0_0_16px_rgba(139,92,246,0.25)] hover:bg-violet-500/25 hover:border-violet-300",
  },
];

export const FEATURED_ARTISTS = [
  {
    name: "Adamlar",
    sub: "ALTERNATİF ROCK",
    avatar: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=240&q=80",
  },
  {
    name: "Semicenk",
    sub: "TÜRKÇE POP",
    avatar: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=240&q=80",
  },
  {
    name: "Funda Arar",
    sub: "POP & ARABESK",
    avatar: "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=240&q=80",
  },
  {
    name: "The Weeknd",
    sub: "SYNTH POP",
    avatar: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=240&q=80",
  },
  {
    name: "Duman",
    sub: "ROCK EFSANESİ",
    avatar: "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=240&q=80",
  },
  {
    name: "Sezen Aksu",
    sub: "TÜRKÇE POP",
    avatar: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=240&q=80",
  },
  {
    name: "UZI",
    sub: "TÜRKÇE RAP",
    avatar: "https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=240&q=80",
  },
  {
    name: "Motive",
    sub: "MELODİK RAP",
    avatar: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=240&q=80",
  },
];

export const QUICK_CHIPS = [
  "UZI",
  "Lvbel C5",
  "The Weeknd",
  "Motive",
  "Sezen Aksu",
  "Tarkan",
  "Ati242",
  "Ezhel",
  "Daft Punk",
];

export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 2];
