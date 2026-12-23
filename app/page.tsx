"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

type EpisodeItem = {
  id: string;
  title: string;
  url: string;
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

type EngagementAction =
  | "real_view"
  | "real_like"
  | "real_unlike"
  | "auto_view"
  | "auto_like";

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

const AUTO_VIEW_INTERVAL_MS = 12_000;
const AUTO_LIKE_INTERVAL_MS = 28_000;
const PAYMENT_POLL_INTERVAL_MS = 4_000;
const PAYMENT_POLL_MAX_MS = 60_000;

const DEFAULT_LOGO_PATH = "/logo.png";
const SUPPORT_EMAIL = "info@moviekitonga.com";
const R2_PUBLIC_BASE =
  "https://pub-3d52ab6bb2054a93938d8590a1bcf64b.r2.dev";

const FALLBACK_QUALITY_BUTTONS: QualityOption[] = [
  { level: -2160, label: "4K", height: 2160 },
  { level: -1080, label: "1080p", height: 1080 },
  { level: -720, label: "720p", height: 720 },
  { level: -480, label: "480p", height: 480 },
  { level: -360, label: "360p", height: 360 },
  { level: -1, label: "Auto" },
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
  language: "en",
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
} {
  if (!remote) return { views: 0, likes: 0 };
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
  return { views, likes };
}

function formatShortCount(num: number): string {
  const n = Math.max(0, Math.floor(num));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

function getBaseMovieViews(): number {
  return 1;
}

function getBaseMovieLikes(): number {
  return 0;
}

function readEngagementStorage(movie: MovieItem): EngagementRecord {
  const idStr = String(movie.id);
  const baseViews = getBaseMovieViews();
  const baseLikes = getBaseMovieLikes();

  if (typeof window === "undefined") {
    return { views: baseViews, likes: baseLikes, liked: false };
  }

  try {
    const raw = localStorage.getItem(`movie_kitonga_engagement_${idStr}`);
    if (!raw) return { views: baseViews, likes: baseLikes, liked: false };
    const parsed = JSON.parse(raw);
    const extraViews =
      typeof parsed?.views === "number" && Number.isFinite(parsed.views)
        ? Math.max(0, Math.floor(parsed.views))
        : 0;
    const extraLikes =
      typeof parsed?.likes === "number" && Number.isFinite(parsed.likes)
        ? Math.max(0, Math.floor(parsed.likes))
        : 0;

    return {
      views: Math.max(baseViews, extraViews),
      likes: Math.max(baseLikes, extraLikes),
      liked: Boolean(parsed?.liked),
    };
  } catch {
    return { views: baseViews, likes: baseLikes, liked: false };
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
        views: Math.max(1, Math.floor(views)),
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
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return 0;
  }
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

function getSyncedMovieViews(movie: MovieItem): number {
  return Math.max(1, readEngagementStorage(movie).views);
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
      return {
        id: String(obj.id || `ep_${idx + 1}`),
        title: String(obj.title || obj.name || `Episode ${idx + 1}`),
        url,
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
    const parsed = JSON.parse(raw);
    const savedLogo = String(parsed.siteLogo || "").trim();
    const safeLogo =
      savedLogo && !savedLogo.startsWith("data:") ? savedLogo : DEFAULT_LOGO_PATH;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      siteLogo: safeLogo,
      language: parsed.language === "sw" ? "sw" : "en",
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
  if (typeof window === "undefined") return "4K";
  try {
    return localStorage.getItem(PREFERRED_QUALITY_KEY) || "4K";
  } catch {
    return "4K";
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
    return parsed && typeof parsed === "object" ? parsed : {};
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
    const parsed = JSON.parse(raw);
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
    return parsed && typeof parsed === "object" ? parsed : {};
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
    candidate.startsWith("data:") ||
    candidate.startsWith("blob:") ||
    candidate.startsWith("/") ||
    candidate.startsWith("http://") ||
    candidate.startsWith("https://")
  ) {
    return candidate;
  }
  const cleanKey = candidate.replace(/^\/+/, "");
  return `${R2_PUBLIC_BASE}/${safeEncodeUrl(cleanKey)}`;
}

function buildMp4FileName(title?: string): string {
  const cleaned = (title || "video")
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const base = cleaned || "video";
  return base.toLowerCase().endsWith(".mp4") ? base : `${base}.mp4`;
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
    } catch {
      // Jaribu endpoint inayofuata
    }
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
  const [activeEpisodeUrl, setActiveEpisodeUrl] = useState("");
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
  const [paymentOrders, setPaymentOrders] = useState<
    Record<string, PendingPaymentOrder>
  >({});
  const [autoUnlockedUrls, setAutoUnlockedUrls] = useState<
    Record<string, string>
  >({});
  const [selectedPaidId, setSelectedPaidId] = useState("");
  const [paidVaultOpen, setPaidVaultOpen] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState("");
  const [verifyingMovieId, setVerifyingMovieId] = useState<string>("");
  const [activeLegalModal, setActiveLegalModal] = useState<LegalModalType>(null);

  // Hali ya upakuaji wa ndani ya web (in-app download)
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState("");

  const engagementSectionRef = useRef<HTMLDivElement | null>(null);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const hlsInstanceRef = useRef<HlsInstance | null>(null);
  const loadedSourceRef = useRef<string>("");
  const isFetchingMoviesRef = useRef<boolean>(false);
  const countedViewIdsRef = useRef<Set<string>>(new Set());
  const likedIdsRef = useRef<string[]>([]);
  const verifyPollRef = useRef<number | null>(null);
  const verifyTimeoutRef = useRef<number | null>(null);
  const downloadAbortRef = useRef<AbortController | null>(null);

  const [qualityOptions, setQualityOptions] = useState<QualityOption[]>(
    FALLBACK_QUALITY_BUTTONS
  );
  const [selectedQualityLevel, setSelectedQualityLevel] =
    useState<number>(-2160);
  const [selectedQualityLabel, setSelectedQualityLabel] =
    useState<string>("4K");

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
    likedIdsRef.current = likedIds;
  }, [likedIds]);

  useEffect(() => {
    return () => {
      stopPaymentVerification();
      downloadAbortRef.current?.abort();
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
      if (savedQuality === "4K" || savedQuality === "2160p")
        setSelectedQualityLevel(-2160);
      else if (savedQuality === "1080p") setSelectedQualityLevel(-1080);
      else if (savedQuality === "720p") setSelectedQualityLevel(-720);
      else if (savedQuality === "480p") setSelectedQualityLevel(-480);
      else if (savedQuality === "360p") setSelectedQualityLevel(-360);
      else setSelectedQualityLevel(-1);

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
          return {
            ...matched,
            price: matched.price || prev.price,
            videoUrl: matched.videoUrl || prev.videoUrl,
            teaserUrl: matched.teaserUrl || prev.teaserUrl,
            embedUrl: matched.embedUrl || prev.embedUrl,
            downloadUrl: matched.downloadUrl || prev.downloadUrl,
            fileName: matched.fileName || prev.fileName,
            poster: matched.poster || prev.poster,
            episodes:
              matched.episodes && matched.episodes.length > 0
                ? matched.episodes
                : prev.episodes,
          };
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

          nextViews[key] = Math.max(1, rec.views, remoteCounts.views);
          nextLikes[key] = Math.max(0, rec.likes, remoteCounts.likes);
          if (rec.liked) nextLiked.push(key);
        }

        setViewsMap((prev) => {
          const merged = { ...prev };
          for (const [k, v] of Object.entries(nextViews)) {
            merged[k] = Math.max(merged[k] ?? 0, v);
          }
          return merged;
        });
        setLikesMap((prev) => {
          const merged = { ...prev };
          for (const [k, v] of Object.entries(nextLikes)) {
            merged[k] = Math.max(merged[k] ?? 0, v);
          }
          return merged;
        });
        setLikedIds(nextLiked);
      }
    } finally {
      isFetchingMoviesRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    syncFromPermanentHost();
    refreshQuestions(1);

    const updateSmoke = () => {
      setMajiraSmoke(getMajiraSmoke(new Date().getHours(), darkMode));
    };
    updateSmoke();

    const smokeTimer = window.setInterval(updateSmoke, 60000);
    const syncTimer = window.setInterval(syncFromPermanentHost, 20000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncFromPermanentHost();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(smokeTimer);
      window.clearInterval(syncTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [darkMode, refreshQuestions, syncFromPermanentHost]);

  const activeMovie = selectedMovie;
  const activeRawDescription = activeMovie?.description || "";

  const applyServerOrIncrementStats = useCallback(
    (
      movieId: string | number,
      serverData: RemoteStatEntry | null,
      incViews: number,
      incLikes: number
    ) => {
      const idStr = String(movieId);
      const baseViews = getBaseMovieViews();
      const baseLikes = getBaseMovieLikes();
      const isLiked = likedIdsRef.current.includes(idStr);

      setViewsMap((prevViews) => {
        const currentViews = prevViews[idStr] ?? baseViews;
        const serverCounts = extractRemoteCounts(serverData ?? undefined);
        const nextViews = Math.max(
          baseViews,
          currentViews + incViews,
          serverCounts.views
        );

        setLikesMap((prevLikes) => {
          const currentLikes = prevLikes[idStr] ?? baseLikes;
          const nextLikes = Math.max(
            baseLikes,
            currentLikes + incLikes,
            serverCounts.likes
          );
          writeEngagementStorage(idStr, nextViews, nextLikes, isLiked);
          return { ...prevLikes, [idStr]: nextLikes };
        });

        return { ...prevViews, [idStr]: nextViews };
      });
    },
    []
  );

  useEffect(() => {
    if (!activeMovie || typeof window === "undefined") return;
    if (isAdultCategory(activeMovie.category) && !adultUnlocked) return;

    const movieId = activeMovie.id;
    let cancelled = false;

    const runAutoPulse = async (action: "auto_view" | "auto_like") => {
      if (cancelled || document.visibilityState === "hidden") return;
      const serverData = await postEngagementToApi(
        movieId,
        action,
        getVisitorKey(),
        1
      );
      if (cancelled) return;
      applyServerOrIncrementStats(
        movieId,
        serverData,
        action === "auto_view" ? 1 : 0,
        action === "auto_like" ? 1 : 0
      );
    };

    const viewTimer = window.setInterval(
      () => void runAutoPulse("auto_view"),
      AUTO_VIEW_INTERVAL_MS
    );
    const likeTimer = window.setInterval(
      () => void runAutoPulse("auto_like"),
      AUTO_LIKE_INTERVAL_MS
    );

    return () => {
      cancelled = true;
      window.clearInterval(viewTimer);
      window.clearInterval(likeTimer);
    };
  }, [activeMovie, adultUnlocked, applyServerOrIncrementStats]);

  const handleToggleLike = useCallback(
    (movie: MovieItem) => {
      const idStr = String(movie.id);
      const baseViews = getBaseMovieViews();
      const baseLikes = getBaseMovieLikes();
      const currentlyLiked = likedIds.includes(idStr);
      const nextLikedState = !currentlyLiked;

      setLikedIds((prevLiked) =>
        currentlyLiked
          ? prevLiked.filter((x) => x !== idStr)
          : [...prevLiked, idStr]
      );

      setLikesMap((prevLikes) => {
        const currentTotal = prevLikes[idStr] ?? baseLikes;
        const nextTotal = currentlyLiked
          ? Math.max(baseLikes, currentTotal - 1)
          : currentTotal + 1;

        setViewsMap((prevViews) => {
          const currentViews = prevViews[idStr] ?? baseViews;
          writeEngagementStorage(idStr, currentViews, nextTotal, nextLikedState);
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
        if (serverCounts.likes > 0 || currentlyLiked) {
          setLikesMap((prevLikes) => {
            const currentTotal = prevLikes[idStr] ?? baseLikes;
            const synced = currentlyLiked
              ? serverCounts.likes
              : Math.max(currentTotal, serverCounts.likes);
            setViewsMap((prevViews) => {
              const currentViews = prevViews[idStr] ?? baseViews;
              writeEngagementStorage(idStr, currentViews, synced, nextLikedState);
              return prevViews;
            });
            return { ...prevLikes, [idStr]: synced };
          });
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

      const baseViews = getBaseMovieViews();
      const baseLikes = getBaseMovieLikes();
      const isLiked = likedIds.includes(idStr);

      setViewsMap((prevViews) => {
        const currentViews = prevViews[idStr] ?? baseViews;
        const nextViews = currentViews + 1;

        setLikesMap((prevLikes) => {
          const currentLikes = prevLikes[idStr] ?? baseLikes;
          writeEngagementStorage(idStr, nextViews, currentLikes, isLiked);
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
        applyServerOrIncrementStats(movie.id, serverData, 0, 0);
      })();
    },
    [applyServerOrIncrementStats, likedIds, playTick]
  );

  const isEn = settings.language === "en";
  const siteTitle = settings.siteName || "MOVIE KITONGA";
  const cleanSupportEmail = SUPPORT_EMAIL.trim();
  const hasSupportEmail = Boolean(cleanSupportEmail);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = settings.language;
    document.title = `${siteTitle} — Single Movie, Season, Simulizi & Cartoon`;
  }, [settings.language, siteTitle]);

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
    (movieId: string | number) => {
      const idStr = String(movieId);
      if (!idStr) return;
      const currentMember = memberAccount ?? loadMemberAccount();
      setPaidVideoIds((prev) => {
        if (prev.includes(idStr)) {
          persistPaidIdsForMember(prev, currentMember);
          return prev;
        }
        const next = [...prev, idStr];
        persistPaidIdsForMember(next, currentMember);
        return next;
      });
    },
    [memberAccount, persistPaidIdsForMember]
  );

  const removePaidVideo = useCallback(
    (movieId: string | number) => {
      const idStr = String(movieId);
      const currentMember = memberAccount ?? loadMemberAccount();
      setPaidVideoIds((prev) => {
        const next = prev.filter((item) => item !== idStr);
        persistPaidIdsForMember(next, currentMember);
        return next;
      });
    },
    [memberAccount, persistPaidIdsForMember]
  );

  const unlockAndReturnToMovie = useCallback(
    (movie: MovieItem, unlockedUrl?: string) => {
      const idStr = String(movie.id);
      addPaidVideoAuto(idStr);

      const resolvedMain =
        (unlockedUrl && unlockedUrl.trim()) ||
        movie.videoUrl ||
        movie.embedUrl ||
        movie.downloadUrl ||
        movie.fileName ||
        movie.episodes?.[0]?.url ||
        "";

      if (resolvedMain) {
        setAutoUnlockedUrls((prev) => ({ ...prev, [idStr]: resolvedMain }));
      }

      setPaymentOrders((prev) => {
        if (!prev[idStr]) return prev;
        const next = { ...prev };
        delete next[idStr];
        savePaymentOrders(next);
        return next;
      });

      if (isAdultCategory(movie.category)) {
        setAdultUnlocked(true);
        setPendingAdultMovie(null);
      }

      loadedSourceRef.current = "";
      setSelectedMovie((prev) => {
        const base =
          prev && String(prev.id) === idStr ? { ...prev, ...movie } : movie;
        return {
          ...base,
          videoUrl: (unlockedUrl && unlockedUrl.trim()) || base.videoUrl,
        };
      });
      setActiveEpisodeUrl("");
      setPlayerMode("MAIN");
      setAutoPlayRequested(true);
      setPlayTick((prev) => prev + 1);
      setPaymentNotice(
        isEn
          ? `Payment confirmed! Playing ${movie.title}...`
          : `Malipo yamethibitishwa! Tunafungua ${movie.title}...`
      );

      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [addPaidVideoAuto, isEn]
  );

  const verifyOrderOnce = useCallback(
    async (movie: MovieItem, order: PendingPaymentOrder): Promise<boolean> => {
      const res = await postJsonWithFallback(
        ["/api/payments/verify", "/api/verify-payment"],
        {
          orderId: order.orderId,
          customerRef: order.customerRef,
          phone: memberAccount?.identifier || "",
          movieId: String(movie.id),
        }
      );

      if (!res || !res.ok) return false;

      const data = (await res.json().catch(() => ({}))) as {
        paid?: boolean;
        unlocked?: boolean;
        videoUrl?: string;
        streamUrl?: string;
        url?: string;
      };

      if (data?.paid === true || data?.unlocked === true) {
        stopPaymentVerification();
        const streamUrl =
          data.videoUrl || data.streamUrl || data.url || undefined;
        unlockAndReturnToMovie(movie, streamUrl);
        return true;
      }
      return false;
    },
    [memberAccount?.identifier, stopPaymentVerification, unlockAndReturnToMovie]
  );

  const startAutoVerifyForMovie = useCallback(
    (movie: MovieItem, order: PendingPaymentOrder) => {
      if (typeof window === "undefined") return;
      stopPaymentVerification();

      const idStr = String(movie.id);
      setVerifyingMovieId(idStr);

      void verifyOrderOnce(movie, order);

      verifyPollRef.current = window.setInterval(() => {
        void verifyOrderOnce(movie, order);
      }, PAYMENT_POLL_INTERVAL_MS);

      verifyTimeoutRef.current = window.setTimeout(() => {
        stopPaymentVerification();
        setPaymentNotice(
          isEn
            ? "No confirmation yet. Click Check Now after paying, or verify InfinityPay webhook."
            : "Bado hakuna uthibitisho. Bofya Kagua Sasa baada ya kulipa, au hakiki webhook ya InfinityPay."
        );
      }, PAYMENT_POLL_MAX_MS);
    },
    [isEn, stopPaymentVerification, verifyOrderOnce]
  );

  const handleOptionalMemberSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = memberInput.trim();
    const key = buildMemberKey(cleanId);
    if (!key) {
      setMemberStatusMsg(
        isEn
          ? "Optional: enter your phone or email to save paid videos long-term."
          : "Ni ya hiari: weka namba ya simu au email ili kuhifadhi video zako ulizolipia kwa muda mrefu."
      );
      return;
    }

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
      isEn
        ? `Signed in (${cleanId}). Your paid videos are saved on this device.`
        : `Umejisajili/kuingia (${cleanId}). Video zako ulizolipia zimehifadhiwa kwenye kifaa hiki.`
    );
  };

  const handleOptionalMemberSignOut = () => {
    setMemberAccount(null);
    saveMemberAccount(null);
    setMemberStatusMsg(
      isEn
        ? "Signed out of optional account. Free browsing remains open."
        : "Umetoka kwenye akaunti ya hiari. Utazamaji wa kawaida unaendelea kama kawaida."
    );
  };

  const ensureOrderForMovie = useCallback(
    (movie: MovieItem): PendingPaymentOrder => {
      const idStr = String(movie.id);
      const exactPrice = parseExactPrice(movie.price);
      const existing = paymentOrders[idStr];
      if (existing && existing.amount === exactPrice) return existing;

      const created: PendingPaymentOrder = {
        orderId: `MK_${idStr}_${Date.now()}`,
        customerRef: memberAccount?.memberKey
          ? `${memberAccount.memberKey}_${idStr}`
          : `CUST_${idStr}`,
        amount: exactPrice,
        updatedAt: Date.now(),
      };

      setPaymentOrders((prev) => {
        const next = { ...prev, [idStr]: created };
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
    setDownloadError("");
    setDownloadProgress(null);
    const movieIdStr = String(movie.id);
    const isPaid = isPaidAccess(movie.access);
    const alreadyUnlocked =
      !isPaid ||
      Boolean(autoUnlockedUrls[movieIdStr]) ||
      paidVideoIds.includes(movieIdStr);

    if (isPaid && !alreadyUnlocked) {
      ensureOrderForMovie(movie);
    }

    loadedSourceRef.current = "";
    setSelectedMovie(movie);
    setActiveEpisodeUrl("");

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

  const handlePayVipClick = async (movie: MovieItem, amountTzs: number) => {
    const exactPrice = parseExactPrice(movie.price) || amountTzs;
    if (exactPrice <= 0) {
      setPaymentNotice(
        isEn
          ? "Set a valid VIP price in Admin first."
          : "Weka bei halali ya VIP kwenye Admin kwanza."
      );
      return;
    }

    const idStr = String(movie.id);
    const customerRef = memberAccount?.memberKey
      ? `${memberAccount.memberKey}_${idStr}`
      : `CUST_${idStr}`;
    const generatedOrderId = `MK_${idStr}_${Date.now()}`;
    const fallbackPaymentLink = (movie.paymentLink || "").trim();

    let orderId = generatedOrderId;
    let checkoutUrl = fallbackPaymentLink;

    const res = await postJsonWithFallback(
      ["/api/payments/create-link", "/api/create-order"],
      {
        orderId: generatedOrderId,
        movieId: idStr,
        postId: idStr,
        title: movie.title,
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
      const next = { ...prev, [idStr]: order };
      savePaymentOrders(next);
      return next;
    });

    if (
      checkoutUrl &&
      (checkoutUrl.startsWith("http://") ||
        checkoutUrl.startsWith("https://"))
    ) {
      window.open(checkoutUrl, "_blank", "noopener,noreferrer");
      setPaymentNotice(
        isEn
          ? `Checkout opened (${order.orderId}). Waiting up to 60s for confirmation...`
          : `Ukurasa wa malipo umefunguliwa (${order.orderId}). Tunasubiri uthibitisho hadi sekunde 60...`
      );
      startAutoVerifyForMovie(movie, order);
      return;
    }

    setPaymentNotice(
      isEn
        ? `No payment link set for ${movie.title}. Contact ${cleanSupportEmail}.`
        : `Hakuna link ya malipo kwa ${movie.title}. Wasiliana na ${cleanSupportEmail}.`
    );
  };

  const handleSelectCategory = (nextCat: string) => {
    setCategory(nextCat);
    if (
      nextCat !== "Wakubwa 18+" &&
      selectedMovie &&
      isAdultCategory(selectedMovie.category)
    ) {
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
    const cleanedAge = ageInput.trim();
    const parsedAge = Number(cleanedAge);

    if (!cleanedAge || Number.isNaN(parsedAge) || !Number.isFinite(parsedAge)) {
      setAdultGuardError(
        isEn
          ? "Please enter your real age in numbers (example: 18 or above)."
          : "Tafadhali weka umri wako halisi kwa namba (mfano 18 au zaidi)."
      );
      return;
    }

    if (parsedAge < 18) {
      setIsUnderAgeBlocked(true);
      setAdultUnlocked(false);
      setAdultGuardError(
        isEn
          ? "Access locked: you are under 18. Adult videos are strictly not allowed for minors."
          : "Ufikiaji umefungwa kabisa: hujafikisha miaka 18. Video hizi za wakubwa haziruhusiwi kwa walio chini ya miaka 18."
      );
      return;
    }

    setIsUnderAgeBlocked(false);
    const parsedMath = Number(mathInput.trim());

    if (
      mathInput.trim() === "" ||
      Number.isNaN(parsedMath) ||
      parsedMath !== mathQuestion.answer
    ) {
      setAdultGuardError(
        isEn
          ? "Incorrect math answer. Please try again to confirm focus and clear judgment."
          : "Jibu la swali la hesabu si sahihi. Jaribu tena ili kuthibitisha umakini na akili timamu."
      );
      setMathInput("");
      return;
    }

    if (communityAnswer !== "RIGHT") {
      setAdultGuardError(
        isEn
          ? "Please answer the third question by choosing the answer that protects children and community values."
          : "Tafadhali jibu swali la tatu kwa kuchagua jibu linalolinda watoto na maadili ya jamii."
      );
      return;
    }

    setAdultUnlocked(true);
    setAdultGuardError("");
    const targetMovie = pendingAdultMovie;
    setPendingAdultMovie(null);
    setAgeInput("");
    setMathInput("");
    setCommunityAnswer("");
    if (targetMovie) openMovieDirectly(targetMovie);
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
      setMessageSubject(
        isEn ? `${siteTitle} Support Inquiry` : `Ujumbe kwa ${siteTitle}`
      );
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
    if (!hasSupportEmail) return;

    const cleanBody = messageBody.trim();
    if (!cleanBody) {
      setContactFeedback(
        isEn
          ? "Please type your message before sending."
          : "Tafadhali andika ujumbe wako kabla ya kutuma."
      );
      return;
    }

    const subj =
      messageSubject.trim() ||
      (isEn ? `${siteTitle} Support` : `Msaada ${siteTitle}`);
    const fullBody = formattedMessageBody();
    const mailtoUrl = buildMailtoHref(cleanSupportEmail, subj, fullBody);

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard
        .writeText(`To: ${cleanSupportEmail}\nSubject: ${subj}\n\n${fullBody}`)
        .catch(() => {});
    }

    setContactFeedback(
      isEn
        ? `Opening mail app or use Gmail Compose below. Your message is also copied to clipboard for ${cleanSupportEmail}.`
        : `Inafungua app ya email au tumia Gmail hapa chini. Ujumbe wako umenakiliwa pia kwa ajili ya ${cleanSupportEmail}.`
    );

    if (typeof window !== "undefined" && mailtoUrl) {
      window.location.href = mailtoUrl;
    }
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

  const activeMovieIdStr = activeMovie ? String(activeMovie.id) : "";
  const activeUnlockedUrl = activeMovie
    ? autoUnlockedUrls[activeMovieIdStr]
    : undefined;

  const isCurrentMoviePaid = activeMovie
    ? isPaidAccess(activeMovie.access)
    : false;
  const isCurrentMovieUnlocked = activeMovie
    ? !isCurrentMoviePaid ||
      Boolean(activeUnlockedUrl) ||
      paidVideoIds.includes(activeMovieIdStr)
    : false;
  const currentMoviePriceTzs = activeMovie
    ? parseExactPrice(activeMovie.price)
    : 0;
  const pendingOrder = activeMovie ? paymentOrders[activeMovieIdStr] : undefined;

  const heroMovie =
    activeMovie ||
    bannerCandidates[bannerIndex % Math.max(1, bannerCandidates.length)] ||
    null;

  const heroPosterSrc = resolveImageUrl(heroMovie?.poster);
  const heroHeadingText = heroMovie ? heroMovie.title : siteTitle;
  const isLongHeroTitle = heroHeadingText.length > 18;

  const isHeroPaid = heroMovie ? isPaidAccess(heroMovie.access) : false;
  const heroPriceTzs = heroMovie ? parseExactPrice(heroMovie.price) : 0;
  const heroAccessBadgeText = isHeroPaid
    ? heroPriceTzs > 0
      ? `VIP · ${heroPriceTzs.toLocaleString()} TZS`
      : "VIP"
    : isEn
    ? "Free"
    : "Bure";
  const heroCategoryBadgeText = formatCategoryLabel(heroMovie?.category, isEn);

  const rawVideoSource = activeMovie
    ? isCurrentMovieUnlocked
      ? playerMode === "TEASER" && activeMovie.teaserUrl
        ? activeMovie.teaserUrl
        : playerMode === "EPISODE" && activeEpisodeUrl
        ? activeEpisodeUrl
        : activeUnlockedUrl ||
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
    isCurrentMovieUnlocked ? activeMovie?.fileName : undefined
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
    const shouldAutoPlay = autoPlayRequested || Boolean(activeUnlockedUrl);

    const matchPresetLevel = (
      levels: HlsLevel[],
      targetLabel: string
    ): number => {
      if (targetLabel === "Auto") return -1;
      const numericHeight =
        targetLabel === "4K"
          ? 2160
          : Number(targetLabel.replace(/[^0-9]/g, ""));
      if (!numericHeight || !levels.length) return -1;

      let bestIdx = -1;
      let bestDiff = Infinity;
      levels.forEach((lvl, idx) => {
        if (typeof lvl.height === "number" && lvl.height > 0) {
          const diff = Math.abs(lvl.height - numericHeight);
          if (diff < bestDiff) {
            bestDiff = diff;
            bestIdx = idx;
          }
        }
      });
      return bestIdx;
    };

    const setupHlsPlayer = (HlsLib: HlsConstructor) => {
      if (cancelled || !videoEl) return;
      const hls = new HlsLib({
        autoStartLoad: true,
        capLevelToPlayerSize: false,
        maxBufferLength: 20,
        maxMaxBufferLength: 40,
      });
      hlsInstanceRef.current = hls;
      hls.loadSource(activeVideoSrc);
      hls.attachMedia(videoEl);

      hls.on(HlsLib.Events.MANIFEST_PARSED, (_, data) => {
        if (cancelled) return;
        const levels = data?.levels || [];
        const opts: QualityOption[] = levels.map((lvl, idx) => ({
          level: idx,
          label:
            lvl.height && lvl.height >= 2160
              ? "4K"
              : lvl.height
              ? `${lvl.height}p`
              : `${Math.max(100, Math.round((lvl.bitrate || 0) / 1000))}kbps`,
          height: lvl.height,
        }));
        opts.push({ level: -1, label: "Auto" });
        setQualityOptions(opts.length > 1 ? opts : FALLBACK_QUALITY_BUTTONS);

        const matchedIdx = matchPresetLevel(levels, preferredLabel);
        if (matchedIdx >= 0) {
          hls.currentLevel = matchedIdx;
          hls.loadLevel = matchedIdx;
          setSelectedQualityLevel(matchedIdx);
        } else {
          hls.currentLevel = -1;
          setSelectedQualityLevel(-1);
        }

        if (shouldAutoPlay) {
          videoEl.play().catch(() => {});
          setAutoPlayRequested(false);
        }
      });
    };

    if (isHlsStream) {
      setQualityOptions(FALLBACK_QUALITY_BUTTONS);
      if (window.Hls && window.Hls.isSupported()) {
        setupHlsPlayer(window.Hls);
      } else if (videoEl.canPlayType("application/vnd.apple.mpegurl")) {
        videoEl.src = activeVideoSrc;
        videoEl.preload = "metadata";
        videoEl.load();
        if (shouldAutoPlay) {
          videoEl.play().catch(() => {});
          setAutoPlayRequested(false);
        }
      } else {
        const existingScript = document.querySelector(
          'script[data-mk-hls-cdn="true"]'
        ) as HTMLScriptElement | null;

        const onScriptReady = () => {
          if (window.Hls && window.Hls.isSupported()) {
            setupHlsPlayer(window.Hls);
          } else {
            videoEl.src = activeVideoSrc;
            videoEl.preload = "metadata";
            videoEl.load();
          }
        };

        if (existingScript) {
          existingScript.addEventListener("load", onScriptReady, { once: true });
        } else {
          const script = document.createElement("script");
          script.src =
            "https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js";
          script.async = true;
          script.dataset.mkHlsCdn = "true";
          script.onload = onScriptReady;
          script.onerror = () => {
            if (!cancelled && videoEl) {
              videoEl.src = activeVideoSrc;
              videoEl.preload = "metadata";
              videoEl.load();
            }
          };
          document.head.appendChild(script);
        }
      }
    } else {
      setQualityOptions(FALLBACK_QUALITY_BUTTONS);
      videoEl.src = activeVideoSrc;
      videoEl.preload = "metadata";
      videoEl.load();

      if (shouldAutoPlay) {
        videoEl.play().catch(() => {});
        setAutoPlayRequested(false);
      }
    }

    return () => {
      cancelled = true;
    };
  }, [activeVideoSrc, playTick, autoPlayRequested, activeUnlockedUrl]);

  const handleQualityButtonClick = (opt: QualityOption) => {
    setSelectedQualityLevel(opt.level);
    setSelectedQualityLabel(opt.label);
    savePreferredQuality(opt.label);

    if (hlsInstanceRef.current) {
      if (opt.level >= 0 || opt.level === -1) {
        hlsInstanceRef.current.currentLevel = opt.level;
        hlsInstanceRef.current.loadLevel = opt.level;
      }
    }

    if (videoElementRef.current && videoElementRef.current.paused) {
      videoElementRef.current.play().catch(() => {});
    }
  };

  // Sehemu ya Download: inaruhusu faili la moja kwa moja tu (si .m3u8)
  const downloadCandidate =
    activeMovie && isCurrentMovieUnlocked
      ? activeMovie.downloadUrl ||
        activeMovie.videoUrl ||
        activeMovie.fileName ||
        ""
      : "";

  const resolvedDownloadCandidate = resolveR2VideoUrl(
    downloadCandidate,
    isCurrentMovieUnlocked ? activeMovie?.fileName : undefined
  );

  const isDirectDownloadFile = /\.(mp4|mkv|webm|mov)(\?|$)/i.test(
    resolvedDownloadCandidate
  );

  const directDownloadUrl = isDirectDownloadFile ? resolvedDownloadCandidate : "";
  const downloadFileName = buildMp4FileName(activeMovie?.title);

  const proxyDownloadHref = directDownloadUrl
    ? `/api/download?url=${encodeURIComponent(
        directDownloadUrl
      )}&filename=${encodeURIComponent(downloadFileName)}`
    : "";

  // In-app download bila kufungua tabo mpya / kumtoa nje kwanza
  const handleInAppDownload = async () => {
    if (!proxyDownloadHref || downloading || typeof document === "undefined") {
      return;
    }

    setDownloading(true);
    setDownloadError("");
    setDownloadProgress(0);

    const controller = new AbortController();
    downloadAbortRef.current = controller;

    try {
      const separator = proxyDownloadHref.includes("?") ? "&" : "?";
      const res = await fetch(`${proxyDownloadHref}${separator}mode=proxy`, {
        cache: "no-store",
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (
        contentType.includes("text/html") ||
        contentType.includes("application/json")
      ) {
        throw new Error("Invalid media response");
      }

      const total = Number(res.headers.get("content-length") || 0);
      const reader = res.body?.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.length;
            if (total > 0) {
              setDownloadProgress(
                Math.min(99, Math.round((received / total) * 100))
              );
            }
          }
        }
      } else {
        const buf = await res.arrayBuffer();
        chunks.push(new Uint8Array(buf));
      }

      const blob = new Blob(chunks as BlobPart[], {
        type: contentType.startsWith("video/") ? contentType : "video/mp4",
      });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = downloadFileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 8_000);
      setDownloadProgress(100);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setDownloadError(
          isEn ? "Download cancelled." : "Upakuaji umesitishwa."
        );
      } else {
        // Fallback ya haraka kupitia /api/download bila kufungua tabo mpya
        try {
          const link = document.createElement("a");
          link.href = proxyDownloadHref;
          link.download = downloadFileName;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setDownloadError(
            isEn
              ? "In-app buffer failed; started standard browser download."
              : "Buffer ya ndani imeshindwa; imeanzisha upakuaji wa kawaida."
          );
        } catch {
          setDownloadError(
            isEn
              ? "Could not start download."
              : "Imeshindikana kuanzisha upakuaji."
          );
        }
      }
    } finally {
      downloadAbortRef.current = null;
      setDownloading(false);
    }
  };

  const activeCustomAds = settings.customAdsEnabled
    ? settings.customAds.filter((ad) => ad.active)
    : [];
  const belowPlayerAds = activeCustomAds.filter(
    (ad) => ad.placement === "BELOW_PLAYER"
  );
  const footerAds = activeCustomAds.filter((ad) => ad.placement === "FOOTER");

  const showAdultGate =
    (category === "Wakubwa 18+" && !adultUnlocked) || Boolean(pendingAdultMovie);

  const communityChoices = [
    {
      key: "RIGHT" as const,
      text: isEn ? communityQuestion.rightEn : communityQuestion.rightSw,
    },
    {
      key: "WRONG" as const,
      text: isEn ? communityQuestion.wrongEn : communityQuestion.wrongSw,
    },
  ];
  const orderedCommunityChoices = swapChoices
    ? [...communityChoices].reverse()
    : communityChoices;

  const renderAdCard = (ad: CustomAdItem) => {
    const adImgSrc = resolveImageUrl(ad.imageUrl);
    const content = (
      <div
        className={`flex items-center justify-between gap-3 rounded-xl border p-2.5 transition ${
          darkMode
            ? "border-amber-500/30 bg-zinc-900/90 hover:border-amber-400"
            : "border-[#d8d3c8] bg-[#f7f6f2] hover:border-amber-600/60"
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {adImgSrc && (
            <img
              src={adImgSrc}
              alt={ad.title}
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
              className="h-11 w-16 shrink-0 rounded-lg object-cover border border-zinc-700/40"
            />
          )}
          <div className="min-w-0">
            <span
              className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                darkMode
                  ? "bg-amber-500/20 text-amber-300"
                  : "bg-amber-200/70 text-amber-900"
              }`}
            >
              {isEn ? "Sponsored" : "Tangazo"}
            </span>
            <p
              className={`text-xs font-bold truncate mt-0.5 ${
                darkMode ? "text-white" : "text-zinc-900"
              }`}
            >
              {ad.title}
            </p>
          </div>
        </div>
        {ad.clickUrl && (
          <span className="shrink-0 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-extrabold text-black">
            {isEn ? "Open ↗" : "Fungua ↗"}
          </span>
        )}
      </div>
    );

    if (ad.clickUrl) {
      return (
        <a
          key={ad.id}
          href={ad.clickUrl}
          target="_blank"
          rel="noreferrer"
          className="block"
        >
          {content}
        </a>
      );
    }
    return <div key={ad.id}>{content}</div>;
  };

  const activeMovieViews = activeMovie
    ? viewsMap[activeMovieIdStr] ?? getSyncedMovieViews(activeMovie)
    : 0;
  const activeMovieLikes = activeMovie
    ? likesMap[activeMovieIdStr] ?? getBaseMovieLikes()
    : 0;
  const isActiveMovieLiked = activeMovie
    ? likedIds.includes(activeMovieIdStr)
    : false;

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
        className={`sticky top-0 z-30 border-b backdrop-blur px-3 py-3 transition-colors ${
          darkMode
            ? "border-zinc-800/80 bg-zinc-950/95 text-zinc-100"
            : "border-[#d8d3c8] bg-[#f4f2ec]/95 text-zinc-900"
        }`}
      >
        <div className="mx-auto max-w-6xl space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`relative h-10 w-10 shrink-0 overflow-hidden rounded-xl border shadow-xs flex items-center justify-center ${
                  darkMode
                    ? "bg-zinc-900 border-amber-500/50"
                    : "bg-[#f7f6f2] border-amber-600/50"
                }`}
              >
                <img
                  src={logoSrc}
                  alt={`${siteTitle} Logo`}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src.endsWith(DEFAULT_LOGO_PATH)) {
                      img.style.display = "none";
                      return;
                    }
                    img.src = DEFAULT_LOGO_PATH;
                  }}
                  className="h-full w-full object-contain"
                />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h1
                    className={`text-base sm:text-lg font-black tracking-wide truncate ${
                      darkMode ? "text-amber-400" : "text-amber-700"
                    }`}
                  >
                    {siteTitle}
                  </h1>
                  <span
                    title={isEn ? "Verified" : "Imethibitishwa"}
                    className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-sky-500/85 text-[10px] font-black text-white backdrop-blur-md"
                  >
                    ✓
                  </span>
                </div>
                <p
                  className={`text-[11px] truncate ${
                    darkMode ? "text-zinc-400" : "text-zinc-600"
                  }`}
                >
                  {settings.tagline ||
                    "Single Movie, Season, Simulizi & Cartoon — Burudani Bila Kikomo"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setMemberBoxOpen((prev) => !prev)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  memberAccount
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                    : darkMode
                    ? "border-zinc-700 bg-zinc-900 text-amber-300 hover:bg-zinc-800"
                    : "border-[#d4cfc4] bg-[#f7f6f2] text-amber-800 hover:bg-[#e5e1d7]"
                }`}
              >
                {memberAccount
                  ? `👤 ${memberAccount.identifier}`
                  : isEn
                  ? "👤 Optional Account"
                  : "👤 Akaunti (Hiari)"}
              </button>

              <button
                type="button"
                onClick={handleToggleLanguage}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  darkMode
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                    : "border-amber-600/40 bg-amber-100/70 text-amber-900 hover:bg-amber-200/70"
                }`}
              >
                🌐 {isEn ? "SW" : "EN"}
              </button>

              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  darkMode
                    ? "border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                    : "border-[#d4cfc4] bg-[#e6e2d8] text-zinc-800 hover:bg-[#ddd8cc]"
                }`}
              >
                {darkMode
                  ? isEn
                    ? "☀️ Light"
                    : "☀️ Mchana"
                  : isEn
                  ? "🌙 Dark"
                  : "🌙 Usiku"}
              </button>
            </div>
          </div>

          {memberBoxOpen && (
            <div
              className={`rounded-xl border p-3 space-y-2 ${
                darkMode
                  ? "border-amber-500/35 bg-zinc-900/90"
                  : "border-[#d8d3c8] bg-[#f7f6f2]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold">
                  {isEn
                    ? "Optional Sign-In: keep your paid videos accessible on this device."
                    : "Kujisajili ni kwa hiari: hifadhi video zako ulizolipia kwenye kifaa hiki."}
                </p>
                {memberAccount && (
                  <button
                    type="button"
                    onClick={handleOptionalMemberSignOut}
                    className="rounded border border-zinc-700 px-2 py-0.5 text-[10px] font-semibold hover:bg-zinc-800 cursor-pointer shrink-0"
                  >
                    {isEn ? "Sign Out" : "Toka"}
                  </button>
                )}
              </div>

              <form
                onSubmit={handleOptionalMemberSignIn}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={memberInput}
                  onChange={(e) => setMemberInput(e.target.value)}
                  placeholder={
                    isEn
                      ? "Phone or email (optional, e.g. 0712... or name@email.com)"
                      : "Simu au email (hiari, mf. 0712... au jina@email.com)"
                  }
                  className={`flex-1 rounded-lg border px-3 py-1.5 text-xs focus:border-amber-500 focus:outline-none ${
                    darkMode
                      ? "border-zinc-800 bg-zinc-950 text-white placeholder:text-zinc-500"
                      : "border-[#d4cfc4] bg-white text-zinc-900 placeholder:text-zinc-500"
                  }`}
                />
                <button
                  type="submit"
                  className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-black hover:bg-amber-400 transition cursor-pointer shrink-0"
                >
                  {isEn ? "Save / Sign In" : "Hifadhi / Ingia"}
                </button>
              </form>

              {memberStatusMsg && (
                <p className="text-[11px] font-semibold text-emerald-400">
                  {memberStatusMsg}
                </p>
              )}
            </div>
          )}

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isEn
                ? "Search Single Movie, Season, Simulizi, Cartoon..."
                : "Tafuta Single Movie, Season, Simulizi, Cartoon..."
            }
            className={`w-full rounded-lg border px-3 py-2 text-xs focus:border-amber-500 focus:outline-none ${
              darkMode
                ? "border-zinc-800 bg-zinc-900 text-white placeholder:text-zinc-500"
                : "border-[#d4cfc4] bg-[#f7f6f2] text-zinc-900 placeholder:text-zinc-500"
            }`}
          />

          <div className="flex flex-wrap gap-1.5">
            {[
              { label: isEn ? "All" : "Zote", value: "Zote" },
              { label: isEn ? "Series / Season" : "Season", value: "Season" },
              { label: "Single Movie", value: "Single movie" },
              { label: "Bongo Movie", value: "Bongo Movie" },
              { label: isEn ? "Audio Stories" : "Simulizi", value: "Simulizi" },
              { label: isEn ? "Cartoons" : "Cartoon", value: "Cartoon" },
              {
                label: isEn ? "Adults 18+" : "Wakubwa 18+",
                value: "Wakubwa 18+",
              },
            ].map((cat) => {
              const isActive = category === cat.value;
              const isAdult = cat.value === "Wakubwa 18+";
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => handleSelectCategory(cat.value)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    isActive
                      ? "bg-amber-500 text-black"
                      : isAdult
                      ? darkMode
                        ? "bg-rose-950/70 text-rose-200 border border-rose-500/40 hover:bg-rose-900/70"
                        : "bg-rose-100 text-rose-900 border border-rose-300 hover:bg-rose-200"
                      : darkMode
                      ? "bg-zinc-900 text-zinc-300 border border-zinc-800 hover:bg-zinc-800"
                      : "bg-[#f7f6f2] text-zinc-700 border border-[#d4cfc4] hover:bg-[#e5e1d7]"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              {
                label: isEn ? "All (Free & VIP)" : "Zote (Bure & VIP)",
                value: "Zote",
              },
              { label: isEn ? "Free" : "Bure", value: "Free" },
              { label: "VIP", value: "VIP" },
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setAccessFilter(item.value)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  accessFilter === item.value
                    ? darkMode
                      ? "bg-zinc-200 text-black"
                      : "bg-zinc-800 text-[#f7f6f2]"
                    : darkMode
                    ? "bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-white"
                    : "bg-[#f7f6f2] text-zinc-600 border border-[#d4cfc4] hover:text-zinc-900"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-3 py-4 space-y-5">
        {showAdultGate && (
          <section
            className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
              darkMode
                ? "border-rose-500/40 bg-rose-950/35 text-rose-100"
                : "border-rose-300 bg-rose-100/80 text-rose-950"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-block rounded-md bg-rose-600 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                {isEn
                  ? "Community & Age Guard · Adults 18+"
                  : "Ulinzi Wa Jamii & Umri · Wakubwa 18+"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setPendingAdultMovie(null);
                  setAgeInput("");
                  setMathInput("");
                  setCommunityAnswer("");
                  setAdultGuardError("");
                  setIsUnderAgeBlocked(false);
                  if (category === "Wakubwa 18+") setCategory("Zote");
                }}
                className="rounded-lg border border-rose-400/40 px-2.5 py-1 text-[11px] font-bold hover:bg-rose-900/40 transition cursor-pointer"
              >
                ✕ {isEn ? "Back" : "Rudi"}
              </button>
            </div>

            <h2 className="text-sm sm:text-base font-black">
              {isEn ? "Adults 18+ only." : "Kwa watu wazima pekee (18+)."}
            </h2>

            {isUnderAgeBlocked ? (
              <p className="text-xs font-bold text-rose-200">
                {isEn ? "Under 18 locked." : "Chini ya miaka 18 imefungwa."}
              </p>
            ) : (
              <form onSubmit={handleVerifyAdultAccess} className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={ageInput}
                    onChange={(e) => {
                      setAgeInput(e.target.value);
                      if (adultGuardError) setAdultGuardError("");
                    }}
                    placeholder={isEn ? "Age (18+)" : "Umri (18+)"}
                    className={`w-full rounded-lg border px-3 py-2 text-xs focus:border-amber-500 focus:outline-none ${
                      darkMode
                        ? "border-rose-500/40 bg-zinc-950 text-white placeholder:text-zinc-500"
                        : "border-rose-300 bg-white text-zinc-900 placeholder:text-zinc-500"
                    }`}
                  />

                  <input
                    type="number"
                    value={mathInput}
                    onChange={(e) => {
                      setMathInput(e.target.value);
                      if (adultGuardError) setAdultGuardError("");
                    }}
                    placeholder={mathQuestion.prompt}
                    className={`w-full rounded-lg border px-3 py-2 text-xs focus:border-amber-500 focus:outline-none ${
                      darkMode
                        ? "border-rose-500/40 bg-zinc-950 text-white placeholder:text-zinc-500"
                        : "border-rose-300 bg-white text-zinc-900 placeholder:text-zinc-500"
                    }`}
                  />
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold">
                    {isEn
                      ? communityQuestion.questionEn
                      : communityQuestion.questionSw}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {orderedCommunityChoices.map((choice) => {
                      const selected = communityAnswer === choice.key;
                      return (
                        <button
                          key={choice.key}
                          type="button"
                          onClick={() => {
                            setCommunityAnswer(choice.key);
                            if (adultGuardError) setAdultGuardError("");
                          }}
                          className={`rounded-lg border px-3 py-2 text-left text-[11px] font-semibold transition cursor-pointer ${
                            selected
                              ? "border-amber-400 bg-amber-500/20 text-amber-200"
                              : darkMode
                              ? "border-rose-500/30 bg-zinc-950/80 text-zinc-200 hover:border-rose-400/60"
                              : "border-rose-300 bg-white text-zinc-900 hover:border-rose-500"
                          }`}
                        >
                          {choice.text}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => resetAdultPrompt(7)}
                    className="rounded-lg border border-rose-400/35 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-rose-900/30 transition cursor-pointer"
                  >
                    ↻ {isEn ? "New" : "Mpya"}
                  </button>

                  <button
                    type="submit"
                    className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-extrabold text-black hover:bg-amber-400 transition cursor-pointer"
                  >
                    ✓ {isEn ? "Unlock" : "Fungua"}
                  </button>
                </div>
              </form>
            )}

            {adultGuardError && (
              <p className="rounded-lg border border-rose-400/50 bg-rose-950/75 px-3 py-1.5 text-[11px] font-semibold text-rose-100">
                {adultGuardError}
              </p>
            )}
          </section>
        )}

        {!activeMovie && category !== "Wakubwa 18+" && (
          <section
            className={`relative h-48 sm:h-56 md:h-60 w-full overflow-hidden rounded-2xl border p-4 sm:p-6 flex items-center transition-colors ${
              darkMode
                ? "border-zinc-800 bg-zinc-900 text-white"
                : "border-[#d8d3c8] bg-[#f1efe9] text-zinc-900"
            }`}
          >
            {heroPosterSrc && (
              <img
                src={heroPosterSrc}
                alt={heroMovie?.title || siteTitle}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_18%]"
              />
            )}

            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 ${
                darkMode
                  ? "bg-gradient-to-r from-zinc-950/90 via-zinc-950/50 to-transparent"
                  : "bg-gradient-to-r from-[#f4f2ec]/92 via-[#f4f2ec]/55 to-transparent"
              }`}
            />

            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-6 left-4 sm:left-12 h-36 w-[55%] rounded-full blur-2xl"
              style={{
                background: `radial-gradient(ellipse at center, ${majiraSmoke.primarySmoke} 0%, ${majiraSmoke.midSmoke} 52%, rgba(0,0,0,0) 78%)`,
                animation: "mkSmokeToCenter 8s ease-in-out infinite",
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-8 sm:left-24 h-28 w-[48%] rounded-full blur-xl"
              style={{
                background: `radial-gradient(ellipse at center, ${majiraSmoke.midSmoke} 0%, rgba(0,0,0,0) 75%)`,
                animation: "mkSmokeToCenter 6s ease-in-out infinite reverse",
              }}
            />

            {heroMovie && (
              <div className="pointer-events-none absolute top-3 right-3 z-20 flex items-center gap-1.5">
                <span className="rounded bg-black/85 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-zinc-100 border border-zinc-700/70 backdrop-blur-xs">
                  {heroCategoryBadgeText}
                </span>
                <span className="rounded bg-black/80 px-2 py-0.5 text-[10px] font-black tracking-wide text-amber-400 border border-amber-400/40 backdrop-blur-xs">
                  4K
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-extrabold backdrop-blur-xs ${
                    isHeroPaid
                      ? "bg-amber-500/95 text-black"
                      : "bg-emerald-500/90 text-black"
                  }`}
                >
                  {heroAccessBadgeText}
                </span>
              </div>
            )}

            <div className="relative z-10 w-full max-w-xl space-y-2.5">
              <span className="inline-block rounded-md bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-black">
                {siteTitle}
              </span>

              <h2
                className={`${
                  isLongHeroTitle
                    ? "text-base sm:text-xl md:text-2xl leading-snug"
                    : "text-lg sm:text-2xl md:text-3xl leading-tight"
                } font-black tracking-tight break-words drop-shadow ${
                  darkMode ? "text-white" : "text-zinc-900"
                }`}
              >
                {heroHeadingText}
              </h2>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {heroMovie && (
                  <button
                    type="button"
                    onClick={() => handleSelectMovie(heroMovie)}
                    className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-black hover:bg-amber-400 transition cursor-pointer"
                  >
                    ▶ {isEn ? "Watch Now" : "Angalia Sasa"}
                  </button>
                )}

                {bannerCandidates.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setBannerIndex(
                        (prev) => (prev + 1) % bannerCandidates.length
                      )
                    }
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      darkMode
                        ? "border-zinc-700 bg-zinc-950/85 text-zinc-200 hover:border-amber-500/40"
                        : "border-[#d4cfc4] bg-[#f7f6f2]/90 text-zinc-800 hover:border-amber-600/50"
                    }`}
                  >
                    ↻ {isEn ? "Next" : "Inayofuata"}
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {activeMovie &&
          (!isAdultCategory(activeMovie.category) || adultUnlocked) && (
            <section
              className={`rounded-2xl border p-3 sm:p-4 space-y-3 ${
                darkMode
                  ? "border-zinc-800 bg-zinc-900/60"
                  : "border-[#d8d3c8] bg-[#f7f6f2]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span
                    className={`text-[11px] font-bold ${
                      darkMode ? "text-amber-400" : "text-amber-700"
                    }`}
                  >
                    {isEn ? "Now Playing" : "Inacheza Sasa"}
                  </span>
                  <h2 className="text-base sm:text-lg font-black">
                    {activeMovie.title}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    stopPaymentVerification();
                    downloadAbortRef.current?.abort();
                    loadedSourceRef.current = "";
                    setSelectedMovie(null);
                    setPaymentNotice("");
                    setDownloadError("");
                    setDownloadProgress(null);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    darkMode
                      ? "border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                      : "border-[#d4cfc4] bg-[#e6e2d8] text-zinc-800 hover:bg-[#ddd8cc]"
                  }`}
                >
                  ✕ {isEn ? "Close" : "Funga"}
                </button>
              </div>

              {isCurrentMoviePaid && !isCurrentMovieUnlocked && (
                <div
                  className={`relative z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 ${
                    darkMode
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-100"
                      : "border-amber-600/40 bg-amber-100/85 text-amber-950"
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-extrabold text-amber-400">
                      {isEn ? "VIP Content" : "Maudhui ya VIP"}
                    </p>
                    <p className="text-[11px]">
                      {currentMoviePriceTzs > 0
                        ? isEn
                          ? `Unlock full access for ${currentMoviePriceTzs.toLocaleString()} TZS.`
                          : `Fungua filamu kamili kwa ${currentMoviePriceTzs.toLocaleString()} TZS.`
                        : isEn
                        ? "Set a valid VIP price in Admin."
                        : "Weka bei ya VIP kwenye Admin."}
                    </p>
                    {verifyingMovieId === activeMovieIdStr && (
                      <p className="text-[11px] font-semibold text-amber-300">
                        {isEn
                          ? "Checking payment status automatically..."
                          : "Tunakagua malipo kiotomatiki..."}
                      </p>
                    )}
                    {paymentNotice && (
                      <p className="text-[11px] font-bold text-emerald-400">
                        {paymentNotice}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void handlePayVipClick(activeMovie, currentMoviePriceTzs)
                      }
                      className="relative z-30 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-black shadow-xs hover:bg-amber-400 active:scale-[0.99] transition cursor-pointer"
                    >
                      {verifyingMovieId === activeMovieIdStr
                        ? isEn
                          ? "Checking..."
                          : "Inakagua..."
                        : currentMoviePriceTzs > 0
                        ? isEn
                          ? `Pay ${currentMoviePriceTzs.toLocaleString()} TZS`
                          : `Lipia ${currentMoviePriceTzs.toLocaleString()} TZS`
                        : isEn
                        ? "Pay VIP"
                        : "Lipia VIP"}
                    </button>

                    {pendingOrder && (
                      <button
                        type="button"
                        onClick={() => {
                          setVerifyingMovieId(activeMovieIdStr);
                          void verifyOrderOnce(activeMovie, pendingOrder).then(
                            (unlocked) => {
                              if (!unlocked) {
                                setVerifyingMovieId("");
                                setPaymentNotice(
                                  isEn
                                    ? "Still pending in KV. Check InfinityPay webhook URL."
                                    : "Bado haijaingia KV. Hakiki Webhook URL ya InfinityPay."
                                );
                              }
                            }
                          );
                        }}
                        className="rounded-xl border border-emerald-400/60 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition cursor-pointer"
                      >
                        {isEn ? "Check Now" : "Kagua Sasa"}
                      </button>
                    )}

                    {verifyingMovieId === activeMovieIdStr && (
                      <button
                        type="button"
                        onClick={() => {
                          stopPaymentVerification();
                          setPaymentNotice(
                            isEn
                              ? "Auto-check stopped."
                              : "Ukaguzi wa kiotomatiki umesimamishwa."
                          );
                        }}
                        className="rounded-xl border border-zinc-600 bg-zinc-900 px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-800 transition cursor-pointer"
                      >
                        {isEn ? "Stop" : "Simamisha"}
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
                    controlsList={
                      !isCurrentMovieUnlocked ? "nodownload" : undefined
                    }
                    playsInline
                    preload="metadata"
                    onPlay={() => recordMovieView(activeMovie)}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center px-4 text-center text-xs text-zinc-300">
                    {isCurrentMoviePaid && !isCurrentMovieUnlocked
                      ? currentMoviePriceTzs > 0
                        ? `VIP · ${currentMoviePriceTzs.toLocaleString()} TZS`
                        : "VIP"
                      : isEn
                      ? "No video link."
                      : "Hakuna video."}
                  </div>
                )}
              </div>

              {activeVideoSrc && (
                <div
                  className={`flex flex-wrap items-center gap-1.5 rounded-xl border p-2 ${
                    darkMode
                      ? "border-zinc-800 bg-zinc-950/90"
                      : "border-[#d8d3c8] bg-[#efede6]"
                  }`}
                >
                  <span className="px-1.5 text-[11px] font-extrabold text-amber-400">
                    {isEn ? "Quality:" : "Ubora:"}
                  </span>
                  {qualityOptions.map((opt) => {
                    const isSelected =
                      selectedQualityLevel === opt.level ||
                      selectedQualityLabel === opt.label;
                    return (
                      <button
                        key={`${opt.level}-${opt.label}`}
                        type="button"
                        onClick={() => handleQualityButtonClick(opt)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-black transition cursor-pointer ${
                          isSelected
                            ? "bg-amber-500 text-black shadow-xs"
                            : darkMode
                            ? "bg-zinc-900 text-zinc-200 border border-zinc-700/80 hover:border-amber-400/60"
                            : "bg-white text-zinc-800 border border-[#d4cfc4] hover:border-amber-600/60"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {activeMovie.teaserUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setPlayerMode("TEASER");
                        setAutoPlayRequested(true);
                        setPlayTick((prev) => prev + 1);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        playerMode === "TEASER"
                          ? "bg-amber-500 text-black"
                          : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                      }`}
                    >
                      {isEn ? "Teaser" : "Kionjo"}
                    </button>
                  )}

                  {isCurrentMovieUnlocked && (
                    <button
                      type="button"
                      onClick={() => {
                        setPlayerMode("MAIN");
                        setAutoPlayRequested(true);
                        setPlayTick((prev) => prev + 1);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        playerMode === "MAIN"
                          ? "bg-amber-500 text-black"
                          : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                      }`}
                    >
                      {isEn ? "Full" : "Kamili"}
                    </button>
                  )}
                </div>

                {isCurrentMovieUnlocked && proxyDownloadHref && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleInAppDownload()}
                      disabled={downloading}
                      className="inline-flex items-center justify-center rounded-lg bg-emerald-500 px-4 py-2 text-xs sm:text-sm font-semibold text-black transition hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
                    >
                      {downloading
                        ? downloadProgress !== null
                          ? `⬇ ${downloadProgress}%`
                          : isEn
                          ? "Downloading..."
                          : "Inapakua..."
                        : `⬇ ${isEn ? "Download" : "Pakua"}`}
                    </button>

                    {downloading && (
                      <button
                        type="button"
                        onClick={() => downloadAbortRef.current?.abort()}
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                )}
              </div>

              {(downloading || downloadProgress !== null || downloadError) && (
                <div className="space-y-1.5">
                  {downloading && (
                    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-200"
                        style={{
                          width: `${Math.max(5, downloadProgress ?? 15)}%`,
                        }}
                      />
                    </div>
                  )}
                  {downloadError && (
                    <p className="text-[11px] font-semibold text-amber-400">
                      {downloadError}
                    </p>
                  )}
                </div>
              )}

              {activeMovie.episodes && activeMovie.episodes.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {activeMovie.episodes.map((ep, index) => {
                    const epUrl = resolveR2VideoUrl(ep.url);
                    const isSelectedEp =
                      playerMode === "EPISODE" && activeEpisodeUrl === epUrl;
                    const isLockedEp =
                      isCurrentMoviePaid && !isCurrentMovieUnlocked;
                    return (
                      <button
                        key={ep.id || `${ep.title}-${index}`}
                        type="button"
                        onClick={() => {
                          if (isLockedEp) {
                            setPaymentNotice(
                              isEn
                                ? `Unlock full VIP access (${currentMoviePriceTzs.toLocaleString()} TZS) to play episodes.`
                                : `Lipia VIP (${currentMoviePriceTzs.toLocaleString()} TZS) ili kucheza vipindi.`
                            );
                            engagementSectionRef.current?.scrollIntoView({
                              behavior: "smooth",
                              block: "center",
                            });
                            return;
                          }
                          setPlayerMode("EPISODE");
                          setActiveEpisodeUrl(epUrl);
                          setAutoPlayRequested(true);
                          setPlayTick((prev) => prev + 1);
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                          isSelectedEp
                            ? "bg-amber-500 text-black"
                            : darkMode
                            ? "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                            : "bg-[#e6e2d8] text-zinc-800 hover:bg-[#ddd8cc]"
                        }`}
                      >
                        {isLockedEp ? "🔒 " : ""}
                        {ep.title || `${isEn ? "Ep" : "Kip"} ${index + 1}`}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeRawDescription.trim() && (
                <p
                  className={`text-xs leading-relaxed ${
                    darkMode ? "text-zinc-300" : "text-zinc-700"
                  }`}
                >
                  {activeRawDescription}
                </p>
              )}

              {belowPlayerAds.length > 0 && (
                <div className="space-y-2 pt-1">
                  {belowPlayerAds.map(renderAdCard)}
                </div>
              )}

              <div
                ref={engagementSectionRef}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
                  darkMode
                    ? "border-zinc-800 bg-zinc-950/80"
                    : "border-[#d8d3c8] bg-[#efede6]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleLike(activeMovie)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                      isActiveMovieLiked
                        ? "border-amber-400 bg-amber-500 text-black"
                        : darkMode
                        ? "border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-amber-400/60"
                        : "border-[#d4cfc4] bg-white text-zinc-900 hover:border-amber-600/60"
                    }`}
                  >
                    <span>{isActiveMovieLiked ? "♥" : "♡"}</span>
                    <span>Like</span>
                    <span>{formatShortCount(activeMovieLikes)}</span>
                  </button>
                </div>

                <div
                  className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                    darkMode ? "text-zinc-300" : "text-zinc-700"
                  }`}
                >
                  <span>👁</span>
                  <span>{formatShortCount(activeMovieViews)}</span>
                  <span>{isEn ? "Views" : "Watazamaji"}</span>
                </div>
              </div>
            </section>
          )}

        {!(category === "Wakubwa 18+" && !adultUnlocked) && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-black">
                  {isEn ? "Available Titles" : "Maudhui Yanayopatikana"} (
                  {filteredMovies.length})
                </h2>

                <button
                  type="button"
                  onClick={() => setPaidVaultOpen((prev) => !prev)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                    paidVaultOpen
                      ? "border-amber-400 bg-amber-500 text-black"
                      : darkMode
                      ? "border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                      : "border-amber-600/40 bg-amber-100 text-amber-900 hover:bg-amber-200"
                  }`}
                >
                  ★{" "}
                  {isEn
                    ? `My paid videos (${regularPaidMovies.length})`
                    : `Video zangu nilizolipia (${regularPaidMovies.length})`}
                </button>
              </div>
            </div>

            {paidVaultOpen && (
              <div
                className={`rounded-xl border p-2.5 space-y-2 ${
                  darkMode
                    ? "border-amber-500/35 bg-zinc-900/80"
                    : "border-[#d8d3c8] bg-[#f7f6f2]"
                }`}
              >
                <div className="flex gap-2">
                  <select
                    value={selectedPaidId}
                    onChange={(e) => {
                      const chosenId = e.target.value;
                      setSelectedPaidId(chosenId);
                      if (chosenId) addPaidVideoAuto(chosenId);
                    }}
                    className={`flex-1 rounded-lg border px-3 py-1.5 text-xs focus:border-amber-500 focus:outline-none ${
                      darkMode
                        ? "border-zinc-800 bg-zinc-950 text-white"
                        : "border-[#d4cfc4] bg-white text-zinc-900"
                    }`}
                  >
                    <option value="">
                      {isEn ? "Choose video..." : "Chagua video..."}
                    </option>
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
                      className="rounded-lg border border-rose-500/50 bg-rose-950/60 px-2.5 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-900/70 transition cursor-pointer shrink-0"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            )}

            {filteredMovies.length === 0 ? (
              <div
                className={`rounded-2xl border p-6 text-center text-xs ${
                  darkMode
                    ? "border-zinc-800 bg-zinc-900/50 text-zinc-400"
                    : "border-[#d8d3c8] bg-[#f7f6f2] text-zinc-600"
                }`}
              >
                {isEn ? "No movies found." : "Hakuna maudhui."}
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                {filteredMovies.map((movie) => {
                  const isPaid = isPaidAccess(movie.access);
                  const moviePriceTzs = parseExactPrice(movie.price);
                  const viewsCount =
                    viewsMap[String(movie.id)] ?? getSyncedMovieViews(movie);
                  const cardPosterSrc = resolveImageUrl(movie.poster);

                  return (
                    <article
                      key={String(movie.id)}
                      onClick={() => handleSelectMovie(movie)}
                      className={`group cursor-pointer overflow-hidden rounded-xl border transition ${
                        darkMode
                          ? "border-zinc-800 bg-zinc-900/70 hover:border-amber-500/60"
                          : "border-[#d8d3c8] bg-[#f7f6f2] hover:border-amber-600/60"
                      }`}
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
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-black tracking-wide shadow-xs ${
                              darkMode
                                ? "bg-sky-500 text-black"
                                : "bg-indigo-600 text-white"
                            }`}
                          >
                            4K
                          </span>

                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold shadow-xs ${
                              isPaid
                                ? "bg-amber-500 text-black"
                                : "bg-emerald-500 text-black"
                            }`}
                          >
                            {isPaid
                              ? moviePriceTzs > 0
                                ? `VIP · ${moviePriceTzs.toLocaleString()} TZS`
                                : "VIP"
                              : isEn
                              ? "Free"
                              : "Bure"}
                          </span>
                        </div>
                      </div>

                      <div className="p-2 space-y-0.5">
                        <h3 className="text-[11px] font-bold line-clamp-1">
                          {movie.title}
                        </h3>
                        <div
                          className={`flex items-center justify-between gap-1 text-[10px] ${
                            darkMode ? "text-zinc-400" : "text-zinc-600"
                          }`}
                        >
                          <span className="truncate">
                            {formatCategoryLabel(movie.category, isEn)}
                          </span>
                          <span className="shrink-0">
                            {formatShortCount(viewsCount)}{" "}
                            {isEn ? "VIEWS" : "WATAZAMAJI"}
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {regularPaidMovies.length > 0 && (
              <div
                className={`rounded-xl border p-2.5 space-y-2 ${
                  darkMode
                    ? "border-amber-500/35 bg-zinc-900/80"
                    : "border-[#d8d3c8] bg-[#f7f6f2]"
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold">
                  <span>★</span>
                  <span>
                    {isEn ? "My paid videos" : "Video zangu nilizolipia"} (
                    {regularPaidMovies.length})
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {regularPaidMovies.map((item) => (
                    <div
                      key={String(item.id)}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs ${
                        darkMode
                          ? "border-zinc-800 bg-zinc-950"
                          : "border-[#d8d3c8] bg-white"
                      }`}
                    >
                      <span className="truncate font-semibold">
                        ★ {item.title}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSelectMovie(item)}
                          className="rounded bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold text-black hover:bg-emerald-400 cursor-pointer"
                        >
                          ▶
                        </button>
                        <button
                          type="button"
                          onClick={() => removePaidVideo(item.id)}
                          className="rounded border border-zinc-700 px-1.5 py-0.5 text-[10px] hover:bg-zinc-800 cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {footerAds.length > 0 && (
          <section className="space-y-2">{footerAds.map(renderAdCard)}</section>
        )}
      </main>

      {contactModalOpen && hasSupportEmail && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setContactModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg rounded-2xl border p-4 sm:p-6 space-y-4 ${
              darkMode
                ? "border-zinc-800 bg-zinc-950 text-zinc-100"
                : "border-[#d8d3c8] bg-[#f7f6f2] text-zinc-900"
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-zinc-800/60 pb-3">
              <div>
                <h3 className="text-sm sm:text-base font-black text-amber-400">
                  {isEn ? "Send Message" : "Tuma ujumbe"}
                </h3>
                <p className="text-[11px] opacity-80">{cleanSupportEmail}</p>
              </div>
              <button
                type="button"
                onClick={() => setContactModalOpen(false)}
                className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs font-bold hover:bg-zinc-800 cursor-pointer"
              >
                ✕ {isEn ? "Close" : "Funga"}
              </button>
            </div>

            <form onSubmit={handleSendMessageForm} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isEn ? "Your Email (optional)" : "Email yako (hiari)"}
                </label>
                <input
                  type="email"
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={`w-full rounded-lg border px-3 py-2 text-xs focus:border-amber-500 focus:outline-none ${
                    darkMode
                      ? "border-zinc-800 bg-zinc-900 text-white placeholder:text-zinc-500"
                      : "border-[#d4cfc4] bg-white text-zinc-900 placeholder:text-zinc-500"
                  }`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isEn ? "Subject" : "Mada"}
                </label>
                <input
                  type="text"
                  value={messageSubject}
                  onChange={(e) => setMessageSubject(e.target.value)}
                  placeholder={isEn ? "How can we help?" : "Tukusaidie vipi?"}
                  className={`w-full rounded-lg border px-3 py-2 text-xs focus:border-amber-500 focus:outline-none ${
                    darkMode
                      ? "border-zinc-800 bg-zinc-900 text-white placeholder:text-zinc-500"
                      : "border-[#d4cfc4] bg-white text-zinc-900 placeholder:text-zinc-500"
                  }`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isEn ? "Message" : "Ujumbe"}
                </label>
                <textarea
                  rows={4}
                  value={messageBody}
                  onChange={(e) => setMessageBody(e.target.value)}
                  placeholder={
                    isEn
                      ? "Write your message here..."
                      : "Andika ujumbe wako hapa..."
                  }
                  className={`w-full rounded-lg border px-3 py-2 text-xs focus:border-amber-500 focus:outline-none ${
                    darkMode
                      ? "border-zinc-800 bg-zinc-900 text-white placeholder:text-zinc-500"
                      : "border-[#d4cfc4] bg-white text-zinc-900 placeholder:text-zinc-500"
                  }`}
                />
              </div>

              {contactFeedback && (
                <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-300">
                  {contactFeedback}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={buildGmailComposeHref(
                      cleanSupportEmail,
                      messageSubject.trim() ||
                        (isEn ? `${siteTitle} Support` : `Msaada ${siteTitle}`),
                      formattedMessageBody()
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25 transition"
                  >
                    {isEn ? "Open Gmail ↗" : "Fungua Gmail ↗"}
                  </a>

                  <a
                    href={buildMailtoHref(
                      cleanSupportEmail,
                      messageSubject.trim() ||
                        (isEn ? `${siteTitle} Support` : `Msaada ${siteTitle}`),
                      formattedMessageBody()
                    )}
                    className="rounded-lg border border-zinc-700 px-3 py-1.5 text-[11px] font-semibold hover:bg-zinc-800 transition"
                  >
                    {isEn ? "Mail App" : "App ya Email"}
                  </a>
                </div>

                <button
                  type="submit"
                  className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-extrabold text-black hover:bg-amber-400 transition cursor-pointer"
                >
                  ✉ {isEn ? "Send Message" : "Tuma ujumbe"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeLegalModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setActiveLegalModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border p-4 sm:p-6 space-y-4 ${
              darkMode
                ? "border-zinc-800 bg-zinc-950 text-zinc-100"
                : "border-[#d8d3c8] bg-[#f7f6f2] text-zinc-900"
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-zinc-800/60 pb-3">
              <h3 className="text-sm sm:text-base font-black text-amber-400">
                {activeLegalModal === "PRIVACY"
                  ? isEn
                    ? "Privacy Policy"
                    : "Sera ya faragha"
                  : activeLegalModal === "TERMS"
                  ? isEn
                    ? "Terms of Use"
                    : "Masharti ya matumizi"
                  : isEn
                  ? "Help Center"
                  : "Kituo cha msaada"}
              </h3>
              <button
                type="button"
                onClick={() => setActiveLegalModal(null)}
                className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs font-bold hover:bg-zinc-800 cursor-pointer"
              >
                ✕ {isEn ? "Close" : "Funga"}
              </button>
            </div>

            {activeLegalModal === "PRIVACY" && (
              <div className="space-y-3 text-xs leading-relaxed">
                <p>
                  {isEn
                    ? `${siteTitle} respects your privacy and limits personal data collection to what is necessary to run the streaming platform, remember your preferences, and keep unlocked VIP titles accessible.`
                    : `${siteTitle} inaheshimu faragha yako na inakusanya taarifa chache zinazohitajika kuendesha huduma ya utazamaji, kuhifadhi mipangilio yako, na kuwezesha video za VIP ulizofungua kuendelea kupatikana.`}
                </p>
                <p>
                  {isEn
                    ? "Data stored locally in your browser (such as display language, dark/light mode, optional member identifier, and unlocked VIP titles) helps maintain your experience without selling personal profiles to third parties."
                    : "Taarifa zinazohifadhiwa kwenye kifaa chako au akaunti ya hiari (kama lugha, muonekano, utambulisho wa hiari wa mwanachama, na orodha ya video ulizolipia) hutumika kuboresha huduma na haziuzwi kwa wahusika wengine kinyume na sheria."}
                </p>
              </div>
            )}

            {activeLegalModal === "TERMS" && (
              <div className="space-y-3 text-xs leading-relaxed">
                <p>
                  {isEn
                    ? `By accessing or using ${siteTitle}, you agree to use the service lawfully, respect intellectual property and content rights, and refrain from unauthorized copying, redistribution, or bypassing access controls on VIP content.`
                    : `Kwa kutumia ${siteTitle}, unakubali kutumia huduma kwa njia halali, kuheshimu haki miliki na maudhui yaliyochapishwa, na kutonakili, kusambaza bila idhini, au kujaribu kukwepa vizuizi vya maudhui ya VIP.`}
                </p>
              </div>
            )}

            {activeLegalModal === "HELP" && (
              <div className="space-y-3 text-xs leading-relaxed">
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>
                    {isEn
                      ? "Video not playing: switch between Teaser and Full/Episode or refresh."
                      : "Video haichezi: badili kati ya Kionjo na Kamili/Kipindi au refresh."}
                  </li>
                  <li>
                    {isEn
                      ? "VIP access: use Optional Account to keep paid titles synced."
                      : "VIP: tumia Akaunti (Hiari) kuhifadhi video zako ulizolipia."}
                  </li>
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      <footer
        className={`mt-10 border-t px-3 py-6 text-xs transition-colors ${
          darkMode
            ? "border-zinc-800/80 bg-zinc-950 text-zinc-400"
            : "border-[#d8d3c8] bg-[#f4f2ec] text-zinc-600"
        }`}
      >
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p
              className={`font-bold ${
                darkMode ? "text-zinc-200" : "text-zinc-800"
              }`}
            >
              {siteTitle}
            </p>
            <p className="text-[11px]">
              {isEn ? "All rights reserved." : "Haki zote zimehifadhiwa."}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setActiveLegalModal("PRIVACY")}
                className="hover:text-amber-400 underline-offset-2 hover:underline transition cursor-pointer"
              >
                {isEn ? "Privacy Policy" : "Sera ya faragha"}
              </button>
              <button
                type="button"
                onClick={() => setActiveLegalModal("TERMS")}
                className="hover:text-amber-400 underline-offset-2 hover:underline transition cursor-pointer"
              >
                {isEn ? "Terms of Use" : "Masharti ya matumizi"}
              </button>
              <button
                type="button"
                onClick={() => setActiveLegalModal("HELP")}
                className="hover:text-amber-400 underline-offset-2 hover:underline transition cursor-pointer"
              >
                {isEn ? "Help Center" : "Kituo cha msaada"}
              </button>
            </div>
          </div>

          {hasSupportEmail && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openContactBox}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-extrabold text-black hover:bg-amber-400 transition cursor-pointer"
              >
                <span>✉</span>
                <span>{cleanSupportEmail}</span>
              </button>

              <button
                type="button"
                onClick={handleEmailClick}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                  darkMode
                    ? "border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-amber-500/50"
                    : "border-[#d4cfc4] bg-[#f7f6f2] text-zinc-800 hover:border-amber-600/50"
                }`}
              >
                {emailCopied
                  ? isEn
                    ? "✓ Copied"
                    : "✓ Imenakiliwa"
                  : isEn
                  ? "Copy"
                  : "Nakili"}
              </button>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
