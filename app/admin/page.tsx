"use client";

import React, { useEffect, useMemo, useState } from "react";

type EpisodeItem = {
  id: string;
  title: string;
  url: string;
  access?: "Free" | "VIP";
  price?: string;
  paymentLink?: string;
  packName?: string;
};

type ExtraLinkType = "WATCH" | "DOWNLOAD" | "TELEGRAM" | "WHATSAPP" | "OTHER";

type ExtraLinkItem = {
  id: string;
  label: string;
  url: string;
  type: ExtraLinkType;
};

type PostCommentItem = {
  id: string;
  author: string;
  text: string;
  createdAt: string;
};

type AdminPost = {
  id: string;
  title: string;
  season: string;
  year: string;
  access: "Free" | "VIP";
  status: "PUBLISHED" | "DRAFT";
  category: string;
  paymentLink: string;
  price: string;
  poster: string;
  videoUrl: string;
  teaserUrl: string;
  extraLinks: ExtraLinkItem[];
  description: string;
  featuredTop: boolean;
  episodes: EpisodeItem[];
  createdAt: string;
  views?: number;
  likes?: number;
  comments?: PostCommentItem[];
};

type DailyStatRow = {
  date: string;
  views: number;
  likes?: number;
};

type RealStatsItem = {
  displayViews?: number;
  displayLikes?: number;
  realViews?: number;
  realLikes?: number;
  dailyViews?: number;
  weeklyViews?: number;
  monthlyViews?: number;
  dailyLikes?: number;
  weeklyLikes?: number;
  monthlyLikes?: number;
  daily?: DailyStatRow[];
};

type AnalyticsPeriod = "DAY" | "WEEK" | "MONTH" | "ALL";

type CustomAdItem = {
  id: string;
  title: string;
  description?: string;
  badge?: string;
  buttonText?: string;
  imageUrl: string;
  clickUrl: string;
  placement: "HEADER" | "BELOW_PLAYER" | "FOOTER";
  active: boolean;
  clicks?: number;
};

type SiteSettings = {
  siteName: string;
  tagline: string;
  siteLogo: string;
  language: "sw" | "en";
  domainName: string;
  hostingProvider: string;
  hostingNotes: string;
  adsenseEnabled: boolean;
  adsensePublisherId: string;
  adsenseSlotId: string;
  customAdsEnabled: boolean;
  customAds: CustomAdItem[];
  updatedAt?: number;
};

type EngagementSummary = {
  views: number;
  likes: number;
  comments: number;
  source: "server" | "post" | "period";
};

const ADMIN_PASSCODE = "20031120";
const ADMIN_AUTH_STORAGE_KEY = "movie_kitonga_admin_unlocked_v1";
const SERVER_SYNCED_FLAG_KEY = "movie_kitonga_server_synced_v1";

const STORAGE_KEYS = [
  "movie_kitonga_posts_v1",
  "movie_kitonga_movies_v1",
  "movie_kitonga_content_v1",
  "posts",
  "movies",
];

const SETTINGS_STORAGE_KEY = "movie_kitonga_settings_v1";

const DEFAULT_SETTINGS: SiteSettings = {
  siteName: "MOVIE KITONGA",
  tagline: "Filamu, Season, Simulizi & Cartoon",
  siteLogo: "",
  language: "sw",
  domainName: "",
  hostingProvider: "",
  hostingNotes: "",
  adsenseEnabled: false,
  adsensePublisherId: "",
  adsenseSlotId: "",
  customAdsEnabled: true,
  customAds: [],
  updatedAt: 0,
};

function normalizeStatKey(raw: unknown): string {
  return String(raw ?? "").trim().toLowerCase();
}

function normalizeFlexibleUrl(raw: unknown): string {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("blob:") || trimmed.startsWith("data:")) return "";
  if (trimmed.startsWith("/")) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^(mailto:|tel:|tg:|intent:)/i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

function isEmbeddableIframeUrl(url: string): boolean {
  return (
    url.includes("drive.google.com") ||
    url.includes("youtube.com") ||
    url.includes("youtu.be") ||
    url.includes("player.mediadelivery.net") ||
    url.includes("vimeo.com")
  );
}

function isBlobUrl(url: string): boolean {
  return url.trim().startsWith("blob:");
}

function setPageMeta(siteName: string, description: string) {
  if (typeof document === "undefined") return;
  const cleanName = (siteName || "MOVIE KITONGA").trim();
  document.title = `${cleanName} · Admin`;

  let metaDesc = document.querySelector('meta[name="description"]');
  if (!metaDesc) {
    metaDesc = document.createElement("meta");
    metaDesc.setAttribute("name", "description");
    document.head.appendChild(metaDesc);
  }
  metaDesc.setAttribute("content", description);
}

function normalizeCategoryName(rawCategory: string): string {
  const clean = (rawCategory || "Single movie").trim();
  const lower = clean.toLowerCase();
  if (
    lower === "18+ / xxx" ||
    lower === "18+" ||
    lower === "wakubwa" ||
    lower === "wakubwa 18+"
  ) {
    return "Wakubwa 18+";
  }
  return clean;
}

function normalizeSeason(category: string, rawSeason: string): string {
  const cleanCat = normalizeCategoryName(category).toLowerCase();
  if (cleanCat !== "season") return "";
  const trimmed = (rawSeason || "").trim();
  if (!trimmed || trimmed.toLowerCase() === "season 1") return "";
  return trimmed;
}

function formatCompactCount(num: number): string {
  const n = Math.max(0, Number(num) || 0);
  if (n >= 1_000_000) {
    const val = (n / 1_000_000).toFixed(1).replace(/\.0$/, "");
    return `${val}M`;
  }
  if (n >= 1_000) {
    const val = (n / 1_000).toFixed(1).replace(/\.0$/, "");
    return `${val}K`;
  }
  return String(n);
}

function sumSeriesForPeriod(
  series: DailyStatRow[] | undefined,
  period: Exclude<AnalyticsPeriod, "ALL">
): { views: number; likes: number } | null {
  if (!Array.isArray(series) || series.length === 0) return null;
  const days = period === "DAY" ? 1 : period === "WEEK" ? 7 : 30;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;

  let views = 0;
  let likes = 0;
  let matched = false;

  for (const row of series) {
    const t = Date.parse(String(row?.date ?? ""));
    if (!Number.isNaN(t) && t >= cutoff) {
      matched = true;
      views += Math.max(0, Number(row.views) || 0);
      likes += Math.max(0, Number(row.likes) || 0);
    }
  }

  return matched ? { views, likes } : null;
}

function sanitizeComments(raw: unknown): PostCommentItem[] {
  if (!Array.isArray(raw)) return [];
  const list: PostCommentItem[] = [];
  for (let idx = 0; idx < raw.length; idx++) {
    const c = raw[idx];
    const item = (c && typeof c === "object" ? c : {}) as Record<
      string,
      unknown
    >;
    const text = String(item.text ?? item.comment ?? "").trim();
    if (!text) continue;
    list.push({
      id: String(item.id ?? `cmt_${idx}`),
      author:
        String(item.author ?? item.name ?? "Mtazamaji").trim() || "Mtazamaji",
      text,
      createdAt: String(item.createdAt ?? ""),
    });
  }
  return list;
}

function sanitizeExtraLinks(raw: unknown): ExtraLinkItem[] {
  if (!Array.isArray(raw)) return [];
  const result: ExtraLinkItem[] = [];

  for (let idx = 0; idx < raw.length; idx++) {
    const item = raw[idx];
    const obj = (item && typeof item === "object" ? item : {}) as Record<
      string,
      unknown
    >;
    const url = normalizeFlexibleUrl(obj.url);
    const label = String(obj.label ?? obj.title ?? "").trim();
    if (!url && !label) continue;

    const rawType = String(obj.type ?? "OTHER").toUpperCase();
    const type: ExtraLinkType =
      rawType === "WATCH" ||
      rawType === "DOWNLOAD" ||
      rawType === "TELEGRAM" ||
      rawType === "WHATSAPP"
        ? rawType
        : "OTHER";

    result.push({
      id: String(obj.id ?? `lnk_${idx}`),
      label: label || `Link ${idx + 1}`,
      url,
      type,
    });
  }

  return result;
}

function findServerStatForPost(
  post: { id?: string; title?: string },
  realStatsMap?: Record<string, RealStatsItem>
): RealStatsItem | undefined {
  if (!realStatsMap) return undefined;
  const rawId = String(post.id ?? "").trim();
  const normId = normalizeStatKey(rawId);
  const titleKey = normalizeStatKey(post.title);

  if (rawId && realStatsMap[rawId]) return realStatsMap[rawId];
  if (normId && realStatsMap[normId]) return realStatsMap[normId];
  if (titleKey && realStatsMap[`title:${titleKey}`]) {
    return realStatsMap[`title:${titleKey}`];
  }

  for (const [k, v] of Object.entries(realStatsMap)) {
    const nk = normalizeStatKey(k);
    if (normId && (nk === normId || nk === `post:${normId}`)) return v;
    if (titleKey && nk === `title:${titleKey}`) return v;
  }
  return undefined;
}

function getPostEngagement(
  post: {
    id?: string;
    title?: string;
    createdAt?: string;
    views?: number;
    likes?: number;
    comments?: PostCommentItem[] | number;
  },
  realStatsMap?: Record<string, RealStatsItem>,
  period: AnalyticsPeriod = "ALL"
): EngagementSummary {
  const serverItem = findServerStatForPost(post, realStatsMap);

  const serverViews =
    serverItem && typeof serverItem.realViews === "number"
      ? Math.max(0, Math.floor(serverItem.realViews))
      : serverItem && typeof serverItem.displayViews === "number"
      ? Math.max(0, Math.floor(serverItem.displayViews))
      : undefined;

  const serverLikes =
    serverItem && typeof serverItem.realLikes === "number"
      ? Math.max(0, Math.floor(serverItem.realLikes))
      : serverItem && typeof serverItem.displayLikes === "number"
      ? Math.max(0, Math.floor(serverItem.displayLikes))
      : undefined;

  const postViews = Math.max(0, Number(post.views) || 0);
  const postLikes = Math.max(0, Number(post.likes) || 0);

  const baseViews = serverViews !== undefined ? Math.max(serverViews, postViews) : postViews;
  const baseLikes = serverLikes !== undefined ? Math.max(serverLikes, postLikes) : postLikes;

  const comments = Array.isArray(post.comments)
    ? post.comments.length
    : Math.max(0, Number(post.comments) || 0);

  let views = baseViews;
  let likes = baseLikes;
  let source: EngagementSummary["source"] =
    serverItem ? "server" : "post";

  if (period !== "ALL" && serverItem) {
    const fromSeries = sumSeriesForPeriod(serverItem.daily, period);
    if (fromSeries) {
      views = fromSeries.views;
      likes = fromSeries.likes;
      source = "period";
    } else if (period === "DAY" && typeof serverItem.dailyViews === "number") {
      views = Math.max(0, Math.floor(serverItem.dailyViews));
      likes =
        typeof serverItem.dailyLikes === "number"
          ? Math.max(0, Math.floor(serverItem.dailyLikes))
          : baseLikes;
      source = "period";
    } else if (period === "WEEK" && typeof serverItem.weeklyViews === "number") {
      views = Math.max(0, Math.floor(serverItem.weeklyViews));
      likes =
        typeof serverItem.weeklyLikes === "number"
          ? Math.max(0, Math.floor(serverItem.weeklyLikes))
          : baseLikes;
      source = "period";
    } else if (
      period === "MONTH" &&
      typeof serverItem.monthlyViews === "number"
    ) {
      views = Math.max(0, Math.floor(serverItem.monthlyViews));
      likes =
        typeof serverItem.monthlyLikes === "number"
          ? Math.max(0, Math.floor(serverItem.monthlyLikes))
          : baseLikes;
      source = "period";
    } else {
      // Fallback: if API returned aggregate stats without time-bucket fields, show real stats instead of false 0
      views = baseViews;
      likes = baseLikes;
    }
  }

  return { views, likes, comments, source };
}

