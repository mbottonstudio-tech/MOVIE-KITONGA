"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import MovieEngagementBox, {
  EngagementStatsSnapshot,
  formatShortCount,
  getBaseMovieViews,
} from "./components/MovieEngagementBox";

type EpisodeItem = {
  id?: string;
  title?: string;
  url?: string;
  access?: "Free" | "VIP" | string;
  price?: string | number;
  paymentLink?: string;
  group?: string;
  pack?: string;
  packName?: string;
};

type MovieItem = {
  id: string | number;
  title: string;
  category?: string;
  season?: string;
  year?: string | number;
  quality?: string;
  access?: string;
  price?: string | number;
  paymentLink?: string;
  description?: string;
  videoUrl?: string;
  teaserUrl?: string;
  embedUrl?: string;
  downloadUrl?: string;
  fileName?: string;
  poster?: string;
  status?: string;
  views?: number;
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
  packKey?: string;
  updatedAt: number;
};

type MemberAccount = {
  identifier: string;
  memberKey: string;
  paidIds: string[];
  paidPacks?: string[];
  updatedAt: number;
};

type LegalModalType = "PRIVACY" | "TERMS" | "HELP" | null;

type ActiveEpisodeState = {
  index: number;
  title: string;
  rawUrl: string;
  packKey: string;
  priceTzs: number;
  paymentLink: string;
};

const STORAGE_KEYS = [
  "movie_kitonga_posts_v1",
  "movie_kitonga_movies_v1",
  "movie_kitonga_content_v1",
  "posts",
  "movies",
];

const SETTINGS_STORAGE_KEY = "movie_kitonga_settings_v1";
const ADULT_ROTATION_KEY = "movie_kitonga_adult_rotation_v1";
const ADULT_SESSION_KEY = "movie_kitonga_adult_18_ok_v1";
const PAID_VIDEOS_KEY = "movie_kitonga_paid_videos_v1";
const PAID_PACKS_KEY = "movie_kitonga_paid_packs_v1";
const PAYMENT_ORDERS_KEY = "movie_kitonga_payment_orders_v1";
const MEMBER_ACCOUNT_KEY = "movie_kitonga_member_account_v1";
const MEMBER_VAULTS_KEY = "movie_kitonga_member_vaults_v1";

const DEFAULT_LOGO_PATH = "https://media.moviekitonga.com/images/logo.png";
const SUPPORT_EMAIL = "info@moviekitonga.com";
const R2_PUBLIC_BASE =
  "https://pub-3d52ab6bb2054a93938d8590a1bcf64b.r2.dev";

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
    rightEn:
      "To confirm the viewer is an adult (18+) with clear judgment.",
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
  const clean = (access || "").trim().toLowerCase();
  if (!clean) return false;
  if (
    clean === "free" ||
    clean === "bure" ||
    clean === "bure (free)" ||
    clean.startsWith("free") ||
    clean.startsWith("bure")
  ) {
    return false;
  }
  return clean === "vip" || clean === "paid" || clean.includes("vip");
}

function parseExactPrice(price?: string | number): number {
  const numeric = Number(String(price ?? "").replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(numeric) || numeric < 100) {
    return 2000;
  }
  return Math.round(numeric);
}

function resolveDirectPaymentLink(
  movie?: MovieItem | null,
  overrideLink?: string
): string {
  const raw = String(overrideLink || movie?.paymentLink || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  return `https://${raw}`;
}

function buildEpisodePackKey(
  movieId: string | number,
  ep: EpisodeItem,
  index: number
): string {
  const rawGroup = String(ep.group || ep.packName || ep.pack || "")
    .trim()
    .toLowerCase();
  if (rawGroup) {
    return `${String(movieId)}::pack::${rawGroup}`;
  }
  const epId = String(ep.id || `ep_${index + 1}`)
    .trim()
    .toLowerCase();
  return `${String(movieId)}::ep::${epId}`;
}

function formatCategoryLabel(cat: string | undefined, isEn: boolean): string {
  const raw = (cat || "Single movie").trim();
  const lower = raw.toLowerCase();
  if (lower === "single movie") return isEn ? "Single Movie" : "Filamu Moja";
  if (lower === "season") return isEn ? "Season" : "Season";
  if (lower === "bongo movie") return isEn ? "Bongo Movie" : "Bongo Movie";
  if (lower === "simulizi") return isEn ? "Audio Story" : "Simulizi";
  if (lower === "cartoon") return isEn ? "Cartoon" : "Cartoon";
  if (isAdultCategory(raw)) return isEn ? "Adults 18+" : "Wakubwa 18+";
  return raw;
}

function getSyncedMovieViews(movie: MovieItem): number {
  const idStr = String(movie.id);
  const baseViews = getBaseMovieViews(idStr, movie.title, movie.category);
  const postViews = Math.max(0, Math.floor(Number(movie.views) || 0));
  if (typeof window === "undefined") return Math.max(baseViews, postViews);

  try {
    const raw = localStorage.getItem(`movie_kitonga_engagement_${idStr}`);
    if (!raw) return Math.max(baseViews, postViews);
    const parsed = JSON.parse(raw);
    const savedViews =
      typeof parsed?.views === "number" && Number.isFinite(parsed.views)
        ? Math.max(0, Math.floor(parsed.views))
        : 0;
    const safeSaved = savedViews > 1_000_000 ? baseViews : savedViews;
    return Math.max(baseViews, postViews, safeSaved);
  } catch {
    return Math.max(baseViews, postViews);
  }
}

const DEFAULT_SETTINGS: SiteSettings = {
  siteName: "MOVIE KITONGA",
  tagline: "Movies, Seasons, Stories & Cartoons",
  siteLogo: DEFAULT_LOGO_PATH,
  language: "en",
  customAdsEnabled: true,
  customAds: [],
};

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

function normalizeMovies(raw: unknown): MovieItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object")
    )
    .filter((item) => {
      const status = String(item.status || "PUBLISHED").toUpperCase();
      return status !== "PRIVATE" && status !== "DRAFT";
    })
    .map((item, idx) => ({
      id: (item.id as string | number) ?? `movie_${idx + 1}`,
      title: String(item.title || item.name || "Untitled"),
      category: String(item.category || "Single movie"),
      season: String(item.season || "Season 1"),
      year: (item.year as string | number) ?? "2026",
      quality: "4K",
      access: String(item.access || "Free"),
      price: (item.price as string | number) ?? "TZS 2,000",
      paymentLink: String(item.paymentLink || ""),
      description: String(item.description || ""),
      videoUrl: String(item.videoUrl || item.url || ""),
      teaserUrl: String(item.teaserUrl || ""),
      embedUrl: String(item.embedUrl || ""),
      downloadUrl: String(item.downloadUrl || item.videoUrl || item.url || ""),
      fileName: String(item.fileName || ""),
      poster: String(item.poster || item.thumbnail || item.image || ""),
      status: String(item.status || "PUBLISHED"),
      views: Number(item.views) || 0,
      episodes: Array.isArray(item.episodes)
        ? (item.episodes as EpisodeItem[])
        : [],
    }));
}

function writeMoviesToStorage(list: MovieItem[]) {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(list);
  for (const key of STORAGE_KEYS) {
    try {
      localStorage.setItem(key, serialized);
    } catch {}
  }
}

