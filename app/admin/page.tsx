"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

type EpisodeItem = {
  id: string;
  title: string;
  url: string;
  access?: "Free" | "VIP";
  price?: string;
};

type MovieItem = {
  id: string | number;
  title: string;
  category?: string;
  season?: string;
  year?: string | number;
  quality?: string;
  access?: string;
  price?: string;
  paymentLink?: string;
  description?: string;
  videoUrl?: string;
  teaserUrl?: string;
  embedUrl?: string;
  downloadUrl?: string;
  fileName?: string;
  poster?: string;
  status?: string;
  episodes?: EpisodeItem[];
};

type CustomAdItem = {
  id: string;
  title: string;
  imageUrl: string;
  clickUrl: string;
  placement: "HEADER" | "BELOW_PLAYER" | "FOOTER";
  active: boolean;
};

type SiteSettings = {
  siteName: string;
  tagline: string;
  siteLogo: string;
  language: "sw" | "en";
  customAdsEnabled: boolean;
  customAds: CustomAdItem[];
};

type MajiraSmoke = {
  primarySmoke: string;
  midSmoke: string;
};

type MathChallenge = {
  prompt: string;
  answer: number;
};

type CommunityQuestion = {
  questionSw: string;
  questionEn: string;
  rightSw: string;
  rightEn: string;
  wrongSw: string;
  wrongEn: string;
};

type PendingPaymentOrder = {
  orderId: string;
  customerRef: string;
  amount: number;
  updatedAt: number;
};

type MemberAccount = {
  identifier: string;
  memberKey: string;
  paidIds: string[];
  updatedAt: number;
};

type LegalModalType = "PRIVACY" | "TERMS" | "HELP" | null;

type QualityOption = {
  level: number;
  label: string;
  height?: number;
};

type EngagementRecord = {
  views: number;
  likes: number;
  liked: boolean;
};

type RemoteStatEntry = {
  realViews?: number;
  realLikes?: number;
  autoViews?: number;
  autoLikes?: number;
  displayViews?: number;
  displayLikes?: number;
  views?: number;
  likes?: number;
};

type EngagementAction = "real_view" | "real_like" | "real_unlike";

interface HlsLevel {
  height?: number;
  bitrate?: number;
}

interface HlsInstance {
  loadSource: (url: string) => void;
  attachMedia: (video: HTMLVideoElement) => void;
  destroy: () => void;
  on: (
    event: string,
    cb: (_event: string, data: { levels: HlsLevel[] }) => void
  ) => void;
  currentLevel: number;
  nextLevel: number;
  loadLevel: number;
  autoLevelCapping: number;
}

interface HlsConstructor {
  isSupported: () => boolean;
  Events: { MANIFEST_PARSED: string };
  new (config?: Record<string, unknown>): HlsInstance;
}

declare global {
  interface Window {
    Hls?: HlsConstructor;
  }
}

const HOSTING_POSTS_ENDPOINTS = ["/api/posts"];

const POSTS_CACHE_STORAGE_KEY = "movie_kitonga_posts_cache_v1";
const ADMIN_POSTS_STORAGE_KEYS = [
  "movie_kitonga_posts_v1",
  "moviekitonga_posts_v1",
  "mk_posts_v1",
];
const SETTINGS_STORAGE_KEY = "movie_kitonga_settings_v1";
const ADULT_ROTATION_KEY = "movie_kitonga_adult_rotation_v1";
const PAID_VIDEOS_KEY = "movie_kitonga_paid_videos_v1";
const PAYMENT_ORDERS_KEY = "movie_kitonga_payment_orders_v1";
const MEMBER_ACCOUNT_KEY = "movie_kitonga_member_account_v1";
const MEMBER_VAULTS_KEY = "movie_kitonga_member_vaults_v1";
const PREFERRED_QUALITY_KEY = "movie_kitonga_preferred_quality_v1";
const VISITOR_KEY_STORAGE = "movie_kitonga_visitor_key_v1";
const DEVICE_ID_KEY = "movie_kitonga_device_id_v1";
const DEVICE_TOKEN_KEY = "movie_kitonga_device_token_v1";

const SYNC_INTERVAL_MS = 60_000;
const PAYMENT_POLL_INTERVAL_MS = 4_000;
const PAYMENT_POLL_MAX_MS = 60_000;

const DEFAULT_LOGO_PATH = "/logo.png";
const SUPPORT_EMAIL = "info@moviekitonga.com";
const R2_PUBLIC_BASE =
  "https://pub-3d52ab6bb2054a93938d8590a1bcf64b.r2.dev";

const FALLBACK_QUALITY_BUTTONS: QualityOption[] = [
  { level: -1, label: "Auto" },
  { level: 0, label: "360p", height: 360 },
  { level: 1, label: "480p", height: 480 },
  { level: 2, label: "720p", height: 720 },
  { level: 3, label: "1080p", height: 1080 },
  { level: 4, label: "4K", height: 2160 },
];

const MATH_QUESTIONS: MathChallenge[] = [
  { prompt: "7 × 6 =", answer: 42 },
  { prompt: "14 + 9 =", answer: 23 },
  { prompt: "25 - 8 =", answer: 17 },
  { prompt: "24 ÷ 4 =", answer: 6 },
  { prompt: "8 × 5 =", answer: 40 },
  { prompt: "19 + 12 =", answer: 31 },
  { prompt: "36 - 11 =", answer: 25 },
  { prompt: "45 ÷ 5 =", answer: 9 },
  { prompt: "9 × 3 =", answer: 27 },
  { prompt: "28 ÷ 4 =", answer: 7 },
];

const COMMUNITY_QUESTIONS: CommunityQuestion[] = [
  {
    questionSw:
      "3. Kwa nini ulinzi wa umri umewekwa kwenye maudhui ya Wakubwa 18+ katika jamii yetu?",
    questionEn:
      "3. Why is age protection placed on 18+ content in our community?",
    rightSw: "Kulinda watoto na kuheshimu maadili mema ya jamii.",
    rightEn: "To protect children and uphold good community values.",
    wrongSw: "Kuwazuia watu wazima wote wasiweze kutumia tovuti.",
    wrongEn: "To block all adults from using the website.",
  },
  {
    questionSw:
      "3. Tunapotumia maswali ya umri na hesabu kwenye Wakubwa 18+, lengo letu ni lipi?",
    questionEn:
      "3. When we use age and math questions on 18+ content, what is our goal?",
    rightSw:
      "Kuhakikisha anayeingia ni mtu mzima (18+) mwenye utimamu wa akili.",
    rightEn: "To confirm the viewer is an adult (18+) with clear judgment.",
    wrongSw: "Kufanya mchezo usio na maana yoyote.",
    wrongEn: "To make a game with no purpose.",
  },
  {
    questionSw:
      "3. Malezi bora ya watoto katika jamii yanahitaji hatua gani kwenye video za wakubwa?",
    questionEn:
      "3. What does good child upbringing in our community require for adult videos?",
    rightSw: "Kuweka mipaka madhubuti ili watoto wasifikie video zisizowafaa.",
    rightEn: "Setting clear limits so children cannot reach unsuitable videos.",
    wrongSw: "Kuruhusu kila mtu wa umri wowote aingie bila ulinzi.",
    wrongEn: "Allowing any age to enter without protection.",
  },
];

const DEFAULT_SETTINGS: SiteSettings = {
  siteName: "MOVIE KITONGA",
  tagline: "Single Movie, Season, Simulizi & Cartoon — Burudani Bila Kikomo",
  siteLogo: DEFAULT_LOGO_PATH,
  language: "sw",
  customAdsEnabled: true,
  customAds: [],
};