function getPlayableTeaserUrl(url?: string): string {
  const clean = normalizeFlexibleUrl(url);
  if (!clean) return "";
  const match = clean.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return `https://drive.google.com/file/d/${match[1]}/preview`;
  }
  return clean;
}

function sanitizePostItem(item: Record<string, unknown>, idx: number): AdminPost {
  const cat = normalizeCategoryName(String(item.category ?? "Single movie"));
  const postAccess: "Free" | "VIP" = item.access === "VIP" ? "VIP" : "Free";
  const postPrice = String(item.price ?? "TZS 2,000");
  const postPaymentLink = normalizeFlexibleUrl(item.paymentLink ?? "");

  const rawEpisodes = Array.isArray(item.episodes) ? item.episodes : [];
  const cleanEpisodes: EpisodeItem[] = rawEpisodes
    .map((ep, epIdx) => {
      const e = (ep && typeof ep === "object" ? ep : {}) as Record<
        string,
        unknown
      >;
      const rawUrl = normalizeFlexibleUrl(e.url ?? "");
      const epAccess: "Free" | "VIP" =
        e.access === "VIP"
          ? "VIP"
          : e.access === "Free"
          ? "Free"
          : postAccess;
      const epPrice = epAccess === "VIP" ? String(e.price ?? postPrice) : "";
      const epPaymentLink =
        epAccess === "VIP"
          ? normalizeFlexibleUrl(e.paymentLink ?? postPaymentLink)
          : "";
      const epPackName = epAccess === "VIP" ? String(e.packName ?? "") : "";

      return {
        id: String(e.id ?? `ep_${idx}_${epIdx}`),
        title: String(e.title ?? `Episode ${epIdx + 1}`),
        url: rawUrl,
        access: epAccess,
        price: epPrice,
        paymentLink: epPaymentLink,
        packName: epPackName,
      };
    })
    .filter((ep) => ep.title.trim() || ep.url.trim());

  const rawPoster = String(item.poster ?? item.thumbnail ?? "");
  const rawVideo = normalizeFlexibleUrl(item.videoUrl ?? item.url ?? "");
  const rawTeaser = normalizeFlexibleUrl(item.teaserUrl ?? "");
  const cleanViews = Math.max(0, Number(item.views) || 0);
  const cleanLikes = Math.max(0, Number(item.likes) || 0);
  const cleanComments = sanitizeComments(item.comments);

  return {
    id: String(item.id ?? `post_${Date.now()}_${idx}`),
    title: String(item.title ?? item.name ?? ""),
    season: normalizeSeason(cat, String(item.season ?? "")),
    year: String(item.year ?? "2026"),
    access: postAccess,
    status:
      String(item.status ?? "PUBLISHED").toUpperCase() === "DRAFT"
        ? "DRAFT"
        : "PUBLISHED",
    category: cat,
    paymentLink: postPaymentLink,
    price: postPrice,
    poster: isBlobUrl(rawPoster) ? "" : rawPoster,
    videoUrl: rawVideo,
    teaserUrl: rawTeaser,
    extraLinks: sanitizeExtraLinks(item.extraLinks),
    description: String(item.description ?? ""),
    featuredTop: Boolean(item.featuredTop),
    episodes: cleanEpisodes,
    createdAt: String(item.createdAt ?? new Date().toLocaleString()),
    views: cleanViews,
    likes: cleanLikes,
    comments: cleanComments,
  };
}

function getPostDedupeKey(post: AdminPost): string {
  const id = String(post.id || "").trim().toLowerCase();
  if (id) return `id:${id}`;
  const title = String(post.title || "").trim().toLowerCase();
  return title ? `title:${title}` : "";
}