function readMoviesFromStorage(): MovieItem[] {
  if (typeof window === "undefined") return [];
  for (const key of STORAGE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.movies)
        ? parsed.movies
        : Array.isArray(parsed?.posts)
        ? parsed.posts
        : null;
      if (Array.isArray(list)) {
        return normalizeMovies(list);
      }
    } catch {}
  }
  return [];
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

function loadPaidPacks(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(PAID_PACKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function savePaidPacks(packs: string[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PAID_PACKS_KEY, JSON.stringify(packs));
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
    if (!parsed || typeof parsed !== "object" || !parsed.memberKey) {
      return null;
    }
    return {
      identifier: String(parsed.identifier || ""),
      memberKey: String(parsed.memberKey),
      paidIds: Array.isArray(parsed.paidIds) ? parsed.paidIds.map(String) : [],
      paidPacks: Array.isArray(parsed.paidPacks)
        ? parsed.paidPacks.map(String)
        : [],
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
    try {
      const encoded = encodeURI(decodeURI(candidate));
      return encoded.replace(/#/g, "%23");
    } catch {
      return candidate.replace(/#/g, "%23");
    }
  }

  const cleanKey = candidate.replace(/^\/+/, "");
  try {
    const encodedKey = encodeURI(decodeURI(cleanKey)).replace(/#/g, "%23");
    return `${R2_PUBLIC_BASE}/${encodedKey}`;
  } catch {
    return `${R2_PUBLIC_BASE}/${encodeURIComponent(cleanKey)}`;
  }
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
  try {
    return `${R2_PUBLIC_BASE}/${encodeURI(decodeURI(cleanKey)).replace(
      /#/g,
      "%23"
    )}`;
  } catch {
    return `${R2_PUBLIC_BASE}/${encodeURIComponent(cleanKey)}`;
  }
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

function detectClientVpnHeuristics(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const lang = (navigator.language || "").toLowerCase();
    const isEastAfricaZone =
      tz.includes("Dar_es_Salaam") ||
      tz.includes("Nairobi") ||
      tz.includes("Kampala") ||
      tz.includes("Kigali") ||
      tz.includes("Africa/Dar_es_Salaam");
    const looksLikeSwahiliLocale =
      lang.startsWith("sw") ||
      (navigator.languages || []).some((l) => l.toLowerCase().startsWith("sw"));

    if (looksLikeSwahiliLocale && tz && !isEastAfricaZone) {
      const suspiciousZones = [
        "America/",
        "Europe/",
        "Asia/",
        "Australia/",
        "Pacific/",
      ];
      if (suspiciousZones.some((prefix) => tz.startsWith(prefix))) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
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
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [playerMode, setPlayerMode] = useState<"MAIN" | "TEASER" | "EPISODE">(
    "MAIN"
  );
  const [activeEpisode, setActiveEpisode] = useState<ActiveEpisodeState | null>(
    null
  );
  const [teaserEndedLock, setTeaserEndedLock] = useState(false);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [emailCopied, setEmailCopied] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [senderEmail, setSenderEmail] = useState("");
  const [messageSubject, setMessageSubject] = useState("");
  const [messageBody, setMessageBody] = useState("");
  const [contactFeedback, setContactFeedback] = useState("");
  const [isDownloading, setIsDownloading] = useState(false);
  const [viewsMap, setViewsMap] = useState<Record<string, number>>({});
  const [paidVideoIds, setPaidVideoIds] = useState<string[]>([]);
  const [paidPackKeys, setPaidPackKeys] = useState<string[]>([]);
  const [paymentOrders, setPaymentOrders] = useState<
    Record<string, PendingPaymentOrder>
  >({});
  const [autoUnlockedUrls, setAutoUnlockedUrls] = useState<
    Record<string, string>
  >({});
  const [paidVaultOpen, setPaidVaultOpen] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState("");
  const [activeLegalModal, setActiveLegalModal] = useState<LegalModalType>(null);
  const engagementSectionRef = useRef<HTMLDivElement | null>(null);
  const lastViewSentAtRef = useRef<Record<string, number>>({});
  const lastLikeSentAtRef = useRef<Record<string, number>>({});
  const likeCycleCountRef = useRef<Record<string, number>>({});

  const [vpnDetected, setVpnDetected] = useState(false);
  const [vpnChecking, setVpnChecking] = useState(false);
  const [vpnNotice, setVpnNotice] = useState("");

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

  const sendAutoViewToServer = useCallback(
    async (movieId: string | number, force = false) => {
      const idStr = String(movieId || "").trim();
      if (!idStr) return;

      const now = Date.now();
      const prevSent = lastViewSentAtRef.current[idStr] || 0;
      if (!force && now - prevSent < 4000) return;
      lastViewSentAtRef.current[idStr] = now;

      setViewsMap((prev) => {
        const current = prev[idStr] ?? 0;
        const nextVal = current + 1;
        try {
          const storageKey = `movie_kitonga_engagement_${idStr}`;
          const existingRaw = localStorage.getItem(storageKey);
          const existing = existingRaw ? JSON.parse(existingRaw) : {};
          localStorage.setItem(
            storageKey,
            JSON.stringify({
              ...existing,
              views: nextVal,
              likes: Math.max(0, Number(existing?.likes) || 0),
            })
          );
        } catch {}
        return { ...prev, [idStr]: nextVal };
      });

      try {
        const res = await fetch("/api/engagement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ postId: idStr, action: "view" }),
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        const serverViews = Number(
          data?.views ?? data?.record?.views ?? data?.counts?.views
        );
        if (Number.isFinite(serverViews) && serverViews >= 0) {
          const cleanViews = Math.floor(serverViews);
          setViewsMap((prev) => {
            const mergedViews = Math.max(cleanViews, prev[idStr] ?? 0);
            try {
              const storageKey = `movie_kitonga_engagement_${idStr}`;
              const existingRaw = localStorage.getItem(storageKey);
              const existing = existingRaw ? JSON.parse(existingRaw) : {};
              localStorage.setItem(
                storageKey,
                JSON.stringify({
                  ...existing,
                  views: mergedViews,
                  likes: Math.max(0, Number(existing?.likes) || 0),
                })
              );
            } catch {}
            return { ...prev, [idStr]: mergedViews };
          });
        }
      } catch {}
    },
    []
  );

  // Auto-like inapishana na video: hutumwa baada ya view au kwenye mzunguko unaopishana na uchezaji
  const sendAutoLikeToServer = useCallback(
    async (movieId: string | number, force = false) => {
      const idStr = String(movieId || "").trim();
      if (!idStr) return;

      const now = Date.now();
      const prevSent = lastLikeSentAtRef.current[idStr] || 0;
      if (!force && now - prevSent < 6500) return;
      lastLikeSentAtRef.current[idStr] = now;
      likeCycleCountRef.current[idStr] =
        (likeCycleCountRef.current[idStr] || 0) + 1;

      try {
        const storageKey = `movie_kitonga_engagement_${idStr}`;
        const existingRaw = localStorage.getItem(storageKey);
        const existing = existingRaw ? JSON.parse(existingRaw) : {};
        const nextLikes = Math.max(0, Number(existing?.likes) || 0) + 1;
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            ...existing,
            views: Math.max(0, Number(existing?.views) || 0),
            likes: nextLikes,
          })
        );
      } catch {}

      try {
        const res = await fetch("/api/engagement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            postId: idStr,
            action: "like",
            cycle: likeCycleCountRef.current[idStr],
          }),
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        const serverLikes = Number(
          data?.likes ?? data?.record?.likes ?? data?.counts?.likes
        );
        if (Number.isFinite(serverLikes) && serverLikes >= 0) {
          try {
            const storageKey = `movie_kitonga_engagement_${idStr}`;
            const existingRaw = localStorage.getItem(storageKey);
            const existing = existingRaw ? JSON.parse(existingRaw) : {};
            localStorage.setItem(
              storageKey,
              JSON.stringify({
                ...existing,
                likes: Math.max(
                  Math.floor(serverLikes),
                  Number(existing?.likes) || 0
                ),
              })
            );
          } catch {}
        }
      } catch {}
    },
    []
  );

  // Wakati video inacheza, auto-like inapishana kila sekunde 12 (ikianza na sekunde 6 baada ya kuanza)
  useEffect(() => {
    if (!selectedMovie || !isVideoPlaying || vpnDetected) return;
    const movieId = selectedMovie.id;
    let intervalId: number | undefined;

    const initialDelay = window.setTimeout(() => {
      sendAutoLikeToServer(movieId);
      intervalId = window.setInterval(() => {
        sendAutoLikeToServer(movieId);
      }, 12000);
    }, 6000);

    return () => {
      window.clearTimeout(initialDelay);
      if (intervalId !== undefined) {
        window.clearInterval(intervalId);
      }
    };
  }, [selectedMovie, isVideoPlaying, vpnDetected, sendAutoLikeToServer]);

  const checkForVpn = useCallback(async (): Promise<boolean> => {
    setVpnChecking(true);
    let blocked = detectClientVpnHeuristics();

    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 3500);
      const res = await fetch("/api/vpn-check", {
        cache: "no-store",
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        if (
          data?.vpn === true ||
          data?.proxy === true ||
          data?.tor === true ||
          data?.isVpn === true ||
          data?.blocked === true
        ) {
          blocked = true;
        } else if (data?.vpn === false && data?.proxy === false) {
          blocked = false;
        }
      }
    } catch {}

    setVpnDetected(blocked);
    setVpnChecking(false);

    if (blocked) {
      setVpnNotice(
        isEn
          ? "VPN / Proxy detected! Turn off VPN to watch full videos and episodes."
          : "VPN / Proxy imegundulika! Zima VPN ili uweze kuangalia video kamili na episodes."
      );
    } else {
      setVpnNotice("");
    }

    return blocked;
  }, [isEn]);

  const refreshQuestions = useCallback((step = 1) => {
    const nextStep = bumpRotationStep(step);
    const q = buildQuestionSet(nextStep);
    setMathQuestion(q.math);
    setCommunityQuestion(q.community);
    setSwapChoices(q.swapChoices);
  }, []);

  const syncRemoteMemberVault = useCallback(
    async (memberKey: string, currentPaidIds: string[]) => {
      if (!memberKey) return;
      try {
        const res = await fetch(
          `/api/member-vault?memberKey=${encodeURIComponent(memberKey)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const payload = await res.json();
        const remoteIds: string[] = Array.isArray(payload?.paidIds)
          ? payload.paidIds.map(String)
          : [];
        const mergedIds = Array.from(new Set([...currentPaidIds, ...remoteIds]));

        setPaidVideoIds(mergedIds);
        savePaidVideos(mergedIds);

        const vaults = loadMemberVaults();
        vaults[memberKey] = mergedIds;
        saveMemberVaults(vaults);

        setMemberAccount((prev) => {
          if (!prev || prev.memberKey !== memberKey) return prev;
          const updated: MemberAccount = {
            ...prev,
            paidIds: mergedIds,
            updatedAt: Date.now(),
          };
          saveMemberAccount(updated);
          return updated;
        });

        if (mergedIds.length > remoteIds.length) {
          await fetch("/api/member-vault", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              memberKey,
              paidIds: mergedIds,
            }),
          }).catch(() => {});
        }
      } catch {}
    },
    []
  );

  const syncFromStorage = useCallback(async () => {
    const loadedSettings = loadSiteSettings();
    setSettings(loadedSettings);
    const resolvedLogo =
      resolveImageUrl(loadedSettings.siteLogo) || DEFAULT_LOGO_PATH;
    setLogoSrc(resolvedLogo);
    document.documentElement.lang = loadedSettings.language;

    const savedMember = loadMemberAccount();
    setMemberAccount(savedMember);

    let activePaidIds = loadPaidVideos();
    const activePaidPacks = Array.from(
      new Set([...loadPaidPacks(), ...(savedMember?.paidPacks || [])])
    );
    setPaidPackKeys(activePaidPacks);
    savePaidPacks(activePaidPacks);

    if (savedMember) {
      const vaults = loadMemberVaults();
      const memberSavedIds =
        vaults[savedMember.memberKey] || savedMember.paidIds || [];
      activePaidIds = Array.from(new Set([...activePaidIds, ...memberSavedIds]));
      savePaidVideos(activePaidIds);
    }
    setPaidVideoIds(activePaidIds);
    setPaymentOrders(loadPaymentOrders());

    const localMovies = readMoviesFromStorage();
    let finalMovies = localMovies;

    try {
      const res = await fetch("/api/posts", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const rawList = Array.isArray(data)
          ? data
          : Array.isArray(data?.posts)
          ? data.posts
          : Array.isArray(data?.movies)
          ? data.movies
          : [];
        const remoteMovies = normalizeMovies(rawList);
        finalMovies = remoteMovies;
        writeMoviesToStorage(remoteMovies);

        if (data?.settings && typeof data.settings === "object") {
          const serverLogo = String(data.settings.siteLogo || "").trim();
          const mergedSettings: SiteSettings = {
            ...loadedSettings,
            ...data.settings,
            siteLogo:
              serverLogo && !serverLogo.startsWith("data:")
                ? serverLogo
                : loadedSettings.siteLogo || DEFAULT_LOGO_PATH,
            language: data.settings.language === "sw" ? "sw" : "en",
            customAds: Array.isArray(data.settings.customAds)
              ? data.settings.customAds
              : loadedSettings.customAds,
          };
          setSettings(mergedSettings);
          saveSiteSettings(mergedSettings);
          setLogoSrc(
            resolveImageUrl(mergedSettings.siteLogo) || DEFAULT_LOGO_PATH
          );
          document.documentElement.lang = mergedSettings.language;
        }
      }
    } catch {}

    setMovies(finalMovies);

    setSelectedMovie((prev) => {
      if (!prev) return null;
      const updated = finalMovies.find((m) => String(m.id) === String(prev.id));
      return updated || null;
    });

    try {
      const engRes = await fetch("/api/engagement", { cache: "no-store" });
      if (engRes.ok) {
        const engData = await engRes.json();
        const records = engData?.records || {};
        setViewsMap((prev) => {
          const next: Record<string, number> = { ...prev };
          for (const m of finalMovies) {
            const key = String(m.id);
            const serverViews = Number(records?.[key]?.views) || 0;
            const localViews = getSyncedMovieViews(m);
            const merged = Math.max(serverViews, localViews, next[key] || 0);
            next[key] = merged;
            try {
              const storageKey = `movie_kitonga_engagement_${key}`;
              const existingRaw = localStorage.getItem(storageKey);
              const existing = existingRaw ? JSON.parse(existingRaw) : {};
              localStorage.setItem(
                storageKey,
                JSON.stringify({
                  ...existing,
                  views: merged,
                  likes: Math.max(
                    0,
                    Number(records?.[key]?.likes) ||
                      Number(existing?.likes) ||
                      0
                  ),
                })
              );
            } catch {}
          }
          return next;
        });
      }
    } catch {}

    if (savedMember?.memberKey) {
      syncRemoteMemberVault(savedMember.memberKey, activePaidIds);
    }
  }, [syncRemoteMemberVault]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (sessionStorage.getItem(ADULT_SESSION_KEY) === "1") {
        setAdultUnlocked(true);
      }
    } catch {}

    syncFromStorage();
    refreshQuestions(1);
    checkForVpn();

    const updateSmoke = () => {
      setMajiraSmoke(getMajiraSmoke(new Date().getHours(), darkMode));
    };
    updateSmoke();

    const smokeTimer = window.setInterval(updateSmoke, 60000);
    const syncTimer = window.setInterval(syncFromStorage, 15000);

    const handleStorageEvent = () => {
      syncFromStorage();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncFromStorage();
        checkForVpn();
      }
    };

    window.addEventListener("storage", handleStorageEvent);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(smokeTimer);
      window.clearInterval(syncTimer);
      window.removeEventListener("storage", handleStorageEvent);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [checkForVpn, darkMode, refreshQuestions, syncFromStorage]);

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

  useEffect(() => {
    if (movies.length === 0) return;

    setViewsMap((prev) => {
      const next: Record<string, number> = { ...prev };
      let changed = false;
      for (const m of movies) {
        const key = String(m.id);
        const synced = getSyncedMovieViews(m);
        if ((next[key] ?? 0) < synced) {
          next[key] = synced;
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    if (typeof window === "undefined") return;
    let pointer = 0;

    const homeTickTimer = window.setInterval(() => {
      const visibleList = filteredMovies.length > 0 ? filteredMovies : movies;
      if (visibleList.length === 0) return;

      const targetMovie = visibleList[pointer % visibleList.length];
      pointer += 1;
      if (!targetMovie) return;

      const key = String(targetMovie.id);
      setViewsMap((prev) => {
        const current = prev[key] ?? getSyncedMovieViews(targetMovie);
        const nextViews = current + 1;
        try {
          const storageKey = `movie_kitonga_engagement_${key}`;
          const existingRaw = localStorage.getItem(storageKey);
          const existing = existingRaw ? JSON.parse(existingRaw) : {};
          localStorage.setItem(
            storageKey,
            JSON.stringify({
              ...existing,
              views: nextViews,
              likes: Math.max(0, Number(existing?.likes) || 0),
            })
          );
        } catch {}
        return { ...prev, [key]: nextViews };
      });
    }, 8000);

    return () => window.clearInterval(homeTickTimer);
  }, [movies, filteredMovies]);

  const handleEngagementStatsChange = useCallback(
    (movieId: string | number, stats: EngagementStatsSnapshot) => {
      setViewsMap((prev) => {
        const key = String(movieId);
        const nextVal = Math.max(stats.views, prev[key] ?? 0);
        if (prev[key] === nextVal) return prev;
        return { ...prev, [key]: nextVal };
      });
    },
    []
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = settings.language;
    document.title = isEn
      ? `${siteTitle} — Movies, Seasons, Stories & Cartoons`
      : `${siteTitle} — Filamu, Season, Simulizi & Cartoon`;
  }, [settings.language, isEn, siteTitle]);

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
      nextPacks?: string[]
    ) => {
      savePaidVideos(nextIds);
      const finalPacks = nextPacks ?? paidPackKeys;
      savePaidPacks(finalPacks);

      if (activeAcc?.memberKey) {
        const vaults = loadMemberVaults();
        vaults[activeAcc.memberKey] = nextIds;
        saveMemberVaults(vaults);

        const updatedAcc: MemberAccount = {
          ...activeAcc,
          paidIds: nextIds,
          paidPacks: finalPacks,
          updatedAt: Date.now(),
        };
        setMemberAccount(updatedAcc);
        saveMemberAccount(updatedAcc);

        fetch("/api/member-vault", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            memberKey: activeAcc.memberKey,
            paidIds: nextIds,
            paidPacks: finalPacks,
          }),
        }).catch(() => {});
      }
    },
    [paidPackKeys]
  );

  const addPaidVideoAuto = useCallback(
    (movieId: string | number) => {
      const idStr = String(movieId);
      if (!idStr) return;
      setPaidVideoIds((prev) => {
        if (prev.includes(idStr)) return prev;
        const next = [...prev, idStr];
        persistPaidIdsForMember(next, memberAccount, paidPackKeys);
        return next;
      });
    },
    [memberAccount, paidPackKeys, persistPaidIdsForMember]
  );

  const addPaidPackAuto = useCallback(
    (packKey: string) => {
      if (!packKey) return;
      setPaidPackKeys((prev) => {
        if (prev.includes(packKey)) return prev;
        const next = [...prev, packKey];
        savePaidPacks(next);
        if (memberAccount?.memberKey) {
          const updatedAcc: MemberAccount = {
            ...memberAccount,
            paidPacks: next,
            updatedAt: Date.now(),
          };
          setMemberAccount(updatedAcc);
          saveMemberAccount(updatedAcc);
        }
        return next;
      });
    },
    [memberAccount]
  );

  const removePaidVideo = useCallback(
    (movieId: string | number) => {
      const idStr = String(movieId);
      setPaidVideoIds((prev) => {
        const next = prev.filter((item) => item !== idStr);
        persistPaidIdsForMember(next, memberAccount, paidPackKeys);
        return next;
      });
    },
    [memberAccount, paidPackKeys, persistPaidIdsForMember]
  );

  const handleOptionalMemberSignIn = async (e: React.FormEvent) => {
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
      paidPacks: paidPackKeys,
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
        ? `Signed in (${cleanId}). Your paid videos are saved for future visits.`
        : `Umejisajili/kuingia (${cleanId}). Video zako ulizolipia zimehifadhiwa kwa ajili ya siku zijazo.`
    );

    await syncRemoteMemberVault(key, mergedIds);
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
    (
      movie: MovieItem,
      amountOverride?: number,
      packKeyOverride?: string
    ): PendingPaymentOrder => {
      const idStr = String(movie.id);
      const orderKey = packKeyOverride ? `${idStr}__${packKeyOverride}` : idStr;
      const existing = paymentOrders[orderKey] || paymentOrders[idStr];
      if (existing && !amountOverride) return existing;

      const created: PendingPaymentOrder = {
        orderId: existing?.orderId || `MK_${idStr}_${Date.now()}`,
        customerRef:
          existing?.customerRef ||
          (memberAccount?.memberKey
            ? `${memberAccount.memberKey}_${idStr}`
            : `CUST_${idStr}`),
        amount: amountOverride ?? parseExactPrice(movie.price),
        packKey: packKeyOverride,
        updatedAt: Date.now(),
      };

      setPaymentOrders((prev) => {
        const next = { ...prev, [orderKey]: created };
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

  const openMovieDirectly = async (movie: MovieItem) => {
    setPaymentNotice("");
    setTeaserEndedLock(false);
    setIsVideoPlaying(false);
    const hasVpn = await checkForVpn();
    const movieIsVip = isPaidAccess(movie.access);
    const movieUnlocked =
      !movieIsVip ||
      Boolean(autoUnlockedUrls[String(movie.id)]) ||
      paidVideoIds.includes(String(movie.id));

    if (movieIsVip) {
      ensureOrderForMovie(movie);
    }

    setSelectedMovie(movie);
    setActiveEpisode(null);

    if (!movieUnlocked && movieIsVip) {
      setPlayerMode(movie.teaserUrl && !hasVpn ? "TEASER" : "MAIN");
    } else {
      setPlayerMode(hasVpn && movie.teaserUrl ? "TEASER" : "MAIN");
    }

    if (!hasVpn && (!movieIsVip || Boolean(movie.teaserUrl))) {
      sendAutoViewToServer(movie.id, true);
      window.setTimeout(() => sendAutoLikeToServer(movie.id, true), 2500);
    }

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

  const handlePayVipClick = (
    movie: MovieItem,
    amountTzs: number,
    _episodeUrl?: string,
    _episodeLabel?: string,
    customPaymentLink?: string,
    packKey?: string
  ) => {
    ensureOrderForMovie(movie, amountTzs, packKey);
    const directLink = resolveDirectPaymentLink(movie, customPaymentLink);

    if (!directLink) {
      setPaymentNotice(
        isEn
          ? "Payment link is not set for this title or pack yet."
          : "Link ya malipo haijawekwa kwenye maudhui au kundi hili bado."
      );
      return;
    }

    setPaymentNotice("");
    if (typeof window !== "undefined") {
      window.open(directLink, "_blank", "noopener,noreferrer");
    }
  };

  const handleSelectCategory = (nextCat: string) => {
    setCategory(nextCat);
    if (
      nextCat !== "Wakubwa 18+" &&
      selectedMovie &&
      isAdultCategory(selectedMovie.category)
    ) {
      setSelectedMovie(null);
      setIsVideoPlaying(false);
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

    if (
      !cleanedAge ||
      Number.isNaN(parsedAge) ||
      !Number.isFinite(parsedAge)
    ) {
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
    try {
      sessionStorage.setItem(ADULT_SESSION_KEY, "1");
    } catch {}
    setAdultGuardError("");
    const targetMovie = pendingAdultMovie;
    setPendingAdultMovie(null);
    setAgeInput("");
    setMathInput("");
    setCommunityAnswer("");
    if (targetMovie) {
      openMovieDirectly(targetMovie);
    }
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
        .writeText(
          `To: ${cleanSupportEmail}\nSubject: ${subj}\n\n${fullBody}`
        )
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

  const allPaidMovies = movies.filter((m) => paidVideoIds.includes(String(m.id)));
  const regularPaidMovies = allPaidMovies.filter(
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

  const activeMovie = selectedMovie;
  const activeMovieIdStr = activeMovie ? String(activeMovie.id) : "";
  const activeOrder = activeMovie ? paymentOrders[activeMovieIdStr] : undefined;
  const activeUnlockedUrl = activeMovie
    ? autoUnlockedUrls[activeMovieIdStr]
    : undefined;
  const activeDirectPaymentLink = resolveDirectPaymentLink(activeMovie);

  const isMovieLevelPaid = activeMovie
    ? isPaidAccess(activeMovie.access)
    : false;
  const isMovieLevelUnlocked = activeMovie
    ? !isMovieLevelPaid ||
      Boolean(activeUnlockedUrl) ||
      paidVideoIds.includes(activeMovieIdStr)
    : false;

  const isSelectedEpisodeUnlocked =
    playerMode === "EPISODE" && activeEpisode
      ? isMovieLevelUnlocked || paidPackKeys.includes(activeEpisode.packKey)
      : isMovieLevelUnlocked;

  const isCurrentContentUnlocked =
    playerMode === "EPISODE" ? isSelectedEpisodeUnlocked : isMovieLevelUnlocked;

  const currentChargeAmountTzs =
    playerMode === "EPISODE" && activeEpisode
      ? activeEpisode.priceTzs
      : activeMovie
      ? activeOrder?.amount ?? parseExactPrice(activeMovie.price)
      : 2000;

  const currentPaymentLink =
    playerMode === "EPISODE" && activeEpisode
      ? activeEpisode.paymentLink || activeDirectPaymentLink
      : activeDirectPaymentLink;

  const canPlayTeaserOnly = Boolean(
    activeMovie &&
      !isCurrentContentUnlocked &&
      playerMode === "TEASER" &&
      activeMovie.teaserUrl &&
      !vpnDetected
  );

  const heroMovie =
    activeMovie ||
    bannerCandidates[bannerIndex % Math.max(1, bannerCandidates.length)] ||
    null;

  const heroPosterSrc = resolveImageUrl(heroMovie?.poster);
  const heroHeadingText = heroMovie ? heroMovie.title : siteTitle;
  const isLongHeroTitle = heroHeadingText.length > 18;

  const isHeroPaid = heroMovie ? isPaidAccess(heroMovie.access) : false;
  const heroPriceTzs = heroMovie ? parseExactPrice(heroMovie.price) : 2000;
  const heroAccessBadgeText = isHeroPaid
    ? `VIP · ${heroPriceTzs.toLocaleString()} TZS`
    : isEn
    ? "Free"
    : "Bure";
  const heroCategoryBadgeText = formatCategoryLabel(heroMovie?.category, isEn);

  const rawVideoSource = activeMovie
    ? vpnDetected
      ? ""
      : isCurrentContentUnlocked
      ? playerMode === "EPISODE" && activeEpisode?.rawUrl
        ? activeEpisode.rawUrl
        : playerMode === "TEASER" && activeMovie.teaserUrl
        ? activeMovie.teaserUrl
        : activeUnlockedUrl ||
          activeMovie.videoUrl ||
          activeMovie.embedUrl ||
          activeMovie.fileName ||
          ""
      : canPlayTeaserOnly && !teaserEndedLock
      ? activeMovie.teaserUrl || ""
      : ""
    : "";

  const activeVideoSrc =
    activeMovie && !vpnDetected
      ? resolveR2VideoUrl(
          rawVideoSource,
          playerMode !== "EPISODE" && isCurrentContentUnlocked
            ? activeMovie.fileName
            : undefined
        )
      : "";

  const downloadTarget =
    activeMovie && isCurrentContentUnlocked && !vpnDetected
      ? playerMode === "EPISODE" && activeEpisode?.rawUrl
        ? activeEpisode.rawUrl
        : activeMovie.downloadUrl ||
          activeMovie.videoUrl ||
          activeMovie.fileName ||
          activeVideoSrc ||
          ""
      : "";

  const directDownloadUrl = resolveR2VideoUrl(
    downloadTarget,
    playerMode !== "EPISODE" && isCurrentContentUnlocked
      ? activeMovie?.fileName
      : undefined
  );
  const downloadFileName = buildMp4FileName(
    playerMode === "EPISODE" && activeEpisode?.title
      ? `${activeMovie?.title} - ${activeEpisode.title}`
      : activeMovie?.title
  );

  const handleDirectDownload = async () => {
    if (!directDownloadUrl || !isCurrentContentUnlocked || isDownloading) return;
    const hasVpn = await checkForVpn();
    if (hasVpn) return;

    setIsDownloading(true);

    const proxyDownloadUrl = `/api/download?url=${encodeURIComponent(
      directDownloadUrl
    )}&filename=${encodeURIComponent(downloadFileName)}`;

    window.location.assign(proxyDownloadUrl);

    window.setTimeout(() => {
      setIsDownloading(false);
    }, 1500);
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
                    (isEn
                      ? "Movies, Seasons, Stories & Cartoons"
                      : "Filamu, Season, Simulizi & Cartoon")}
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
                    ? "Optional Sign-In: keep your paid videos accessible even after years or on another session."
                    : "Kujisajili ni kwa hiari: hifadhi video zako ulizolipia ili zipatikane hata miaka ikipita au kwenye session nyingine."}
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
                ? "Search movies, seasons, stories..."
                : "Tafuta filamu, season, simulizi..."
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
              {
                label: isEn ? "Series / Season" : "Season",
                value: "Season",
              },
              {
                label: isEn ? "Single Movie" : "Filamu Moja",
                value: "Single movie",
              },
              {
                label: isEn ? "Bongo Movie" : "Bongo Movie",
                value: "Bongo Movie",
              },
              {
                label: isEn ? "Audio Stories" : "Simulizi",
                value: "Simulizi",
              },
              {
                label: isEn ? "Cartoons" : "Cartoon",
                value: "Cartoon",
              },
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
        {vpnDetected && (
          <section
            role="alert"
            className={`rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
              darkMode
                ? "border-rose-500/50 bg-rose-950/50 text-rose-100"
                : "border-rose-400 bg-rose-100 text-rose-950"
            }`}
          >
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-extrabold text-rose-300">
                {isEn ? "VPN / Proxy Blocked" : "VPN / Proxy Imezuiwa"}
              </p>
              <p className="text-[11px]">
                {vpnNotice ||
                  (isEn
                    ? "Turn off VPN to stream full videos and episodes."
                    : "Zima VPN ili kucheza video kamili na episodes.")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => checkForVpn()}
              disabled={vpnChecking}
              className="rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-rose-500 transition cursor-pointer shrink-0"
            >
              {vpnChecking
                ? isEn
                  ? "Checking..."
                  : "Inakagua..."
                : isEn
                ? "Recheck Network"
                : "Kagua Tena"}
            </button>
          </section>
        )}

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
                  if (category === "Wakubwa 18+") {
                    setCategory("Zote");
                  }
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
              <form
                onSubmit={handleVerifyAdultAccess}
                className="space-y-3 pt-1"
              >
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
                  {isHeroPaid ? `🔒 ${heroAccessBadgeText}` : heroAccessBadgeText}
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
                    ? "text-xl sm:text-3xl md:text-4xl leading-tight"
                    : "text-2xl sm:text-4xl md:text-5xl leading-none"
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
                    {playerMode === "EPISODE" && activeEpisode
                      ? `${isEn ? "Episode" : "Kipindi"}: ${activeEpisode.title}`
                      : playerMode === "TEASER" && !isCurrentContentUnlocked
                      ? isEn
                        ? "Playing Teaser (VIP)"
                        : "Inacheza Kionjo (VIP)"
                      : isEn
                      ? "Now Playing"
                      : "Inacheza Sasa"}
                  </span>
                  <h2 className="text-base sm:text-lg font-black">
                    {activeMovie.title}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedMovie(null);
                    setActiveEpisode(null);
                    setTeaserEndedLock(false);
                    setPaymentNotice("");
                    setIsVideoPlaying(false);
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

              {!vpnDetected && !isCurrentContentUnlocked && (
                <div
                  className={`relative z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 ${
                    darkMode
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-100"
                      : "border-amber-600/40 bg-amber-100/85 text-amber-950"
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-extrabold text-amber-400">
                      {playerMode === "EPISODE" && activeEpisode
                        ? isEn
                          ? `🔒 VIP Episode / Pack · ${activeEpisode.title}`
                          : `🔒 Kipindi / Kundi la VIP · ${activeEpisode.title}`
                        : isEn
                        ? "🔒 VIP Content · Teaser mode active"
                        : "🔒 Maudhui ya VIP · Hali ya Kionjo inatumika"}
                    </p>
                    <p className="text-[11px]">
                      {isEn
                        ? `Pay ${currentChargeAmountTzs.toLocaleString()} TZS to unlock Full video.`
                        : `Lipia ${currentChargeAmountTzs.toLocaleString()} TZS kufungua video Kamili.`}
                    </p>
                    {paymentNotice && (
                      <p className="text-[11px] font-bold text-rose-400">
                        {paymentNotice}
                      </p>
                    )}
                  </div>

                  {currentPaymentLink ? (
                    <a
                      href={currentPaymentLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        ensureOrderForMovie(
                          activeMovie,
                          currentChargeAmountTzs,
                          playerMode === "EPISODE"
                            ? activeEpisode?.packKey
                            : undefined
                        )
                      }
                      className="relative z-30 shrink-0 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-black shadow-xs hover:bg-amber-400 active:scale-[0.99] transition cursor-pointer"
                    >
                      🔒{" "}
                      {isEn
                        ? `Pay ${currentChargeAmountTzs.toLocaleString()} TZS`
                        : `Lipia ${currentChargeAmountTzs.toLocaleString()} TZS`}
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        handlePayVipClick(
                          activeMovie,
                          currentChargeAmountTzs,
                          activeEpisode?.rawUrl,
                          activeEpisode?.title,
                          currentPaymentLink,
                          playerMode === "EPISODE"
                            ? activeEpisode?.packKey
                            : undefined
                        )
                      }
                      className="relative z-30 shrink-0 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-black shadow-xs hover:bg-amber-400 active:scale-[0.99] transition cursor-pointer"
                    >
                      🔒{" "}
                      {isEn
                        ? `Pay ${currentChargeAmountTzs.toLocaleString()} TZS`
                        : `Lipia ${currentChargeAmountTzs.toLocaleString()} TZS`}
                    </button>
                  )}
                </div>
              )}

              <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
                {activeVideoSrc ? (
                  <>
                    <video
                      key={activeVideoSrc}
                      src={activeVideoSrc}
                      poster={resolveImageUrl(activeMovie.poster) || undefined}
                      controls
                      controlsList={
                        !isCurrentContentUnlocked ? "nodownload" : undefined
                      }
                      autoPlay
                      playsInline
                      preload="metadata"
                      onPlay={() => {
                        setIsVideoPlaying(true);
                        sendAutoViewToServer(activeMovie.id);
                        sendAutoLikeToServer(activeMovie.id);
                        setPlayTick((prev) => prev + 1);
                      }}
                      onPlaying={() => {
                        setIsVideoPlaying(true);
                        sendAutoViewToServer(activeMovie.id);
                      }}
                      onPause={() => {
                        setIsVideoPlaying(false);
                        sendAutoLikeToServer(activeMovie.id);
                      }}
                      onEnded={() => {
                        setIsVideoPlaying(false);
                        sendAutoLikeToServer(activeMovie.id, true);
                        if (
                          !isCurrentContentUnlocked &&
                          playerMode === "TEASER"
                        ) {
                          setTeaserEndedLock(true);
                          setPlayerMode("MAIN");
                        }
                      }}
                      className="h-full w-full object-contain"
                    />

                    {isVideoPlaying && logoSrc && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute top-3 right-3 z-20 flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-black/65 px-2.5 py-1.5 backdrop-blur-xs shadow-md"
                      >
                        <img
                          src={logoSrc}
                          alt={siteTitle}
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                          className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg object-contain"
                        />
                        <span className="text-[10px] sm:text-xs font-black tracking-wide text-amber-400">
                          {siteTitle}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center text-xs text-zinc-300">
                    <span>
                      {vpnDetected
                        ? isEn
                          ? "VPN detected. Disable VPN to play this video."
                          : "VPN imegundulika. Zima VPN ili video icheze."
                        : !isCurrentContentUnlocked
                        ? `🔒 VIP · ${currentChargeAmountTzs.toLocaleString()} TZS`
                        : isEn
                        ? "No video link."
                        : "Hakuna video."}
                    </span>
                    {!vpnDetected &&
                      !isCurrentContentUnlocked &&
                      (currentPaymentLink ? (
                        <a
                          href={currentPaymentLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            ensureOrderForMovie(
                              activeMovie,
                              currentChargeAmountTzs,
                              playerMode === "EPISODE"
                                ? activeEpisode?.packKey
                                : undefined
                            )
                          }
                          className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-black hover:bg-amber-400 transition cursor-pointer"
                        >
                          🔒{" "}
                          {isEn
                            ? `Pay ${currentChargeAmountTzs.toLocaleString()} TZS Here`
                            : `Lipia ${currentChargeAmountTzs.toLocaleString()} TZS Hapa`}
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            handlePayVipClick(
                              activeMovie,
                              currentChargeAmountTzs,
                              activeEpisode?.rawUrl,
                              activeEpisode?.title,
                              currentPaymentLink,
                              playerMode === "EPISODE"
                                ? activeEpisode?.packKey
                                : undefined
                            )
                          }
                          className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-black hover:bg-amber-400 transition cursor-pointer"
                        >
                          🔒{" "}
                          {isEn
                            ? `Pay ${currentChargeAmountTzs.toLocaleString()} TZS Here`
                            : `Lipia ${currentChargeAmountTzs.toLocaleString()} TZS Hapa`}
                        </button>
                      ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {activeMovie.teaserUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setTeaserEndedLock(false);
                        setIsVideoPlaying(false);
                        setPlayerMode("TEASER");
                        sendAutoViewToServer(activeMovie.id, true);
                        window.setTimeout(
                          () => sendAutoLikeToServer(activeMovie.id, true),
                          2000
                        );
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

                  <button
                    type="button"
                    onClick={async () => {
                      const hasVpn = await checkForVpn();
                      if (hasVpn) return;

                      if (!isMovieLevelUnlocked && isMovieLevelPaid) {
                        setTeaserEndedLock(true);
                        setPlayerMode("MAIN");
                        setActiveEpisode(null);
                        handlePayVipClick(
                          activeMovie,
                          parseExactPrice(activeMovie.price),
                          undefined,
                          undefined,
                          activeDirectPaymentLink
                        );
                        return;
                      }

                      setTeaserEndedLock(false);
                      setIsVideoPlaying(false);
                      setPlayerMode("MAIN");
                      setActiveEpisode(null);
                      sendAutoViewToServer(activeMovie.id, true);
                      window.setTimeout(
                        () => sendAutoLikeToServer(activeMovie.id, true),
                        2000
                      );
                      setPlayTick((prev) => prev + 1);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      playerMode === "MAIN" && isMovieLevelUnlocked
                        ? "bg-amber-500 text-black"
                        : !isMovieLevelUnlocked && isMovieLevelPaid
                        ? "bg-amber-500/15 text-amber-300 border border-amber-500/40 hover:bg-amber-500/25"
                        : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                    }`}
                  >
                    {!isMovieLevelUnlocked && isMovieLevelPaid
                      ? isEn
                        ? "🔒 Full (VIP)"
                        : "🔒 Kamili (VIP)"
                      : isEn
                      ? "Full"
                      : "Kamili"}
                  </button>
                </div>

                {isCurrentContentUnlocked && !vpnDetected && (
                  <button
                    type="button"
                    onClick={handleDirectDownload}
                    disabled={isDownloading || !directDownloadUrl}
                    className="inline-flex items-center justify-center rounded-lg bg-emerald-500 px-4 py-2 text-xs sm:text-sm font-semibold text-black transition hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
                  >
                    ⬇{" "}
                    {isDownloading
                      ? isEn
                        ? "Downloading..."
                        : "Inapakua..."
                      : isEn
                      ? "Download"
                      : "Pakua"}
                  </button>
                )}
              </div>

              {activeMovie.episodes && activeMovie.episodes.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {activeMovie.episodes.map((ep, index) => {
                    const epLabel =
                      ep.title || `${isEn ? "Ep" : "Kip"} ${index + 1}`;
                    const epRawUrl = String(ep.url || "").trim();
                    const epHasOwnAccess =
                      typeof ep.access === "string" &&
                      ep.access.trim().length > 0;
                    const isEpVip = epHasOwnAccess
                      ? isPaidAccess(ep.access)
                      : isMovieLevelPaid;
                    const epPackKey = buildEpisodePackKey(
                      activeMovie.id,
                      ep,
                      index
                    );
                    const isEpUnlocked =
                      !isEpVip ||
                      isMovieLevelUnlocked ||
                      paidPackKeys.includes(epPackKey);
                    const epPriceTzs =
                      ep.price !== undefined && String(ep.price).trim() !== ""
                        ? parseExactPrice(ep.price)
                        : parseExactPrice(activeMovie.price);
                    const epPayLink = resolveDirectPaymentLink(
                      activeMovie,
                      ep.paymentLink
                    );
                    const isSelectedEp =
                      playerMode === "EPISODE" &&
                      activeEpisode?.index === index;

                    return (
                      <button
                        key={ep.id || `${epLabel}-${index}`}
                        type="button"
                        onClick={async () => {
                          const hasVpn = await checkForVpn();
                          if (hasVpn) return;

                          if (isEpVip && !isEpUnlocked) {
                            setActiveEpisode({
                              index,
                              title: epLabel,
                              rawUrl: epRawUrl,
                              packKey: epPackKey,
                              priceTzs: epPriceTzs,
                              paymentLink: epPayLink,
                            });
                            setPlayerMode("EPISODE");
                            handlePayVipClick(
                              activeMovie,
                              epPriceTzs,
                              epRawUrl,
                              epLabel,
                              epPayLink,
                              epPackKey
                            );
                            return;
                          }

                          if (!epRawUrl) return;
                          setTeaserEndedLock(false);
                          setIsVideoPlaying(false);
                          setActiveEpisode({
                            index,
                            title: epLabel,
                            rawUrl: epRawUrl,
                            packKey: epPackKey,
                            priceTzs: epPriceTzs,
                            paymentLink: epPayLink,
                          });
                          setPlayerMode("EPISODE");
                          sendAutoViewToServer(activeMovie.id, true);
                          window.setTimeout(
                            () => sendAutoLikeToServer(activeMovie.id, true),
                            2000
                          );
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
                        {epLabel}
                        {isEpVip && !isEpUnlocked
                          ? ` 🔒 (${epPriceTzs.toLocaleString()})`
                          : ""}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeMovie.description && (
                <p
                  className={`text-xs leading-relaxed ${
                    darkMode ? "text-zinc-300" : "text-zinc-700"
                  }`}
                >
                  {activeMovie.description}
                </p>
              )}

              {belowPlayerAds.length > 0 && (
                <div className="space-y-2 pt-1">
                  {belowPlayerAds.map(renderAdCard)}
                </div>
              )}

              <div ref={engagementSectionRef} className="pt-2">
                <MovieEngagementBox
                  videoId={String(activeMovie.id)}
                  movieTitle={activeMovie.title}
                  category={activeMovie.category}
                  description={activeMovie.description}
                  language={settings.language}
                  externalPlayTick={playTick}
                  isVip={isMovieLevelPaid || Boolean(activeEpisode)}
                  isPaid={isCurrentContentUnlocked}
                  priceAmount={currentChargeAmountTzs}
                  paymentLink={currentPaymentLink}
                  previewUrl={resolveR2VideoUrl(activeMovie.teaserUrl)}
                  orderId={activeOrder?.orderId}
                  customerRef={activeOrder?.customerRef}
                  onVideoUnlocked={(unlockedUrl) => {
                    setTeaserEndedLock(false);
                    if (playerMode === "EPISODE" && activeEpisode?.packKey) {
                      addPaidPackAuto(activeEpisode.packKey);
                      setAutoUnlockedUrls((prev) => ({
                        ...prev,
                        [activeMovieIdStr]:
                          prev[activeMovieIdStr] || unlockedUrl,
                      }));
                    } else {
                      addPaidVideoAuto(activeMovie.id);
                      setAutoUnlockedUrls((prev) => ({
                        ...prev,
                        [activeMovieIdStr]: unlockedUrl,
                      }));
                      setPlayerMode("MAIN");
                    }
                    setPlayTick((prev) => prev + 1);
                  }}
                  onStatsChange={(stats) =>
                    handleEngagementStatsChange(activeMovie.id, stats)
                  }
                />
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
                className={`rounded-xl border p-2.5 text-xs ${
                  darkMode
                    ? "border-amber-500/35 bg-zinc-900/80 text-zinc-300"
                    : "border-[#d8d3c8] bg-[#f7f6f2] text-zinc-700"
                }`}
              >
                {regularPaidMovies.length === 0 ? (
                  <p>
                    {isEn
                      ? "No unlocked VIP videos yet. Pay for a VIP title or pack to save it here."
                      : "Bado hakuna video za VIP ulizofungua. Lipia maudhui au kundi la VIP ili yahifadhiwe hapa."}
                  </p>
                ) : (
                  <p>
                    {isEn
                      ? `You have ${regularPaidMovies.length} unlocked VIP video(s) saved below.`
                      : `Una video ${regularPaidMovies.length} za VIP zilizofunguliwa hapa chini.`}
                  </p>
                )}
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
                  const isUnlockedItem =
                    !isPaid ||
                    Boolean(autoUnlockedUrls[String(movie.id)]) ||
                    paidVideoIds.includes(String(movie.id));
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
                              ? `${!isUnlockedItem ? "🔒 " : ""}VIP · ${moviePriceTzs.toLocaleString()} TZS`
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
                  placeholder={
                    isEn ? "How can we help?" : "Tukusaidie vipi?"
                  }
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
                <p>
                  {isEn
                    ? "Adults 18+ sections use age and verification checks to protect minors and promote responsible community viewing."
                    : "Sehemu za Wakubwa 18+ hutumia uthibitisho wa umri na maswali ili kulinda watoto na kudumisha maadili ya jamii."}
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
                <p>
                  {isEn
                    ? "VIP payments unlock designated paid titles according to the displayed price and terms. Content availability, schedules, and prices may be updated from time to time."
                    : "Malipo ya VIP hufungua maudhui yaliyotengwa kulingana na bei na masharti yanayoonekana. Upatikanaji wa filamu, season, simulizi, cartoon, na bei unaweza kubadilika mara kwa mara."}
                </p>
                <p>
                  {isEn
                    ? "Viewers must meet age requirements (18+ for adult categories) and accept full responsibility for how they view content on their own devices."
                    : "Mtazamaji anapaswa kuzingatia vigezo vya umri (miaka 18+ kwa maudhui ya wakubwa) na kuwajibika na matumizi ya kifaa chake."}
                </p>
              </div>
            )}

            {activeLegalModal === "HELP" && (
              <div className="space-y-3 text-xs leading-relaxed">
                <p>
                  {isEn
                    ? `Need help with playback, VIP unlocking, downloads, or your account on ${siteTitle}? Use the guidance below or reach out to support.`
                    : `Unahitaji msaada kuhusu uchezaji wa video, kufungua VIP, kupakua, au akaunti yako kwenye ${siteTitle}? Tumia maelezo hapa chini au wasiliana nasi.`}
                </p>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>
                    {isEn
                      ? "Video not playing or buffering: check your internet connection, switch between Teaser and Full/Episode, or refresh the page."
                      : "Video haichezi au inachelewa: hakiki intaneti yako, jaribu kubadili kati ya Kionjo na Kamili/Kipindi, au refresh ukurasa."}
                  </li>
                  <li>
                    {isEn
                      ? "VIP access: complete the listed payment for the title and use the Optional Account feature if you want your unlocked list synced across sessions."
                      : "Ufikiaji wa VIP: kamilisha malipo yaliyoainishwa kwenye maudhui husika na tumia sehemu ya Akaunti (Hiari) ikiwa unataka orodha ya video zako ihifadhiwe."}
                  </li>
                  <li>
                    {isEn
                      ? "Age protection (18+): enter an age of 18 or above and answer the verification prompts accurately to access 18+ titles."
                      : "Ulinzi wa umri (18+): weka umri wa miaka 18 au zaidi na ujibu maswali ya uthibitisho kwa usahihi ili kufungua sehemu ya 18+."}
                  </li>
                </ul>
                {hasSupportEmail && (
                  <p className="font-semibold text-amber-400">
                    {isEn ? "Support Email: " : "Barua pepe ya msaada: "}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveLegalModal(null);
                        openContactBox();
                      }}
                      className="underline hover:text-amber-300 cursor-pointer"
                    >
                      {cleanSupportEmail}
                    </button>
                  </p>
                )}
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