function safeEncodeUrl(raw: string): string {
  try {
    return encodeURI(decodeURI(raw)).replace(/#/g, "%23");
  } catch {
    return encodeURI(raw).replace(/#/g, "%23");
  }
}

function getVisitorKey(): string {
  if (typeof window === "undefined") return "srv";
  try {
    let existing = localStorage.getItem(VISITOR_KEY_STORAGE);
    if (!existing) {
      existing = `v_${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(VISITOR_KEY_STORAGE, existing);
    }
    return existing;
  } catch {
    return "anon";
  }
}

function getDeviceId(): string {
  if (typeof window === "undefined") return "srv";
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = `dev_${Math.random().toString(36).slice(2, 12)}_${Date.now().toString(36)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return "dev_anon";
  }
}

function getDeviceToken(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(DEVICE_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function setDeviceToken(token: string) {
  if (typeof window === "undefined") return;
  try {
    if (!token) localStorage.removeItem(DEVICE_TOKEN_KEY);
    else localStorage.setItem(DEVICE_TOKEN_KEY, token);
  } catch {}
}

async function postEngagementToApi(
  movieId: string | number,
  action: EngagementAction,
  visitorKey?: string,
  delta = 1
): Promise<RemoteStatEntry | null> {
  try {
    const res = await fetch("/api/views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        movieId: String(movieId).toLowerCase(),
        action,
        delta,
        visitorKey,
      }),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as RemoteStatEntry;
  } catch {
    return null;
  }
}

async function fetchRemoteStatsMap(): Promise<Record<string, RemoteStatEntry>> {
  try {
    const res = await fetch("/api/views", { cache: "no-store" });
    if (!res.ok) return {};
    const data = (await res.json()) as {
      stats?: Record<string, RemoteStatEntry>;
    };
    if (!data?.stats || typeof data.stats !== "object") return {};
    const normalized: Record<string, RemoteStatEntry> = {};
    for (const [k, v] of Object.entries(data.stats)) {
      normalized[k] = v;
      normalized[k.toLowerCase()] = v;
    }
    return normalized;
  } catch {
    return {};
  }
}

function extractRemoteCounts(remote?: RemoteStatEntry): {
  views: number;
  likes: number;
  hasData: boolean;
} {
  if (!remote) return { views: 0, likes: 0, hasData: false };
  const views = Math.max(
    0,
    Number(
      remote.displayViews ??
        remote.views ??
        Number(remote.realViews ?? 0) + Number(remote.autoViews ?? 0)
    ) || 0
  );
  const likes = Math.max(
    0,
    Number(
      remote.displayLikes ??
        remote.likes ??
        Number(remote.realLikes ?? 0) + Number(remote.autoLikes ?? 0)
    ) || 0
  );
  return { views, likes, hasData: true };
}

function formatShortCount(num: number): string {
  const n = Math.max(0, Math.floor(num));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

function readEngagementStorage(movie: MovieItem): EngagementRecord {
  const idStr = String(movie.id);
  if (typeof window === "undefined") {
    return { views: 0, likes: 0, liked: false };
  }
  try {
    const raw = localStorage.getItem(`movie_kitonga_engagement_${idStr}`);
    if (!raw) return { views: 0, likes: 0, liked: false };
    const parsed = JSON.parse(raw) as Partial<EngagementRecord>;
    return {
      views: Math.max(0, Number(parsed?.views) || 0),
      likes: Math.max(0, Number(parsed?.likes) || 0),
      liked: Boolean(parsed?.liked),
    };
  } catch {
    return { views: 0, likes: 0, liked: false };
  }
}

function writeEngagementStorage(
  movieId: string | number,
  views: number,
  likes: number,
  liked: boolean
) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      `movie_kitonga_engagement_${String(movieId)}`,
      JSON.stringify({
        views: Math.max(0, Math.floor(views)),
        likes: Math.max(0, Math.floor(likes)),
        liked,
      })
    );
  } catch {}
}

function isAdultCategory(cat?: string): boolean {
  const clean = (cat || "").trim().toLowerCase();
  return (
    clean === "wakubwa 18+" ||
    clean === "18+" ||
    clean === "wakubwa" ||
    clean.includes("18+")
  );
}

function isPaidAccess(access?: string): boolean {
  const clean = (access || "Free").trim().toLowerCase();
  return clean === "vip" || clean === "paid";
}

function parseExactPrice(price?: string): number {
  const numeric = Number(String(price || "").replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return Math.round(numeric);
}

function formatCategoryLabel(cat: string | undefined, isEn: boolean): string {
  const raw = (cat || "Single movie").trim();
  const lower = raw.toLowerCase();
  if (lower === "single movie") return "Single Movie";
  if (lower === "season") return "Season";
  if (lower === "bongo movie") return "Bongo Movie";
  if (lower === "simulizi") return isEn ? "Audio Story" : "Simulizi";
  if (lower === "cartoon") return "Cartoon";
  if (isAdultCategory(raw)) return isEn ? "Adults 18+" : "Wakubwa 18+";
  return raw;
}

function getMajiraSmoke(hour: number, isDark: boolean): MajiraSmoke {
  if (hour >= 5 && hour < 12) {
    return isDark
      ? {
          primarySmoke: "rgba(228, 228, 231, 0.22)",
          midSmoke: "rgba(212, 212, 216, 0.14)",
        }
      : {
          primarySmoke: "rgba(180, 140, 80, 0.20)",
          midSmoke: "rgba(161, 136, 102, 0.12)",
        };
  }
  if (hour >= 12 && hour < 17) {
    return isDark
      ? {
          primarySmoke: "rgba(245, 158, 11, 0.22)",
          midSmoke: "rgba(217, 119, 6, 0.14)",
        }
      : {
          primarySmoke: "rgba(180, 120, 45, 0.20)",
          midSmoke: "rgba(150, 115, 70, 0.12)",
        };
  }
  if (hour >= 17 && hour < 20) {
    return isDark
      ? {
          primarySmoke: "rgba(234, 88, 12, 0.24)",
          midSmoke: "rgba(194, 65, 12, 0.15)",
        }
      : {
          primarySmoke: "rgba(194, 95, 45, 0.20)",
          midSmoke: "rgba(155, 95, 60, 0.12)",
        };
  }
  return isDark
    ? {
        primarySmoke: "rgba(129, 140, 248, 0.22)",
        midSmoke: "rgba(99, 102, 241, 0.14)",
      }
    : {
        primarySmoke: "rgba(90, 105, 165, 0.18)",
        midSmoke: "rgba(110, 120, 155, 0.12)",
      };
}

function extractMovieArray(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((x): x is Record<string, unknown> =>
      Boolean(x && typeof x === "object")
    );
  }
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    for (const key of ["posts", "movies", "data"]) {
      const val = obj[key];
      if (Array.isArray(val)) {
        return val.filter((x): x is Record<string, unknown> =>
          Boolean(x && typeof x === "object")
        );
      }
    }
  }
  return [];
}

function normalizeEpisodes(rawEpisodes: unknown): EpisodeItem[] {
  if (!Array.isArray(rawEpisodes)) return [];
  return rawEpisodes
    .map((ep, idx) => {
      if (!ep || typeof ep !== "object") return null;
      const obj = ep as Record<string, unknown>;
      const url = String(obj.url || obj.videoUrl || obj.video_url || "").trim();
      if (!url) return null;
      const rawAccess = String(obj.access || "Free").trim().toLowerCase();
      const access: "Free" | "VIP" =
        rawAccess === "vip" || rawAccess === "paid" ? "VIP" : "Free";
      return {
        id: String(obj.id || `ep_${idx + 1}`),
        title: String(obj.title || obj.name || `Episode ${idx + 1}`),
        url,
        access,
        price: String(obj.price || ""),
      };
    })
    .filter((ep): ep is EpisodeItem => Boolean(ep));
}

function normalizeMovies(raw: unknown): MovieItem[] {
  const list = extractMovieArray(raw);
  return list
    .filter((item) => {
      const status = String(item.status || "PUBLISHED").toUpperCase();
      return status !== "PRIVATE" && status !== "DRAFT";
    })
    .map((item, idx) => {
      const rawEps =
        item.episodes ?? item.episode_list ?? item.season_episodes ?? [];
      return {
        id: (item.id as string | number) ?? `movie_${idx + 1}`,
        title: String(item.title || item.name || "Untitled"),
        category: String(item.category || "Single movie"),
        season: String(item.season || "Season 1"),
        year: (item.year as string | number) ?? "2026",
        quality: "4K",
        access: String(item.access || "Free"),
        price: String(item.price || ""),
        paymentLink: String(item.paymentLink || item.payment_link || ""),
        description: String(item.description || ""),
        videoUrl: String(
          item.videoUrl ||
            item.video_url ||
            item.stream_url ||
            item.download_url ||
            item.url ||
            ""
        ),
        teaserUrl: String(item.teaserUrl || item.teaser_url || ""),
        embedUrl: String(item.embedUrl || item.embed_url || ""),
        downloadUrl: String(
          item.downloadUrl ||
            item.download_url ||
            item.video_url ||
            item.videoUrl ||
            item.url ||
            ""
        ),
        fileName: String(item.fileName || item.file_name || ""),
        poster: String(
          item.poster || item.thumbnail || item.thumbnail_url || item.image || ""
        ),
        status: String(item.status || "PUBLISHED"),
        episodes: normalizeEpisodes(rawEps),
      };
    });
}

function mergeMovieLists(
  primary: MovieItem[],
  secondary: MovieItem[]
): MovieItem[] {
  const map = new Map<string, MovieItem>();
  const order: string[] = [];

  const add = (item: MovieItem) => {
    const idPart = String(item.id || "").trim().toLowerCase();
    const titlePart = String(item.title || "").trim().toLowerCase();
    const key = idPart ? `id:${idPart}` : `title:${titlePart}_${order.length}`;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, item);
      order.push(key);
    } else {
      map.set(key, {
        ...prev,
        ...item,
        price: item.price || prev.price,
        videoUrl: item.videoUrl || prev.videoUrl,
        teaserUrl: item.teaserUrl || prev.teaserUrl,
        embedUrl: item.embedUrl || prev.embedUrl,
        downloadUrl: item.downloadUrl || prev.downloadUrl,
        poster: item.poster || prev.poster,
        description: item.description || prev.description,
        episodes:
          item.episodes && item.episodes.length > 0
            ? item.episodes
            : prev.episodes,
      });
    }
  };

  for (const item of primary) add(item);
  for (const item of secondary) add(item);

  return order.map((k) => map.get(k)!).filter(Boolean);
}

function loadAdminLocalMovies(): MovieItem[] {
  if (typeof window === "undefined") return [];
  let combined: MovieItem[] = [];
  for (const key of ADMIN_POSTS_STORAGE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const normalized = normalizeMovies(JSON.parse(raw));
      if (normalized.length > 0) {
        combined = mergeMovieLists(combined, normalized);
      }
    } catch {}
  }
  return combined;
}

function loadCachedMovies(): MovieItem[] {
  if (typeof window === "undefined") return [];
  const adminLocal = loadAdminLocalMovies();
  try {
    const raw = localStorage.getItem(POSTS_CACHE_STORAGE_KEY);
    if (!raw) return adminLocal;
    const cached = normalizeMovies(JSON.parse(raw));
    return mergeMovieLists(cached, adminLocal);
  } catch {
    return adminLocal;
  }
}

function saveCachedMovies(list: MovieItem[]) {
  if (typeof window === "undefined" || !Array.isArray(list) || list.length === 0)
    return;
  try {
    localStorage.setItem(POSTS_CACHE_STORAGE_KEY, JSON.stringify(list));
    for (const key of ADMIN_POSTS_STORAGE_KEYS) {
      localStorage.setItem(key, JSON.stringify(list));
    }
  } catch {}
}

async function fetchMoviesFromPermanentHost(): Promise<MovieItem[] | null> {
  let collected: MovieItem[] = [];
  for (const endpoint of HOSTING_POSTS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, { cache: "no-store" });
      if (!res.ok) continue;
      const parsed = normalizeMovies(await res.json());
      if (parsed.length > 0) {
        collected = mergeMovieLists(collected, parsed);
      }
    } catch {}
  }

  if (collected.length > 0) {
    saveCachedMovies(collected);
    return collected;
  }

  const adminLocal = loadAdminLocalMovies();
  return adminLocal.length > 0 ? adminLocal : null;
}

function loadSiteSettings(): SiteSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SiteSettings>;
    const savedLogo = String(parsed.siteLogo || "").trim();
    const safeLogo =
      savedLogo && !savedLogo.startsWith("data:") ? savedLogo : DEFAULT_LOGO_PATH;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      siteLogo: safeLogo,
      language: parsed.language === "en" ? "en" : "sw",
      customAds: Array.isArray(parsed.customAds) ? parsed.customAds : [],
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveSiteSettings(settings: SiteSettings) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {}
}

function loadPreferredQuality(): string {
  if (typeof window === "undefined") return "Auto";
  try {
    return localStorage.getItem(PREFERRED_QUALITY_KEY) || "Auto";
  } catch {
    return "Auto";
  }
}

function savePreferredQuality(label: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PREFERRED_QUALITY_KEY, label);
  } catch {}
}

function loadPaidVideos(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(PAID_VIDEOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function savePaidVideos(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PAID_VIDEOS_KEY, JSON.stringify(ids));
  } catch {}
}

function buildMemberKey(rawInput: string): string {
  return rawInput.trim().toLowerCase().replace(/\s+/g, "");
}

function loadMemberVaults(): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(MEMBER_VAULTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, string[]>)
      : {};
  } catch {
    return {};
  }
}

function saveMemberVaults(vaults: Record<string, string[]>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(MEMBER_VAULTS_KEY, JSON.stringify(vaults));
  } catch {}
}

function loadMemberAccount(): MemberAccount | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(MEMBER_ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MemberAccount>;
    if (!parsed || typeof parsed !== "object" || !parsed.memberKey) return null;
    return {
      identifier: String(parsed.identifier || ""),
      memberKey: String(parsed.memberKey),
      paidIds: Array.isArray(parsed.paidIds) ? parsed.paidIds.map(String) : [],
      updatedAt: Number(parsed.updatedAt || Date.now()),
    };
  } catch {
    return null;
  }
}

function saveMemberAccount(account: MemberAccount | null) {
  if (typeof window === "undefined") return;
  try {
    if (!account) {
      localStorage.removeItem(MEMBER_ACCOUNT_KEY);
      return;
    }
    localStorage.setItem(MEMBER_ACCOUNT_KEY, JSON.stringify(account));
  } catch {}
}

function loadPaymentOrders(): Record<string, PendingPaymentOrder> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(PAYMENT_ORDERS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, PendingPaymentOrder>)
      : {};
  } catch {
    return {};
  }
}

function savePaymentOrders(orders: Record<string, PendingPaymentOrder>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PAYMENT_ORDERS_KEY, JSON.stringify(orders));
  } catch {}
}

function resolveR2VideoUrl(rawUrl?: string, fallbackFile?: string): string {
  const candidate = (rawUrl || fallbackFile || "").trim();
  if (!candidate) return "";
  if (
    candidate.startsWith("/") ||
    candidate.startsWith("http://") ||
    candidate.startsWith("https://")
  ) {
    return safeEncodeUrl(candidate);
  }
  const cleanKey = candidate.replace(/^\/+/, "");
  return `${R2_PUBLIC_BASE}/${safeEncodeUrl(cleanKey)}`;
}

function resolveImageUrl(rawPoster?: string): string {
  const candidate = (rawPoster || "").trim();
  if (!candidate) return "";
  if (
    candidate.startsWith("/") ||
    candidate.startsWith("http://") ||
    candidate.startsWith("https://")
  ) {
    return candidate;
  }
  const cleanKey = candidate.replace(/^\/+/, "");
  return `${R2_PUBLIC_BASE}/${safeEncodeUrl(cleanKey)}`;
}