function mergeAdminPosts(
  primaryList: AdminPost[],
  secondaryList: AdminPost[]
): AdminPost[] {
  const map = new Map<string, AdminPost>();
  const keys: string[] = [];

  const add = (item: AdminPost) => {
    const key = getPostDedupeKey(item) || `fallback_${keys.length}_${item.title}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, item);
      keys.push(key);
    } else {
      map.set(key, {
        ...existing,
        ...item,
        poster: item.poster || existing.poster,
        videoUrl: item.videoUrl || existing.videoUrl,
        teaserUrl: item.teaserUrl || existing.teaserUrl,
        extraLinks:
          item.extraLinks && item.extraLinks.length > 0
            ? item.extraLinks
            : existing.extraLinks,
        description: item.description || existing.description,
        episodes:
          item.episodes && item.episodes.length > 0
            ? item.episodes
            : existing.episodes,
        views: Math.max(existing.views || 0, item.views || 0),
        likes: Math.max(existing.likes || 0, item.likes || 0),
        comments:
          item.comments && item.comments.length > 0
            ? item.comments
            : existing.comments,
      });
    }
  };

  for (const p of primaryList) add(p);
  for (const p of secondaryList) add(p);

  return keys.map((k) => map.get(k)!).filter(Boolean);
}

function loadSavedPosts(): AdminPost[] {
  if (typeof window === "undefined") return [];
  let combined: AdminPost[] = [];
  for (const key of STORAGE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.posts)
        ? parsed.posts
        : Array.isArray(parsed?.movies)
        ? parsed.movies
        : null;
      if (Array.isArray(list)) {
        const mapped = list.map((item, idx) =>
          sanitizePostItem(
            (item && typeof item === "object" ? item : {}) as Record<
              string,
              unknown
            >,
            idx
          )
        );
        combined = mergeAdminPosts(combined, mapped);
      }
    } catch {}
  }
  return combined;
}

function saveAllPosts(posts: AdminPost[]) {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(posts);
  for (const key of STORAGE_KEYS) {
    try {
      localStorage.setItem(key, serialized);
    } catch {}
  }
}

function sanitizeSettings(raw: unknown): SiteSettings {
  const parsed = (raw && typeof raw === "object"
    ? raw
    : {}) as Partial<SiteSettings>;
  const ads: CustomAdItem[] = Array.isArray(parsed.customAds)
    ? parsed.customAds
        .map((a, i) => {
          const item = (a && typeof a === "object"
            ? a
            : {}) as Partial<CustomAdItem>;
          const placement: CustomAdItem["placement"] =
            item.placement === "HEADER" || item.placement === "FOOTER"
              ? item.placement
              : "BELOW_PLAYER";
          const img = String(item.imageUrl || "");
          return {
            id: String(item.id || `ad_${i}`),
            title: String(item.title || "").trim(),
            description: String(item.description || "").trim(),
            badge: String(item.badge || "SPONSOR").trim() || "SPONSOR",
            buttonText: String(item.buttonText || "Fungua").trim() || "Fungua",
            imageUrl: isBlobUrl(img) ? "" : img,
            clickUrl: normalizeFlexibleUrl(item.clickUrl || ""),
            placement,
            active: item.active !== false,
            clicks: Math.max(0, Number(item.clicks) || 0),
          };
        })
        .filter((a) => a.title)
    : [];

  const logo = String(parsed.siteLogo || "");

  return {
    ...DEFAULT_SETTINGS,
    ...parsed,
    siteName: String(parsed.siteName || DEFAULT_SETTINGS.siteName),
    tagline: String(parsed.tagline || DEFAULT_SETTINGS.tagline),
    siteLogo: isBlobUrl(logo) ? "" : logo,
    language: parsed.language === "en" ? "en" : "sw",
    customAds: ads,
    updatedAt: Number(parsed.updatedAt) || 0,
  };
}

function loadSettings(): SiteSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveSettings(settings: SiteSettings) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {}
}

export default function AdminPage() {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [authError, setAuthError] = useState("");

  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [realStatsMap, setRealStatsMap] = useState<
    Record<string, RealStatsItem>
  >({});
  const [analyticsPeriod, setAnalyticsPeriod] = useState<AnalyticsPeriod>("ALL");
  const [statsStorage, setStatsStorage] = useState<string>("");
  const [lastStatsSync, setLastStatsSync] = useState<string>("");
  const [isRefreshingStats, setIsRefreshingStats] = useState(false);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [activeSection, setActiveSection] = useState<"POSTS" | "SETTINGS">(
    "POSTS"
  );
  const [filterTab, setFilterTab] = useState<"ALL" | "Free" | "VIP" | "DRAFT">(
    "ALL"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [teaserPost, setTeaserPost] = useState<AdminPost | null>(null);
  const [darkMode, setDarkMode] = useState(true);
  const [notice, setNotice] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [season, setSeason] = useState("");
  const [year, setYear] = useState("2026");
  const [access, setAccess] = useState<"Free" | "VIP">("Free");
  const [status, setStatus] = useState<"PUBLISHED" | "DRAFT">("PUBLISHED");
  const [category, setCategory] = useState("Single movie");
  const [paymentLink, setPaymentLink] = useState("");
  const [price, setPrice] = useState("TZS 2,000");

  const [poster, setPoster] = useState("");
  const [posterFileName, setPosterFileName] = useState("");

  const [videoUrl, setVideoUrl] = useState("");
  const [videoFileName, setVideoFileName] = useState("");

  const [teaserUrl, setTeaserUrl] = useState("");
  const [teaserFileName, setTeaserFileName] = useState("");

  const [extraLinks, setExtraLinks] = useState<ExtraLinkItem[]>([]);

  const [description, setDescription] = useState("");
  const [featuredTop, setFeaturedTop] = useState(false);

  const [episodes, setEpisodes] = useState<EpisodeItem[]>([]);

  const [newAdTitle, setNewAdTitle] = useState("");
  const [newAdDescription, setNewAdDescription] = useState("");
  const [newAdBadge, setNewAdBadge] = useState("SPONSOR");
  const [newAdButtonText, setNewAdButtonText] = useState("Fungua Tangazo");
  const [newAdImageUrl, setNewAdImageUrl] = useState("");
  const [newAdClickUrl, setNewAdClickUrl] = useState("");
  const [newAdPlacement, setNewAdPlacement] = useState<
    "HEADER" | "BELOW_PLAYER" | "FOOTER"
  >("BELOW_PLAYER");

  const isEn = settings.language === "en";

  async function syncSettingsToWorld(
    nextSettings: SiteSettings,
    msgSw?: string,
    msgEn?: string
  ) {
    const stamped: SiteSettings = {
      ...sanitizeSettings(nextSettings),
      updatedAt: Date.now(),
    };
    setSettings(stamped);
    saveSettings(stamped);
    setPageMeta(
      stamped.siteName,
      "Paneli ya usimamizi wa machapisho, video, kategoria, matangazo, na mipangilio ya MOVIE KITONGA."
    );

    setIsSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: stamped }),
      });
      if (!res.ok) {
        setNotice(
          isEn
            ? `Settings saved locally; /api/settings returned HTTP ${res.status}.`
            : `Mipangilio imehifadhiwa kwenye kifaa; /api/settings imerudisha HTTP ${res.status}.`
        );
        return;
      }
      const data = await res.json().catch(() => ({}));
      const where = data?.storage ? ` (${data.storage})` : "";
      if (msgSw || msgEn) {
        setNotice((isEn ? msgEn : msgSw) + where);
      }
    } catch {
      if (msgSw || msgEn) {
        setNotice(
          isEn
            ? "Saved locally; could not reach /api/settings for world sync."
            : "Imehifadhiwa kwenye kifaa; imeshindwa kufika /api/settings kwa dunia nzima."
        );
      }
    } finally {
      setIsSaving(false);
    }
  }

  async function fetchRealStats(
    showNotice = false,
    periodOverride?: AnalyticsPeriod
  ) {
    const activePeriod = periodOverride ?? analyticsPeriod;
    setIsRefreshingStats(true);
    try {
      const query =
        activePeriod === "ALL"
          ? ""
          : `?period=${encodeURIComponent(activePeriod.toLowerCase())}`;
      const res = await fetch(`/api/views${query}`, { cache: "no-store" });
      if (!res.ok) {
        if (showNotice) {
          setNotice(
            isEn
              ? `Could not load stats (HTTP ${res.status}).`
              : `Imeshindwa kuvuta takwimu (HTTP ${res.status}).`
          );
        }
        return;
      }

      const data = await res.json();
      const rawStats =
        data?.stats && typeof data.stats === "object"
          ? (data.stats as Record<string, RealStatsItem>)
          : data?.views && typeof data.views === "object"
          ? (data.views as Record<string, RealStatsItem>)
          : {};

      const normalized: Record<string, RealStatsItem> = {};
      for (const [k, v] of Object.entries(rawStats)) {
        const nk = normalizeStatKey(k);
        if (!nk) continue;
        normalized[k] = v;
        normalized[nk] = v;
      }

      setRealStatsMap(normalized);
      setLastStatsSync(new Date().toLocaleTimeString());
      if (typeof data.storage === "string") {
        setStatsStorage(data.storage);
      }

      if (showNotice) {
        const count = Object.keys(rawStats).length;
        setNotice(
          isEn
            ? `Stats refreshed (${data.storage || "api"}, ${count} items).`
            : `Takwimu zimesasishwa (${data.storage || "api"}, vipengele ${count}).`
        );
      }
    } catch {
      if (showNotice) {
        setNotice(
          isEn
            ? "Network error while refreshing stats."
            : "Hitilafu ya mtandao wakati wa kusasisha takwimu."
        );
      }
    } finally {
      setIsRefreshingStats(false);
    }
  }

  useEffect(() => {
    let active = true;

    try {
      const unlocked =
        sessionStorage.getItem(ADMIN_AUTH_STORAGE_KEY) === "granted";
      setIsUnlocked(unlocked);
    } catch {
      setIsUnlocked(false);
    } finally {
      setAuthChecked(true);
    }

    const localLoaded = loadSavedPosts();
    setPosts(localLoaded);
    saveAllPosts(localLoaded);

    const loadedSettings = loadSettings();
    setSettings(loadedSettings);
    setPageMeta(
      loadedSettings.siteName,
      "Paneli ya usimamizi wa machapisho, video, kategoria, matangazo, na mipangilio ya MOVIE KITONGA."
    );

    async function fetchWorldSettings() {
      try {
        const res = await fetch("/api/settings", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const serverSettings = data?.settings ?? data;
        if (!active || !serverSettings || typeof serverSettings !== "object")
          return;

        const cleanServer = sanitizeSettings(serverSettings);
        const merged: SiteSettings = {
          ...loadedSettings,
          ...cleanServer,
          customAds:
            cleanServer.customAds.length > 0
              ? cleanServer.customAds
              : loadedSettings.customAds,
        };
        setSettings(merged);
        saveSettings(merged);
      } catch {}
    }

    async function fetchServerPosts() {
      try {
        const res = await fetch("/api/posts", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const rawList = Array.isArray(data?.posts)
          ? data.posts
          : Array.isArray(data?.movies)
          ? data.movies
          : Array.isArray(data)
          ? data
          : [];
        if (!active) return;

        const cleanServerPosts = rawList.map((item: unknown, idx: number) =>
          sanitizePostItem(
            (item && typeof item === "object" ? item : {}) as Record<
              string,
              unknown
            >,
            idx
          )
        );

        const hasSynced =
          localStorage.getItem(SERVER_SYNCED_FLAG_KEY) === "1";

        if (cleanServerPosts.length > 0 || hasSynced) {
          setPosts(cleanServerPosts);
          saveAllPosts(cleanServerPosts);
          try {
            localStorage.setItem(SERVER_SYNCED_FLAG_KEY, "1");
          } catch {}
        } else if (localLoaded.length > 0) {
          setPosts(localLoaded);
          saveAllPosts(localLoaded);
          await fetch("/api/posts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ posts: localLoaded }),
          });
          try {
            localStorage.setItem(SERVER_SYNCED_FLAG_KEY, "1");
          } catch {}
        }
      } catch {}
    }

    fetchWorldSettings();
    fetchRealStats(false);
    fetchServerPosts();

    const statsInterval = window.setInterval(() => {
      if (active) fetchRealStats(false);
    }, 20_000);

    return () => {
      active = false;
      window.clearInterval(statsInterval);
    };
  }, []);

  useEffect(() => {
    setPageMeta(
      settings.siteName,
      "Paneli ya usimamizi wa machapisho, video, kategoria, matangazo, na mipangilio ya MOVIE KITONGA."
    );
  }, [settings.siteName]);

  async function syncPostsToServer(
    nextPosts: AdminPost[],
    successMsgSw: string,
    successMsgEn: string
  ) {
    setIsSaving(true);
    setPosts(nextPosts);
    saveAllPosts(nextPosts);

    try {
      const payload = JSON.stringify({ posts: nextPosts });
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
      });

      if (!res.ok) {
        const extra =
          res.status === 413
            ? isEn
              ? "Payload too large (use image URLs instead of huge files)."
              : "Data ni kubwa mno (tumia link ya picha badala ya faili kubwa)."
            : `HTTP ${res.status}`;
        setNotice(
          isEn
            ? `Saved locally, but server rejected (${extra}).`
            : `Imehifadhiwa kwenye kifaa hiki, lakini server imekataa (${extra}).`
        );
        return;
      }

      const resultData = await res.json().catch(() => ({}));
      try {
        localStorage.setItem(SERVER_SYNCED_FLAG_KEY, "1");
      } catch {}

      if (resultData?.persistent === false && resultData?.warning) {
        setNotice(
          isEn
            ? `${successMsgEn} (Memory fallback active: ${resultData.warning})`
            : `${successMsgSw} (Hifadhi ya muda inatumika: ${resultData.warning})`
        );
      } else {
        setNotice(isEn ? successMsgEn : successMsgSw);
      }
    } catch {
      setNotice(
        isEn
          ? "Saved locally; check internet connection or /api/posts."
          : "Imehifadhiwa kwenye kifaa hiki; kagua mtandao au /api/posts."
      );
    } finally {
      setIsSaving(false);
    }
  }

  const handleUnlockAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput.trim() === ADMIN_PASSCODE) {
      try {
        sessionStorage.setItem(ADMIN_AUTH_STORAGE_KEY, "granted");
      } catch {}
      setIsUnlocked(true);
      setAuthError("");
      setPasswordInput("");
      return;
    }
    setAuthError("Nenosiri si sahihi. Jaribu tena.");
  };

  const handleLockAdmin = () => {
    try {
      sessionStorage.removeItem(ADMIN_AUTH_STORAGE_KEY);
    } catch {}
    setIsUnlocked(false);
    setPasswordInput("");
    setAuthError("");
  };

  const handleToggleLanguage = async () => {
    const nextLang: "sw" | "en" = settings.language === "sw" ? "en" : "sw";
    const next = { ...settings, language: nextLang };
    await syncSettingsToWorld(
      next,
      "Lugha imebadilishwa kuwa Kiswahili (dunia nzima).",
      "Language switched to English (worldwide)."
    );
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      setNotice(
        isEn
          ? "Logo image is large (>1.2MB); prefer a hosted URL so saves stay fast."
          : "Picha ya logo ni kubwa (>1.2MB); tumia link ya picha ili kuhifadhi haraka."
      );
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setSettings((prev) => ({ ...prev, siteLogo: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAdImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setNewAdImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddCustomAd = async () => {
    if (!newAdTitle.trim()) {
      setNotice(
        isEn ? "Please enter ad title." : "Tafadhali weka jina la tangazo."
      );
      return;
    }
    const cleanClickUrl = normalizeFlexibleUrl(newAdClickUrl);
    const cleanImgUrl = isBlobUrl(newAdImageUrl) ? "" : newAdImageUrl.trim();
    const item: CustomAdItem = {
      id: `ad_${Date.now()}`,
      title: newAdTitle.trim(),
      description: newAdDescription.trim(),
      badge: newAdBadge.trim() || "SPONSOR",
      buttonText: newAdButtonText.trim() || (isEn ? "Open Ad" : "Fungua Tangazo"),
      imageUrl: cleanImgUrl,
      clickUrl: cleanClickUrl,
      placement: newAdPlacement,
      active: true,
      clicks: 0,
    };
    const next = {
      ...settings,
      customAdsEnabled: true,
      customAds: [item, ...settings.customAds],
    };
    setNewAdTitle("");
    setNewAdDescription("");
    setNewAdBadge("SPONSOR");
    setNewAdButtonText("Fungua Tangazo");
    setNewAdImageUrl("");
    setNewAdClickUrl("");
    await syncSettingsToWorld(
      next,
      "Tangazo binafsi limeongezwa na kusawazishwa dunia nzima.",
      "Custom ad added and synced worldwide."
    );
  };

  const handleTestAndTrackAdClick = async (ad: CustomAdItem) => {
    const targetUrl = normalizeFlexibleUrl(ad.clickUrl);
    const next = {
      ...settings,
      customAds: settings.customAds.map((a) =>
        a.id === ad.id ? { ...a, clicks: (a.clicks || 0) + 1 } : a
      ),
    };
    setSettings(next);
    saveSettings(next);

    if (targetUrl && typeof window !== "undefined") {
      window.open(targetUrl, "_blank", "noopener,noreferrer");
    }

    try {
      await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: { ...next, updatedAt: Date.now() } }),
      });
    } catch {}
  };

  const handleToggleAdActive = async (id: string) => {
    const next = {
      ...settings,
      customAds: settings.customAds.map((a) =>
        a.id === id ? { ...a, active: !a.active } : a
      ),
    };
    await syncSettingsToWorld(
      next,
      "Hali ya tangazo imesasishwa.",
      "Ad status updated."
    );
  };

  const handleDeleteCustomAd = async (id: string) => {
    const next = {
      ...settings,
      customAds: settings.customAds.filter((a) => a.id !== id),
    };
    await syncSettingsToWorld(next, "Tangazo limefutwa.", "Ad deleted.");
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await syncSettingsToWorld(
      settings,
      "Mipangilio yote imehifadhiwa na kusawazishwa dunia nzima!",
      "All website, domain, hosting, AdSense, custom ads, and language settings saved worldwide!"
    );
  };

  const handlePosterFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPosterFileName(file.name);
    if (file.size > 1_500_000) {
      setNotice(
        isEn
          ? "Poster is over 1.5MB; using an R2/image URL is safer for server sync."
          : "Picha imezidi 1.5MB; tumia link ya R2 au picha ili server isikatae kuhifadhi."
      );
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPoster(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleVideoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoFileName(file.name);
    setVideoUrl(URL.createObjectURL(file));
    setNotice(
      isEn
        ? "Local video preview loaded; paste any permanent link before publishing."
        : "Video ya kwenye kifaa imefunguliwa kwa preview tu; weka link yoyote ya kudumu kabla ya kuchapisha."
    );
  };

  const handleTeaserFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTeaserFileName(file.name);
    setTeaserUrl(URL.createObjectURL(file));
    setNotice(
      isEn
        ? "Local teaser preview loaded; paste any permanent link before publishing."
        : "Kionjo cha kwenye kifaa kimefunguliwa kwa preview tu; weka link yoyote ya kudumu kabla ya kuchapisha."
    );
  };

  const handleAddExtraLink = () => {
    setExtraLinks((prev) => [
      ...prev,
      {
        id: `lnk_${Date.now()}_${prev.length + 1}`,
        label: isEn ? "External Link" : "Link ya Ziada",
        url: "",
        type: "OTHER",
      },
    ]);
  };

  const handleExtraLinkChange = (
    id: string,
    field: "label" | "url" | "type",
    value: string
  ) => {
    setExtraLinks((prev) =>
      prev.map((lnk) => (lnk.id === id ? { ...lnk, [field]: value } : lnk))
    );
  };

  const handleRemoveExtraLink = (id: string) => {
    setExtraLinks((prev) => prev.filter((lnk) => lnk.id !== id));
  };

  const handleAddEpisode = () => {
    setEpisodes((prev) => [
      ...prev,
      {
        id: `ep_${Date.now()}_${prev.length + 1}`,
        title: `Episode ${prev.length + 1}`,
        url: "",
        access: "Free",
        price: "",
        paymentLink: "",
        packName: "",
      },
    ]);
  };

  const handleEpisodeChange = (
    id: string,
    field: "title" | "url" | "access" | "price" | "paymentLink" | "packName",
    value: string
  ) => {
    setEpisodes((prev) =>
      prev.map((ep) => {
        if (ep.id !== id) return ep;
        if (field === "access") {
          const nextAccess: "Free" | "VIP" = value === "VIP" ? "VIP" : "Free";
          return {
            ...ep,
            access: nextAccess,
            price:
              nextAccess === "VIP" ? ep.price || price || "TZS 2,000" : "",
            paymentLink:
              nextAccess === "VIP" ? ep.paymentLink || paymentLink || "" : "",
            packName: nextAccess === "VIP" ? ep.packName || "" : "",
          };
        }
        return { ...ep, [field]: value };
      })
    );
  };

  const handleApplyPackToMatchingEpisodes = (sourceEp: EpisodeItem) => {
    const targetPack = (sourceEp.packName || "").trim();
    if (!targetPack) {
      setNotice(
        isEn
          ? "Enter a Pack / Group name first before applying to a group."
          : "Weka kwanza Jina la Kundi / Pack kabla ya kutumia kwa kundi zima."
      );
      return;
    }

    setEpisodes((prev) =>
      prev.map((ep) => {
        if (ep.access !== "VIP") return ep;
        const epPack = (ep.packName || "").trim();
        if (epPack === targetPack || ep.id === sourceEp.id) {
          return {
            ...ep,
            access: "VIP",
            packName: targetPack,
            price: (sourceEp.price || "").trim() || price || "TZS 2,000",
            paymentLink:
              (sourceEp.paymentLink || "").trim() || paymentLink || "",
          };
        }
        return ep;
      })
    );

    setNotice(
      isEn
        ? `Pack "${targetPack}" price & link synced to matching VIP episodes.`
        : `Bei na link ya kundi "${targetPack}" zimeunganishwa kwenye VIP episodes za kundi hilo.`
    );
  };

  const handleRemoveEpisode = (id: string) => {
    setEpisodes((prev) => prev.filter((ep) => ep.id !== id));
  };

  const resetForm = () => {
    setEditingPostId(null);
    setTitle("");
    setSeason("");
    setYear("2026");
    setAccess("Free");
    setStatus("PUBLISHED");
    setCategory("Single movie");
    setPaymentLink("");
    setPrice("TZS 2,000");
    setPoster("");
    setPosterFileName("");
    setVideoUrl("");
    setVideoFileName("");
    setTeaserUrl("");
    setTeaserFileName("");
    setExtraLinks([]);
    setDescription("");
    setFeaturedTop(false);
    setEpisodes([]);
  };

  const openNewPostModal = () => {
    resetForm();
    setIsModalOpen(true);
  };

  const handleEditPost = (post: AdminPost) => {
    const cleanCat = normalizeCategoryName(post.category);
    const postAccess: "Free" | "VIP" = post.access === "VIP" ? "VIP" : "Free";
    const postPrice = post.price || "TZS 2,000";
    const postPaymentLink = post.paymentLink || "";

    setEditingPostId(post.id);
    setTitle(post.title);
    setSeason(normalizeSeason(cleanCat, post.season));
    setYear(post.year || "2026");
    setAccess(postAccess);
    setStatus(post.status === "DRAFT" ? "DRAFT" : "PUBLISHED");
    setCategory(cleanCat);
    setPaymentLink(postPaymentLink);
    setPrice(postPrice);
    setPoster(post.poster || "");
    setPosterFileName("");
    setVideoUrl(post.videoUrl || "");
    setVideoFileName("");
    setTeaserUrl(post.teaserUrl || "");
    setTeaserFileName("");
    setExtraLinks(sanitizeExtraLinks(post.extraLinks));
    setDescription(post.description || "");
    setFeaturedTop(Boolean(post.featuredTop));
    setEpisodes(
      Array.isArray(post.episodes)
        ? post.episodes.map((ep) => {
            const epAccess: "Free" | "VIP" =
              ep.access === "VIP" ? "VIP" : "Free";
            return {
              ...ep,
              access: epAccess,
              price: epAccess === "VIP" ? ep.price || postPrice : "",
              paymentLink:
                epAccess === "VIP" ? ep.paymentLink || postPaymentLink : "",
              packName: epAccess === "VIP" ? ep.packName || "" : "",
            };
          })
        : []
    );
    setIsModalOpen(true);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setNotice(
        isEn
          ? "Please enter Title / Kichwa cha Chapisho."
          : "Tafadhali weka Kichwa cha Filamu / Tamthilia / Chapisho."
      );
      return;
    }

    const cleanCat = normalizeCategoryName(category);
    const cleanSeason = normalizeSeason(cleanCat, season);
    const cleanVideoUrl = normalizeFlexibleUrl(videoUrl);
    const cleanTeaserUrl = normalizeFlexibleUrl(teaserUrl);
    const cleanPosterUrl = isBlobUrl(poster) ? "" : poster.trim();
    const cleanPrice = price.trim() || "TZS 2,000";
    const cleanPaymentLink = normalizeFlexibleUrl(paymentLink);
    const cleanExtraLinks = sanitizeExtraLinks(extraLinks).filter(
      (lnk) => lnk.url.trim() !== ""
    );

    const cleanEpisodes: EpisodeItem[] = episodes
      .map((ep) => {
        const epAccess: "Free" | "VIP" = ep.access === "VIP" ? "VIP" : "Free";
        return {
          ...ep,
          title: ep.title.trim(),
          url: normalizeFlexibleUrl(ep.url),
          access: epAccess,
          price:
            epAccess === "VIP" ? (ep.price || "").trim() || cleanPrice : "",
          paymentLink:
            epAccess === "VIP"
              ? normalizeFlexibleUrl(ep.paymentLink) || cleanPaymentLink
              : "",
          packName: epAccess === "VIP" ? (ep.packName || "").trim() : "",
        };
      })
      .filter((ep) => ep.title.trim() || ep.url.trim());

    if (editingPostId) {
      const updatedList = posts.map((p) => {
        if (p.id !== editingPostId) return p;
        return {
          ...p,
          title: title.trim(),
          season: cleanSeason,
          year: year.trim() || "2026",
          access,
          status,
          category: cleanCat,
          paymentLink: cleanPaymentLink,
          price: cleanPrice,
          poster: cleanPosterUrl,
          videoUrl: cleanVideoUrl,
          teaserUrl: cleanTeaserUrl,
          extraLinks: cleanExtraLinks,
          description: description.trim(),
          featuredTop,
          episodes: cleanEpisodes,
        };
      });
      const ordered = featuredTop
        ? [
            ...updatedList.filter((p) => p.id === editingPostId),
            ...updatedList.filter((p) => p.id !== editingPostId),
          ]
        : updatedList;
      resetForm();
      setIsModalOpen(false);
      await syncPostsToServer(
        ordered,
        "Mabadiliko ya chapisho yamehifadhiwa!",
        "Post updated!"
      );
      return;
    }

    const newPost: AdminPost = {
      id: `post_${Date.now()}`,
      title: title.trim(),
      season: cleanSeason,
      year: year.trim() || "2026",
      access,
      status,
      category: cleanCat,
      paymentLink: cleanPaymentLink,
      price: cleanPrice,
      poster: cleanPosterUrl,
      videoUrl: cleanVideoUrl,
      teaserUrl: cleanTeaserUrl,
      extraLinks: cleanExtraLinks,
      description: description.trim(),
      featuredTop,
      episodes: cleanEpisodes,
      createdAt: new Date().toLocaleString(),
      views: 0,
      likes: 0,
      comments: [],
    };

    const updated = [newPost, ...posts];
    resetForm();
    setIsModalOpen(false);
    await syncPostsToServer(
      updated,
      "Chapisho limehifadhiwa na kusawazishwa!",
      "Post published and synced!"
    );
  };

  const handleDeletePost = async (id: string) => {
    const updated = posts.filter((p) => p.id !== id);
    if (editingPostId === id) {
      resetForm();
      setIsModalOpen(false);
    }
    if (teaserPost?.id === id) {
      setTeaserPost(null);
    }
    await syncPostsToServer(updated, "Chapisho limefutwa!", "Post deleted!");
  };

  const totalFree = posts.filter(
    (p) => p.access === "Free" && p.status !== "DRAFT"
  ).length;
  const totalVip = posts.filter(
    (p) => p.access === "VIP" && p.status !== "DRAFT"
  ).length;
  const totalDrafts = posts.filter((p) => p.status === "DRAFT").length;

  const analyticsSummary = useMemo(() => {
    let views = 0;
    let likes = 0;
    let comments = 0;
    let topPost: { title: string; views: number; likes: number } | null = null;

    for (const p of posts) {
      const s = getPostEngagement(p, realStatsMap, analyticsPeriod);
      views += s.views;
      likes += s.likes;
      comments += s.comments;
      if (!topPost || s.views > topPost.views) {
        topPost = { title: p.title || "Untitled", views: s.views, likes: s.likes };
      }
    }

    const adClicks = settings.customAds.reduce(
      (sum, ad) => sum + (Number(ad.clicks) || 0),
      0
    );
    const engagementRate =
      views > 0 ? (((likes + comments) / views) * 100).toFixed(1) : "0.0";

    return { views, likes, comments, adClicks, engagementRate, topPost };
  }, [posts, realStatsMap, analyticsPeriod, settings.customAds]);

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-400 text-xs">
        Inakagua ulinzi wa Admin...
      </div>
    );
  }

  if (!isUnlocked) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-100 p-4">
        <form
          onSubmit={handleUnlockAdmin}
          className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 space-y-4 shadow-2xl"
        >
          <div className="space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
              {settings.siteName || "MOVIE KITONGA"}
            </p>
            <h1 className="text-xl font-black text-white">Ingia Admin</h1>
            <p className="text-xs text-zinc-400">
              Weka nenosiri la admin kufungua dashibodi ya machapisho.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="kitonga-admin-pass"
              className="block text-xs font-semibold text-zinc-200"
            >
              Nenosiri
            </label>
            <input
              id="kitonga-admin-pass"
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Weka nenosiri"
              required
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          {authError && (
            <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {authError}
            </p>
          )}

          <button
            type="submit"
            className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-black transition hover:bg-amber-400 cursor-pointer"
          >
            Fungua Dashibodi
          </button>

          <div className="pt-1 text-center">
            <a
              href="/"
              className="text-xs font-semibold text-amber-400 hover:underline"
            >
              ← Rudi kwenye Tovuti
            </a>
          </div>
        </form>
      </main>
    );
  }

  const periodLabel =
    analyticsPeriod === "DAY"
      ? isEn
        ? "Last 24h"
        : "Siku (24h)"
      : analyticsPeriod === "WEEK"
      ? isEn
        ? "Last 7 days"
        : "Wiki (Siku 7)"
      : analyticsPeriod === "MONTH"
      ? isEn
        ? "Last 30 days"
        : "Mwezi (Siku 30)"
      : isEn
      ? "All time"
      : "Muda wote";

  const filteredPosts = posts.filter((p) => {
    const matchesSearch =
      !searchQuery.trim() ||
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.description || "").toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (filterTab === "Free") return p.access === "Free" && p.status !== "DRAFT";
    if (filterTab === "VIP") return p.access === "VIP" && p.status !== "DRAFT";
    if (filterTab === "DRAFT") return p.status === "DRAFT";
    return true;
  });

  const activeTeaserSource = teaserPost
    ? getPlayableTeaserUrl(
        teaserPost.teaserUrl ||
          teaserPost.videoUrl ||
          teaserPost.episodes?.[0]?.url ||
          teaserPost.extraLinks?.[0]?.url ||
          ""
      )
    : "";

  const activeHeaderAds =
    settings.customAdsEnabled !== false
      ? settings.customAds.filter((a) => a.active && a.placement === "HEADER")
      : [];

  return (
    <div
      className={`min-h-screen overflow-x-hidden ${
        darkMode ? "bg-zinc-950 text-zinc-100" : "bg-zinc-100 text-zinc-900"
      }`}
    >
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur px-3 py-2.5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {settings.siteLogo ? (
              <img
                src={settings.siteLogo}
                alt={settings.siteName}
                className="h-8 w-8 shrink-0 rounded-lg object-cover border border-amber-500/40"
              />
            ) : (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500 font-black text-black text-sm">
                {(settings.siteName || "M").charAt(0).toUpperCase()}
              </span>
            )}
            <span className="font-extrabold text-sm text-white truncate">
              {settings.siteName || "Movie Kitonga"}
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn
                  ? "Search posts / episodes / teasers..."
                  : "Tafuta machapisho / vipindi / vionjo..."
              }
              className="hidden sm:block flex-1 min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => fetchRealStats(true)}
              disabled={isRefreshingStats}
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 font-bold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer disabled:opacity-50"
            >
              {isRefreshingStats
                ? "⏳"
                : isEn
                ? "🔄 Refresh Stats"
                : "🔄 Sasisha Stats"}
            </button>

            <button
              type="button"
              onClick={handleToggleLanguage}
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 font-bold text-amber-300 hover:bg-amber-500/20 cursor-pointer"
            >
              🌐 {isEn ? "EN → SW" : "SW → EN"}
            </button>

            <a
              href="/"
              className="rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-black hover:bg-amber-400"
            >
              View Web ↗
            </a>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
            >
              {darkMode
                ? isEn
                  ? "🌙 Dark"
                  : "🌙 Usiku"
                : isEn
                ? "☀️ Light"
                : "☀️ Mchana"}
            </button>

            <button
              type="button"
              onClick={handleLockAdmin}
              className="rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 font-bold text-red-300 hover:bg-red-500/20 cursor-pointer"
            >
              🔒 {isEn ? "Lock" : "Funga"}
            </button>
          </div>
        </div>
      </header>

      {activeHeaderAds.length > 0 && (
        <div className="mx-auto max-w-6xl px-3 pt-3">
          <div className="rounded-xl border border-amber-500/30 bg-zinc-900/90 p-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {activeHeaderAds[0].imageUrl && (
                <img
                  src={activeHeaderAds[0].imageUrl}
                  alt={activeHeaderAds[0].title}
                  className="h-11 w-16 rounded-lg object-cover border border-zinc-700 shrink-0"
                />
              )}
              <div className="min-w-0">
                <span className="inline-block rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-300 uppercase">
                  {activeHeaderAds[0].badge || "SPONSOR"}
                </span>
                <p className="text-xs font-bold text-white truncate">
                  {activeHeaderAds[0].title}
                </p>
                {activeHeaderAds[0].description && (
                  <p className="text-[11px] text-zinc-400 truncate">
                    {activeHeaderAds[0].description}
                  </p>
                )}
              </div>
            </div>
            {activeHeaderAds[0].clickUrl && (
              <button
                type="button"
                onClick={() => handleTestAndTrackAdClick(activeHeaderAds[0])}
                className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-black hover:bg-amber-400 cursor-pointer shrink-0"
              >
                {activeHeaderAds[0].buttonText || "Fungua"} ↗
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-6xl flex-col md:flex-row gap-4 px-3 py-4">
        <aside className="w-full md:w-56 shrink-0 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 space-y-2 h-fit">
          <p className="text-[11px] font-semibold text-zinc-400">
            {isEn ? "Channel" : "Channeli"}
          </p>
          <p className="text-sm font-black text-amber-400 truncate">
            {settings.siteName || "MOVIE KITONGA"}
          </p>
          {statsStorage && (
            <p className="text-[10px] text-zinc-400">
              Stats storage:{" "}
              <span className="text-emerald-400 font-bold">{statsStorage}</span>
            </p>
          )}
          {lastStatsSync && (
            <p className="text-[10px] text-zinc-500">
              Sync: {lastStatsSync}
            </p>
          )}

          <button
            type="button"
            onClick={() => {
              setActiveSection("POSTS");
              openNewPostModal();
            }}
            className="w-full rounded-lg bg-amber-500 px-3 py-2 text-xs font-extrabold text-black hover:bg-amber-400 cursor-pointer"
          >
            {isEn ? "+ NEW POST" : "+ CHAPISHO JIPYA"}
          </button>

          <button
            type="button"
            onClick={() => setActiveSection("POSTS")}
            className={`w-full text-left rounded-lg px-3 py-2 text-xs font-bold cursor-pointer ${
              activeSection === "POSTS"
                ? "bg-zinc-800 text-amber-300 border border-amber-500/40"
                : "bg-zinc-950 text-zinc-300 border border-zinc-800 hover:bg-zinc-900"
            }`}
          >
            🎬 {isEn ? "Posts & Media" : "Machapisho & Video"}
          </button>

          <button
            type="button"
            onClick={() => setActiveSection("SETTINGS")}
            className={`w-full text-left rounded-lg px-3 py-2 text-xs font-bold cursor-pointer ${
              activeSection === "SETTINGS"
                ? "bg-amber-500 text-black"
                : "bg-zinc-950 text-zinc-300 border border-zinc-800 hover:bg-zinc-900"
            }`}
          >
            ⚙️{" "}
            {isEn
              ? "Settings (Domain, Ads, Lang)"
              : "Mipangilio (Domain, Ads, Lugha)"}
          </button>

          <a
            href="/"
            className="block rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-semibold text-amber-400 hover:bg-zinc-900"
          >
            View Web ↗
          </a>
        </aside>

        <main className="flex-1 min-w-0 space-y-4">
          {isSaving && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-2 text-xs font-semibold text-amber-300">
              {isEn ? "Syncing to server..." : "Inahifadhi kwenye server..."}
            </div>
          )}

          {notice && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs font-semibold text-amber-200 flex items-center justify-between gap-2">
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice("")}
                className="text-amber-300 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {activeSection === "SETTINGS" ? (
            <form
              onSubmit={handleSaveSettings}
              className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                <div>
                  <h2 className="text-base font-extrabold text-white">
                    {isEn
                      ? "Website, Domain, Hosting, Ads & Language Settings"
                      : "Mipangilio ya Website, Domain, Hosting, Matangazo & Lugha"}
                  </h2>
                  <p className="text-xs text-zinc-400">
                    {isEn
                      ? "Customize site name/logo, language, domain/hosting details, AdSense, and custom ads."
                      : "Hariri jina na picha ya site, lugha (Kiswahili/English), domain & hosting, AdSense, na matangazo binafsi."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleToggleLanguage}
                  className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                >
                  {isEn
                    ? "Current: English (Switch to SW)"
                    : "Sasa: Kiswahili (Badili EN)"}
                </button>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-4 space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                  {isEn
                    ? "1. Website Name & Logo / Image"
                    : "1. Jina la Website & Picha / Logo"}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                      {isEn ? "Website Name" : "Jina la Website"}
                    </label>
                    <input
                      type="text"
                      value={settings.siteName}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          siteName: e.target.value,
                        }))
                      }
                      placeholder="MOVIE KITONGA"
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                      {isEn ? "Tagline / Subtitle" : "Kauli Mbiu / Maelezo Fupi"}
                    </label>
                    <input
                      type="text"
                      value={settings.tagline}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          tagline: e.target.value,
                        }))
                      }
                      placeholder="Filamu, Season, Simulizi & Cartoon"
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      {isEn
                        ? "Website Image / Logo (Pick File or Link)"
                        : "Picha / Logo ya Website (Chagua Faili au Weka Link)"}
                    </label>
                    <label className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-bold text-black hover:bg-amber-400 cursor-pointer">
                      <span>📁 {isEn ? "Choose Image" : "Chagua Picha"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoFileChange}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <input
                    type="text"
                    value={settings.siteLogo}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        siteLogo: e.target.value,
                      }))
                    }
                    placeholder={
                      isEn
                        ? "Paste logo/image URL or pick a file"
                        : "Weka link ya picha/logo au chagua faili kwenye kifaa chako"
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                  />

                  {settings.siteLogo && (
                    <div className="flex items-center gap-3 pt-1">
                      <img
                        src={settings.siteLogo}
                        alt={settings.siteName}
                        className="h-14 w-14 rounded-xl object-cover border border-zinc-700"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSettings((prev) => ({ ...prev, siteLogo: "" }))
                        }
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 hover:text-red-400 cursor-pointer"
                      >
                        {isEn ? "Remove Image" : "Ondoa Picha"}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-4 space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                  {isEn ? "2. Domain & Hosting" : "2. Domain & Hosting"}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                      {isEn ? "Custom Domain" : "Jina la Domain"}
                    </label>
                    <input
                      type="text"
                      value={settings.domainName}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          domainName: e.target.value,
                        }))
                      }
                      placeholder="mfano: moviekitonga.co.tz au moviekitonga.com"
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                      {isEn ? "Hosting Provider" : "Mtoa Huduma wa Hosting"}
                    </label>
                    <input
                      type="text"
                      value={settings.hostingProvider}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          hostingProvider: e.target.value,
                        }))
                      }
                      placeholder="mfano: Vercel, VPS, Namecheap, Truehost..."
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                    {isEn
                      ? "DNS / SSL / Hosting Notes"
                      : "Maelezo ya DNS / SSL / Hosting"}
                  </label>
                  <input
                    type="text"
                    value={settings.hostingNotes}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        hostingNotes: e.target.value,
                      }))
                    }
                    placeholder={
                      isEn
                        ? "A record / CNAME / SSL notes..."
                        : "Kumbukumbu za A record, CNAME, SSL au server..."
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-4 space-y-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                  {isEn
                    ? "3. Google AdSense & Custom Ads"
                    : "3. Matangazo ya Google AdSense & Matangazo Binafsi"}
                </h3>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.adsenseEnabled}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        adsenseEnabled: e.target.checked,
                      }))
                    }
                    className="rounded border-zinc-600"
                  />
                  <span>
                    {isEn
                      ? "Enable Google AdSense"
                      : "Washa Matangazo ya Google AdSense"}
                  </span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                      AdSense Publisher ID
                    </label>
                    <input
                      type="text"
                      value={settings.adsensePublisherId}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          adsensePublisherId: e.target.value,
                        }))
                      }
                      placeholder="ca-pub-xxxxxxxxxxxxxxxx"
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                      AdSense Slot ID
                    </label>
                    <input
                      type="text"
                      value={settings.adsenseSlotId}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          adsenseSlotId: e.target.value,
                        }))
                      }
                      placeholder="1234567890"
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="border-t border-zinc-800 pt-3 space-y-3">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.customAdsEnabled}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          customAdsEnabled: e.target.checked,
                        }))
                      }
                      className="rounded border-zinc-600"
                    />
                    <span>
                      {isEn
                        ? "Enable Custom / Direct Sponsor Ads"
                        : "Washa Matangazo Binafsi (Wadhamini / Wateja wa Moja kwa Moja)"}
                    </span>
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
                    <input
                      type="text"
                      value={newAdTitle}
                      onChange={(e) => setNewAdTitle(e.target.value)}
                      placeholder={
                        isEn
                          ? "Sponsor / Ad Title"
                          : "Jina la Tangazo / Mdhamini"
                      }
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                    />

                    <select
                      value={newAdPlacement}
                      onChange={(e) =>
                        setNewAdPlacement(
                          e.target.value as
                            | "HEADER"
                            | "BELOW_PLAYER"
                            | "FOOTER"
                        )
                      }
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                    >
                      <option value="HEADER">
                        {isEn ? "Top / Header" : "Juu (Header)"}
                      </option>
                      <option value="BELOW_PLAYER">
                        {isEn ? "Below Player" : "Chini ya Player"}
                      </option>
                      <option value="FOOTER">
                        {isEn ? "Footer" : "Chini kabisa (Footer)"}
                      </option>
                    </select>

                    <input
                      type="text"
                      value={newAdBadge}
                      onChange={(e) => setNewAdBadge(e.target.value)}
                      placeholder={
                        isEn
                          ? "Badge (e.g. SPONSOR, VIP, NEW)"
                          : "Lebo (mfano: SPONSOR, OFA, MPYA)"
                      }
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                    />

                    <input
                      type="text"
                      value={newAdButtonText}
                      onChange={(e) => setNewAdButtonText(e.target.value)}
                      placeholder={
                        isEn
                          ? "Button text (e.g. Visit Now)"
                          : "Maneno ya kitufe (mfano: Tazama / Lipia)"
                      }
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                    />

                    <input
                      type="text"
                      value={newAdDescription}
                      onChange={(e) => setNewAdDescription(e.target.value)}
                      placeholder={
                        isEn
                          ? "Short ad description..."
                          : "Maelezo mafupi ya tangazo..."
                      }
                      className="sm:col-span-2 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                    />

                    <input
                      type="text"
                      value={newAdImageUrl}
                      onChange={(e) => setNewAdImageUrl(e.target.value)}
                      placeholder={
                        isEn
                          ? "Banner image URL or choose file"
                          : "Link ya picha ya tangazo au chagua faili"
                      }
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                    />

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newAdClickUrl}
                        onChange={(e) => setNewAdClickUrl(e.target.value)}
                        placeholder={
                          isEn
                            ? "Any link (https://..., t.me/..., wa.me/...)"
                            : "Link yoyote (https://..., t.me/..., wa.me/...)"
                        }
                        className="flex-1 min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                      />
                      <label className="inline-flex items-center rounded-lg border border-zinc-600 bg-zinc-800 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-zinc-700 cursor-pointer shrink-0">
                        <span>📁</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleAdImageFileChange}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {(newAdTitle || newAdImageUrl || newAdClickUrl) && (
                      <div className="sm:col-span-2 rounded-xl border border-amber-500/30 bg-zinc-950 p-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {newAdImageUrl && (
                            <img
                              src={newAdImageUrl}
                              alt="Ad preview"
                              className="h-12 w-20 rounded object-cover border border-zinc-700 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <span className="inline-block rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-300">
                              {newAdBadge || "SPONSOR"} • {newAdPlacement}
                            </span>
                            <p className="text-xs font-bold text-white truncate">
                              {newAdTitle || "Jina la Tangazo"}
                            </p>
                            {newAdDescription && (
                              <p className="text-[11px] text-zinc-400 truncate">
                                {newAdDescription}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-extrabold text-black">
                          {newAdButtonText || "Fungua"} ↗
                        </span>
                      </div>
                    )}

                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="button"
                        onClick={handleAddCustomAd}
                        className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-black hover:bg-amber-400 cursor-pointer"
                      >
                        + {isEn ? "Add Custom Ad" : "Ongeza Tangazo Binafsi"}
                      </button>
                    </div>
                  </div>

                  {settings.customAds.length > 0 && (
                    <div className="space-y-2">
                      {settings.customAds.map((ad) => (
                        <div
                          key={ad.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-900 p-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {ad.imageUrl && (
                              <img
                                src={ad.imageUrl}
                                alt={ad.title}
                                className="h-10 w-16 shrink-0 rounded object-cover border border-zinc-700"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="font-bold text-white truncate">
                                <span className="mr-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] text-amber-300">
                                  {ad.badge || "SPONSOR"}
                                </span>
                                {ad.title}
                              </p>
                              <p className="text-[10px] text-zinc-400 truncate">
                                {ad.placement} •{" "}
                                <span
                                  className={
                                    ad.active
                                      ? "text-emerald-400"
                                      : "text-zinc-500"
                                  }
                                >
                                  {ad.active
                                    ? isEn
                                      ? "Active"
                                      : "Linafanya kazi"
                                    : isEn
                                    ? "Paused"
                                    : "Limezimwa"}
                                </span>{" "}
                                • 🖱️ {ad.clicks || 0} clicks
                                {ad.clickUrl ? ` • ${ad.clickUrl}` : ""}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {ad.clickUrl && (
                              <button
                                type="button"
                                onClick={() => handleTestAndTrackAdClick(ad)}
                                className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                              >
                                {ad.buttonText || "Fungua"} ↗
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleToggleAdActive(ad.id)}
                              className="rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-zinc-800 cursor-pointer"
                            >
                              {ad.active
                                ? isEn
                                  ? "Pause"
                                  : "Zima"
                                : isEn
                                ? "Enable"
                                : "Washa"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomAd(ad.id)}
                              className="rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[11px] font-semibold text-red-300 hover:bg-red-500/20 cursor-pointer"
                            >
                              {isEn ? "Delete" : "Futa"}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="submit"
                  className="rounded-lg bg-amber-500 px-5 py-2 text-xs font-extrabold text-black hover:bg-amber-400 cursor-pointer"
                >
                  {isEn ? "SAVE ALL SETTINGS" : "HIFADHI MIPANGILIO YOTE"}
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-2">
                <span className="text-[11px] font-bold text-zinc-300">
                  {isEn ? "Analytics Period:" : "Kipindi cha Analytics:"}
                </span>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {(
                    [
                      { key: "DAY", sw: "Siku (24h)", en: "Day" },
                      { key: "WEEK", sw: "Wiki (7d)", en: "Week" },
                      { key: "MONTH", sw: "Mwezi (30d)", en: "Month" },
                      { key: "ALL", sw: "Yote", en: "All Time" },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => {
                        setAnalyticsPeriod(p.key);
                        fetchRealStats(false, p.key);
                      }}
                      className={`rounded-lg px-2.5 py-1 font-semibold cursor-pointer ${
                        analyticsPeriod === p.key
                          ? "bg-amber-500 text-black"
                          : "bg-zinc-950 text-zinc-300 border border-zinc-800 hover:bg-zinc-800"
                      }`}
                    >
                      {isEn ? p.en : p.sw}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <p className="text-[11px] text-zinc-400">
                    {isEn ? "Total Posts" : "Machapisho Yote"}
                  </p>
                  <p className="mt-1 text-lg font-black text-white">
                    {posts.length}
                  </p>
                  <p className="text-[10px] text-zinc-400">
                    {isEn ? "Free" : "Bure"}: {totalFree} • VIP: {totalVip} •{" "}
                    {isEn ? "Draft" : "Rasimu"}: {totalDrafts}
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <p className="text-[11px] text-zinc-400">
                    {isEn ? "Real Views" : "Views Halisi"} ({periodLabel})
                  </p>
                  <p className="mt-1 text-lg font-black text-amber-400">
                    {formatCompactCount(analyticsSummary.views)}
                  </p>
                  <p className="text-[10px] text-zinc-400 truncate">
                    {analyticsSummary.topPost
                      ? `Top: ${analyticsSummary.topPost.title}`
                      : isEn
                      ? "No views yet"
                      : "Hakuna views"}
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <p className="text-[11px] text-zinc-400">
                    {isEn ? "Real Likes" : "Likes Halisi"} ({periodLabel})
                  </p>
                  <p className="mt-1 text-lg font-black text-rose-400">
                    {formatCompactCount(analyticsSummary.likes)}
                  </p>
                  <p className="text-[10px] text-zinc-400">
                    {isEn ? "Comments" : "Maoni"}: {analyticsSummary.comments} •{" "}
                    {analyticsSummary.engagementRate}%
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <p className="text-[11px] text-zinc-400">
                    {isEn ? "Ad Clicks" : "Clicks za Matangazo"}
                  </p>
                  <p className="mt-1 text-lg font-black text-sky-400">
                    {formatCompactCount(analyticsSummary.adClicks)}
                  </p>
                  <p className="text-[10px] text-zinc-400">
                    VIP: {totalVip} • {isEn ? "Free" : "Bure"}: {totalFree}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {[
                    {
                      key: "ALL",
                      label: `${isEn ? "All" : "Yote"} (${posts.length})`,
                    },
                    {
                      key: "Free",
                      label: `${isEn ? "Free" : "Bure"} (${totalFree})`,
                    },
                    { key: "VIP", label: `VIP (${totalVip})` },
                    {
                      key: "DRAFT",
                      label: `${isEn ? "Drafts" : "Rasimu"} (${totalDrafts})`,
                    },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() =>
                        setFilterTab(
                          tab.key as "ALL" | "Free" | "VIP" | "DRAFT"
                        )
                      }
                      className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                        filterTab === tab.key
                          ? "bg-amber-500 text-black"
                          : "bg-zinc-950 text-zinc-300 border border-zinc-800 hover:bg-zinc-800"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={openNewPostModal}
                  className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-black hover:bg-amber-400 cursor-pointer"
                >
                  {isEn ? "+ NEW POST" : "+ CHAPISHO JIPYA"}
                </button>
              </div>

              <div className="space-y-3">
                {filteredPosts.length === 0 ? (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-6 text-center text-xs text-zinc-400">
                    {isEn
                      ? "No posts in this filter yet. Click "
                      : "Hakuna chapisho katika kundi hili. Bonyeza "}
                    <button
                      type="button"
                      onClick={openNewPostModal}
                      className="text-amber-400 underline font-semibold cursor-pointer"
                    >
                      {isEn ? "+ NEW POST" : "+ CHAPISHO JIPYA"}
                    </button>
                    {isEn ? " to add one." : " kuongeza."}
                  </div>
                ) : (
                  filteredPosts.map((post) => {
                    const stats = getPostEngagement(
                      post,
                      realStatsMap,
                      analyticsPeriod
                    );
                    const hasPlayableVideo = Boolean(
                      post.teaserUrl ||
                        post.videoUrl ||
                        post.episodes?.[0]?.url ||
                        post.extraLinks?.[0]?.url
                    );
                    const cleanCategory = normalizeCategoryName(post.category);
                    const cleanSeasonText = normalizeSeason(
                      cleanCategory,
                      post.season
                    );
                    const metaLine = [
                      cleanCategory,
                      cleanSeasonText,
                      post.year,
                    ]
                      .filter(Boolean)
                      .join(" • ");

                    return (
                      <div
                        key={post.id}
                        className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            {post.poster ? (
                              <img
                                src={post.poster}
                                alt={post.title}
                                className="h-16 w-24 shrink-0 rounded-lg object-cover border border-zinc-700"
                              />
                            ) : (
                              <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg bg-zinc-950 border border-zinc-800 text-[10px] font-bold text-amber-400">
                                NO POSTER
                              </div>
                            )}

                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-bold text-white break-words">
                                  {post.title}
                                </p>
                                {post.featuredTop && (
                                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                    Featured
                                  </span>
                                )}
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    post.status === "DRAFT"
                                      ? "bg-zinc-800 text-zinc-300"
                                      : "bg-emerald-500/20 text-emerald-300"
                                  }`}
                                >
                                  {post.status === "DRAFT"
                                    ? isEn
                                      ? "Draft"
                                      : "Rasimu"
                                    : isEn
                                    ? "Published"
                                    : "Imechapishwa"}
                                </span>
                              </div>

                              <p className="text-[11px] text-zinc-400">
                                {metaLine} •{" "}
                                <span className="text-amber-400 font-semibold">
                                  {post.access}
                                </span>
                                {post.access === "VIP" && post.price
                                  ? ` (${post.price})`
                                  : ""}
                                {post.episodes?.length > 0
                                  ? ` • ${
                                      isEn ? "Episodes" : "Vipande"
                                    }: ${post.episodes.length}`
                                  : ""}
                                {post.extraLinks && post.extraLinks.length > 0
                                  ? ` • Links: ${post.extraLinks.length}`
                                  : ""}
                              </p>

                              {post.description && (
                                <p className="text-xs text-zinc-300 line-clamp-2">
                                  {post.description}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-zinc-400">
                                <span>
                                  👀 {formatCompactCount(stats.views)} views (
                                  {periodLabel})
                                </span>
                                <span>
                                  ❤️ {formatCompactCount(stats.likes)} likes (
                                  {periodLabel})
                                </span>
                                <span>
                                  💬 {formatCompactCount(stats.comments)}{" "}
                                  {isEn ? "comments" : "comments"}
                                </span>
                                <span>🕒 {post.createdAt}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap sm:flex-col items-end gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleEditPost(post)}
                              className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                            >
                              ✏️ {isEn ? "Edit" : "Hariri"}
                            </button>

                            <button
                              type="button"
                              onClick={() => setTeaserPost(post)}
                              disabled={!hasPlayableVideo}
                              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                                hasPlayableVideo
                                  ? "border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20"
                                  : "border-zinc-800 bg-zinc-950 text-zinc-600 cursor-not-allowed"
                              }`}
                            >
                              ▶️ {isEn ? "Play Teaser" : "Cheza Kionjo"}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeletePost(post.id)}
                              className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20 cursor-pointer"
                            >
                              🗑️ {isEn ? "Delete" : "Futa"}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </main>
      </div>

      {teaserPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3">
          <div className="w-full max-w-2xl rounded-2xl border border-zinc-700 bg-zinc-950 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
              <div>
                <p className="text-[10px] font-bold uppercase text-amber-400">
                  {isEn ? "Teaser / Video Preview" : "Kionjo / Video Preview"}
                </p>
                <h3 className="text-sm font-bold text-white">
                  {teaserPost.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTeaserPost(null)}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-bold text-zinc-300 hover:bg-zinc-800 cursor-pointer"
              >
                ✕ {isEn ? "Close" : "Funga"}
              </button>
            </div>

            <div className="aspect-video w-full overflow-hidden rounded-xl bg-black border border-zinc-800">
              {activeTeaserSource ? (
                isEmbeddableIframeUrl(activeTeaserSource) ? (
                  <iframe
                    src={activeTeaserSource}
                    title={teaserPost.title}
                    allow="autoplay; encrypted-media; fullscreen"
                    allowFullScreen
                    className="h-full w-full border-0"
                  />
                ) : (
                  <video
                    src={activeTeaserSource}
                    controls
                    autoPlay
                    className="h-full w-full"
                  />
                )
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-zinc-400">
                  {isEn
                    ? "No teaser or video link for this post."
                    : "Hakuna link au faili la kionjo kwa chapisho hili."}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handlePublish}
            className="my-auto w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-950 p-4 sm:p-6 text-zinc-100 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                {editingPostId
                  ? isEn
                    ? "Edit Post"
                    : "Hariri Chapisho"
                  : isEn
                  ? "New Post"
                  : "Chapisho Jipya"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setIsModalOpen(false);
                }}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-bold text-zinc-300 hover:bg-zinc-800 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                  {isEn
                    ? "Movie / Series / Post Title"
                    : "Kichwa cha Filamu / Tamthilia / Chapisho"}
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Mfano: AJIN _C _ Imetafsliwa Kiswahili"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              {category.toLowerCase() === "season" && (
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                    {isEn ? "Season / Part" : "Sehemu / Season"}
                  </label>
                  <input
                    type="text"
                    value={season}
                    onChange={(e) => setSeason(e.target.value)}
                    placeholder="Season 1"
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                  {isEn ? "Year" : "Mwaka (Year)"}
                </label>
                <input
                  type="text"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="2026"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                  {isEn ? "Access Type" : "Aina ya Ufikiaji"}
                </label>
                <select
                  value={access}
                  onChange={(e) =>
                    setAccess(e.target.value === "VIP" ? "VIP" : "Free")
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                >
                  <option value="Free">{isEn ? "Free" : "Bure (Free)"}</option>
                  <option value="VIP">VIP</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                  {isEn ? "Publish Status" : "Hali ya Kuchapisha"}
                </label>
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(
                      e.target.value === "DRAFT" ? "DRAFT" : "PUBLISHED"
                    )
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                >
                  <option value="PUBLISHED">
                    {isEn
                      ? "Publish Now (Public)"
                      : "Chapisha Moja kwa Moja (Public)"}
                  </option>
                  <option value="DRAFT">
                    {isEn ? "Draft" : "Rasimu (Draft)"}
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                  {isEn ? "Category" : "Kategoria"}
                </label>
                <select
                  value={category}
                  onChange={(e) => {
                    const nextCat = normalizeCategoryName(e.target.value);
                    setCategory(nextCat);
                    if (nextCat.toLowerCase() !== "season") {
                      setSeason("");
                    }
                  }}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                >
                  <option value="Single movie">Single movie</option>
                  <option value="Season">Season</option>
                  <option value="Bongo Movie">Bongo Movie</option>
                  <option value="Simulizi">Simulizi</option>
                  <option value="Cartoon">Cartoon</option>
                  <option value="Wakubwa 18+">Wakubwa 18+</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                  {isEn ? "Payment Link" : "Link ya Kulipia (Payment Link)"}
                </label>
                <input
                  type="text"
                  value={paymentLink}
                  onChange={(e) => setPaymentLink(e.target.value)}
                  placeholder="https://... au link yoyote"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                  {isEn ? "Price (e.g. 2,000 TZS)" : "Bei (mfano: 2,000 TZS)"}
                </label>
                <input
                  type="text"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="TZS 2,000"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-bold text-amber-300">
                  {isEn
                    ? "Poster / Thumbnail (Choose File or Link)"
                    : "Picha / Thumbnail (Chagua Faili au Weka Link)"}
                </label>
                <label className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-bold text-black hover:bg-amber-400 cursor-pointer">
                  <span>📁 {isEn ? "Choose Image" : "Chagua Picha"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePosterFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <input
                type="text"
                value={poster}
                onChange={(e) => setPoster(e.target.value)}
                placeholder={
                  isEn
                    ? "Paste any image URL or choose a file"
                    : "Weka link yoyote ya picha au bonyeza Chagua Picha"
                }
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
              />

              {posterFileName && (
                <p className="text-[11px] text-emerald-400">
                  {isEn ? "Selected image" : "Faili la picha lililochaguliwa"}:{" "}
                  {posterFileName}
                </p>
              )}

              {poster && (
                <img
                  src={poster}
                  alt="Poster preview"
                  className="h-28 w-44 rounded-lg object-cover border border-zinc-700"
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-zinc-200">
                    {isEn
                      ? "Full Video / Any Link"
                      : "Video Kamili / Link Yoyote"}
                  </label>
                  <label className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 border border-zinc-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-zinc-700 cursor-pointer">
                    <span>🎬 {isEn ? "Choose Video" : "Chagua Video"}</span>
                    <input
                      type="file"
                      accept="video/*"
                      onChange={handleVideoFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                <input
                  type="text"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder={
                    isEn
                      ? "Any URL (Drive, R2, Bunny, YouTube, t.me, etc.)"
                      : "Link yoyote (Drive, R2, Bunny, YouTube, Telegram, n.k.)"
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                />

                {videoFileName && (
                  <p className="text-[11px] text-emerald-400 truncate">
                    Video: {videoFileName}
                  </p>
                )}

                {videoUrl &&
                  !isBlobUrl(videoUrl) &&
                  !isEmbeddableIframeUrl(videoUrl) && (
                    <video
                      src={normalizeFlexibleUrl(videoUrl)}
                      controls
                      className="h-28 w-full rounded-lg bg-black border border-zinc-800"
                    />
                  )}
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-amber-300">
                    {isEn
                      ? "Clip / Teaser / Any Link"
                      : "Kipande / Kionjo / Link Yoyote"}
                  </label>
                  <label className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-black hover:bg-amber-400 cursor-pointer">
                    <span>🎞️ {isEn ? "Choose Teaser" : "Chagua Kionjo"}</span>
                    <input
                      type="file"
                      accept="video/*"
                      onChange={handleTeaserFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                <input
                  type="text"
                  value={teaserUrl}
                  onChange={(e) => setTeaserUrl(e.target.value)}
                  placeholder={
                    isEn
                      ? "Any teaser or external link"
                      : "Link yoyote ya kionjo au ukurasa"
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                />

                {teaserFileName && (
                  <p className="text-[11px] text-emerald-400 truncate">
                    {isEn ? "Teaser" : "Kionjo"}: {teaserFileName}
                  </p>
                )}

                {teaserUrl &&
                  !isBlobUrl(teaserUrl) &&
                  !isEmbeddableIframeUrl(teaserUrl) && (
                    <video
                      src={normalizeFlexibleUrl(teaserUrl)}
                      controls
                      className="h-28 w-full rounded-lg bg-black border border-zinc-800"
                    />
                  )}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-amber-300">
                  {isEn
                    ? "EXTRA LINKS (Telegram, WhatsApp, Download, Mirror, etc.)"
                    : "LINK ZA ZIADA (Telegram, WhatsApp, Download, Mirror, n.k.)"}
                </span>
                <button
                  type="button"
                  onClick={handleAddExtraLink}
                  className="rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-zinc-700 cursor-pointer"
                >
                  + {isEn ? "Add Link" : "Ongeza Link"}
                </button>
              </div>

              {extraLinks.map((lnk, idx) => (
                <div
                  key={lnk.id}
                  className="grid grid-cols-1 sm:grid-cols-[0.9fr_1fr_1.5fr_auto] gap-2 items-center"
                >
                  <select
                    value={lnk.type}
                    onChange={(e) =>
                      handleExtraLinkChange(lnk.id, "type", e.target.value)
                    }
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                  >
                    <option value="WATCH">Watch</option>
                    <option value="DOWNLOAD">Download</option>
                    <option value="TELEGRAM">Telegram</option>
                    <option value="WHATSAPP">WhatsApp</option>
                    <option value="OTHER">Other</option>
                  </select>
                  <input
                    type="text"
                    value={lnk.label}
                    onChange={(e) =>
                      handleExtraLinkChange(lnk.id, "label", e.target.value)
                    }
                    placeholder={`Link ${idx + 1} label`}
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={lnk.url}
                    onChange={(e) =>
                      handleExtraLinkChange(lnk.id, "url", e.target.value)
                    }
                    placeholder="https://... / t.me/... / wa.me/..."
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveExtraLink(lnk.id)}
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-400 hover:text-red-400 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                {isEn ? "Content Description" : "Maelezo ya Maudhui"}
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  isEn
                    ? "Write movie or episode details..."
                    : "Andika maelezo mafupi ya filamu au kipindi..."
                }
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={featuredTop}
                onChange={(e) => setFeaturedTop(e.target.checked)}
                className="rounded border-zinc-600"
              />
              <span>
                {isEn ? "Pin to Top (Featured)" : "Weka Juu (Featured Top)"}
              </span>
            </label>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-zinc-200">
                  {isEn
                    ? "PARTS / EPISODES (Optional - for Season or multiple parts)"
                    : "VIPANDE / EPISODES (Hiari - kwa Season au vipande vingi)"}
                </span>
                <button
                  type="button"
                  onClick={handleAddEpisode}
                  className="rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-zinc-700 cursor-pointer"
                >
                  + {isEn ? "Add Episode" : "Ongeza Episode"}
                </button>
              </div>

              <div className="space-y-2.5">
                {episodes.map((ep, idx) => {
                  const epAccess: "Free" | "VIP" =
                    ep.access === "VIP" ? "VIP" : "Free";
                  return (
                    <div
                      key={ep.id}
                      className="rounded-lg border border-zinc-800 bg-zinc-950/90 p-2.5 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_auto_auto] gap-2 items-center">
                        <input
                          type="text"
                          value={ep.title}
                          onChange={(e) =>
                            handleEpisodeChange(ep.id, "title", e.target.value)
                          }
                          placeholder={`Episode ${idx + 1}`}
                          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={ep.url}
                          onChange={(e) =>
                            handleEpisodeChange(ep.id, "url", e.target.value)
                          }
                          placeholder="https://... au link yoyote"
                          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                        />
                        <select
                          value={epAccess}
                          onChange={(e) =>
                            handleEpisodeChange(ep.id, "access", e.target.value)
                          }
                          aria-label={
                            isEn
                              ? `Episode ${idx + 1} access`
                              : `Aina ya kipande ${idx + 1}`
                          }
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold focus:outline-none cursor-pointer ${
                            epAccess === "VIP"
                              ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                              : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          }`}
                        >
                          <option value="Free">
                            {isEn ? "Free" : "Bure (Free)"}
                          </option>
                          <option value="VIP">VIP</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRemoveEpisode(ep.id)}
                          className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-400 hover:text-red-400 cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>

                      {epAccess === "VIP" && (
                        <div className="space-y-2 pt-0.5">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={ep.packName ?? ""}
                              onChange={(e) =>
                                handleEpisodeChange(
                                  ep.id,
                                  "packName",
                                  e.target.value
                                )
                              }
                              placeholder={
                                isEn
                                  ? "Group / Pack (e.g. Pack 1: Ep 1-5)"
                                  : "Kundi / Pack (mfano: Kundi 1: Ep 1-5)"
                              }
                              className="rounded-lg border border-amber-500/30 bg-zinc-900 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={ep.price ?? ""}
                              onChange={(e) =>
                                handleEpisodeChange(
                                  ep.id,
                                  "price",
                                  e.target.value
                                )
                              }
                              placeholder={
                                price ||
                                (isEn
                                  ? "Group/VIP price (e.g. TZS 3,000)"
                                  : "Bei ya kundi/VIP (mfano: TZS 3,000)")
                              }
                              className="rounded-lg border border-amber-500/30 bg-zinc-900 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={ep.paymentLink ?? ""}
                              onChange={(e) =>
                                handleEpisodeChange(
                                  ep.id,
                                  "paymentLink",
                                  e.target.value
                                )
                              }
                              placeholder={
                                paymentLink ||
                                (isEn
                                  ? "Group payment link (https://...)"
                                  : "Link ya kulipia kundi (https://...)")
                              }
                              className="rounded-lg border border-amber-500/30 bg-zinc-900 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-400">
                            <span>
                              {isEn
                                ? "Episodes with the same Pack name belong to one payment bundle."
                                : "Vipande vyenye jina la Kundi linalofanana hulipiwa pamoja kama kundi moja."}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleApplyPackToMatchingEpisodes(ep)
                              }
                              className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-300 hover:bg-amber-500/20 cursor-pointer shrink-0"
                            >
                              {isEn ? "Sync to Group" : "Sawazisha Kundi"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-800 pt-3">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setIsModalOpen(false);
                }}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                {isEn ? "Cancel" : "Ghairi"}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-amber-500 px-5 py-2 text-xs font-extrabold text-black hover:bg-amber-400 cursor-pointer"
              >
                {editingPostId
                  ? isEn
                    ? "SAVE CHANGES"
                    : "HIFADHI MABADILIKO"
                  : isEn
                  ? "PUBLISH NOW"
                  : "CHAPISHA SASA"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
