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

type RealStatsItem = {
  realViews?: number;
  realLikes?: number;
};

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
  palmpesaEnabled?: boolean;
  palmpesaBaseUrl?: string;
  palmpesaUserRef?: string;
  updatedAt?: number;
};

type EngagementSummary = {
  views: number;
  likes: number;
  comments: number;
  source: "server" | "post";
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
  palmpesaEnabled: true,
  palmpesaBaseUrl: "https://palmpesa.drmlelwa.co.tz",
  palmpesaUserRef: "USR-66CF30673886",
  updatedAt: 0,
};

function parsePriceToTzs(rawPrice: string, fallback = 2000): number {
  const digits = String(rawPrice || "").replace(/[^0-9]/g, "");
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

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

function sanitizeComments(raw: unknown): PostCommentItem[] {
  if (!Array.isArray(raw)) return [];
  const list: PostCommentItem[] = [];
  for (let idx = 0; idx < raw.length; idx++) {
    const c = raw[idx];
    const item = (c && typeof c === "object" ? c : {}) as Record<string, unknown>;
    const text = String(item.text ?? item.comment ?? "").trim();
    if (!text) continue;
    list.push({
      id: String(item.id ?? `cmt_${idx}`),
      author: String(item.author ?? item.name ?? "Mtazamaji").trim() || "Mtazamaji",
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
    const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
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
  if (titleKey && realStatsMap[`title:${titleKey}`]) return realStatsMap[`title:${titleKey}`];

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
    views?: number;
    likes?: number;
    comments?: PostCommentItem[] | number;
  },
  realStatsMap?: Record<string, RealStatsItem>
): EngagementSummary {
  const serverItem = findServerStatForPost(post, realStatsMap);
  const comments = Array.isArray(post.comments)
    ? post.comments.length
    : Math.max(0, Number(post.comments) || 0);

  if (serverItem) {
    return {
      views: Math.max(0, Math.floor(Number(serverItem.realViews ?? 0) || 0)),
      likes: Math.max(0, Math.floor(Number(serverItem.realLikes ?? 0) || 0)),
      comments,
      source: "server",
    };
  }

  return {
    views: Math.max(0, Math.floor(Number(post.views) || 0)),
    likes: Math.max(0, Math.floor(Number(post.likes) || 0)),
    comments,
    source: "post",
  };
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
      const e = (ep && typeof ep === "object" ? ep : {}) as Record<string, unknown>;
      const rawUrl = normalizeFlexibleUrl(e.url ?? "");
      const epAccess: "Free" | "VIP" =
        e.access === "VIP" ? "VIP" : e.access === "Free" ? "Free" : postAccess;
      const epPrice = epAccess === "VIP" ? String(e.price ?? postPrice) : "";
      const epPaymentLink =
        epAccess === "VIP" ? normalizeFlexibleUrl(e.paymentLink ?? postPaymentLink) : "";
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

  return {
    id: String(item.id ?? `post_${Date.now()}_${idx}`),
    title: String(item.title ?? item.name ?? ""),
    season: normalizeSeason(cat, String(item.season ?? "")),
    year: String(item.year ?? "2026"),
    access: postAccess,
    status: String(item.status ?? "PUBLISHED").toUpperCase() === "DRAFT" ? "DRAFT" : "PUBLISHED",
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
    views: Math.max(0, Number(item.views) || 0),
    likes: Math.max(0, Number(item.likes) || 0),
    comments: sanitizeComments(item.comments),
  };
}

function getPostDedupeKey(post: AdminPost): string {
  const id = String(post.id || "").trim().toLowerCase();
  if (id) return `id:${id}`;
  const title = String(post.title || "").trim().toLowerCase();
  return title ? `title:${title}` : "";
}

function mergeAdminPosts(primaryList: AdminPost[], secondaryList: AdminPost[]): AdminPost[] {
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
        extraLinks: item.extraLinks?.length ? item.extraLinks : existing.extraLinks,
        description: item.description || existing.description,
        episodes: item.episodes?.length ? item.episodes : existing.episodes,
        views: Math.max(existing.views || 0, item.views || 0),
        likes: Math.max(existing.likes || 0, item.likes || 0),
        comments: item.comments?.length ? item.comments : existing.comments,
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
            (item && typeof item === "object" ? item : {}) as Record<string, unknown>,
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
  const parsed = (raw && typeof raw === "object" ? raw : {}) as Partial<SiteSettings>;
  const ads: CustomAdItem[] = Array.isArray(parsed.customAds)
    ? parsed.customAds
        .map((a, i) => {
          const item = (a && typeof a === "object" ? a : {}) as Partial<CustomAdItem>;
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
    palmpesaEnabled: parsed.palmpesaEnabled !== false,
    palmpesaBaseUrl:
      String(parsed.palmpesaBaseUrl || DEFAULT_SETTINGS.palmpesaBaseUrl).trim() ||
      DEFAULT_SETTINGS.palmpesaBaseUrl!,
    palmpesaUserRef:
      String(parsed.palmpesaUserRef || DEFAULT_SETTINGS.palmpesaUserRef).trim() ||
      DEFAULT_SETTINGS.palmpesaUserRef!,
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
  const [realStatsMap, setRealStatsMap] = useState<Record<string, RealStatsItem>>({});
  const [statsStorage, setStatsStorage] = useState<string>("");
  const [lastStatsSync, setLastStatsSync] = useState<string>("");
  const [isRefreshingStats, setIsRefreshingStats] = useState(false);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [activeSection, setActiveSection] = useState<"POSTS" | "SETTINGS">("POSTS");
  const [filterTab, setFilterTab] = useState<"ALL" | "Free" | "VIP" | "DRAFT">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [teaserPost, setTeaserPost] = useState<AdminPost | null>(null);
  const [darkMode, setDarkMode] = useState(true);
  const [notice, setNotice] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Palm Pesa AUTO status (haionyeshi key kamili)
  const [palmpesaConfigured, setPalmpesaConfigured] = useState(true);
  const [palmpesaMaskedKey, setPalmpesaMaskedKey] = useState("KV / Secret");
  const [palmpesaNewKey, setPalmpesaNewKey] = useState("");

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
  const [newAdPlacement, setNewAdPlacement] = useState<"HEADER" | "BELOW_PLAYER" | "FOOTER">(
    "BELOW_PLAYER"
  );

  const isEn = settings.language === "en";

  async function fetchPalmPesaStatus() {
    try {
      const res = await fetch("/api/admin/palmpesa", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setPalmpesaConfigured(Boolean(data?.configured));
      if (data?.maskedKey) setPalmpesaMaskedKey(String(data.maskedKey));
      if (data?.userRef || data?.baseUrl) {
        setSettings((prev) => ({
          ...prev,
          palmpesaUserRef: data.userRef || prev.palmpesaUserRef,
          palmpesaBaseUrl: data.baseUrl || prev.palmpesaBaseUrl,
        }));
      }
    } catch {}
  }

  async function handleSavePalmPesaAuto() {
    setIsSaving(true);
    try {
      const payload: Record<string, string> = {
        userRef: (settings.palmpesaUserRef || "USR-66CF30673886").trim(),
        baseUrl: (settings.palmpesaBaseUrl || "https://palmpesa.drmlelwa.co.tz").trim(),
      };
      if (palmpesaNewKey.trim()) {
        payload.apiKey = palmpesaNewKey.trim();
      }

      const res = await fetch("/api/admin/palmpesa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice(data?.error || "Imeshindwa kuhifadhi Palm Pesa AUTO.");
        return;
      }
      setPalmpesaConfigured(true);
      if (data?.maskedKey) setPalmpesaMaskedKey(String(data.maskedKey));
      setPalmpesaNewKey("");
      setNotice(
        isEn
          ? "Palm Pesa AUTO saved in KV. No need to re-enter."
          : "Palm Pesa AUTO imekaa kwenye KV. Huna haja ya kuiweka tena."
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function syncVideoPricingToServer(post: AdminPost) {
    if (post.access !== "VIP" || post.status === "DRAFT") return;
    const priceTzs = parsePriceToTzs(post.price, 2000);
    try {
      await fetch("/api/admin/videos/pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: post.id,
          title: post.title,
          isVip: true,
          priceTzs,
        }),
      });
    } catch {}
  }

  async function syncSettingsToWorld(nextSettings: SiteSettings, msgSw?: string, msgEn?: string) {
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

  async function fetchRealStats(showNotice = false) {
    setIsRefreshingStats(true);
    try {
      const res = await fetch("/api/views", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const rawStats =
        data?.stats && typeof data.stats === "object"
          ? (data.stats as Record<string, RealStatsItem>)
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
      if (typeof data.storage === "string") setStatsStorage(data.storage);
      if (showNotice) {
        setNotice(
          isEn
            ? `Real stats refreshed (${Object.keys(rawStats).length} items).`
            : `Takwimu halisi zimesasishwa (vipengele ${Object.keys(rawStats).length}).`
        );
      }
    } finally {
      setIsRefreshingStats(false);
    }
  }

  useEffect(() => {
    let active = true;
    try {
      const unlocked = sessionStorage.getItem(ADMIN_AUTH_STORAGE_KEY) === "granted";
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
        if (!active || !serverSettings || typeof serverSettings !== "object") return;
        const cleanServer = sanitizeSettings(serverSettings);
        const merged: SiteSettings = {
          ...loadedSettings,
          ...cleanServer,
          customAds: cleanServer.customAds.length ? cleanServer.customAds : loadedSettings.customAds,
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
            (item && typeof item === "object" ? item : {}) as Record<string, unknown>,
            idx
          )
        );
        const hasSynced = localStorage.getItem(SERVER_SYNCED_FLAG_KEY) === "1";
        if (cleanServerPosts.length > 0 || hasSynced) {
          setPosts(cleanServerPosts);
          saveAllPosts(cleanServerPosts);
          localStorage.setItem(SERVER_SYNCED_FLAG_KEY, "1");
        }
      } catch {}
    }

    fetchWorldSettings();
    fetchPalmPesaStatus();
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

  async function syncPostsToServer(
    nextPosts: AdminPost[],
    successMsgSw: string,
    successMsgEn: string,
    changedPost?: AdminPost
  ) {
    setIsSaving(true);
    setPosts(nextPosts);
    saveAllPosts(nextPosts);

    if (changedPost) {
      await syncVideoPricingToServer(changedPost);
    }

    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ posts: nextPosts }),
      });
      if (!res.ok) {
        setNotice(isEn ? `Saved locally (HTTP ${res.status}).` : `Imehifadhiwa kwenye kifaa (HTTP ${res.status}).`);
        return;
      }
      localStorage.setItem(SERVER_SYNCED_FLAG_KEY, "1");
      setNotice(isEn ? successMsgEn : successMsgSw);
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
  };

  const handleToggleLanguage = async () => {
    const nextLang: "sw" | "en" = settings.language === "sw" ? "en" : "sw";
    await syncSettingsToWorld(
      { ...settings, language: nextLang },
      "Lugha imebadilishwa kuwa Kiswahili.",
      "Language switched to English."
    );
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
      if (typeof reader.result === "string") setNewAdImageUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleAddCustomAd = async () => {
    if (!newAdTitle.trim()) return;
    const item: CustomAdItem = {
      id: `ad_${Date.now()}`,
      title: newAdTitle.trim(),
      description: newAdDescription.trim(),
      badge: newAdBadge.trim() || "SPONSOR",
      buttonText: newAdButtonText.trim() || "Fungua",
      imageUrl: isBlobUrl(newAdImageUrl) ? "" : newAdImageUrl.trim(),
      clickUrl: normalizeFlexibleUrl(newAdClickUrl),
      placement: newAdPlacement,
      active: true,
      clicks: 0,
    };
    const next = { ...settings, customAdsEnabled: true, customAds: [item, ...settings.customAds] };
    setNewAdTitle("");
    setNewAdDescription("");
    setNewAdImageUrl("");
    setNewAdClickUrl("");
    await syncSettingsToWorld(next, "Tangazo limeongezwa.", "Custom ad added.");
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await syncSettingsToWorld(
      settings,
      "Mipangilio imehifadhiwa dunia nzima!",
      "All settings saved worldwide!"
    );
  };

  const handlePosterFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPosterFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setPoster(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleVideoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoFileName(file.name);
    setVideoUrl(URL.createObjectURL(file));
  };

  const handleTeaserFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTeaserFileName(file.name);
    setTeaserUrl(URL.createObjectURL(file));
  };

  const handleAddExtraLink = () => {
    setExtraLinks((prev) => [
      ...prev,
      { id: `lnk_${Date.now()}_${prev.length + 1}`, label: "Link ya Ziada", url: "", type: "OTHER" },
    ]);
  };

  const handleAddEpisode = () => {
    setEpisodes((prev) => [
      ...prev,
      { id: `ep_${Date.now()}_${prev.length + 1}`, title: `Episode ${prev.length + 1}`, url: "", access: "Free" },
    ]);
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

  const handleEditPost = (post: AdminPost) => {
    const cleanCat = normalizeCategoryName(post.category);
    setEditingPostId(post.id);
    setTitle(post.title);
    setSeason(normalizeSeason(cleanCat, post.season));
    setYear(post.year || "2026");
    setAccess(post.access === "VIP" ? "VIP" : "Free");
    setStatus(post.status === "DRAFT" ? "DRAFT" : "PUBLISHED");
    setCategory(cleanCat);
    setPaymentLink(post.paymentLink || "");
    setPrice(post.price || "TZS 2,000");
    setPoster(post.poster || "");
    setVideoUrl(post.videoUrl || "");
    setTeaserUrl(post.teaserUrl || "");
    setExtraLinks(sanitizeExtraLinks(post.extraLinks));
    setDescription(post.description || "");
    setFeaturedTop(Boolean(post.featuredTop));
    setEpisodes(post.episodes || []);
    setIsModalOpen(true);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const cleanCat = normalizeCategoryName(category);
    const cleanSeason = normalizeSeason(cleanCat, season);
    const cleanPrice = price.trim() || "TZS 2,000";

    if (editingPostId) {
      let updatedTarget: AdminPost | undefined;
      const updatedList = posts.map((p) => {
        if (p.id !== editingPostId) return p;
        updatedTarget = {
          ...p,
          title: title.trim(),
          season: cleanSeason,
          year: year.trim() || "2026",
          access,
          status,
          category: cleanCat,
          paymentLink: "", // Palm Pesa AUTO — hakuna link ya mkono
          price: cleanPrice,
          poster: isBlobUrl(poster) ? "" : poster.trim(),
          videoUrl: normalizeFlexibleUrl(videoUrl),
          teaserUrl: normalizeFlexibleUrl(teaserUrl),
          extraLinks: sanitizeExtraLinks(extraLinks).filter((l) => l.url.trim()),
          description: description.trim(),
          featuredTop,
          episodes,
        };
        return updatedTarget;
      });
      resetForm();
      setIsModalOpen(false);
      await syncPostsToServer(updatedList, "Mabadiliko yamehifadhiwa!", "Post updated!", updatedTarget);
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
      paymentLink: "", // Palm Pesa AUTO
      price: cleanPrice,
      poster: isBlobUrl(poster) ? "" : poster.trim(),
      videoUrl: normalizeFlexibleUrl(videoUrl),
      teaserUrl: normalizeFlexibleUrl(teaserUrl),
      extraLinks: sanitizeExtraLinks(extraLinks).filter((l) => l.url.trim()),
      description: description.trim(),
      featuredTop,
      episodes,
      createdAt: new Date().toLocaleString(),
      views: 0,
      likes: 0,
      comments: [],
    };
    resetForm();
    setIsModalOpen(false);
    await syncPostsToServer([newPost, ...posts], "Chapisho limechapishwa!", "Post published!", newPost);
  };

  const handleDeletePost = async (id: string) => {
    const updated = posts.filter((p) => p.id !== id);
    await syncPostsToServer(updated, "Chapisho limefutwa!", "Post deleted!");
  };

  const totalFree = posts.filter((p) => p.access === "Free" && p.status !== "DRAFT").length;
  const totalVip = posts.filter((p) => p.access === "VIP" && p.status !== "DRAFT").length;
  const totalDrafts = posts.filter((p) => p.status === "DRAFT").length;

  const analyticsSummary = useMemo(() => {
    let views = 0;
    let likes = 0;
    let comments = 0;
    for (const p of posts) {
      const s = getPostEngagement(p, realStatsMap);
      views += s.views;
      likes += s.likes;
      comments += s.comments;
    }
    const adClicks = settings.customAds.reduce((sum, ad) => sum + (Number(ad.clicks) || 0), 0);
    return { views, likes, comments, adClicks };
  }, [posts, realStatsMap, settings.customAds]);

  if (!authChecked) {
    return <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-400 text-xs">Inakagua...</div>;
  }

  if (!isUnlocked) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-100 p-4">
        <form onSubmit={handleUnlockAdmin} className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 space-y-4">
          <h1 className="text-xl font-black text-white">Ingia Admin</h1>
          <input
            type="password"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="Weka nenosiri"
            required
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-xs text-white"
          />
          {authError && <p className="text-xs text-red-400">{authError}</p>}
          <button type="submit" className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-black">
            Fungua Dashibodi
          </button>
        </form>
      </main>
    );
  }

  const filteredPosts = posts.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = !q || p.title.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (filterTab === "Free") return p.access === "Free" && p.status !== "DRAFT";
    if (filterTab === "VIP") return p.access === "VIP" && p.status !== "DRAFT";
    if (filterTab === "DRAFT") return p.status === "DRAFT";
    return true;
  });

  const activeTeaserSource = teaserPost
    ? getPlayableTeaserUrl(teaserPost.teaserUrl || teaserPost.videoUrl || teaserPost.episodes?.[0]?.url || "")
    : "";

  return (
    <div className={`min-h-screen overflow-x-hidden ${darkMode ? "bg-zinc-950 text-zinc-100" : "bg-zinc-100 text-zinc-900"}`}>
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/95 px-3 py-2.5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 font-black text-black text-sm">M</span>
            <span className="font-extrabold text-sm text-white truncate">{settings.siteName}</span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tafuta machapisho..."
              className="hidden sm:block flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-white"
            />
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <button type="button" onClick={() => fetchRealStats(true)} className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 font-bold text-emerald-300">
              🔄 Stats
            </button>
            <button type="button" onClick={handleToggleLanguage} className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 font-bold text-amber-300">
              🌐 {isEn ? "EN→SW" : "SW→EN"}
            </button>
            <button type="button" onClick={() => setDarkMode((d) => !d)} className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-200">
              {darkMode ? "🌙" : "☀️"}
            </button>
            <button type="button" onClick={handleLockAdmin} className="rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-red-300">
              🔒
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-6xl flex-col md:flex-row gap-4 px-3 py-4">
        <aside className="w-full md:w-56 shrink-0 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 space-y-2 h-fit">
          <button
            type="button"
            onClick={() => { setActiveSection("POSTS"); resetForm(); setIsModalOpen(true); }}
            className="w-full rounded-lg bg-amber-500 px-3 py-2 text-xs font-extrabold text-black"
          >
            + CHAPISHO JIPYA
          </button>
          <button
            type="button"
            onClick={() => setActiveSection("POSTS")}
            className={`w-full text-left rounded-lg px-3 py-2 text-xs font-bold ${activeSection === "POSTS" ? "bg-zinc-800 text-amber-300" : "bg-zinc-950 text-zinc-300"}`}
          >
            🎬 Machapisho & Video
          </button>
          <button
            type="button"
            onClick={() => setActiveSection("SETTINGS")}
            className={`w-full text-left rounded-lg px-3 py-2 text-xs font-bold ${activeSection === "SETTINGS" ? "bg-amber-500 text-black" : "bg-zinc-950 text-zinc-300"}`}
          >
            ⚙️ Mipangilio & Palm Pesa
          </button>
        </aside>

        <main className="flex-1 min-w-0 space-y-4">
          {isSaving && <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-2 text-xs text-amber-300">Inahifadhi...</div>}
          {notice && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs font-semibold text-amber-200 flex justify-between">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice("")}>✕</button>
            </div>
          )}

          {activeSection === "SETTINGS" ? (
            <form onSubmit={handleSaveSettings} className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-5">
              {/* Palm Pesa AUTO Box */}
              <div className="rounded-xl border border-amber-500/40 bg-zinc-950 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase text-amber-400">
                    Palm Pesa API (AUTO — VIP Unlock)
                  </h3>
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    {palmpesaConfigured ? `ACTIVE (${palmpesaMaskedKey})` : "NOT SET"}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={settings.palmpesaUserRef || ""}
                    onChange={(e) => setSettings((p) => ({ ...p, palmpesaUserRef: e.target.value }))}
                    placeholder="USR-66CF30673886"
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={settings.palmpesaBaseUrl || ""}
                    onChange={(e) => setSettings((p) => ({ ...p, palmpesaBaseUrl: e.target.value }))}
                    placeholder="https://palmpesa.drmlelwa.co.tz"
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white"
                  />
                </div>
                <input
                  type="password"
                  value={palmpesaNewKey}
                  onChange={(e) => setPalmpesaNewKey(e.target.value)}
                  placeholder="Weka API Key mpya tu kama unataka kubadili (tayari ipo AUTO)"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={handleSavePalmPesaAuto}
                  className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-extrabold text-black hover:bg-amber-400"
                >
                  Hifadhi Palm Pesa AUTO
                </button>
              </div>

              {/* Site Name & Logo */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-4 space-y-3">
                <h3 className="text-xs font-extrabold uppercase text-amber-400">1. Website & Logo</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={settings.siteName}
                    onChange={(e) => setSettings((p) => ({ ...p, siteName: e.target.value }))}
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={settings.tagline}
                    onChange={(e) => setSettings((p) => ({ ...p, tagline: e.target.value }))}
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white"
                  />
                </div>
                <label className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-1 text-xs font-bold text-black cursor-pointer">
                  <span>📁 Chagua Logo</span>
                  <input type="file" accept="image/*" onChange={handleLogoFileChange} className="hidden" />
                </label>
              </div>

              <div className="flex justify-end">
                <button type="submit" className="rounded-lg bg-amber-500 px-5 py-2 text-xs font-extrabold text-black">
                  HIFADHI MIPANGILIO YOTE
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <p className="text-[11px] text-zinc-400">Machapisho</p>
                  <p className="mt-1 text-lg font-black text-white">{posts.length}</p>
                  <p className="text-[10px] text-zinc-400">Free: {totalFree} • VIP: {totalVip} • Draft: {totalDrafts}</p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <p className="text-[11px] text-zinc-400">Views</p>
                  <p className="mt-1 text-lg font-black text-amber-400">{formatCompactCount(analyticsSummary.views)}</p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <p className="text-[11px] text-zinc-400">Likes</p>
                  <p className="mt-1 text-lg font-black text-rose-400">{formatCompactCount(analyticsSummary.likes)}</p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <p className="text-[11px] text-zinc-400">Ad Clicks</p>
                  <p className="mt-1 text-lg font-black text-sky-400">{formatCompactCount(analyticsSummary.adClicks)}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
                <div className="flex gap-1.5 text-xs">
                  {(["ALL", "Free", "VIP", "DRAFT"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFilterTab(tab)}
                      className={`rounded-lg px-3 py-1.5 font-semibold ${filterTab === tab ? "bg-amber-500 text-black" : "bg-zinc-950 text-zinc-300 border border-zinc-800"}`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => { resetForm(); setIsModalOpen(true); }}
                  className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-black"
                >
                  + CHAPISHO JIPYA
                </button>
              </div>

              <div className="space-y-3">
                {filteredPosts.map((post) => (
                  <div key={post.id} className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{post.title}</p>
                      <p className="text-[11px] text-zinc-400">
                        {post.category} • <span className="text-amber-400 font-semibold">{post.access}</span>
                        {post.access === "VIP" ? ` (${post.price})` : ""}
                      </p>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button type="button" onClick={() => handleEditPost(post)} className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs text-amber-300">
                        ✏️ Hariri
                      </button>
                      <button type="button" onClick={() => setTeaserPost(post)} className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1 text-xs text-sky-300">
                        ▶️
                      </button>
                      <button type="button" onClick={() => handleDeletePost(post.id)} className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1 text-xs text-red-300">
                        🗑️
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </main>
      </div>

      {teaserPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3">
          <div className="w-full max-w-2xl rounded-2xl border border-zinc-700 bg-zinc-950 p-4 space-y-3">
            <div className="flex justify-between">
              <h3 className="text-sm font-bold text-white">{teaserPost.title}</h3>
              <button type="button" onClick={() => setTeaserPost(null)} className="text-xs text-zinc-300">✕ Funga</button>
            </div>
            <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
              {activeTeaserSource && (
                isEmbeddableIframeUrl(activeTeaserSource) ? (
                  <iframe src={activeTeaserSource} className="h-full w-full border-0" allowFullScreen />
                ) : (
                  <video src={activeTeaserSource} controls autoPlay className="h-full w-full" />
                )
              )}
            </div>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 overflow-y-auto">
          <form onSubmit={handlePublish} className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-950 p-5 space-y-4">
            <div className="flex justify-between border-b border-zinc-800 pb-2">
              <h2 className="text-base font-extrabold text-white">{editingPostId ? "Hariri Chapisho" : "Chapisho Jipya"}</h2>
              <button type="button" onClick={() => { resetForm(); setIsModalOpen(false); }}>✕</button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Kichwa cha Filamu" className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white" />
              <select value={access} onChange={(e) => setAccess(e.target.value === "VIP" ? "VIP" : "Free")} className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white">
                <option value="Free">Bure (Free)</option>
                <option value="VIP">VIP</option>
              </select>
              <input
                type="text"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Bei (mfano: TZS 2,000)"
                className="rounded-lg border border-amber-500/50 bg-zinc-900 px-3 py-2 text-xs text-amber-300 font-bold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select value={status} onChange={(e) => setStatus(e.target.value === "DRAFT" ? "DRAFT" : "PUBLISHED")} className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white">
                <option value="PUBLISHED">Chapisha Moja kwa Moja</option>
                <option value="DRAFT">Rasimu (Draft)</option>
              </select>
              <select value={category} onChange={(e) => setCategory(normalizeCategoryName(e.target.value))} className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white">
                <option value="Single movie">Single movie</option>
                <option value="Season">Season</option>
                <option value="Bongo Movie">Bongo Movie</option>
                <option value="Simulizi">Simulizi</option>
                <option value="Cartoon">Cartoon</option>
                <option value="Wakubwa 18+">Wakubwa 18+</option>
              </select>
              <input type="text" value={year} onChange={(e) => setYear(e.target.value)} placeholder="2026" className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white" />
            </div>

            <p className="text-[11px] text-emerald-300">
              ✅ Malipo ya VIP yanaendeshwa na <b>Palm Pesa AUTO</b> — hakuna haja ya kuweka Payment Link. Mteja atalipa bei uliyoweka hapa tu.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input type="text" value={poster} onChange={(e) => setPoster(e.target.value)} placeholder="Poster URL" className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white" />
              <input type="text" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="Video URL" className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white" />
              <input type="text" value={teaserUrl} onChange={(e) => setTeaserUrl(e.target.value)} placeholder="Teaser URL" className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white" />
            </div>

            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Maelezo..." className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white" />

            <div className="flex justify-end gap-2 border-t border-zinc-800 pt-3">
              <button type="button" onClick={() => { resetForm(); setIsModalOpen(false); }} className="rounded-lg border border-zinc-700 px-4 py-2 text-xs">Ghairi</button>
              <button type="submit" className="rounded-lg bg-amber-500 px-5 py-2 text-xs font-extrabold text-black">
                {editingPostId ? "HIFADHI MABADILIKO" : "CHAPISHA SASA"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