function buildMailtoHref(toEmail: string, subject: string, body: string): string {
  const cleanEmail = toEmail.trim();
  if (!cleanEmail) return "";
  return `mailto:${cleanEmail}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
}

function buildGmailComposeHref(
  toEmail: string,
  subject: string,
  body: string
): string {
  const cleanEmail = toEmail.trim();
  if (!cleanEmail) return "";
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    cleanEmail
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function bumpRotationStep(add = 1): number {
  if (typeof window === "undefined") return add;
  try {
    const prev = Number(localStorage.getItem(ADULT_ROTATION_KEY) || "0");
    const safePrev = Number.isFinite(prev) ? Math.max(0, Math.floor(prev)) : 0;
    const next = safePrev + add;
    localStorage.setItem(ADULT_ROTATION_KEY, String(next));
    return next;
  } catch {
    return add;
  }
}

function buildQuestionSet(step: number) {
  const sec = Math.floor(Date.now() / 1000);
  const seed = Math.abs(step + sec);
  const math = MATH_QUESTIONS[seed % MATH_QUESTIONS.length];
  const community =
    COMMUNITY_QUESTIONS[(seed + step) % COMMUNITY_QUESTIONS.length];
  const swapChoices = (seed + step) % 2 === 1;
  return { math, community, swapChoices };
}

async function postJsonWithFallback(
  endpoints: string[],
  payload: Record<string, unknown>
): Promise<Response | null> {
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        cache: "no-store",
      });
      if (res.status === 404) continue;
      return res;
    } catch {}
  }
  return null;
}

export default function HomePage() {
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [selectedMovie, setSelectedMovie] = useState<MovieItem | null>(null);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [logoSrc, setLogoSrc] = useState<string>(DEFAULT_LOGO_PATH);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Zote");
  const [accessFilter, setAccessFilter] = useState("Zote");
  const [darkMode, setDarkMode] = useState(true);
  const [playTick, setPlayTick] = useState(0);
  const [autoPlayRequested, setAutoPlayRequested] = useState(false);
  const [playerMode, setPlayerMode] = useState<"MAIN" | "TEASER" | "EPISODE">(
    "MAIN"
  );
  const [activeEpisode, setActiveEpisode] = useState<EpisodeItem | null>(null);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [emailCopied, setEmailCopied] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [senderEmail, setSenderEmail] = useState("");
  const [messageSubject, setMessageSubject] = useState("");
  const [messageBody, setMessageBody] = useState("");
  const [contactFeedback, setContactFeedback] = useState("");
  const [viewsMap, setViewsMap] = useState<Record<string, number>>({});
  const [likesMap, setLikesMap] = useState<Record<string, number>>({});
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [paidVideoIds, setPaidVideoIds] = useState<string[]>([]);
  const [verifiedStreamUrls, setVerifiedStreamUrls] = useState<
    Record<string, string>
  >({});
  const [paymentOrders, setPaymentOrders] = useState<
    Record<string, PendingPaymentOrder>
  >({});
  const [selectedPaidId, setSelectedPaidId] = useState("");
  const [paidVaultOpen, setPaidVaultOpen] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState("");
  const [verifyingMovieId, setVerifyingMovieId] = useState<string>("");
  const [activeLegalModal, setActiveLegalModal] = useState<LegalModalType>(null);

  // Admin Studio State (Post + Episodes Free/VIP + Analytics)
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminTab, setAdminTab] = useState<"POST" | "ANALYTICS">("POST");
  const [editingMovieId, setEditingMovieId] = useState<string>("");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftCategory, setDraftCategory] = useState("Season");
  const [draftSeason, setDraftSeason] = useState("Season 1");
  const [draftAccess, setDraftAccess] = useState<"Free" | "VIP">("VIP");
  const [draftPrice, setDraftPrice] = useState("1000");
  const [draftPaymentLink, setDraftPaymentLink] = useState("");
  const [draftPoster, setDraftPoster] = useState("");
  const [draftVideoUrl, setDraftVideoUrl] = useState("");
  const [draftTeaserUrl, setDraftTeaserUrl] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [draftEpisodes, setDraftEpisodes] = useState<EpisodeItem[]>([
    { id: "ep_1", title: "Episode 1", url: "", access: "Free", price: "" },
    { id: "ep_2", title: "Episode 2", url: "", access: "VIP", price: "500" },
  ]);
  const [adminStatus, setAdminStatus] = useState("");

  const engagementSectionRef = useRef<HTMLDivElement | null>(null);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const hlsInstanceRef = useRef<HlsInstance | null>(null);
  const loadedSourceRef = useRef<string>("");
  const isFetchingMoviesRef = useRef<boolean>(false);
  const countedViewIdsRef = useRef<Set<string>>(new Set());
  const verifyPollRef = useRef<number | null>(null);
  const verifyTimeoutRef = useRef<number | null>(null);

  const [qualityOptions, setQualityOptions] = useState<QualityOption[]>(
    FALLBACK_QUALITY_BUTTONS
  );
  const [selectedQualityLevel, setSelectedQualityLevel] = useState<number>(-1);
  const [selectedQualityLabel, setSelectedQualityLabel] =
    useState<string>("Auto");

  const [memberAccount, setMemberAccount] = useState<MemberAccount | null>(null);
  const [memberBoxOpen, setMemberBoxOpen] = useState(false);
  const [memberInput, setMemberInput] = useState("");
  const [memberStatusMsg, setMemberStatusMsg] = useState("");

  const [adultUnlocked, setAdultUnlocked] = useState(false);
  const [pendingAdultMovie, setPendingAdultMovie] = useState<MovieItem | null>(
    null
  );
  const [ageInput, setAgeInput] = useState("");
  const [mathInput, setMathInput] = useState("");
  const [communityAnswer, setCommunityAnswer] = useState<"" | "RIGHT" | "WRONG">(
    ""
  );
  const [mathQuestion, setMathQuestion] = useState<MathChallenge>(
    MATH_QUESTIONS[0]
  );
  const [communityQuestion, setCommunityQuestion] = useState<CommunityQuestion>(
    COMMUNITY_QUESTIONS[0]
  );
  const [swapChoices, setSwapChoices] = useState(false);
  const [adultGuardError, setAdultGuardError] = useState("");
  const [isUnderAgeBlocked, setIsUnderAgeBlocked] = useState(false);
  const [majiraSmoke, setMajiraSmoke] = useState<MajiraSmoke>({
    primarySmoke: "rgba(129, 140, 248, 0.22)",
    midSmoke: "rgba(99, 102, 241, 0.14)",
  });

  const stopPaymentVerification = useCallback(() => {
    if (verifyPollRef.current !== null && typeof window !== "undefined") {
      window.clearInterval(verifyPollRef.current);
      verifyPollRef.current = null;
    }
    if (verifyTimeoutRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(verifyTimeoutRef.current);
      verifyTimeoutRef.current = null;
    }
    setVerifyingMovieId("");
  }, []);

  useEffect(() => {
    return () => {
      stopPaymentVerification();
      if (hlsInstanceRef.current) {
        hlsInstanceRef.current.destroy();
        hlsInstanceRef.current = null;
      }
    };
  }, [stopPaymentVerification]);

  const refreshQuestions = useCallback((step = 1) => {
    const nextStep = bumpRotationStep(step);
    const q = buildQuestionSet(nextStep);
    setMathQuestion(q.math);
    setCommunityQuestion(q.community);
    setSwapChoices(q.swapChoices);
  }, []);

  const syncFromPermanentHost = useCallback(async () => {
    if (isFetchingMoviesRef.current) return;
    isFetchingMoviesRef.current = true;

    try {
      const loadedSettings = loadSiteSettings();
      setSettings(loadedSettings);
      const resolvedLogo =
        resolveImageUrl(loadedSettings.siteLogo) || DEFAULT_LOGO_PATH;
      setLogoSrc(resolvedLogo);
      document.documentElement.lang = loadedSettings.language;

      const savedQuality = loadPreferredQuality();
      setSelectedQualityLabel(savedQuality);

      const savedMember = loadMemberAccount();
      setMemberAccount(savedMember);

      let activePaidIds = loadPaidVideos();
      if (savedMember) {
        const vaults = loadMemberVaults();
        const memberSavedIds =
          vaults[savedMember.memberKey] || savedMember.paidIds || [];
        activePaidIds = Array.from(new Set([...activePaidIds, ...memberSavedIds]));
        savePaidVideos(activePaidIds);
      }
      setPaidVideoIds((prev) => Array.from(new Set([...prev, ...activePaidIds])));
      setPaymentOrders(loadPaymentOrders());

      const localFallbackMovies = loadCachedMovies();
      if (localFallbackMovies.length > 0) {
        setMovies((prev) => mergeMovieLists(prev, localFallbackMovies));
      }

      const [remoteMovies, remoteStats] = await Promise.all([
        fetchMoviesFromPermanentHost(),
        fetchRemoteStatsMap(),
      ]);

      const finalList =
        remoteMovies && remoteMovies.length > 0
          ? remoteMovies
          : localFallbackMovies;

      if (remoteMovies && remoteMovies.length > 0) {
        setMovies(remoteMovies);
        setSelectedMovie((prev) => {
          if (!prev) return null;
          const matched = remoteMovies.find(
            (m) => String(m.id) === String(prev.id)
          );
          if (!matched) return prev;
          return { ...matched, ...prev, episodes: matched.episodes || prev.episodes };
        });
      }

      if (finalList.length > 0) {
        const nextViews: Record<string, number> = {};
        const nextLikes: Record<string, number> = {};
        const nextLiked: string[] = [];

        for (const m of finalList) {
          const key = String(m.id);
          const lowerKey = key.toLowerCase();
          const rec = readEngagementStorage(m);
          const remote = remoteStats[lowerKey] || remoteStats[key];
          const remoteCounts = extractRemoteCounts(remote);

          nextViews[key] = remoteCounts.hasData ? remoteCounts.views : rec.views;
          nextLikes[key] = remoteCounts.hasData ? remoteCounts.likes : rec.likes;
          if (rec.liked) nextLiked.push(key);
        }

        setViewsMap(nextViews);
        setLikesMap(nextLikes);
        setLikedIds(nextLiked);
      }
    } finally {
      isFetchingMoviesRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    void syncFromPermanentHost();
    refreshQuestions(1);

    const updateSmoke = () => {
      setMajiraSmoke(getMajiraSmoke(new Date().getHours(), darkMode));
    };
    updateSmoke();

    const smokeTimer = window.setInterval(updateSmoke, 60_000);
    const syncTimer = window.setInterval(
      () => void syncFromPermanentHost(),
      SYNC_INTERVAL_MS
    );

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void syncFromPermanentHost();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(smokeTimer);
      window.clearInterval(syncTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [darkMode, refreshQuestions, syncFromPermanentHost]);

  const isEn = settings.language === "en";
  const siteTitle = settings.siteName || "MOVIE KITONGA";
  const cleanSupportEmail = SUPPORT_EMAIL.trim();
  const hasSupportEmail = Boolean(cleanSupportEmail);

  const activeMovie = selectedMovie;
  const activeMovieIdStr = activeMovie ? String(activeMovie.id) : "";

  const handleToggleLike = useCallback(
    (movie: MovieItem) => {
      const idStr = String(movie.id);
      const currentlyLiked = likedIds.includes(idStr);
      const nextLikedState = !currentlyLiked;

      setLikedIds((prev) =>
        currentlyLiked ? prev.filter((x) => x !== idStr) : [...prev, idStr]
      );

      setLikesMap((prevLikes) => {
        const currentTotal = prevLikes[idStr] ?? 0;
        const nextTotal = currentlyLiked
          ? Math.max(0, currentTotal - 1)
          : currentTotal + 1;
        setViewsMap((prevViews) => {
          writeEngagementStorage(idStr, prevViews[idStr] ?? 0, nextTotal, nextLikedState);
          return prevViews;
        });
        return { ...prevLikes, [idStr]: nextTotal };
      });

      void (async () => {
        const serverData = await postEngagementToApi(
          movie.id,
          currentlyLiked ? "real_unlike" : "real_like",
          getVisitorKey(),
          1
        );
        const serverCounts = extractRemoteCounts(serverData ?? undefined);
        if (serverCounts.hasData) {
          setLikesMap((prev) => ({ ...prev, [idStr]: serverCounts.likes }));
        }
      })();
    },
    [likedIds]
  );

  const recordMovieView = useCallback(
    (movie: MovieItem) => {
      const idStr = String(movie.id);
      const sessionKey = `${idStr}::${playTick}`;
      if (countedViewIdsRef.current.has(sessionKey)) return;
      countedViewIdsRef.current.add(sessionKey);

      setViewsMap((prevViews) => {
        const nextViews = (prevViews[idStr] ?? 0) + 1;
        setLikesMap((prevLikes) => {
          writeEngagementStorage(
            idStr,
            nextViews,
            prevLikes[idStr] ?? 0,
            likedIds.includes(idStr)
          );
          return prevLikes;
        });
        return { ...prevViews, [idStr]: nextViews };
      });

      void (async () => {
        const serverData = await postEngagementToApi(
          movie.id,
          "real_view",
          getVisitorKey(),
          1
        );
        const serverCounts = extractRemoteCounts(serverData ?? undefined);
        if (serverCounts.hasData) {
          setViewsMap((prev) => ({ ...prev, [idStr]: serverCounts.views }));
        }
      })();
    },
    [likedIds, playTick]
  );

  const handleToggleLanguage = () => {
    const nextLang: "sw" | "en" = settings.language === "en" ? "sw" : "en";
    const next = { ...settings, language: nextLang };
    setSettings(next);
    saveSiteSettings(next);
  };

  const persistPaidIdsForMember = useCallback(
    (nextIds: string[], activeAcc: MemberAccount | null) => {
      savePaidVideos(nextIds);
      if (activeAcc?.memberKey) {
        const vaults = loadMemberVaults();
        vaults[activeAcc.memberKey] = nextIds;
        saveMemberVaults(vaults);
        const updatedAcc: MemberAccount = {
          ...activeAcc,
          paidIds: nextIds,
          updatedAt: Date.now(),
        };
        setMemberAccount(updatedAcc);
        saveMemberAccount(updatedAcc);
      }
    },
    []
  );

  const addPaidVideoAuto = useCallback(
    (unlockKey: string) => {
      if (!unlockKey) return;
      const currentMember = memberAccount ?? loadMemberAccount();
      setPaidVideoIds((prev) => {
        if (prev.includes(unlockKey)) {
          persistPaidIdsForMember(prev, currentMember);
          return prev;
        }
        const next = [...prev, unlockKey];
        persistPaidIdsForMember(next, currentMember);
        return next;
      });
    },
    [memberAccount, persistPaidIdsForMember]
  );

  const removePaidVideo = useCallback(
    (unlockKey: string) => {
      const currentMember = memberAccount ?? loadMemberAccount();
      setPaidVideoIds((prev) => {
        const next = prev.filter((item) => item !== unlockKey);
        persistPaidIdsForMember(next, currentMember);
        return next;
      });
    },
    [memberAccount, persistPaidIdsForMember]
  );

  const unlockAndReturnToMovie = useCallback(
    (movie: MovieItem, unlockKey: string, unlockedUrl?: string, ep?: EpisodeItem) => {
      addPaidVideoAuto(unlockKey);

      if (unlockedUrl && unlockedUrl.trim()) {
        setVerifiedStreamUrls((prev) => ({
          ...prev,
          [unlockKey]: unlockedUrl.trim(),
        }));
      }

      setPaymentOrders((prev) => {
        if (!prev[unlockKey]) return prev;
        const next = { ...prev };
        delete next[unlockKey];
        savePaymentOrders(next);
        return next;
      });

      if (isAdultCategory(movie.category)) {
        setAdultUnlocked(true);
        setPendingAdultMovie(null);
      }

      loadedSourceRef.current = "";
      setSelectedMovie(movie);
      if (ep) {
        setActiveEpisode(ep);
        setPlayerMode("EPISODE");
      } else {
        setActiveEpisode(null);
        setPlayerMode("MAIN");
      }
      setAutoPlayRequested(true);
      setPlayTick((prev) => prev + 1);
      setPaymentNotice(
        isEn
          ? `Payment confirmed! Playing ${ep ? `${movie.title} - ${ep.title}` : movie.title}...`
          : `Malipo yamethibitishwa! Tunafungua ${ep ? `${movie.title} - ${ep.title}` : movie.title}...`
      );
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [addPaidVideoAuto, isEn]
  );

  const verifyOrderOnce = useCallback(
    async (
      movie: MovieItem,
      order: PendingPaymentOrder,
      unlockKey: string,
      ep?: EpisodeItem
    ): Promise<boolean> => {
      const currentToken = getDeviceToken();
      const res = await postJsonWithFallback(
        ["/api/payments/verify", "/api/verify-payment"],
        {
          orderId: order.orderId,
          customerRef: order.customerRef,
          phone: memberAccount?.identifier || "",
          movieId: unlockKey,
          deviceId: getDeviceId(),
          deviceToken: currentToken,
          action: currentToken ? "check" : "bind",
        }
      );

      if (!res) return false;

      if (res.status === 409) {
        setDeviceToken("");
        setVerifiedStreamUrls((prev) => {
          const copy = { ...prev };
          delete copy[unlockKey];
          return copy;
        });
        removePaidVideo(unlockKey);
        setPaymentNotice(
          isEn
            ? "VIP moved to another device (1 device limit)."
            : "VIP imehamia kifaa kingine (Kifaa 1 tu — kifaa hiki kimefungwa)."
        );
        return false;
      }

      if (!res.ok) return false;

      const data = (await res.json().catch(() => ({}))) as {
        paid?: boolean;
        unlocked?: boolean;
        deviceToken?: string;
        videoUrl?: string;
        streamUrl?: string;
        url?: string;
      };

      if (data?.paid === true || data?.unlocked === true) {
        if (data.deviceToken) setDeviceToken(data.deviceToken);
        stopPaymentVerification();
        const streamUrl = data.videoUrl || data.streamUrl || data.url || undefined;
        unlockAndReturnToMovie(movie, unlockKey, streamUrl, ep);
        return true;
      }
      return false;
    },
    [
      isEn,
      memberAccount?.identifier,
      removePaidVideo,
      stopPaymentVerification,
      unlockAndReturnToMovie,
    ]
  );

  const startAutoVerifyForMovie = useCallback(
    (movie: MovieItem, order: PendingPaymentOrder, unlockKey: string, ep?: EpisodeItem) => {
      if (typeof window === "undefined") return;
      stopPaymentVerification();
      setVerifyingMovieId(unlockKey);

      void verifyOrderOnce(movie, order, unlockKey, ep);

      verifyPollRef.current = window.setInterval(() => {
        void verifyOrderOnce(movie, order, unlockKey, ep);
      }, PAYMENT_POLL_INTERVAL_MS);

      verifyTimeoutRef.current = window.setTimeout(() => {
        stopPaymentVerification();
        setPaymentNotice(
          isEn
            ? "No confirmation yet. Click Check Now after paying."
            : "Bado hakuna uthibitisho. Bofya Kagua Sasa baada ya kulipa."
        );
      }, PAYMENT_POLL_MAX_MS);
    },
    [isEn, stopPaymentVerification, verifyOrderOnce]
  );

  const handleOptionalMemberSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = memberInput.trim();
    const key = buildMemberKey(cleanId);
    if (!key) return;

    const vaults = loadMemberVaults();
    const existingVaultIds = vaults[key] || [];
    const mergedIds = Array.from(new Set([...paidVideoIds, ...existingVaultIds]));

    const newAcc: MemberAccount = {
      identifier: cleanId,
      memberKey: key,
      paidIds: mergedIds,
      updatedAt: Date.now(),
    };

    setMemberAccount(newAcc);
    saveMemberAccount(newAcc);
    setPaidVideoIds(mergedIds);
    savePaidVideos(mergedIds);
    vaults[key] = mergedIds;
    saveMemberVaults(vaults);
    setMemberInput("");
    setMemberStatusMsg(
      isEn ? `Signed in (${cleanId}).` : `Umeingia (${cleanId}).`
    );
  };

  const handleOptionalMemberSignOut = () => {
    setMemberAccount(null);
    saveMemberAccount(null);
    setMemberStatusMsg(isEn ? "Signed out." : "Umetoka.");
  };

  const ensureOrderForKey = useCallback(
    (unlockKey: string, priceTzs: number): PendingPaymentOrder => {
      const existing = paymentOrders[unlockKey];
      if (existing && existing.amount === priceTzs) return existing;

      const created: PendingPaymentOrder = {
        orderId: `MK_${unlockKey}_${Date.now()}`,
        customerRef: memberAccount?.memberKey
          ? `${memberAccount.memberKey}_${unlockKey}`
          : `CUST_${unlockKey}`,
        amount: priceTzs,
        updatedAt: Date.now(),
      };

      setPaymentOrders((prev) => {
        const next = { ...prev, [unlockKey]: created };
        savePaymentOrders(next);
        return next;
      });
      return created;
    },
    [paymentOrders, memberAccount]
  );

  const resetAdultPrompt = (seedOffset: number) => {
    setAgeInput("");
    setMathInput("");
    setCommunityAnswer("");
    setAdultGuardError("");
    setIsUnderAgeBlocked(false);
    refreshQuestions(seedOffset);
  };

  const openMovieDirectly = (movie: MovieItem) => {
    stopPaymentVerification();
    setPaymentNotice("");
    const idStr = String(movie.id);
    const isPaid = isPaidAccess(movie.access);
    const alreadyUnlocked =
      !isPaid || paidVideoIds.includes(idStr) || Boolean(verifiedStreamUrls[idStr]);

    if (isPaid && !alreadyUnlocked) {
      ensureOrderForKey(idStr, parseExactPrice(movie.price));
    }

    loadedSourceRef.current = "";
    setSelectedMovie(movie);
    setActiveEpisode(null);

    if (isPaid && !alreadyUnlocked && movie.teaserUrl) {
      setPlayerMode("TEASER");
    } else {
      setPlayerMode("MAIN");
    }

    setAutoPlayRequested(true);
    setPlayTick((prev) => prev + 1);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSelectMovie = (movie: MovieItem) => {
    if (isAdultCategory(movie.category) && !adultUnlocked) {
      setPendingAdultMovie(movie);
      resetAdultPrompt(1);
      return;
    }
    openMovieDirectly(movie);
  };

  const handlePayVipClick = async (
    movie: MovieItem,
    amountTzs: number,
    unlockKey: string,
    ep?: EpisodeItem
  ) => {
    const exactPrice = amountTzs > 0 ? amountTzs : parseExactPrice(movie.price);
    if (exactPrice <= 0) {
      setPaymentNotice(
        isEn ? "Set a valid VIP price in Admin first." : "Weka bei ya VIP kwenye Admin kwanza."
      );
      return;
    }

    const customerRef = memberAccount?.memberKey
      ? `${memberAccount.memberKey}_${unlockKey}`
      : `CUST_${unlockKey}`;
    const generatedOrderId = `MK_${unlockKey}_${Date.now()}`;
    const fallbackPaymentLink = (movie.paymentLink || "").trim();

    let orderId = generatedOrderId;
    let checkoutUrl = fallbackPaymentLink;

    const res = await postJsonWithFallback(
      ["/api/payments/create-link", "/api/create-order"],
      {
        orderId: generatedOrderId,
        movieId: unlockKey,
        postId: String(movie.id),
        title: ep ? `${movie.title} - ${ep.title}` : movie.title,
        customerRef,
        amount: exactPrice,
        fallbackPaymentLink,
      }
    );

    if (res && res.ok) {
      const data = (await res.json().catch(() => ({}))) as {
        orderId?: string;
        checkoutUrl?: string | null;
      };
      if (data?.orderId) orderId = String(data.orderId).trim();
      if (data?.checkoutUrl) checkoutUrl = String(data.checkoutUrl).trim();
    }

    const order: PendingPaymentOrder = {
      orderId,
      customerRef,
      amount: exactPrice,
      updatedAt: Date.now(),
    };

    setPaymentOrders((prev) => {
      const next = { ...prev, [unlockKey]: order };
      savePaymentOrders(next);
      return next;
    });

    if (checkoutUrl && (checkoutUrl.startsWith("http://") || checkoutUrl.startsWith("https://"))) {
      window.open(checkoutUrl, "_blank", "noopener,noreferrer");
      setPaymentNotice(
        isEn
          ? `Checkout opened (${order.orderId}). Waiting up to 60s...`
          : `Malipo yamefunguliwa (${order.orderId}). Tunasubiri hadi sekunde 60...`
      );
      startAutoVerifyForMovie(movie, order, unlockKey, ep);
      return;
    }

    setPaymentNotice(
      isEn
        ? `No payment link set. Contact ${cleanSupportEmail}.`
        : `Hakuna link ya malipo. Wasiliana na ${cleanSupportEmail}.`
    );
  };

  const handleSelectEpisode = (movie: MovieItem, ep: EpisodeItem) => {
    const movieIdStr = String(movie.id);
    const epKey = `${movieIdStr}::ep::${ep.id}`;
    const epIsPaid = ep.access === "VIP" || ep.access === "paid";
    const epPrice = parseExactPrice(ep.price) || parseExactPrice(movie.price) || 500;

    const epUnlocked =
      !epIsPaid ||
      paidVideoIds.includes(movieIdStr) ||
      paidVideoIds.includes(epKey) ||
      Boolean(verifiedStreamUrls[epKey]);

    if (epIsPaid && !epUnlocked) {
      ensureOrderForKey(epKey, epPrice);
      setPaymentNotice(
        isEn
          ? `${ep.title} is VIP (${epPrice.toLocaleString()} TZS). Pay to unlock.`
          : `${ep.title} ni ya VIP (${epPrice.toLocaleString()} TZS). Lipia ili kufungua.`
      );
    } else {
      setPaymentNotice("");
    }

    loadedSourceRef.current = "";
    setSelectedMovie(movie);
    setActiveEpisode(ep);
    setPlayerMode("EPISODE");
    setAutoPlayRequested(true);
    setPlayTick((prev) => prev + 1);
  };

  // Admin: load movie into form for editing
  const startEditMovie = (m: MovieItem) => {
    setEditingMovieId(String(m.id));
    setDraftTitle(m.title);
    setDraftCategory(m.category || "Season");
    setDraftSeason(m.season || "Season 1");
    setDraftAccess(isPaidAccess(m.access) ? "VIP" : "Free");
    setDraftPrice(String(parseExactPrice(m.price) || 1000));
    setDraftPaymentLink(m.paymentLink || "");
    setDraftPoster(m.poster || "");
    setDraftVideoUrl(m.videoUrl || "");
    setDraftTeaserUrl(m.teaserUrl || "");
    setDraftDescription(m.description || "");
    setDraftEpisodes(
      m.episodes && m.episodes.length > 0
        ? m.episodes.map((ep, i) => ({
            id: ep.id || `ep_${i + 1}`,
            title: ep.title,
            url: ep.url,
            access: ep.access === "VIP" ? "VIP" : "Free",
            price: ep.price || "",
          }))
        : [{ id: "ep_1", title: "Episode 1", url: "", access: "Free", price: "" }]
    );
    setAdminTab("POST");
    setAdminOpen(true);
    setAdminStatus("");
  };

  const resetAdminForm = () => {
    setEditingMovieId("");
    setDraftTitle("");
    setDraftCategory("Season");
    setDraftSeason("Season 1");
    setDraftAccess("VIP");
    setDraftPrice("1000");
    setDraftPaymentLink("");
    setDraftPoster("");
    setDraftVideoUrl("");
    setDraftTeaserUrl("");
    setDraftDescription("");
    setDraftEpisodes([
      { id: "ep_1", title: "Episode 1", url: "", access: "Free", price: "" },
      { id: "ep_2", title: "Episode 2", url: "", access: "VIP", price: "500" },
    ]);
  };

  const handlePublishMovie = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim()) {
      setAdminStatus(isEn ? "Enter title." : "Weka jina la filamu/season.");
      return;
    }

    const cleanEpisodes = draftEpisodes
      .map((ep, idx) => ({
        id: ep.id || `ep_${idx + 1}`,
        title: ep.title.trim() || `Episode ${idx + 1}`,
        url: ep.url.trim(),
        access: (ep.access === "VIP" ? "VIP" : "Free") as "Free" | "VIP",
        price: ep.access === "VIP" ? String(parseExactPrice(ep.price) || draftPrice || "500") : "",
      }))
      .filter((ep) => ep.url.length > 0);

    const movieId = editingMovieId || `mk_${Date.now()}`;
    const newMovie: MovieItem = {
      id: movieId,
      title: draftTitle.trim(),
      category: draftCategory,
      season: draftSeason,
      year: 2026,
      quality: "4K",
      access: draftAccess,
      price: draftAccess === "VIP" ? String(parseExactPrice(draftPrice) || 1000) : "",
      paymentLink: draftPaymentLink.trim(),
      poster: draftPoster.trim(),
      videoUrl: draftVideoUrl.trim(),
      teaserUrl: draftTeaserUrl.trim(),
      description: draftDescription.trim(),
      status: "PUBLISHED",
      episodes: cleanEpisodes,
    };

    const nextList = editingMovieId
      ? movies.map((m) => (String(m.id) === editingMovieId ? newMovie : m))
      : [newMovie, ...movies];

    setMovies(nextList);
    saveCachedMovies(nextList);
    setSelectedMovie(newMovie);

    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ movie: newMovie, posts: nextList }),
      });
      if (res.ok) {
        setAdminStatus(
          isEn ? "Saved & published globally!" : "Imehifadhiwa na kupostiwa duniani kote!"
        );
      } else {
        setAdminStatus(
          isEn
            ? "Saved locally. Add /api/posts KV route for global sync."
            : "Imehifadhiwa hapa. Weka /api/posts KV kwa usawazishaji wa dunia nzima."
        );
      }
    } catch {
      setAdminStatus(
        isEn ? "Saved locally (offline/no API)." : "Imehifadhiwa kwenye kifaa."
      );
    }
  };

  // Analytics: Top Views & Top Likes
  const analyticsRows = useMemo(() => {
    return movies
      .map((m) => {
        const idStr = String(m.id);
        return {
          movie: m,
          views: viewsMap[idStr] ?? 0,
          likes: likesMap[idStr] ?? 0,
          episodesCount: m.episodes?.length || 0,
          vipEpisodesCount: (m.episodes || []).filter((ep) => ep.access === "VIP").length,
        };
      })
      .sort((a, b) => b.views - a.views || b.likes - a.likes);
  }, [movies, viewsMap, likesMap]);

  const topByViews = useMemo(
    () => [...analyticsRows].sort((a, b) => b.views - a.views)[0] || null,
    [analyticsRows]
  );
  const topByLikes = useMemo(
    () => [...analyticsRows].sort((a, b) => b.likes - a.likes)[0] || null,
    [analyticsRows]
  );

  const handleSelectCategory = (nextCat: string) => {
    setCategory(nextCat);
    if (nextCat !== "Wakubwa 18+" && selectedMovie && isAdultCategory(selectedMovie.category)) {
      stopPaymentVerification();
      setSelectedMovie(null);
    }
    if (nextCat === "Wakubwa 18+" && !adultUnlocked) {
      resetAdultPrompt(2);
    } else if (nextCat !== "Wakubwa 18+") {
      setPendingAdultMovie(null);
      setAdultGuardError("");
      setIsUnderAgeBlocked(false);
    }
  };

  const handleVerifyAdultAccess = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAge = Number(ageInput.trim());
    if (!ageInput.trim() || Number.isNaN(parsedAge)) {
      setAdultGuardError(isEn ? "Enter age." : "Weka umri.");
      return;
    }
    if (parsedAge < 18) {
      setIsUnderAgeBlocked(true);
      setAdultUnlocked(false);
      setAdultGuardError(isEn ? "Under 18 locked." : "Chini ya miaka 18 imefungwa.");
      return;
    }
    const parsedMath = Number(mathInput.trim());
    if (Number.isNaN(parsedMath) || parsedMath !== mathQuestion.answer) {
      setAdultGuardError(isEn ? "Wrong math." : "Hesabu si sahihi.");
      return;
    }
    if (communityAnswer !== "RIGHT") {
      setAdultGuardError(isEn ? "Pick right answer." : "Chagua jibu sahihi.");
      return;
    }
    setAdultUnlocked(true);
    const target = pendingAdultMovie;
    setPendingAdultMovie(null);
    if (target) openMovieDirectly(target);
  };

  const handleEmailClick = () => {
    if (!hasSupportEmail) return;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(cleanSupportEmail).catch(() => {});
    }
    setEmailCopied(true);
    window.setTimeout(() => setEmailCopied(false), 3000);
  };

  const openContactBox = () => {
    if (!hasSupportEmail) return;
    setContactFeedback("");
    if (!messageSubject.trim()) {
      setMessageSubject(isEn ? `${siteTitle} Support` : `Ujumbe kwa ${siteTitle}`);
    }
    setContactModalOpen(true);
  };

  const formattedMessageBody = () => {
    const cleanSender = senderEmail.trim();
    const cleanBody = messageBody.trim();
    return cleanSender ? `${cleanBody}\n\nFrom: ${cleanSender}` : cleanBody;
  };

  const handleSendMessageForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageBody.trim()) return;
    const subj = messageSubject.trim() || `${siteTitle} Support`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard
        .writeText(`To: ${cleanSupportEmail}\nSubject: ${subj}\n\n${formattedMessageBody()}`)
        .catch(() => {});
    }
    setContactFeedback(isEn ? "Copied!" : "Imenakiliwa!");
  };

  const filteredMovies = movies.filter((m) => {
    const isAdultItem = isAdultCategory(m.category);
    const matchesCat =
      category === "Zote"
        ? !isAdultItem
        : (m.category || "").toLowerCase() === category.toLowerCase();
    const matchesSearch =
      !search.trim() ||
      m.title.toLowerCase().includes(search.toLowerCase()) ||
      (m.description || "").toLowerCase().includes(search.toLowerCase());
    const matchesAccess =
      accessFilter === "Zote" ||
      (m.access || "Free").toLowerCase() === accessFilter.toLowerCase();
    return matchesCat && matchesSearch && matchesAccess;
  });

  const allPaidMovies = movies.filter((m) => paidVideoIds.includes(String(m.id)));
  const regularPaidMovies = allPaidMovies.filter(
    (m) => !isAdultCategory(m.category) || adultUnlocked
  );
  const selectablePaidOptions = movies.filter(
    (m) => !isAdultCategory(m.category) || adultUnlocked
  );

  const bannerCandidates =
    filteredMovies.length > 0
      ? filteredMovies
      : movies.filter((m) => !isAdultCategory(m.category));

  useEffect(() => {
    if (bannerCandidates.length <= 1) {
      setBannerIndex(0);
      return;
    }
    const rotateTimer = window.setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % bannerCandidates.length);
    }, 6500);
    return () => window.clearInterval(rotateTimer);
  }, [bannerCandidates.length]);

  const currentUnlockKey = useMemo(() => {
    if (!activeMovie) return "";
    if (playerMode === "EPISODE" && activeEpisode) {
      return `${activeMovieIdStr}::ep::${activeEpisode.id}`;
    }
    return activeMovieIdStr;
  }, [activeMovie, activeMovieIdStr, activeEpisode, playerMode]);

  const isCurrentItemPaid = useMemo(() => {
    if (!activeMovie) return false;
    if (playerMode === "EPISODE" && activeEpisode) {
      return activeEpisode.access === "VIP";
    }
    return isPaidAccess(activeMovie.access);
  }, [activeMovie, activeEpisode, playerMode]);

  const currentPriceTzs = useMemo(() => {
    if (!activeMovie) return 0;
    if (playerMode === "EPISODE" && activeEpisode) {
      return parseExactPrice(activeEpisode.price) || parseExactPrice(activeMovie.price) || 500;
    }
    return parseExactPrice(activeMovie.price);
  }, [activeMovie, activeEpisode, playerMode]);

  const isCurrentItemUnlocked = useMemo(() => {
    if (!activeMovie || !isCurrentItemPaid) return true;
    return (
      paidVideoIds.includes(activeMovieIdStr) ||
      paidVideoIds.includes(currentUnlockKey) ||
      Boolean(verifiedStreamUrls[currentUnlockKey]) ||
      Boolean(verifiedStreamUrls[activeMovieIdStr])
    );
  }, [
    activeMovie,
    activeMovieIdStr,
    currentUnlockKey,
    isCurrentItemPaid,
    paidVideoIds,
    verifiedStreamUrls,
  ]);

  const pendingOrder = currentUnlockKey ? paymentOrders[currentUnlockKey] : undefined;

  const rawVideoSource = activeMovie
    ? isCurrentItemUnlocked
      ? playerMode === "TEASER" && activeMovie.teaserUrl
        ? activeMovie.teaserUrl
        : playerMode === "EPISODE" && activeEpisode?.url
        ? activeEpisode.url
        : verifiedStreamUrls[currentUnlockKey] ||
          verifiedStreamUrls[activeMovieIdStr] ||
          activeMovie.videoUrl ||
          activeMovie.embedUrl ||
          activeMovie.downloadUrl ||
          activeMovie.fileName ||
          activeMovie.episodes?.[0]?.url ||
          ""
      : activeMovie.teaserUrl || ""
    : "";

  const activeVideoSrc = resolveR2VideoUrl(
    rawVideoSource,
    isCurrentItemUnlocked ? activeMovie?.fileName : undefined
  );

  useEffect(() => {
    const videoEl = videoElementRef.current;
    if (!activeVideoSrc) {
      loadedSourceRef.current = "";
      if (hlsInstanceRef.current) {
        hlsInstanceRef.current.destroy();
        hlsInstanceRef.current = null;
      }
      setQualityOptions(FALLBACK_QUALITY_BUTTONS);
      return;
    }
    if (!videoEl || typeof window === "undefined") return;

    const sourceKey = `${activeVideoSrc}::${playTick}`;
    if (loadedSourceRef.current === sourceKey) {
      if (autoPlayRequested && videoEl.paused) {
        videoEl.play().catch(() => {});
        setAutoPlayRequested(false);
      }
      return;
    }
    loadedSourceRef.current = sourceKey;

    if (hlsInstanceRef.current) {
      hlsInstanceRef.current.destroy();
      hlsInstanceRef.current = null;
    }

    let cancelled = false;
    const preferredLabel = loadPreferredQuality();
    setSelectedQualityLabel(preferredLabel);
    const isHlsStream = activeVideoSrc.toLowerCase().includes(".m3u8");

    const setupHlsPlayer = (HlsLib: HlsConstructor) => {
      if (cancelled || !videoEl) return;
      const hls = new HlsLib({ autoStartLoad: true });
      hlsInstanceRef.current = hls;
      hls.loadSource(activeVideoSrc);
      hls.attachMedia(videoEl);
      hls.on(HlsLib.Events.MANIFEST_PARSED, (_, data) => {
        if (cancelled) return;
        const levels = data?.levels || [];
        const opts: QualityOption[] = [{ level: -1, label: "Auto" }];
        levels.forEach((lvl, idx) => {
          opts.push({
            level: idx,
            label: lvl.height && lvl.height >= 2160 ? "4K" : lvl.height ? `${lvl.height}p` : "HD",
            height: lvl.height,
          });
        });
        setQualityOptions(opts.length > 1 ? opts : FALLBACK_QUALITY_BUTTONS);
        if (autoPlayRequested) {
          videoEl.play().catch(() => {});
          setAutoPlayRequested(false);
        }
      });
    };

    if (isHlsStream && window.Hls?.isSupported()) {
      setupHlsPlayer(window.Hls);
    } else {
      videoEl.src = activeVideoSrc;
      videoEl.preload = "metadata";
      videoEl.load();
      if (autoPlayRequested) {
        videoEl.play().catch(() => {});
        setAutoPlayRequested(false);
      }
    }

    return () => {
      cancelled = true;
    };
  }, [activeVideoSrc, playTick, autoPlayRequested]);

  const handleQualityButtonClick = (opt: QualityOption) => {
    setSelectedQualityLevel(opt.level);
    setSelectedQualityLabel(opt.label);
    savePreferredQuality(opt.label);
    if (hlsInstanceRef.current) {
      hlsInstanceRef.current.currentLevel = opt.level;
      hlsInstanceRef.current.loadLevel = opt.level;
    }
  };

  const heroMovie =
    activeMovie ||
    bannerCandidates[bannerIndex % Math.max(1, bannerCandidates.length)] ||
    null;
  const heroPosterSrc = resolveImageUrl(heroMovie?.poster);
  const heroHeadingText = heroMovie ? heroMovie.title : siteTitle;

  const activeCustomAds = settings.customAdsEnabled
    ? settings.customAds.filter((ad) => ad.active)
    : [];
  const belowPlayerAds = activeCustomAds.filter((ad) => ad.placement === "BELOW_PLAYER");
  const footerAds = activeCustomAds.filter((ad) => ad.placement === "FOOTER");

  const showAdultGate =
    (category === "Wakubwa 18+" && !adultUnlocked) || Boolean(pendingAdultMovie);

  const communityChoices = [
    { key: "RIGHT" as const, text: isEn ? communityQuestion.rightEn : communityQuestion.rightSw },
    { key: "WRONG" as const, text: isEn ? communityQuestion.wrongEn : communityQuestion.wrongSw },
  ];
  const orderedCommunityChoices = swapChoices ? [...communityChoices].reverse() : communityChoices;

  const renderAdCard = (ad: CustomAdItem) => {
    const adImgSrc = resolveImageUrl(ad.imageUrl);
    const content = (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-zinc-900/90 p-2.5">
        <div className="flex items-center gap-3 min-w-0">
          {adImgSrc && (
            <img src={adImgSrc} alt={ad.title} className="h-11 w-16 rounded-lg object-cover" />
          )}
          <p className="text-xs font-bold truncate text-white">{ad.title}</p>
        </div>
        {ad.clickUrl && (
          <span className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-extrabold text-black">
            Open ↗
          </span>
        )}
      </div>
    );
    return ad.clickUrl ? (
      <a key={ad.id} href={ad.clickUrl} target="_blank" rel="noreferrer" className="block">
        {content}
      </a>
    ) : (
      <div key={ad.id}>{content}</div>
    );
  };

  const activeMovieViews = activeMovie ? viewsMap[activeMovieIdStr] ?? 0 : 0;
  const activeMovieLikes = activeMovie ? likesMap[activeMovieIdStr] ?? 0 : 0;
  const isActiveMovieLiked = activeMovie ? likedIds.includes(activeMovieIdStr) : false;

  return (
    <div
      className={`min-h-screen overflow-x-hidden transition-colors ${
        darkMode ? "bg-zinc-950 text-zinc-100" : "bg-[#ece9e2] text-zinc-900"
      }`}
    >
      <style>{`
        @keyframes mkSmokeToCenter {
          0% { transform: translate3d(0px, 4px, 0px) scale(0.96); opacity: 0.28; }
          50% { transform: translate3d(28px, -6px, 0px) scale(1.10); opacity: 0.56; }
          100% { transform: translate3d(52px, -14px, 0px) scale(1.18); opacity: 0.26; }
        }
      `}</style>

      <header
        className={`sticky top-0 z-30 border-b backdrop-blur px-3 py-3 ${
          darkMode
            ? "border-zinc-800/80 bg-zinc-950/95 text-zinc-100"
            : "border-[#d8d3c8] bg-[#f4f2ec]/95 text-zinc-900"
        }`}
      >
        <div className="mx-auto max-w-6xl space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-amber-500/50 bg-zinc-900 flex items-center justify-center">
                <img
                  src={logoSrc}
                  alt={siteTitle}
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-black text-amber-400 truncate">
                  {siteTitle}
                </h1>
                <p className="text-[11px] text-zinc-400 truncate">{settings.tagline}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setAdminOpen((prev) => !prev);
                  setAdminTab("POST");
                }}
                className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-black hover:bg-amber-400 cursor-pointer"
              >
                🛠 Admin Studio
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminOpen(true);
                  setAdminTab("ANALYTICS");
                }}
                className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-xs font-bold text-amber-300 cursor-pointer"
              >
                📊 Stats
              </button>
              <button
                type="button"
                onClick={() => setMemberBoxOpen((p) => !p)}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-bold cursor-pointer"
              >
                {memberAccount ? `👤 ${memberAccount.identifier}` : "👤 Akaunti"}
              </button>
              <button
                type="button"
                onClick={handleToggleLanguage}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-bold cursor-pointer"
              >
                🌐 {isEn ? "SW" : "EN"}
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
              >
                {darkMode ? "☀️" : "🌙"}
              </button>
            </div>
          </div>

          {memberBoxOpen && (
            <div className="rounded-xl border border-amber-500/35 bg-zinc-900 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold">
                  {isEn
                    ? "Account (1 device lock active)"
                    : "Akaunti (Kifaa 1 tu — ikihamia simu nyingine ya zamani inafungwa)"}
                </p>
                {memberAccount && (
                  <button
                    type="button"
                    onClick={handleOptionalMemberSignOut}
                    className="rounded border border-zinc-700 px-2 py-0.5 text-[10px] cursor-pointer"
                  >
                    {isEn ? "Sign Out" : "Toka"}
                  </button>
                )}
              </div>
              <form onSubmit={handleOptionalMemberSignIn} className="flex gap-2">
                <input
                  type="text"
                  value={memberInput}
                  onChange={(e) => setMemberInput(e.target.value)}
                  placeholder={isEn ? "Phone or email" : "Namba ya simu au email"}
                  className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-black cursor-pointer"
                >
                  {isEn ? "Save" : "Hifadhi"}
                </button>
              </form>
              {memberStatusMsg && (
                <p className="text-[11px] text-emerald-400 font-semibold">{memberStatusMsg}</p>
              )}
            </div>
          )}

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isEn ? "Search movies, seasons..." : "Tafuta movie, season, simulizi..."}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white"
          />

          <div className="flex flex-wrap gap-1.5">
            {[
              { label: isEn ? "All" : "Zote", value: "Zote" },
              { label: "Season", value: "Season" },
              { label: "Single Movie", value: "Single movie" },
              { label: "Bongo Movie", value: "Bongo Movie" },
              { label: "Simulizi", value: "Simulizi" },
              { label: "Cartoon", value: "Cartoon" },
              { label: "Wakubwa 18+", value: "Wakubwa 18+" },
            ].map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => handleSelectCategory(cat.value)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  category === cat.value
                    ? "bg-amber-500 text-black"
                    : "bg-zinc-900 text-zinc-300 border border-zinc-800"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { label: "Zote (Free & VIP)", value: "Zote" },
              { label: "Free", value: "Free" },
              { label: "VIP", value: "VIP" },
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setAccessFilter(item.value)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  accessFilter === item.value
                    ? "bg-zinc-200 text-black"
                    : "bg-zinc-900 text-zinc-400 border border-zinc-800"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-3 py-4 space-y-5">
        {/* ADMIN STUDIO DRAWER (Post + Episodes Free/VIP + Top Views & Likes) */}
        {adminOpen && (
          <section className="rounded-2xl border border-amber-500/40 bg-zinc-900/95 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAdminTab("POST")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                    adminTab === "POST"
                      ? "bg-amber-500 text-black"
                      : "bg-zinc-800 text-zinc-200"
                  }`}
                >
                  ➕ Post Movie / Season & Episodes
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab("ANALYTICS")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                    adminTab === "ANALYTICS"
                      ? "bg-amber-500 text-black"
                      : "bg-zinc-800 text-zinc-200"
                  }`}
                >
                  📊 Views & Likes Leaderboard
                </button>
              </div>
              <button
                type="button"
                onClick={() => setAdminOpen(false)}
                className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs font-bold cursor-pointer"
              >
                ✕ Funga
              </button>
            </div>

            {adminTab === "ANALYTICS" ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-amber-500/30 bg-zinc-950 p-3">
                    <p className="text-[10px] font-extrabold uppercase text-amber-400">
                      🏆 Views Nyingi Zaidi
                    </p>
                    {topByViews ? (
                      <div className="mt-1 flex items-center justify-between">
                        <p className="text-sm font-black truncate">{topByViews.movie.title}</p>
                        <span className="rounded bg-amber-500 px-2 py-0.5 text-xs font-extrabold text-black">
                          👁 {formatShortCount(topByViews.views)}
                        </span>
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-500 mt-1">-</p>
                    )}
                  </div>
                  <div className="rounded-xl border border-rose-500/30 bg-zinc-950 p-3">
                    <p className="text-[10px] font-extrabold uppercase text-rose-400">
                      ♥ Likes Kubwa Zaidi
                    </p>
                    {topByLikes ? (
                      <div className="mt-1 flex items-center justify-between">
                        <p className="text-sm font-black truncate">{topByLikes.movie.title}</p>
                        <span className="rounded bg-rose-500 px-2 py-0.5 text-xs font-extrabold text-white">
                          ♥ {formatShortCount(topByLikes.likes)}
                        </span>
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-500 mt-1">-</p>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-zinc-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-950 text-zinc-400">
                      <tr>
                        <th className="p-2.5">Title</th>
                        <th className="p-2.5">Category</th>
                        <th className="p-2.5">Episodes</th>
                        <th className="p-2.5">Views</th>
                        <th className="p-2.5">Likes</th>
                        <th className="p-2.5">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/70">
                      {analyticsRows.map(({ movie, views, likes, episodesCount, vipEpisodesCount }) => (
                        <tr key={String(movie.id)}>
                          <td className="p-2.5 font-bold">{movie.title}</td>
                          <td className="p-2.5 text-zinc-400">{movie.category}</td>
                          <td className="p-2.5">
                            {episodesCount} ({vipEpisodesCount} VIP)
                          </td>
                          <td className="p-2.5 font-extrabold text-amber-400">
                            {formatShortCount(views)}
                          </td>
                          <td className="p-2.5 font-extrabold text-rose-400">
                            {formatShortCount(likes)}
                          </td>
                          <td className="p-2.5">
                            <button
                              type="button"
                              onClick={() => startEditMovie(movie)}
                              className="rounded bg-zinc-800 px-2 py-1 text-[11px] font-bold hover:bg-amber-500 hover:text-black cursor-pointer"
                            >
                              Hariri
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <form onSubmit={handlePublishMovie} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="Jina la Movie / Season"
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                  />
                  <select
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value)}
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                  >
                    <option value="Season">Season</option>
                    <option value="Single movie">Single movie</option>
                    <option value="Bongo Movie">Bongo Movie</option>
                    <option value="Simulizi">Simulizi</option>
                    <option value="Cartoon">Cartoon</option>
                    <option value="Wakubwa 18+">Wakubwa 18+</option>
                  </select>
                  <select
                    value={draftAccess}
                    onChange={(e) =>
                      setDraftAccess(e.target.value === "VIP" ? "VIP" : "Free")
                    }
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                  >
                    <option value="Free">Free (Bure)</option>
                    <option value="VIP">VIP (Kulipia)</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={draftPrice}
                    onChange={(e) => setDraftPrice(e.target.value)}
                    placeholder="Bei ya VIP (mf. 1000)"
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={draftPoster}
                    onChange={(e) => setDraftPoster(e.target.value)}
                    placeholder="Poster URL au R2 key"
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={draftVideoUrl}
                    onChange={(e) => setDraftVideoUrl(e.target.value)}
                    placeholder="Main Video URL (.m3u8 / .mp4)"
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={draftPaymentLink}
                    onChange={(e) => setDraftPaymentLink(e.target.value)}
                    placeholder="Payment Checkout Link (hiari)"
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={draftTeaserUrl}
                    onChange={(e) => setDraftTeaserUrl(e.target.value)}
                    placeholder="Teaser URL (hiari)"
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                  />
                </div>

                <textarea
                  rows={2}
                  value={draftDescription}
                  onChange={(e) => setDraftDescription(e.target.value)}
                  placeholder="Maelezo mafupi..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                />

                {/* Episodes Manager: Free au VIP kwa kila Episode */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold text-amber-400">
                      Episodes (Chagua Free au VIP kwa kila Episode)
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftEpisodes((prev) => [
                          ...prev,
                          {
                            id: `ep_${prev.length + 1}_${Date.now()}`,
                            title: `Episode ${prev.length + 1}`,
                            url: "",
                            access: "VIP",
                            price: draftPrice || "500",
                          },
                        ])
                      }
                      className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-extrabold text-black cursor-pointer"
                    >
                      + Ongeza Episode
                    </button>
                  </div>

                  {draftEpisodes.map((ep, idx) => (
                    <div
                      key={ep.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <input
                        type="text"
                        value={ep.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftEpisodes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, title: val } : x))
                          );
                        }}
                        placeholder="Episode 1"
                        className="sm:col-span-3 rounded border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={ep.url}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftEpisodes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, url: val } : x))
                          );
                        }}
                        placeholder="Video URL (.m3u8 / .mp4)"
                        className="sm:col-span-4 rounded border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-white"
                      />
                      <select
                        value={ep.access || "Free"}
                        onChange={(e) => {
                          const val = e.target.value === "VIP" ? "VIP" : "Free";
                          setDraftEpisodes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, access: val } : x))
                          );
                        }}
                        className="sm:col-span-2 rounded border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-white"
                      >
                        <option value="Free">Free</option>
                        <option value="VIP">VIP</option>
                      </select>
                      <input
                        type="text"
                        value={ep.price || ""}
                        disabled={ep.access !== "VIP"}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftEpisodes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, price: val } : x))
                          );
                        }}
                        placeholder="Bei TZS"
                        className="sm:col-span-2 rounded border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-white disabled:opacity-40"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraftEpisodes((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="sm:col-span-1 rounded border border-rose-500/40 bg-rose-950/50 py-1.5 text-xs font-bold text-rose-200 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-extrabold text-black hover:bg-amber-400 cursor-pointer"
                    >
                      {editingMovieId ? "💾 Hifadhi Mabadiliko" : "🚀 Post Sasa"}
                    </button>
                    {editingMovieId && (
                      <button
                        type="button"
                        onClick={resetAdminForm}
                        className="rounded-lg border border-zinc-700 px-3 py-2 text-xs font-bold cursor-pointer"
                      >
                        Mpya
                      </button>
                    )}
                  </div>
                  {adminStatus && (
                    <p className="text-xs font-bold text-emerald-400">{adminStatus}</p>
                  )}
                </div>
              </form>
            )}
          </section>
        )}

        {/* ADULT 18+ GATE */}
        {showAdultGate && (
          <section className="rounded-2xl border border-rose-500/40 bg-rose-950/35 p-4 space-y-3 text-rose-100">
            <div className="flex items-center justify-between">
              <span className="rounded bg-rose-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                18+ GUARD
              </span>
              <button
                type="button"
                onClick={() => {
                  setPendingAdultMovie(null);
                  if (category === "Wakubwa 18+") setCategory("Zote");
                }}
                className="rounded border border-rose-400/40 px-2.5 py-1 text-xs cursor-pointer"
              >
                ✕ Rudi
              </button>
            </div>
            {isUnderAgeBlocked ? (
              <p className="text-xs font-bold">Chini ya miaka 18 imefungwa.</p>
            ) : (
              <form onSubmit={handleVerifyAdultAccess} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={ageInput}
                    onChange={(e) => setAgeInput(e.target.value)}
                    placeholder="Umri (18+)"
                    className="rounded-lg border border-rose-500/40 bg-zinc-950 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="number"
                    value={mathInput}
                    onChange={(e) => setMathInput(e.target.value)}
                    placeholder={mathQuestion.prompt}
                    className="rounded-lg border border-rose-500/40 bg-zinc-950 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {orderedCommunityChoices.map((choice) => (
                    <button
                      key={choice.key}
                      type="button"
                      onClick={() => setCommunityAnswer(choice.key)}
                      className={`rounded-lg border px-3 py-2 text-left text-xs cursor-pointer ${
                        communityAnswer === choice.key
                          ? "border-amber-400 bg-amber-500/20 text-amber-200"
                          : "border-rose-500/30 bg-zinc-950 text-zinc-200"
                      }`}
                    >
                      {choice.text}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-extrabold text-black cursor-pointer"
                >
                  ✓ Fungua
                </button>
              </form>
            )}
            {adultGuardError && (
              <p className="text-xs font-bold text-rose-200">{adultGuardError}</p>
            )}
          </section>
        )}

        {/* HERO BANNER */}
        {!activeMovie && category !== "Wakubwa 18+" && (
          <section className="relative h-48 sm:h-56 w-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-6 flex items-center">
            {heroPosterSrc && (
              <img
                src={heroPosterSrc}
                alt={heroHeadingText}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_18%]"
              />
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-zinc-950/90 via-zinc-950/50 to-transparent" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-6 left-4 h-36 w-[55%] rounded-full blur-2xl"
              style={{
                background: `radial-gradient(ellipse at center, ${majiraSmoke.primarySmoke} 0%, ${majiraSmoke.midSmoke} 52%, rgba(0,0,0,0) 78%)`,
                animation: "mkSmokeToCenter 8s ease-in-out infinite",
              }}
            />
            <div className="relative z-10 space-y-2.5 max-w-xl">
              <span className="inline-block rounded-md bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-black">
                {siteTitle}
              </span>
              <h2 className="text-xl sm:text-3xl font-black text-white">{heroHeadingText}</h2>
              <div className="flex gap-2">
                {heroMovie && (
                  <button
                    type="button"
                    onClick={() => handleSelectMovie(heroMovie)}
                    className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-black cursor-pointer"
                  >
                    ▶ {isEn ? "Watch Now" : "Angalia Sasa"}
                  </button>
                )}
                {bannerCandidates.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setBannerIndex((p) => (p + 1) % bannerCandidates.length)
                    }
                    className="rounded-lg border border-zinc-700 bg-zinc-950/85 px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    ↻ {isEn ? "Next" : "Inayofuata"}
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ACTIVE PLAYER + EPISODES LIST (FREE / VIP) */}
        {activeMovie && (!isAdultCategory(activeMovie.category) || adultUnlocked) && (
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold text-amber-400">
                  {playerMode === "EPISODE" && activeEpisode
                    ? `${activeMovie.title} — ${activeEpisode.title}`
                    : activeMovie.title}
                </span>
                <h2 className="text-base sm:text-lg font-black">
                  {playerMode === "EPISODE" && activeEpisode
                    ? activeEpisode.title
                    : activeMovie.title}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => startEditMovie(activeMovie)}
                  className="rounded-lg border border-amber-500/40 px-2.5 py-1 text-[11px] font-bold text-amber-300 cursor-pointer"
                >
                  ✎ Hariri
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopPaymentVerification();
                    loadedSourceRef.current = "";
                    setSelectedMovie(null);
                    setActiveEpisode(null);
                    setPaymentNotice("");
                  }}
                  className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                >
                  ✕ Funga
                </button>
              </div>
            </div>

            {isCurrentItemPaid && !isCurrentItemUnlocked && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-extrabold text-amber-400">
                    VIP · {currentPriceTzs.toLocaleString()} TZS (Kifaa 1 tu)
                  </p>
                  {verifyingMovieId === currentUnlockKey && (
                    <p className="text-[11px] text-amber-300">Tunakagua malipo...</p>
                  )}
                  {paymentNotice && (
                    <p className="text-[11px] font-bold text-emerald-400">{paymentNotice}</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handlePayVipClick(
                        activeMovie,
                        currentPriceTzs,
                        currentUnlockKey,
                        activeEpisode || undefined
                      )
                    }
                    className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-black cursor-pointer"
                  >
                    Lipia {currentPriceTzs.toLocaleString()} TZS
                  </button>
                  {pendingOrder && (
                    <button
                      type="button"
                      onClick={() =>
                        void verifyOrderOnce(
                          activeMovie,
                          pendingOrder,
                          currentUnlockKey,
                          activeEpisode || undefined
                        )
                      }
                      className="rounded-xl border border-emerald-400/60 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300 cursor-pointer"
                    >
                      Kagua Sasa
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
              {activeVideoSrc ? (
                <video
                  ref={videoElementRef}
                  poster={resolveImageUrl(activeMovie.poster) || undefined}
                  controls
                  playsInline
                  preload="metadata"
                  onPlay={() => recordMovieView(activeMovie)}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs text-zinc-300">
                  {isCurrentItemPaid && !isCurrentItemUnlocked
                    ? `VIP · ${currentPriceTzs.toLocaleString()} TZS`
                    : "Hakuna video."}
                </div>
              )}
            </div>

            {activeVideoSrc && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/90 p-2">
                <span className="px-1.5 text-[11px] font-extrabold text-amber-400">
                  Ubora:
                </span>
                {qualityOptions.map((opt) => (
                  <button
                    key={`${opt.level}-${opt.label}`}
                    type="button"
                    onClick={() => handleQualityButtonClick(opt)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-black cursor-pointer ${
                      selectedQualityLevel === opt.level ||
                      selectedQualityLabel === opt.label
                        ? "bg-amber-500 text-black"
                        : "bg-zinc-900 text-zinc-200 border border-zinc-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {/* EPISODES SELECTOR (Free / VIP) */}
            {activeMovie.episodes && activeMovie.episodes.length > 0 && (
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 space-y-2">
                <p className="text-xs font-extrabold text-amber-400">
                  Episodes ({activeMovie.episodes.length})
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                  {activeMovie.episodes.map((ep) => {
                    const epKey = `${activeMovieIdStr}::ep::${ep.id}`;
                    const epPaid = ep.access === "VIP";
                    const epPrice = parseExactPrice(ep.price) || 500;
                    const isSelectedEp =
                      playerMode === "EPISODE" && activeEpisode?.id === ep.id;
                    const epUnlocked =
                      !epPaid ||
                      paidVideoIds.includes(activeMovieIdStr) ||
                      paidVideoIds.includes(epKey) ||
                      Boolean(verifiedStreamUrls[epKey]);

                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => handleSelectEpisode(activeMovie, ep)}
                        className={`rounded-lg border p-2 text-left transition cursor-pointer ${
                          isSelectedEp
                            ? "border-amber-400 bg-amber-500/20 text-amber-200"
                            : "border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-amber-500/50"
                        }`}
                      >
                        <p className="text-[11px] font-bold truncate">{ep.title}</p>
                        <span
                          className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                            epPaid && !epUnlocked
                              ? "bg-amber-500 text-black"
                              : "bg-emerald-500 text-black"
                          }`}
                        >
                          {epPaid
                            ? epUnlocked
                              ? "VIP ✓"
                              : `VIP · ${epPrice.toLocaleString()}`
                            : "Free"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeMovie.description && (
              <p className="text-xs text-zinc-300 leading-relaxed">{activeMovie.description}</p>
            )}

            {belowPlayerAds.length > 0 && (
              <div className="space-y-2">{belowPlayerAds.map(renderAdCard)}</div>
            )}

            <div
              ref={engagementSectionRef}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 px-3.5 py-2.5"
            >
              <button
                type="button"
                onClick={() => handleToggleLike(activeMovie)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                  isActiveMovieLiked
                    ? "border-amber-400 bg-amber-500 text-black"
                    : "border-zinc-700 bg-zinc-900 text-zinc-100"
                }`}
              >
                <span>{isActiveMovieLiked ? "♥" : "♡"}</span>
                <span>Like</span>
                <span>{formatShortCount(activeMovieLikes)}</span>
              </button>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-300">
                <span>👁</span>
                <span>{formatShortCount(activeMovieViews)}</span>
                <span>{isEn ? "Views" : "Watazamaji"}</span>
              </div>
            </div>
          </section>
        )}

        {/* GRID */}
        {!(category === "Wakubwa 18+" && !adultUnlocked) && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-black">
                  {isEn ? "Available Titles" : "Maudhui Yanayopatikana"} ({filteredMovies.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setPaidVaultOpen((p) => !p)}
                  className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-extrabold text-amber-300 cursor-pointer"
                >
                  ★ Video zangu ({regularPaidMovies.length})
                </button>
              </div>
            </div>

            {paidVaultOpen && (
              <div className="rounded-xl border border-amber-500/35 bg-zinc-900/80 p-2.5 flex gap-2">
                <select
                  value={selectedPaidId}
                  onChange={(e) => {
                    const chosen = e.target.value;
                    setSelectedPaidId(chosen);
                    if (chosen) addPaidVideoAuto(chosen);
                  }}
                  className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white"
                >
                  <option value="">Chagua video...</option>
                  {selectablePaidOptions.map((item) => (
                    <option key={String(item.id)} value={String(item.id)}>
                      {item.title}
                    </option>
                  ))}
                </select>
                {selectedPaidId && paidVideoIds.includes(selectedPaidId) && (
                  <button
                    type="button"
                    onClick={() => removePaidVideo(selectedPaidId)}
                    className="rounded-lg border border-rose-500/50 bg-rose-950/60 px-2.5 py-1.5 text-xs font-bold text-rose-200 cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {filteredMovies.map((movie) => {
                const isPaid = isPaidAccess(movie.access);
                const priceTzs = parseExactPrice(movie.price);
                const viewsCount = viewsMap[String(movie.id)] ?? 0;
                const cardPosterSrc = resolveImageUrl(movie.poster);

                return (
                  <article
                    key={String(movie.id)}
                    onClick={() => handleSelectMovie(movie)}
                    className="group cursor-pointer overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/70 hover:border-amber-500/60 transition"
                  >
                    <div className="relative aspect-[9/16] w-full overflow-hidden bg-zinc-800">
                      {cardPosterSrc ? (
                        <img
                          src={cardPosterSrc}
                          alt={movie.title}
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                          className="h-full w-full object-cover object-top transition duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center p-1.5 text-center text-[11px] text-zinc-400">
                          {movie.title}
                        </div>
                      )}
                      <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                        <span className="rounded bg-sky-500 px-1.5 py-0.5 text-[9px] font-black text-black">
                          4K
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                            isPaid ? "bg-amber-500 text-black" : "bg-emerald-500 text-black"
                          }`}
                        >
                          {isPaid ? (priceTzs > 0 ? `VIP · ${priceTzs}` : "VIP") : "Free"}
                        </span>
                      </div>
                    </div>
                    <div className="p-2 space-y-0.5">
                      <h3 className="text-[11px] font-bold line-clamp-1">{movie.title}</h3>
                      <div className="flex items-center justify-between gap-1 text-[10px] text-zinc-400">
                        <span className="truncate">
                          {formatCategoryLabel(movie.category, isEn)}
                        </span>
                        <span className="shrink-0">{formatShortCount(viewsCount)} VIEWS</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {footerAds.length > 0 && (
          <section className="space-y-2">{footerAds.map(renderAdCard)}</section>
        )}
      </main>

      {contactModalOpen && hasSupportEmail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setContactModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-amber-400">{cleanSupportEmail}</h3>
              <button
                type="button"
                onClick={() => setContactModalOpen(false)}
                className="rounded border border-zinc-700 px-2 py-1 text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSendMessageForm} className="space-y-2">
              <input
                type="email"
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white"
              />
              <textarea
                rows={4}
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                placeholder="Andika ujumbe..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white"
              />
              <div className="flex items-center justify-between">
                <div className="flex gap-2">
                  <a
                    href={buildGmailComposeHref(
                      cleanSupportEmail,
                      messageSubject || `${siteTitle} Support`,
                      formattedMessageBody()
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded border border-amber-500/40 px-2.5 py-1 text-xs text-amber-300"
                  >
                    Gmail ↗
                  </a>
                  <a
                    href={buildMailtoHref(
                      cleanSupportEmail,
                      messageSubject || `${siteTitle} Support`,
                      formattedMessageBody()
                    )}
                    className="rounded border border-zinc-700 px-2.5 py-1 text-xs"
                  >
                    Mail
                  </a>
                </div>
                <button
                  type="submit"
                  className="rounded bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-black cursor-pointer"
                >
                  Tuma
                </button>
              </div>
              {contactFeedback && (
                <p className="text-xs text-emerald-400">{contactFeedback}</p>
              )}
            </form>
          </div>
        </div>
      )}

      {activeLegalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setActiveLegalModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-amber-400">{activeLegalModal}</h3>
              <button
                type="button"
                onClick={() => setActiveLegalModal(null)}
                className="rounded border border-zinc-700 px-2 py-1 text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-zinc-300">{siteTitle} — Burudani Bila Kikomo.</p>
          </div>
        </div>
      )}

      <footer className="mt-10 border-t border-zinc-800/80 bg-zinc-950 px-3 py-6 text-xs text-zinc-400">
        <div className="mx-auto max-w-6xl flex flex-wrap items-center justify-between gap-4">
          <div className="flex gap-3 text-[11px]">
            <button type="button" onClick={() => setActiveLegalModal("PRIVACY")} className="cursor-pointer">
              Privacy
            </button>
            <button type="button" onClick={() => setActiveLegalModal("TERMS")} className="cursor-pointer">
              Terms
            </button>
            <button type="button" onClick={() => setActiveLegalModal("HELP")} className="cursor-pointer">
              Help
            </button>
          </div>
          {hasSupportEmail && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={openContactBox}
                className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-extrabold text-black cursor-pointer"
              >
                ✉ {cleanSupportEmail}
              </button>
              <button
                type="button"
                onClick={handleEmailClick}
                className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-[11px] cursor-pointer"
              >
                {emailCopied ? "✓" : "Copy"}
              </button>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
