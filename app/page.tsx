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

type VipPlanType = "MOVIE" | "DAY" | "WEEK" | "MONTH";

type VipPassPlan = {
  id: Exclude<VipPlanType, "MOVIE">;
  days: number;
  amount: number;
  labelSw: string;
  labelEn: string;
  badgeSw: string;
  badgeEn: string;
};

type PendingPaymentOrder = {
  orderId: string;
  customerRef: string;
  amount: number;
  planType?: VipPlanType;
  planDays?: number;
  checkoutUrl?: string;
  updatedAt: number;
};

type MemberAccount = {
  identifier: string;
  memberKey: string;
  paidIds: string[];
  vipPassExpiresAt?: number;
  vipPassPlan?: Exclude<VipPlanType, "MOVIE">;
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
const VIP_PASS_STORAGE_KEY = "movie_kitonga_vip_pass_v1";
const PREFERRED_QUALITY_KEY = "movie_kitonga_preferred_quality_v1";
const VISITOR_KEY_STORAGE = "movie_kitonga_visitor_key_v1";
const DEVICE_ID_STORAGE_KEY = "mk_device_id_v1";

const SYNC_INTERVAL_MS = 60_000;
const PAYMENT_POLL_INTERVAL_MS = 3_000;
const PAYMENT_POLL_MAX_MS = 120_000;

const DEFAULT_LOGO_PATH = "/logo.png";
const SUPPORT_EMAIL = "info@moviekitonga.com";
const R2_PUBLIC_BASE =
  "https://pub-3d52ab6bb2054a93938d8590a1bcf64b.r2.dev";

const VIP_PASS_PLANS: VipPassPlan[] = [
  {
    id: "DAY",
    days: 1,
    amount: 1500,
    labelSw: "Kifurushi cha Siku (VIP Zote)",
    labelEn: "Day Pass (All VIP)",
    badgeSw: "Haraka",
    badgeEn: "Quick",
  },
  {
    id: "WEEK",
    days: 7,
    amount: 5000,
    labelSw: "Kifurushi cha Wiki (VIP Zote)",
    labelEn: "Weekly Pass (All VIP)",
    badgeSw: "Pendwa",
    badgeEn: "Popular",
  },
  {
    id: "MONTH",
    days: 30,
    amount: 15000,
    labelSw: "Kifurushi cha Mwezi (VIP Zote)",
    labelEn: "Monthly Pass (All VIP)",
    badgeSw: "Thamani Bora",
    badgeEn: "Best Value",
  },
];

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

function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "srv_device";
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim().length >= 8) return existing.trim();
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `dev_${crypto.randomUUID()}`
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `dev_session_${Date.now()}`;
  }
}

function normalizePhoneTz(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) {
    return `255${digits.slice(1)}`;
  }
  return digits;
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

function getBaseMovieViews(): number {
  return 0;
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
    const parsed = JSON.parse(raw) as Partial<EngagementRecord>;
    return {
      views: Math.max(baseViews, Number(parsed?.views) || 0),
      likes: Math.max(baseLikes, Number(parsed?.likes) || 0),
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

function getSyncedMovieViews(movie: MovieItem): number {
  return Math.max(0, readEngagementStorage(movie).views);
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
      if (typeof ep === "string") {
        const cleanUrl = ep.trim();
        if (!cleanUrl) return null;
        return { id: `ep_${idx + 1}`, title: `Episode ${idx + 1}`, url: cleanUrl };
      }
      if (!ep || typeof ep !== "object") return null;
      const obj = ep as Record<string, unknown>;
      const url = String(
        obj.url || obj.videoUrl || obj.video_url || obj.stream_url || ""
      ).trim();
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
        item.episodes ??
        item.episode_list ??
        item.season_episodes ??
        item.items ??
        item.parts ??
        [];
      const normalizedEps = normalizeEpisodes(rawEps);
      const primaryVideo = String(
        item.videoUrl ||
          item.video_url ||
          item.stream_url ||
          item.download_url ||
          item.url ||
          ""
      );
      const fallbackEps: EpisodeItem[] =
        normalizedEps.length > 0
          ? normalizedEps
          : primaryVideo &&
            (String(item.category || "").toLowerCase() === "season" ||
              /episode|ep\s*\d+/i.test(String(item.title || "")))
          ? [
              {
                id: `ep_main_${idx + 1}`,
                title: String(item.title || "Episode 1"),
                url: primaryVideo,
              },
            ]
          : [];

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
        videoUrl: primaryVideo,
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
        episodes: fallbackEps,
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
    const parsed = JSON.parse(raw) as Partial<SiteSettings>;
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

function loadStoredVipPass(): {
  expiresAt?: number;
  plan?: Exclude<VipPlanType, "MOVIE">;
} {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(VIP_PASS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as {
      expiresAt?: number;
      plan?: Exclude<VipPlanType, "MOVIE">;
    };
    return {
      expiresAt: Number(parsed?.expiresAt || 0) || undefined,
      plan: parsed?.plan,
    };
  } catch {
    return {};
  }
}

function saveStoredVipPass(
  expiresAt: number,
  plan: Exclude<VipPlanType, "MOVIE">
) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      VIP_PASS_STORAGE_KEY,
      JSON.stringify({ expiresAt, plan })
    );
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
    const storedPass = loadStoredVipPass();
    if (!raw) {
      if (!storedPass.expiresAt) return null;
      return {
        identifier: "VIP Member",
        memberKey: "vip_member",
        paidIds: [],
        vipPassExpiresAt: storedPass.expiresAt,
        vipPassPlan: storedPass.plan,
        updatedAt: Date.now(),
      };
    }
    const parsed = JSON.parse(raw) as Partial<MemberAccount>;
    if (!parsed || typeof parsed !== "object" || !parsed.memberKey) return null;
    const expiresAt = Math.max(
      Number(parsed.vipPassExpiresAt || 0),
      Number(storedPass.expiresAt || 0)
    );
    return {
      identifier: String(parsed.identifier || ""),
      memberKey: String(parsed.memberKey),
      paidIds: Array.isArray(parsed.paidIds) ? parsed.paidIds.map(String) : [],
      vipPassExpiresAt: expiresAt || undefined,
      vipPassPlan: parsed.vipPassPlan || storedPass.plan,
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

function formatRemainingPass(expiresAt: number | undefined, isEn: boolean): string {
  if (!expiresAt || expiresAt <= Date.now()) return "";
  const diffMs = expiresAt - Date.now();
  const totalHours = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60)));
  if (totalHours < 48) {
    return isEn ? `${totalHours}h left` : `Saa ${totalHours} zimebaki`;
  }
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return isEn ? `${days}d left` : `Siku ${days} zimebaki`;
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
  const [verifiedStreamUrls, setVerifiedStreamUrls] = useState<
    Record<string, string>
  >({});
  const [paymentOrders, setPaymentOrders] = useState<
    Record<string, PendingPaymentOrder>
  >({});
  const [selectedPaidId, setSelectedPaidId] = useState("");
  const [paidVaultOpen, setPaidVaultOpen] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState("");
  const [deviceLockNotice, setDeviceLockNotice] = useState("");
  const [verifyingMovieId, setVerifyingMovieId] = useState<string>("");
  const [activeLegalModal, setActiveLegalModal] = useState<LegalModalType>(null);

  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [checkoutMovie, setCheckoutMovie] = useState<MovieItem | null>(null);
  const [checkoutPlan, setCheckoutPlan] = useState<VipPlanType>("WEEK");
  const [selectedPassPlan, setSelectedPassPlan] = useState<VipPassPlan>(
    VIP_PASS_PLANS[1]
  );
  const [checkoutPhone, setCheckoutPhone] = useState("");
  const [checkoutOrderId, setCheckoutOrderId] = useState("");
  const [checkoutUrl, setCheckoutUrl] = useState("");
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);
  const [checkoutStatus, setCheckoutStatus] = useState("");
  const [checkoutError, setCheckoutError] = useState("");

  const engagementSectionRef = useRef<HTMLDivElement | null>(null);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const hlsInstanceRef = useRef<HlsInstance | null>(null);
  const loadedSourceRef = useRef<string>("");
  const isFetchingMoviesRef = useRef<boolean>(false);
  const countedViewIdsRef = useRef<Set<string>>(new Set());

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

  const isEn = settings.language === "en";
  const siteTitle = settings.siteName || "MOVIE KITONGA";
  const cleanSupportEmail = SUPPORT_EMAIL.trim();
  const hasSupportEmail = Boolean(cleanSupportEmail);

  const hasActiveVipPass = Boolean(
    memberAccount?.vipPassExpiresAt && memberAccount.vipPassExpiresAt > Date.now()
  );
  const remainingPassLabel = formatRemainingPass(
    memberAccount?.vipPassExpiresAt,
    isEn
  );

  const stopPaymentVerification = useCallback(() => {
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
      if (savedMember?.identifier) {
        setCheckoutPhone((prev) => prev || savedMember.identifier);
      }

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
            teaserUrl: matched.teaserUrl || prev.teaserUrl,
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

  const checkTwoDeviceLimit = useCallback(
    async (postId: string, accountHint?: string): Promise<boolean> => {
      const deviceId = getOrCreateDeviceId();
      const accountId = normalizePhoneTz(
        accountHint || memberAccount?.identifier || ""
      );
      if (!accountId) return true;

      try {
        const res = await fetch("/api/entitlements/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accountId, postId, deviceId }),
          cache: "no-store",
        });
        if (res.status === 403) {
          const data = (await res.json().catch(() => ({}))) as {
            message?: string;
          };
          setDeviceLockNotice(
            data?.message ||
              "Akaunti hii tayari inatumika kwenye vifaa 2 (simu na PC). Kifaa cha 3 hakiruhusiwi."
          );
          return false;
        }
        setDeviceLockNotice("");
        return true;
      } catch {
        return true;
      }
    },
    [memberAccount?.identifier]
  );

  const activeMovie = selectedMovie;
  const activeRawDescription = activeMovie?.description || "";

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
        if (serverCounts.hasData) {
          setLikesMap((prevLikes) => {
            setViewsMap((prevViews) => {
              const currentViews = prevViews[idStr] ?? baseViews;
              writeEngagementStorage(
                idStr,
                currentViews,
                serverCounts.likes,
                nextLikedState
              );
              return prevViews;
            });
            return { ...prevLikes, [idStr]: serverCounts.likes };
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
        const serverCounts = extractRemoteCounts(serverData ?? undefined);
        if (serverCounts.hasData) {
          setViewsMap((prevViews) => {
            const nextViews = serverCounts.views;
            setLikesMap((prevLikes) => {
              const currentLikes = prevLikes[idStr] ?? baseLikes;
              writeEngagementStorage(idStr, nextViews, currentLikes, isLiked);
              return prevLikes;
            });
            return { ...prevViews, [idStr]: nextViews };
          });
        }
      })();
    },
    [likedIds, playTick]
  );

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
    (
      nextIds: string[],
      activeAcc: MemberAccount | null,
      vipPassExpiresAt?: number,
      vipPassPlan?: Exclude<VipPlanType, "MOVIE">
    ) => {
      savePaidVideos(nextIds);
      if (activeAcc?.memberKey) {
        const vaults = loadMemberVaults();
        vaults[activeAcc.memberKey] = nextIds;
        saveMemberVaults(vaults);

        const updatedAcc: MemberAccount = {
          ...activeAcc,
          paidIds: nextIds,
          vipPassExpiresAt: vipPassExpiresAt ?? activeAcc.vipPassExpiresAt,
          vipPassPlan: vipPassPlan ?? activeAcc.vipPassPlan,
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

  const activateVipPass = useCallback(
    (days: number, plan: Exclude<VipPlanType, "MOVIE">, phoneHint?: string) => {
      const now = Date.now();
      const baseTime =
        memberAccount?.vipPassExpiresAt && memberAccount.vipPassExpiresAt > now
          ? memberAccount.vipPassExpiresAt
          : now;
      const expiresAt = baseTime + days * 24 * 60 * 60 * 1000;
      saveStoredVipPass(expiresAt, plan);

      const rawId = (phoneHint || memberAccount?.identifier || "").trim();
      const key = buildMemberKey(rawId || "vip_member");
      const acc: MemberAccount = {
        identifier: rawId || "VIP Member",
        memberKey: key,
        paidIds: paidVideoIds,
        vipPassExpiresAt: expiresAt,
        vipPassPlan: plan,
        updatedAt: now,
      };
      setMemberAccount(acc);
      saveMemberAccount(acc);
    },
    [memberAccount?.identifier, memberAccount?.vipPassExpiresAt, paidVideoIds]
  );

  const unlockAndReturnToMovie = useCallback(
    (
      movie: MovieItem,
      unlockedUrl?: string,
      planType: VipPlanType = "MOVIE",
      planDays = 0,
      phoneHint?: string
    ) => {
      const idStr = String(movie.id);
      if (planType === "DAY" || planType === "WEEK" || planType === "MONTH") {
        const days =
          planDays || (planType === "MONTH" ? 30 : planType === "WEEK" ? 7 : 1);
        activateVipPass(days, planType, phoneHint);
      } else {
        addPaidVideoAuto(idStr);
      }

      if (unlockedUrl && unlockedUrl.trim()) {
        setVerifiedStreamUrls((prev) => ({
          ...prev,
          [idStr]: unlockedUrl.trim(),
        }));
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
      setSelectedMovie((prev) =>
        prev && String(prev.id) === idStr ? { ...prev, ...movie } : movie
      );
      setActiveEpisodeUrl("");
      setPlayerMode("MAIN");
      setAutoPlayRequested(true);
      setPlayTick((prev) => prev + 1);
      setCheckoutModalOpen(false);
      setCheckoutUrl("");
      setPaymentNotice(
        planType === "MONTH"
          ? isEn
            ? "30-Day All-VIP Pass active across up to 2 devices!"
            : "Kifurushi cha Mwezi (VIP zote) kimewashwa kwa vifaa 2!"
          : planType === "WEEK"
          ? isEn
            ? "7-Day All-VIP Pass active across up to 2 devices!"
            : "Kifurushi cha Wiki (VIP zote) kimewashwa kwa vifaa 2!"
          : planType === "DAY"
          ? isEn
            ? "24-Hour All-VIP Pass active across up to 2 devices!"
            : "Kifurushi cha Siku (VIP zote) kimewashwa kwa vifaa 2!"
          : isEn
          ? `Payment confirmed! Playing ${movie.title}...`
          : `Malipo yamethibitishwa! Tunafungua ${movie.title}...`
      );

      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [activateVipPass, addPaidVideoAuto, isEn]
  );

  const verifyOrderStatusOnce = useCallback(
    async (
      movie: MovieItem,
      orderId: string,
      planType: VipPlanType = "MOVIE",
      planDays = 0,
      phoneHint?: string
    ): Promise<boolean> => {
      try {
        const res = await fetch(
          `/api/payments/status?orderId=${encodeURIComponent(orderId)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return false;
        const data = (await res.json().catch(() => ({}))) as {
          paid?: boolean;
          payment?: { videoUrl?: string };
        };
        if (data?.paid === true) {
          stopPaymentVerification();
          unlockAndReturnToMovie(
            movie,
            data.payment?.videoUrl,
            planType,
            planDays,
            phoneHint
          );
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },
    [stopPaymentVerification, unlockAndReturnToMovie]
  );

  useEffect(() => {
    if (!checkoutModalOpen || !checkoutOrderId || !checkoutMovie) return;
    let stopped = false;

    const tick = async () => {
      if (stopped) return;
      const days = checkoutPlan === "MOVIE" ? 0 : selectedPassPlan.days;
      const done = await verifyOrderStatusOnce(
        checkoutMovie,
        checkoutOrderId,
        checkoutPlan,
        days,
        checkoutPhone
      );
      if (done) setCheckoutSubmitting(false);
    };

    void tick();
    const interval = window.setInterval(
      () => void tick(),
      PAYMENT_POLL_INTERVAL_MS
    );
    const timeout = window.setTimeout(() => {
      stopped = true;
      window.clearInterval(interval);
      setCheckoutSubmitting(false);
      setCheckoutError(
        isEn
          ? "Waiting timed out. If you paid, tap Check Now or Retry."
          : "Muda umeisha. Kama umelipa, bonyeza Kagua Sasa au Jaribu Tena."
      );
    }, PAYMENT_POLL_MAX_MS);

    return () => {
      stopped = true;
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [
    checkoutModalOpen,
    checkoutOrderId,
    checkoutMovie,
    checkoutPlan,
    selectedPassPlan.days,
    checkoutPhone,
    isEn,
    verifyOrderStatusOnce,
  ]);

  const handleOptionalMemberSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = memberInput.trim();
    const key = buildMemberKey(cleanId);
    if (!key) {
      setMemberStatusMsg(
        isEn
          ? "Optional: enter your phone or email to save paid videos long-term."
          : "Ni ya hiari: weka namba ya simu au email ili kuhifadhi video zako ulizolipia."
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
      vipPassExpiresAt: memberAccount?.vipPassExpiresAt,
      vipPassPlan: memberAccount?.vipPassPlan,
      updatedAt: Date.now(),
    };

    setMemberAccount(newAcc);
    saveMemberAccount(newAcc);
    setPaidVideoIds(mergedIds);
    savePaidVideos(mergedIds);
    vaults[key] = mergedIds;
    saveMemberVaults(vaults);
    setCheckoutPhone(cleanId);
    setMemberInput("");
    setMemberStatusMsg(
      isEn
        ? `Signed in (${cleanId}). Up to 2 devices allowed.`
        : `Umeingia (${cleanId}). Hadi vifaa 2 vinaruhusiwa.`
    );
  };

  const handleOptionalMemberSignOut = () => {
    setMemberAccount(null);
    saveMemberAccount(null);
    setMemberStatusMsg(
      isEn ? "Signed out." : "Umetoka kwenye akaunti ya hiari."
    );
  };

  const resetAdultPrompt = (seedOffset: number) => {
    setAgeInput("");
    setMathInput("");
    setCommunityAnswer("");
    setAdultGuardError("");
    setIsUnderAgeBlocked(false);
    refreshQuestions(seedOffset);
  };

  const openMovieDirectly = async (movie: MovieItem) => {
    stopPaymentVerification();
    setPaymentNotice("");
    setDeviceLockNotice("");
    const movieIdStr = String(movie.id);
    const isPaid = isPaidAccess(movie.access);
    const alreadyUnlocked =
      !isPaid ||
      hasActiveVipPass ||
      paidVideoIds.includes(movieIdStr) ||
      Boolean(verifiedStreamUrls[movieIdStr]);

    if (isPaid && alreadyUnlocked) {
      const okDevice = await checkTwoDeviceLimit(movieIdStr);
      if (!okDevice) return;
    }

    loadedSourceRef.current = "";
    setSelectedMovie(movie);
    setActiveEpisodeUrl(movie.episodes?.[0]?.url || "");
    setPlayerMode(
      isPaid && !alreadyUnlocked && movie.teaserUrl ? "TEASER" : "MAIN"
    );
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
    void openMovieDirectly(movie);
  };

  const openVipCheckoutModal = (
    movie: MovieItem,
    defaultPlan: VipPlanType = "WEEK"
  ) => {
    const existingOrder = paymentOrders[String(movie.id)];
    setCheckoutMovie(movie);
    setCheckoutPlan(defaultPlan);
    if (defaultPlan !== "MOVIE") {
      const found = VIP_PASS_PLANS.find((p) => p.id === defaultPlan);
      if (found) setSelectedPassPlan(found);
    }
    setCheckoutOrderId("");
    setCheckoutUrl(existingOrder?.checkoutUrl || "");
    setCheckoutStatus("");
    setCheckoutError("");
    setCheckoutSubmitting(false);
    setCheckoutModalOpen(true);
  };

  const handleSubmitPalmPesaCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutMovie) return;
    setCheckoutError("");
    setCheckoutStatus("");
    setCheckoutUrl("");

    const normalizedPhone = normalizePhoneTz(checkoutPhone);
    if (!/^255\d{9}$/.test(normalizedPhone)) {
      setCheckoutError(
        isEn
          ? "Enter a valid TZ number (e.g. 0712345678 or 255712345678)."
          : "Weka namba sahihi ya TZ (mfano 0712345678 au 255712345678)."
      );
      return;
    }

    const moviePrice = parseExactPrice(checkoutMovie.price) || 1000;
    const isPass = checkoutPlan !== "MOVIE";
    const amount = isPass ? selectedPassPlan.amount : moviePrice;
    const planDays = isPass ? selectedPassPlan.days : 0;

    setCheckoutSubmitting(true);
    setCheckoutStatus(
      isEn
        ? "Sending USSD prompt via PalmPesa..."
        : "Inatuma ombi la malipo PalmPesa..."
    );

    try {
      const res = await fetch("/api/payments/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: normalizedPhone,
          postId: String(checkoutMovie.id),
          planType: checkoutPlan,
          planDays,
          amount,
          deviceId: getOrCreateDeviceId(),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        orderId?: string;
        checkoutUrl?: string;
        error?: string;
      };

      if (!res.ok || !data?.orderId) {
        setCheckoutSubmitting(false);
        setCheckoutError(
          String(
            data?.error ||
              (isEn
                ? "Could not start payment. Try again."
                : "Imeshindwa kuanzisha malipo. Jaribu tena.")
          )
        );
        return;
      }

      const nextCheckoutUrl = String(data?.checkoutUrl || "").trim();
      const idStr = String(checkoutMovie.id);
      const order: PendingPaymentOrder = {
        orderId: String(data.orderId),
        customerRef: normalizedPhone,
        amount,
        planType: checkoutPlan,
        planDays,
        checkoutUrl: nextCheckoutUrl || undefined,
        updatedAt: Date.now(),
      };

      setPaymentOrders((prev) => {
        const next = { ...prev, [idStr]: order };
        savePaymentOrders(next);
        return next;
      });

      setCheckoutUrl(nextCheckoutUrl);
      setCheckoutOrderId(String(data.orderId));
      setCheckoutStatus(
        nextCheckoutUrl
          ? isEn
            ? "Request created! Enter PIN on phone or open the payment link below."
            : "Ombi limeundwa! Weka PIN kwenye simu au fungua link ya malipo hapa chini."
          : isEn
          ? "PIN prompt initiated! Approve on your phone to unlock VIP access."
          : "Tumeanzisha ombi la PIN kwenye simu yako. Thibitisha ili kufungua VIP."
      );
    } catch {
      setCheckoutSubmitting(false);
      setCheckoutError(
        isEn
          ? "Network error. Check connection and retry."
          : "Tatizo la mtandao. Kagua intaneti kisha jaribu tena."
      );
    }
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
          ? "Please enter your real age in numbers (18+)."
          : "Weka umri wako halisi kwa namba (18+)."
      );
      return;
    }

    if (parsedAge < 18) {
      setIsUnderAgeBlocked(true);
      setAdultUnlocked(false);
      setAdultGuardError(
        isEn ? "Access locked: under 18." : "Imefungwa: chini ya miaka 18."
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
        isEn ? "Incorrect math answer." : "Jibu la hesabu si sahihi."
      );
      setMathInput("");
      return;
    }

    if (communityAnswer !== "RIGHT") {
      setAdultGuardError(
        isEn
          ? "Choose the answer that protects children."
          : "Chagua jibu linalolinda watoto."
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
    if (targetMovie) void openMovieDirectly(targetMovie);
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
        isEn ? "Please type your message." : "Andika ujumbe wako."
      );
      return;
    }

    const subj =
      messageSubject.trim() ||
      (isEn ? `${siteTitle} Support` : `Msaada ${siteTitle}`);
    const fullBody = formattedMessageBody();

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard
        .writeText(`To: ${cleanSupportEmail}\nSubject: ${subj}\n\n${fullBody}`)
        .catch(() => {});
    }

    setContactFeedback(
      isEn
        ? `Copied for ${cleanSupportEmail}. Use Open Gmail ↗ or Mail App.`
        : `Imenakiliwa kwa ${cleanSupportEmail}. Tumia Gmail au App ya Email.`
    );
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
  const verifiedStreamUrl = activeMovie
    ? verifiedStreamUrls[activeMovieIdStr]
    : undefined;

  const isCurrentMoviePaid = activeMovie
    ? isPaidAccess(activeMovie.access)
    : false;
  const isCurrentMovieUnlocked = activeMovie
    ? !isCurrentMoviePaid ||
      hasActiveVipPass ||
      paidVideoIds.includes(activeMovieIdStr) ||
      Boolean(verifiedStreamUrl)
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
        : verifiedStreamUrl ||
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
    const shouldAutoPlay = autoPlayRequested || Boolean(verifiedStreamUrl);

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
        const opts: QualityOption[] = [{ level: -1, label: "Auto" }];
        levels.forEach((lvl, idx) => {
          opts.push({
            level: idx,
            label:
              lvl.height && lvl.height >= 2160
                ? "4K"
                : lvl.height
                ? `${lvl.height}p`
                : `${Math.max(100, Math.round((lvl.bitrate || 0) / 1000))}kbps`,
            height: lvl.height,
          });
        });
        setQualityOptions(opts.length > 1 ? opts : FALLBACK_QUALITY_BUTTONS);

        const matchedIdx = matchPresetLevel(levels, preferredLabel);
        hls.currentLevel = matchedIdx;
        hls.loadLevel = matchedIdx;
        setSelectedQualityLevel(matchedIdx);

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
  }, [activeVideoSrc, playTick, autoPlayRequested, verifiedStreamUrl]);

  const handleQualityButtonClick = (opt: QualityOption) => {
    setSelectedQualityLevel(opt.level);
    setSelectedQualityLabel(opt.label);
    savePreferredQuality(opt.label);

    if (hlsInstanceRef.current) {
      hlsInstanceRef.current.currentLevel = opt.level;
      hlsInstanceRef.current.loadLevel = opt.level;
    }

    if (videoElementRef.current && videoElementRef.current.paused) {
      videoElementRef.current.play().catch(() => {});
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
                  {hasActiveVipPass && (
                    <span className="rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-2 py-0.5 text-[9px] font-black text-black">
                      VIP · {remainingPassLabel}
                    </span>
                  )}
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
                    ? "Up to 2 devices (Phone + PC) per account."
                    : "Hadi vifaa 2 (Simu + PC) kwa akaunti moja."}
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
                      ? "Phone or email (optional)"
                      : "Simu au email (hiari)"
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

          {deviceLockNotice && (
            <div className="rounded-xl border border-rose-500/50 bg-rose-950/60 px-3.5 py-2.5 text-xs font-bold text-rose-200 flex items-center justify-between gap-2">
              <span>🔒 {deviceLockNotice}</span>
              <button
                type="button"
                onClick={() => setDeviceLockNotice("")}
                className="text-[11px] underline cursor-pointer shrink-0"
              >
                ✕
              </button>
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
                    loadedSourceRef.current = "";
                    setSelectedMovie(null);
                    setPaymentNotice("");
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
                  className={`relative z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 bg-gradient-to-r ${
                    darkMode
                      ? "border-amber-500/45 from-amber-500/15 via-orange-500/10 to-zinc-900 text-amber-100"
                      : "border-amber-600/45 from-amber-100 via-orange-50 to-[#f7f6f2] text-amber-950"
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-black text-amber-400">
                      ✦{" "}
                      {isEn
                        ? "VIP Passes & Single Movie"
                        : "Vifurushi vya VIP & Filamu Hii"}
                    </p>
                    <p className="text-[11px]">
                      {isEn
                        ? "Day 1,500 · Week 5,000 · Month 15,000 TZS (All VIP, 2 devices)."
                        : "Siku 1,500 · Wiki 5,000 · Mwezi 15,000 TZS (VIP zote, vifaa 2)."}
                    </p>
                    {verifyingMovieId === activeMovieIdStr && (
                      <p className="text-[11px] font-semibold text-amber-300">
                        {isEn
                          ? "Checking payment status..."
                          : "Tunakagua malipo..."}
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
                      onClick={() => openVipCheckoutModal(activeMovie, "MONTH")}
                      className="rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 py-2 text-xs font-black text-black hover:brightness-110 transition cursor-pointer shadow-sm"
                    >
                      ✦ {isEn ? "Plans (Day/Week/Month)" : "Vifurushi"}
                    </button>

                    <button
                      type="button"
                      onClick={() => openVipCheckoutModal(activeMovie, "MOVIE")}
                      className="rounded-xl border border-amber-400/70 bg-amber-500/15 px-3.5 py-2 text-xs font-extrabold text-amber-300 hover:bg-amber-500/25 transition cursor-pointer"
                    >
                      {currentMoviePriceTzs > 0
                        ? isEn
                          ? `This Title ${currentMoviePriceTzs.toLocaleString()} TZS`
                          : `Filamu Hii ${currentMoviePriceTzs.toLocaleString()} TZS`
                        : isEn
                        ? "Pay VIP"
                        : "Lipia VIP"}
                    </button>

                    {pendingOrder && (
                      <button
                        type="button"
                        onClick={() => {
                          setVerifyingMovieId(activeMovieIdStr);
                          void verifyOrderStatusOnce(
                            activeMovie,
                            pendingOrder.orderId,
                            pendingOrder.planType || "MOVIE",
                            pendingOrder.planDays || 0,
                            pendingOrder.customerRef
                          ).then((unlocked) => {
                            if (!unlocked) {
                              setVerifyingMovieId("");
                              setPaymentNotice(
                                isEn
                                  ? "Still pending. Verify webhook."
                                  : "Bado haijaingia. Hakiki webhook."
                              );
                            }
                          });
                        }}
                        className="rounded-xl border border-emerald-400/60 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition cursor-pointer"
                      >
                        {isEn ? "Check Now" : "Kagua Sasa"}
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

              {activeMovie.episodes && activeMovie.episodes.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-amber-400">
                      Episodes ({activeMovie.episodes.length})
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {activeMovie.episodes.map((ep, idx) => {
                      const isEpActive =
                        playerMode === "EPISODE" && activeEpisodeUrl === ep.url;
                      return (
                        <button
                          key={ep.id || `${ep.title}_${idx}`}
                          type="button"
                          onClick={() => {
                            if (isCurrentMoviePaid && !isCurrentMovieUnlocked) {
                              openVipCheckoutModal(activeMovie, "WEEK");
                              return;
                            }
                            setActiveEpisodeUrl(ep.url);
                            setPlayerMode("EPISODE");
                            setAutoPlayRequested(true);
                            setPlayTick((prev) => prev + 1);
                          }}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                            isEpActive
                              ? "bg-amber-500 text-black"
                              : darkMode
                              ? "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                              : "bg-[#e6e2d8] text-zinc-900 hover:bg-[#ddd8cc]"
                          }`}
                        >
                          {ep.title || `Episode ${idx + 1}`}
                        </button>
                      );
                    })}
                  </div>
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
          </section>
        )}

        {footerAds.length > 0 && (
          <section className="space-y-2">{footerAds.map(renderAdCard)}</section>
        )}
      </main>

      {checkoutModalOpen && checkoutMovie && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setCheckoutModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-amber-500/40 bg-zinc-950 text-zinc-100 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-zinc-800 bg-gradient-to-r from-amber-500/15 via-zinc-900 to-zinc-950 px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md bg-amber-500 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-black">
                    {siteTitle}
                  </span>
                  <span className="text-[11px] font-semibold text-amber-300">
                    {isEn ? "VIP Checkout · Up to 2 Devices" : "VIP · Hadi Vifaa 2"}
                  </span>
                </div>
                <h3 className="mt-1.5 truncate text-sm font-extrabold text-white">
                  {checkoutMovie.title}
                </h3>
                <p className="text-[11px] text-zinc-400">
                  {isEn
                    ? "Day, Week & Month passes unlock all VIP titles."
                    : "Vifurushi vya Siku, Wiki na Mwezi vinafungua VIP zote."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutModalOpen(false)}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-bold text-zinc-300 hover:bg-zinc-800 cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="grid grid-cols-2 gap-2">
                {VIP_PASS_PLANS.map((plan) => {
                  const active =
                    checkoutPlan === plan.id && selectedPassPlan.id === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => {
                        setCheckoutPlan(plan.id);
                        setSelectedPassPlan(plan);
                      }}
                      className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        active
                          ? "border-amber-400 bg-amber-500/20 text-white ring-1 ring-amber-400/40"
                          : "border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700"
                      }`}
                    >
                      <span className="text-[9px] font-black uppercase text-amber-300">
                        {isEn ? plan.badgeEn : plan.badgeSw}
                      </span>
                      <p className="text-[11px] font-bold">
                        {isEn ? plan.labelEn : plan.labelSw}
                      </p>
                      <p className="text-xs font-black text-amber-400">
                        {plan.amount.toLocaleString()} TZS
                      </p>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setCheckoutPlan("MOVIE")}
                  className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                    checkoutPlan === "MOVIE"
                      ? "border-amber-400 bg-amber-500/20 text-white ring-1 ring-amber-400/40"
                      : "border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700"
                  }`}
                >
                  <span className="text-[9px] font-black uppercase text-emerald-300">
                    {isEn ? "Single" : "Kipande"}
                  </span>
                  <p className="text-[11px] font-bold">
                    {isEn ? "This Title Only" : "Filamu Hii Tu"}
                  </p>
                  <p className="text-xs font-black text-amber-400">
                    {(
                      parseExactPrice(checkoutMovie.price) || 1000
                    ).toLocaleString()}{" "}
                    TZS
                  </p>
                </button>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-zinc-400">
                  <span>
                    {isEn
                      ? "Supported Networks (TZ)"
                      : "Mitandao Inayokubaliwa (TZ)"}
                  </span>
                  <span className="text-emerald-400 font-semibold">
                    {isEn ? "Auto USSD" : "USSD Moja kwa Moja"}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { name: "M-Pesa", tag: "Voda", bg: "#E60000", fg: "#FFFFFF" },
                    {
                      name: "Airtel Money",
                      tag: "Airtel",
                      bg: "#FF0000",
                      fg: "#FFFFFF",
                    },
                    {
                      name: "Mixx by Yas",
                      tag: "Yas",
                      bg: "#FFD100",
                      fg: "#111827",
                    },
                    {
                      name: "HaloPesa",
                      tag: "Halo",
                      bg: "#F26522",
                      fg: "#FFFFFF",
                    },
                  ].map((net) => (
                    <div
                      key={net.name}
                      className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 px-2.5 py-2"
                    >
                      <span
                        className="inline-flex h-6 w-11 shrink-0 items-center justify-center rounded-md text-[10px] font-black tracking-tight"
                        style={{ backgroundColor: net.bg, color: net.fg }}
                      >
                        {net.tag}
                      </span>
                      <span className="truncate text-[11px] font-semibold text-zinc-200">
                        {net.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handleSubmitPalmPesaCheckout} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    {isEn
                      ? "Mobile Money Number (Account ID for 2 devices)"
                      : "Namba ya Simu (Kitambulisho cha vifaa 2)"}
                  </label>
                  <input
                    type="tel"
                    value={checkoutPhone}
                    onChange={(e) => setCheckoutPhone(e.target.value)}
                    placeholder="07XXXXXXXX au 2557XXXXXXXX"
                    disabled={checkoutSubmitting}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {checkoutStatus && (
                  <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                    {checkoutStatus}
                  </p>
                )}

                {checkoutError && (
                  <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300 flex items-center justify-between gap-2">
                    <span>{checkoutError}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutError("");
                        setCheckoutOrderId("");
                        setCheckoutSubmitting(false);
                      }}
                      className="rounded border border-red-400/40 px-2 py-0.5 text-[11px] font-bold text-red-200 hover:bg-red-500/20 cursor-pointer shrink-0"
                    >
                      {isEn ? "Retry" : "Jaribu Tena"}
                    </button>
                  </div>
                )}

                {checkoutUrl && (
                  <a
                    href={checkoutUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-xl border border-amber-400/60 bg-amber-500/15 px-3.5 py-2.5 text-center text-xs font-black text-amber-300 hover:bg-amber-500/25 transition"
                  >
                    {isEn ? "Open Payment Link ↗" : "Fungua Link ya Malipo ↗"}
                  </a>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={checkoutSubmitting}
                    className="flex-1 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-2.5 text-xs font-black text-black hover:brightness-110 disabled:opacity-60 cursor-pointer"
                  >
                    {checkoutSubmitting
                      ? isEn
                        ? "Waiting for PIN..."
                        : "Thibitisha PIN kwenye simu..."
                      : checkoutPlan === "MOVIE"
                      ? isEn
                        ? `Pay ${(
                            parseExactPrice(checkoutMovie.price) || 1000
                          ).toLocaleString()} TZS`
                        : `Lipia ${(
                            parseExactPrice(checkoutMovie.price) || 1000
                          ).toLocaleString()} TZS`
                      : isEn
                      ? `Pay ${selectedPassPlan.amount.toLocaleString()} TZS (${selectedPassPlan.days}d)`
                      : `Lipia ${selectedPassPlan.amount.toLocaleString()} TZS (Siku ${selectedPassPlan.days})`}
                  </button>

                  {checkoutOrderId && (
                    <button
                      type="button"
                      onClick={() =>
                        void verifyOrderStatusOnce(
                          checkoutMovie,
                          checkoutOrderId,
                          checkoutPlan,
                          checkoutPlan === "MOVIE" ? 0 : selectedPassPlan.days,
                          checkoutPhone
                        )
                      }
                      className="rounded-xl border border-emerald-400/60 bg-emerald-500/15 px-3 py-2.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                    >
                      {isEn ? "Check Now" : "Kagua Sasa"}
                    </button>
                  )}
                </div>

                <p className="text-center text-[10px] text-zinc-500">
                  {isEn
                    ? "Instant unlock after PIN confirmation · Movie Kitonga"
                    : "Kufunguka papo hapo baada ya PIN · Movie Kitonga"}
                </p>
              </form>
            </div>
          </div>
        </div>
      )}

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
              <input
                type="email"
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="you@example.com"
                className={`w-full rounded-lg border px-3 py-2 text-xs ${
                  darkMode
                    ? "border-zinc-800 bg-zinc-900 text-white"
                    : "border-[#d4cfc4] bg-white text-zinc-900"
                }`}
              />
              <input
                type="text"
                value={messageSubject}
                onChange={(e) => setMessageSubject(e.target.value)}
                placeholder={isEn ? "Subject" : "Mada"}
                className={`w-full rounded-lg border px-3 py-2 text-xs ${
                  darkMode
                    ? "border-zinc-800 bg-zinc-900 text-white"
                    : "border-[#d4cfc4] bg-white text-zinc-900"
                }`}
              />
              <textarea
                rows={4}
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                placeholder={isEn ? "Write your message..." : "Andika ujumbe..."}
                className={`w-full rounded-lg border px-3 py-2 text-xs ${
                  darkMode
                    ? "border-zinc-800 bg-zinc-900 text-white"
                    : "border-[#d4cfc4] bg-white text-zinc-900"
                }`}
              />
              {contactFeedback && (
                <p className="text-[11px] font-semibold text-emerald-300">
                  {contactFeedback}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                  <a
                    href={buildGmailComposeHref(
                      cleanSupportEmail,
                      messageSubject.trim() || `${siteTitle} Support`,
                      formattedMessageBody()
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-300"
                  >
                    Open Gmail ↗
                  </a>
                  <a
                    href={buildMailtoHref(
                      cleanSupportEmail,
                      messageSubject.trim() || `${siteTitle} Support`,
                      formattedMessageBody()
                    )}
                    className="rounded-lg border border-zinc-700 px-3 py-1.5 text-[11px] font-semibold"
                  >
                    Mail App
                  </a>
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-extrabold text-black cursor-pointer"
                >
                  ✉ {isEn ? "Send" : "Tuma"}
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
                className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="text-xs leading-relaxed">
              {siteTitle} —{" "}
              {isEn ? "Global streaming platform." : "Jukwaa la filamu."}
            </p>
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
            <p className="font-bold">{siteTitle}</p>
            <div className="flex flex-wrap gap-3 text-[11px]">
              <button
                type="button"
                onClick={() => setActiveLegalModal("PRIVACY")}
                className="hover:text-amber-400 cursor-pointer"
              >
                {isEn ? "Privacy Policy" : "Sera ya faragha"}
              </button>
              <button
                type="button"
                onClick={() => setActiveLegalModal("TERMS")}
                className="hover:text-amber-400 cursor-pointer"
              >
                {isEn ? "Terms of Use" : "Masharti ya matumizi"}
              </button>
              <button
                type="button"
                onClick={() => setActiveLegalModal("HELP")}
                className="hover:text-amber-400 cursor-pointer"
              >
                {isEn ? "Help Center" : "Kituo cha msaada"}
              </button>
            </div>
          </div>

          {hasSupportEmail && (
            <div className="flex items-center gap-2">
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
                {emailCopied ? "✓" : isEn ? "Copy" : "Nakili"}
              </button>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
