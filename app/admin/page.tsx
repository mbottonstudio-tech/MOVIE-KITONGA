"use client";

import React, { useEffect, useState } from "react";

type EpisodeItem = {
  id: string;
  title: string;
  url: string;
  access?: "Free" | "VIP";
  price?: string;
  paymentLink?: string;
  packName?: string;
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
  description: string;
  featuredTop: boolean;
  episodes: EpisodeItem[];
  createdAt: string;
  views?: number;
  likes?: number;
  comments?: PostCommentItem[];
};

type CustomAdItem = {
  id: string;
  title: string;
  imageUrl: string;
  clickUrl: string;
  placement: "HEADER" | "BELOW_PLAYER" | "FOOTER";
  active: boolean;
};

type PalmPesaSettings = {
  enabled: boolean;
  providerName: string;
  userRef: string;
  apiKey: string;
  callbackUrl: string;
  defaultVipPrice: string;
  autoUseForVip: boolean;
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
  palmpesa: PalmPesaSettings;
};

type EngagementSummary = {
  views: number;
  likes: number;
  comments: number;
};

type RemoteViewEntry = {
  realViews?: number;
  realLikes?: number;
  displayViews?: number;
  displayLikes?: number;
  views?: number;
  likes?: number;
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

const DEFAULT_PALMPESA: PalmPesaSettings = {
  enabled: true,
  providerName: "Palm Pesa TZ",
  userRef: "USR-66CF30673886",
  apiKey: "",
  callbackUrl: "https://moviekitonga.com/api/payments/webhook",
  defaultVipPrice: "TZS 2,000",
  autoUseForVip: true,
};

const DEFAULT_SETTINGS: SiteSettings = {
  siteName: "MOVIE KITONGA",
  tagline: "Filamu, Season, Simulizi & Cartoon",
  siteLogo: "",
  language: "sw",
  domainName: "moviekitonga.com",
  hostingProvider: "Cloudflare Workers & Pages",
  hostingNotes: "",
  adsenseEnabled: false,
  adsensePublisherId: "",
  adsenseSlotId: "",
  customAdsEnabled: true,
  customAds: [],
  palmpesa: DEFAULT_PALMPESA,
};

function maskSecret(val: string): string {
  const clean = (val || "").trim();
  if (!clean) return "Imefichwa / Iko kwenye Cloudflare Env";
  if (clean.length <= 8) return "••••••••";
  return `${clean.slice(0, 4)}••••••••${clean.slice(-4)}`;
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
  const n = Math.max(0, Math.floor(Number(num) || 0));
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
  return raw
    .map((c, idx) => {
      const item = (c && typeof c === "object" ? c : {}) as Record<
        string,
        unknown
      >;
      const text = String(item.text ?? item.comment ?? "").trim();
      if (!text) return null;
      return {
        id: String(item.id ?? `cmt_${idx}`),
        author:
          String(item.author ?? item.name ?? "Mtazamaji").trim() || "Mtazamaji",
        text,
        createdAt: String(item.createdAt ?? ""),
      };
    })
    .filter((c): c is PostCommentItem => Boolean(c));
}

function getPostEngagement(post: {
  views?: number;
  likes?: number;
  comments?: PostCommentItem[] | number;
}): EngagementSummary {
  const views = Math.max(0, Math.floor(Number(post.views) || 0));
  const likes = Math.max(0, Math.floor(Number(post.likes) || 0));
  const comments = Array.isArray(post.comments)
    ? post.comments.length
    : Math.max(0, Math.floor(Number(post.comments) || 0));
  return { views, likes, comments };
}

async function fetchRemoteViewsMap(): Promise<Record<string, RemoteViewEntry>> {
  try {
    const res = await fetch("/api/views", { cache: "no-store" });
    if (!res.ok) return {};
    const data = (await res.json()) as {
      stats?: Record<string, RemoteViewEntry>;
    };
    if (!data?.stats || typeof data.stats !== "object") return {};
    const map: Record<string, RemoteViewEntry> = {};
    for (const [k, v] of Object.entries(data.stats)) {
      map[k] = v;
      map[k.toLowerCase()] = v;
    }
    return map;
  } catch {
    return {};
  }
}

function mergePostsWithRemoteStats(
  list: AdminPost[],
  statsMap: Record<string, RemoteViewEntry>
): AdminPost[] {
  return list.map((post) => {
    const idKey = String(post.id);
    const entry = statsMap[idKey] || statsMap[idKey.toLowerCase()];
    if (!entry) return post;
    const remoteViews = Math.max(
      0,
      Math.floor(
        Number(entry.realViews ?? entry.displayViews ?? entry.views ?? 0) || 0
      )
    );
    const remoteLikes = Math.max(
      0,
      Math.floor(
        Number(entry.realLikes ?? entry.displayLikes ?? entry.likes ?? 0) || 0
      )
    );
    return {
      ...post,
      views: Math.max(Number(post.views) || 0, remoteViews),
      likes: Math.max(Number(post.likes) || 0, remoteLikes),
    };
  });
}

function getPlayableTeaserUrl(url?: string): string {
  if (!url) return "";
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return `https://drive.google.com/file/d/${match[1]}/preview`;
  }
  return url;
}

function isBlobUrl(url: string): boolean {
  return url.trim().startsWith("blob:");
}

function buildAutoPaymentLink(postId: string, price: string, userRef: string): string {
  const cleanPrice = encodeURIComponent((price || "TZS 2,000").trim());
  const cleanRef = encodeURIComponent((userRef || "USR-66CF30673886").trim());
  return `palmpesa:auto?postId=${encodeURIComponent(postId)}&price=${cleanPrice}&ref=${cleanRef}`;
}

function sanitizePostItem(item: Record<string, unknown>, idx: number): AdminPost {
  const cat = normalizeCategoryName(String(item.category ?? "Single movie"));
  const postAccess: "Free" | "VIP" = item.access === "VIP" ? "VIP" : "Free";
  const postPrice = String(item.price ?? "TZS 2,000");
  const postId = String(item.id ?? `post_${Date.now()}_${idx}`);
  const postPaymentLink =
    String(item.paymentLink ?? "").trim() ||
    (postAccess === "VIP" ? `palmpesa:auto?postId=${encodeURIComponent(postId)}` : "");

  const rawEpisodes = Array.isArray(item.episodes) ? item.episodes : [];
  const cleanEpisodes: EpisodeItem[] = rawEpisodes
    .map((ep, epIdx) => {
      const e = (ep && typeof ep === "object" ? ep : {}) as Record<
        string,
        unknown
      >;
      const rawUrl = String(e.url ?? "");
      const epAccess: "Free" | "VIP" =
        e.access === "VIP"
          ? "VIP"
          : e.access === "Free"
          ? "Free"
          : postAccess;
      const epPrice = epAccess === "VIP" ? String(e.price ?? postPrice) : "";
      const epPaymentLink =
        epAccess === "VIP"
          ? String(e.paymentLink ?? postPaymentLink).trim() ||
            `palmpesa:auto?postId=${encodeURIComponent(postId)}&ep=${epIdx + 1}`
          : "";
      const epPackName = epAccess === "VIP" ? String(e.packName ?? "") : "";

      return {
        id: String(e.id ?? `ep_${idx}_${epIdx}`),
        title: String(e.title ?? `Episode ${epIdx + 1}`),
        url: isBlobUrl(rawUrl) ? "" : rawUrl,
        access: epAccess,
        price: epPrice,
        paymentLink: epPaymentLink,
        packName: epPackName,
      };
    })
    .filter((ep) => ep.title.trim() || ep.url.trim());

  const rawPoster = String(item.poster ?? item.thumbnail ?? "");
  const rawVideo = String(item.videoUrl ?? item.url ?? "");
  const rawTeaser = String(item.teaserUrl ?? "");

  const cleanViews = Math.max(0, Math.floor(Number(item.views) || 0));
  const cleanLikes = Math.max(0, Math.floor(Number(item.likes) || 0));
  const cleanComments = sanitizeComments(item.comments);

  return {
    id: postId,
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
    videoUrl: isBlobUrl(rawVideo) ? "" : rawVideo,
    teaserUrl: isBlobUrl(rawTeaser) ? "" : rawTeaser,
    description: String(item.description ?? ""),
    featuredTop: Boolean(item.featuredTop),
    episodes: cleanEpisodes,
    createdAt: String(item.createdAt ?? new Date().toLocaleString()),
    views: cleanViews,
    likes: cleanLikes,
    comments: cleanComments,
  };
}

function loadSavedPosts(): AdminPost[] {
  if (typeof window === "undefined") return [];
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
        return list.map((item, idx) =>
          sanitizePostItem(
            (item && typeof item === "object" ? item : {}) as Record<
              string,
              unknown
            >,
            idx
          )
        );
      }
    } catch {}
  }
  return [];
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

function normalizeSettingsPayload(raw: unknown): SiteSettings {
  const parsed = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const nested = (parsed.settings && typeof parsed.settings === "object"
    ? parsed.settings
    : parsed) as Record<string, unknown>;

  return {
    ...DEFAULT_SETTINGS,
    ...(nested as Partial<SiteSettings>),
    siteName: String(nested.siteName ?? DEFAULT_SETTINGS.siteName),
    tagline: String(nested.tagline ?? DEFAULT_SETTINGS.tagline),
    siteLogo: String(nested.siteLogo ?? ""),
    language: nested.language === "en" ? "en" : "sw",
    customAdsEnabled:
      nested.customAdsEnabled === undefined
        ? true
        : Boolean(nested.customAdsEnabled),
    customAds: Array.isArray(nested.customAds)
      ? (nested.customAds as CustomAdItem[])
      : [],
    palmpesa: {
      ...DEFAULT_PALMPESA,
      ...(nested.palmpesa && typeof nested.palmpesa === "object"
        ? (nested.palmpesa as Partial<PalmPesaSettings>)
        : {}),
      apiKey: "",
    },
  };
}

function loadSettings(): SiteSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return normalizeSettingsPayload(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveSettingsLocal(settings: SiteSettings) {
  if (typeof window === "undefined") return;
  try {
    const safeToStore: SiteSettings = {
      ...settings,
      palmpesa: {
        ...settings.palmpesa,
        apiKey: "",
      },
    };
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(safeToStore));
  } catch {}
}

async function syncSettingsToServer(settings: SiteSettings): Promise<boolean> {
  const safePayload: SiteSettings = {
    ...settings,
    palmpesa: {
      ...settings.palmpesa,
      apiKey: "",
    },
  };
  saveSettingsLocal(safePayload);

  try {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: safePayload }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export default function AdminPage() {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [authError, setAuthError] = useState("");

  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [activeSection, setActiveSection] = useState<
    "POSTS" | "PAYMENTS" | "SETTINGS"
  >("POSTS");
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingPayment, setTestingPayment] = useState(false);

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

  const [description, setDescription] = useState("");
  const [featuredTop, setFeaturedTop] = useState(false);

  const [episodes, setEpisodes] = useState<EpisodeItem[]>([]);

  const [newAdTitle, setNewAdTitle] = useState("");
  const [newAdImageUrl, setNewAdImageUrl] = useState("");
  const [newAdClickUrl, setNewAdClickUrl] = useState("");
  const [newAdPlacement, setNewAdPlacement] = useState<
    "HEADER" | "BELOW_PLAYER" | "FOOTER"
  >("BELOW_PLAYER");

  const isEn = settings.language === "en";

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

    async function fetchServerPostsSettingsAndStats() {
      try {
        const [res, settingsRes, remoteStats] = await Promise.all([
          fetch("/api/posts", { cache: "no-store" }),
          fetch("/api/settings", { cache: "no-store" }),
          fetchRemoteViewsMap(),
        ]);

        if (!active) return;

        if (settingsRes.ok) {
          const settingsData = await settingsRes.json().catch(() => null);
          if (settingsData && active) {
            const serverSettings = normalizeSettingsPayload(settingsData);
            setSettings(serverSettings);
            saveSettingsLocal(serverSettings);
          }
        }

        if (localLoaded.length > 0 && Object.keys(remoteStats).length > 0) {
          const mergedLocal = mergePostsWithRemoteStats(localLoaded, remoteStats);
          setPosts(mergedLocal);
          saveAllPosts(mergedLocal);
        }

        if (!res.ok) return;
        const data = await res.json();
        if (!active || !Array.isArray(data?.posts)) return;

        const cleanServerPosts = data.posts.map((item: unknown, idx: number) =>
          sanitizePostItem(
            (item && typeof item === "object" ? item : {}) as Record<
              string,
              unknown
            >,
            idx
          )
        );

        const mergedServer = mergePostsWithRemoteStats(
          cleanServerPosts,
          remoteStats
        );

        const hasEverSynced =
          typeof window !== "undefined" &&
          localStorage.getItem(SERVER_SYNCED_FLAG_KEY) === "1";

        if (mergedServer.length > 0) {
          setPosts(mergedServer);
          saveAllPosts(mergedServer);
          try {
            localStorage.setItem(SERVER_SYNCED_FLAG_KEY, "1");
          } catch {}
        } else if (!hasEverSynced && localLoaded.length > 0) {
          await fetch("/api/posts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ posts: localLoaded }),
          });
        } else if (data?.persistent === true) {
          setPosts(mergedServer);
          saveAllPosts(mergedServer);
        }
      } catch {}
    }

    fetchServerPostsSettingsAndStats();
    return () => {
      active = false;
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
    setSettings(next);
    const ok = await syncSettingsToServer(next);
    setNotice(
      nextLang === "en"
        ? ok
          ? "Language switched to English & synced to web."
          : "Language switched to English (saved locally)."
        : ok
        ? "Lugha imebadilishwa kuwa Kiswahili & kusawazishwa kwenye web."
        : "Lugha imebadilishwa kuwa Kiswahili (imehifadhiwa kwenye kifaa)."
    );
  };

  const handleSavePalmPesa = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: SiteSettings = {
      ...settings,
      palmpesa: {
        ...settings.palmpesa,
        userRef: settings.palmpesa.userRef.trim() || "USR-66CF30673886",
        apiKey: "",
        callbackUrl:
          settings.palmpesa.callbackUrl.trim() ||
          "https://moviekitonga.com/api/payments/webhook",
        defaultVipPrice:
          settings.palmpesa.defaultVipPrice.trim() || "TZS 2,000",
      },
    };
    setSettings(cleaned);
    const ok = await syncSettingsToServer(cleaned);
    setNotice(
      isEn
        ? ok
          ? "PalmPesa settings saved & synced to web!"
          : "PalmPesa settings saved locally (check /api/settings)."
        : ok
        ? "Mipangilio ya PalmPesa imehifadhiwa na kusawazishwa kwenye web!"
        : "Mipangilio ya PalmPesa imehifadhiwa kwenye kifaa (kagua /api/settings)."
    );
  };

  const handleTestPalmPesa = async () => {
    setTestingPayment(true);
    try {
      const res = await fetch("/api/payments/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          testOnly: true,
          userRef: settings.palmpesa.userRef,
          callbackUrl: settings.palmpesa.callbackUrl,
        }),
      });
      if (res.ok) {
        setNotice(
          isEn
            ? "Endpoint /api/payments/initiate is reachable."
            : "Endpoint ya /api/payments/initiate inapatikana na inafanya kazi."
        );
      } else {
        setNotice(
          isEn
            ? `Backend responded HTTP ${res.status}; verify env secrets on Cloudflare.`
            : `Backend imerudisha HTTP ${res.status}; hakikisha PALMPESA_API_KEY ipo kwenye Cloudflare.`
        );
      }
    } catch {
      setNotice(
        isEn
          ? "Could not reach /api/payments/initiate (check VPN/network or deploy route)."
          : "Imeshindwa kufikia /api/payments/initiate (kagua VPN/mtandao au deploy route)."
      );
    } finally {
      setTestingPayment(false);
    }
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
    const item: CustomAdItem = {
      id: `ad_${Date.now()}`,
      title: newAdTitle.trim(),
      imageUrl: newAdImageUrl.trim(),
      clickUrl: newAdClickUrl.trim(),
      placement: newAdPlacement,
      active: true,
    };
    const next: SiteSettings = {
      ...settings,
      customAdsEnabled: true,
      customAds: [item, ...settings.customAds],
    };
    setSettings(next);
    setNewAdTitle("");
    setNewAdImageUrl("");
    setNewAdClickUrl("");
    const ok = await syncSettingsToServer(next);
    setNotice(
      isEn
        ? ok
          ? "Custom ad added & live on the website!"
          : "Custom ad saved locally; check /api/settings for live sync."
        : ok
        ? "Tangazo binafsi limeongezwa na linaonekana kwenye web!"
        : "Tangazo binafsi limehifadhiwa kwenye kifaa; kagua /api/settings."
    );
  };

  const handleToggleAdActive = async (id: string) => {
    const next: SiteSettings = {
      ...settings,
      customAds: settings.customAds.map((a) =>
        a.id === id ? { ...a, active: !a.active } : a
      ),
    };
    setSettings(next);
    const ok = await syncSettingsToServer(next);
    setNotice(
      isEn
        ? ok
          ? "Ad status updated on the website."
          : "Ad status updated locally."
        : ok
        ? "Hali ya tangazo imesasishwa kwenye web."
        : "Hali ya tangazo imesasishwa kwenye kifaa."
    );
  };

  const handleDeleteCustomAd = async (id: string) => {
    const next: SiteSettings = {
      ...settings,
      customAds: settings.customAds.filter((a) => a.id !== id),
    };
    setSettings(next);
    const ok = await syncSettingsToServer(next);
    setNotice(
      isEn
        ? ok
          ? "Custom ad removed from the website."
          : "Custom ad removed locally."
        : ok
        ? "Tangazo binafsi limefutwa kwenye web."
        : "Tangazo binafsi limefutwa kwenye kifaa."
    );
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    const ok = await syncSettingsToServer(settings);
    setIsSaving(false);
    setPageMeta(
      settings.siteName,
      "Paneli ya usimamizi wa machapisho, video, kategoria, matangazo, na mipangilio ya MOVIE KITONGA."
    );
    setNotice(
      isEn
        ? ok
          ? "All website, domain, hosting, AdSense, custom ads, and language settings synced to web!"
          : "Settings saved locally; server sync returned an error."
        : ok
        ? "Mipangilio yote (matangazo binafsi, domain, AdSense, lugha) imehifadhiwa na kusawazishwa kwenye web!"
        : "Mipangilio imehifadhiwa kwenye kifaa; server haikujibu."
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
        ? "Local video preview loaded; paste a permanent URL (e.g. R2) before publishing."
        : "Video ya kwenye kifaa imefunguliwa kwa preview tu; weka link ya kudumu (mfano R2) kabla ya kuchapisha."
    );
  };

  const handleTeaserFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTeaserFileName(file.name);
    setTeaserUrl(URL.createObjectURL(file));
    setNotice(
      isEn
        ? "Local teaser preview loaded; paste a permanent URL before publishing."
        : "Kionjo cha kwenye kifaa kimefunguliwa kwa preview tu; weka link ya kudumu kabla ya kuchapisha."
    );
  };

  const defaultVipPrice = settings.palmpesa.defaultVipPrice || "TZS 2,000";

  const handleAccessChange = (nextAccess: "Free" | "VIP") => {
    setAccess(nextAccess);
    if (nextAccess === "VIP") {
      const targetPrice = (price || "").trim() || defaultVipPrice;
      setPrice(targetPrice);
      if (!(paymentLink || "").trim()) {
        const postKey = editingPostId || `post_${Date.now()}`;
        setPaymentLink(
          buildAutoPaymentLink(postKey, targetPrice, settings.palmpesa.userRef)
        );
      }
    }
  };

  const handleAddEpisode = () => {
    const defaultAccess: "Free" | "VIP" = access === "VIP" ? "VIP" : "Free";
    const epIndex = episodes.length + 1;
    const epPrice = defaultAccess === "VIP" ? price || defaultVipPrice : "";
    const epLink =
      defaultAccess === "VIP"
        ? (paymentLink || "").trim() ||
          `${buildAutoPaymentLink(
            editingPostId || "season",
            epPrice,
            settings.palmpesa.userRef
          )}&ep=${epIndex}`
        : "";
    setEpisodes((prev) => [
      ...prev,
      {
        id: `ep_${Date.now()}_${epIndex}`,
        title: `Episode ${epIndex}`,
        url: "",
        access: defaultAccess,
        price: epPrice,
        paymentLink: epLink,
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
      prev.map((ep, idx) => {
        if (ep.id !== id) return ep;
        if (field === "access") {
          const nextAccess: "Free" | "VIP" = value === "VIP" ? "VIP" : "Free";
          const nextPrice =
            nextAccess === "VIP" ? ep.price || price || defaultVipPrice : "";
          return {
            ...ep,
            access: nextAccess,
            price: nextPrice,
            paymentLink:
              nextAccess === "VIP"
                ? (ep.paymentLink || paymentLink || "").trim() ||
                  `${buildAutoPaymentLink(
                    editingPostId || "ep",
                    nextPrice,
                    settings.palmpesa.userRef
                  )}&ep=${idx + 1}`
                : "",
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
          const sharedPrice =
            (sourceEp.price || "").trim() || price || defaultVipPrice;
          return {
            ...ep,
            access: "VIP",
            packName: targetPack,
            price: sharedPrice,
            paymentLink:
              (sourceEp.paymentLink || "").trim() ||
              paymentLink ||
              buildAutoPaymentLink(
                editingPostId || targetPack,
                sharedPrice,
                settings.palmpesa.userRef
              ),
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
    setPrice(defaultVipPrice);
    setPoster("");
    setPosterFileName("");
    setVideoUrl("");
    setVideoFileName("");
    setTeaserUrl("");
    setTeaserFileName("");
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
    const postPrice = post.price || defaultVipPrice;
    const postPaymentLink =
      (post.paymentLink || "").trim() ||
      (postAccess === "VIP"
        ? buildAutoPaymentLink(post.id, postPrice, settings.palmpesa.userRef)
        : "");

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
    setDescription(post.description || "");
    setFeaturedTop(Boolean(post.featuredTop));
    setEpisodes(
      Array.isArray(post.episodes)
        ? post.episodes.map((ep, idx) => {
            const epAccess: "Free" | "VIP" =
              ep.access === "VIP" ? "VIP" : "Free";
            const epPrice = epAccess === "VIP" ? ep.price || postPrice : "";
            return {
              ...ep,
              access: epAccess,
              price: epPrice,
              paymentLink:
                epAccess === "VIP"
                  ? (ep.paymentLink || postPaymentLink).trim() ||
                    `${buildAutoPaymentLink(
                      post.id,
                      epPrice,
                      settings.palmpesa.userRef
                    )}&ep=${idx + 1}`
                  : "",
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

    const postId = editingPostId || `post_${Date.now()}`;
    const cleanCat = normalizeCategoryName(category);
    const cleanSeason = normalizeSeason(cleanCat, season);
    const cleanVideoUrl = isBlobUrl(videoUrl) ? "" : videoUrl.trim();
    const cleanTeaserUrl = isBlobUrl(teaserUrl) ? "" : teaserUrl.trim();
    const cleanPosterUrl = isBlobUrl(poster) ? "" : poster.trim();
    const cleanPrice = price.trim() || defaultVipPrice;
    const rawLink = paymentLink.trim();
    const cleanPaymentLink =
      access === "VIP"
        ? rawLink ||
          buildAutoPaymentLink(postId, cleanPrice, settings.palmpesa.userRef)
        : rawLink;

    const cleanEpisodes: EpisodeItem[] = episodes
      .map((ep, idx) => {
        const epAccess: "Free" | "VIP" = ep.access === "VIP" ? "VIP" : "Free";
        const epRawLink = (ep.paymentLink || "").trim();
        const epPrice =
          epAccess === "VIP" ? (ep.price || "").trim() || cleanPrice : "";
        return {
          ...ep,
          title: ep.title.trim(),
          url: isBlobUrl(ep.url) ? "" : ep.url.trim(),
          access: epAccess,
          price: epPrice,
          paymentLink:
            epAccess === "VIP"
              ? epRawLink ||
                cleanPaymentLink ||
                `${buildAutoPaymentLink(
                  postId,
                  epPrice,
                  settings.palmpesa.userRef
                )}&ep=${idx + 1}`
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
      id: postId,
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

  const totalFree = posts.filter(
    (p) => p.access === "Free" && p.status !== "DRAFT"
  ).length;
  const totalVip = posts.filter(
    (p) => p.access === "VIP" && p.status !== "DRAFT"
  ).length;
  const totalDrafts = posts.filter((p) => p.status === "DRAFT").length;

  const totalStats = posts.reduce(
    (acc, p) => {
      const s = getPostEngagement(p);
      return {
        views: acc.views + s.views,
        likes: acc.likes + s.likes,
        comments: acc.comments + s.comments,
      };
    },
    { views: 0, likes: 0, comments: 0 }
  );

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
          ""
      )
    : "";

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
            <span
              className={`hidden md:inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                settings.palmpesa.enabled
                  ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                  : "bg-zinc-800 text-zinc-400"
              }`}
            >
              PalmPesa {settings.palmpesa.enabled ? "ON" : "OFF"}
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn
                  ? "Search posts / links / episodes / teasers..."
                  : "Tafuta machapisho / link / vipindi / vionjo..."
              }
              className="hidden sm:block flex-1 min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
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

      <div className="mx-auto flex max-w-6xl flex-col md:flex-row gap-4 px-3 py-4">
        <aside className="w-full md:w-56 shrink-0 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 space-y-2 h-fit">
          <p className="text-[11px] font-semibold text-zinc-400">
            {isEn ? "Channel" : "Channeli"}
          </p>
          <p className="text-sm font-black text-amber-400 truncate">
            {settings.siteName || "MOVIE KITONGA"}
          </p>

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
            🎬 {isEn ? "Posts & Links" : "Machapisho & Link"}
          </button>

          <button
            type="button"
            onClick={() => setActiveSection("PAYMENTS")}
            className={`w-full text-left rounded-lg px-3 py-2 text-xs font-bold cursor-pointer ${
              activeSection === "PAYMENTS"
                ? "bg-emerald-500 text-black"
                : "bg-zinc-950 text-emerald-300 border border-zinc-800 hover:bg-zinc-900"
            }`}
          >
            💳 {isEn ? "PalmPesa VIP" : "Malipo (PalmPesa)"}
          </button>

          <button
            type="button"
            onClick={() => setActiveSection("SETTINGS")}
            className={`w-full text-left rounded-lg px-3 py-2 text-xs font-bold cursor-pointer ${
              activeSection === "SETTINGS"
                ? "bg-amber-500 text-black"
                : "bg-zinc-950 text-amber-300 border border-zinc-800 hover:bg-zinc-900"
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

          {activeSection === "PAYMENTS" ? (
            <form
              onSubmit={handleSavePalmPesa}
              className="space-y-4 rounded-2xl border border-emerald-500/30 bg-zinc-900/70 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                <div>
                  <h2 className="text-base font-extrabold text-white">
                    {isEn
                      ? "PalmPesa Auto-Checkout (Price Only)"
                      : "Muunganisho wa PalmPesa (Unaweka Bei Tu)"}
                  </h2>
                  <p className="text-xs text-zinc-400">
                    {isEn
                      ? "VIP posts auto-route through /api/payments/initiate using Cloudflare env secrets."
                      : "VIP posts zinatumia /api/payments/initiate na siri za PALMPESA_API_KEY kwenye Cloudflare env."}
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-bold text-emerald-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.palmpesa.enabled}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        palmpesa: { ...prev.palmpesa, enabled: e.target.checked },
                      }))
                    }
                  />
                  <span>{settings.palmpesa.enabled ? "ACTIVE" : "OFF"}</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                    USER REF
                  </label>
                  <input
                    type="text"
                    value={settings.palmpesa.userRef}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        palmpesa: { ...prev.palmpesa, userRef: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                    {isEn ? "Default VIP Price" : "Bei Chaguo ya VIP"}
                  </label>
                  <input
                    type="text"
                    value={settings.palmpesa.defaultVipPrice}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        palmpesa: {
                          ...prev.palmpesa,
                          defaultVipPrice: e.target.value,
                        },
                      }))
                    }
                    placeholder="TZS 2,000"
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-zinc-300">
                    PalmPesa API Key (Server Env)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowApiKey((s) => !s)}
                    className="text-[11px] font-semibold text-emerald-400 hover:underline cursor-pointer"
                  >
                    {showApiKey ? "Ficha Hali" : "Onyesha Hali"}
                  </button>
                </div>
                <input
                  type={showApiKey ? "text" : "password"}
                  value={settings.palmpesa.apiKey}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      palmpesa: { ...prev.palmpesa, apiKey: e.target.value },
                    }))
                  }
                  placeholder="Weka kwenye Cloudflare env (PALMPESA_API_KEY)"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-mono text-white focus:border-emerald-500 focus:outline-none"
                />
                <p className="mt-1 text-[10px] text-zinc-400">
                  Status: {maskSecret(settings.palmpesa.apiKey)} ·{" "}
                  <span className="text-amber-300">
                    Haihifadhiwi kwenye localStorage kwa usalama.
                  </span>
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                  Webhook Callback URL
                </label>
                <input
                  type="text"
                  value={settings.palmpesa.callbackUrl}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      palmpesa: {
                        ...prev.palmpesa,
                        callbackUrl: e.target.value,
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.palmpesa.autoUseForVip}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      palmpesa: {
                        ...prev.palmpesa,
                        autoUseForVip: e.target.checked,
                      },
                    }))
                  }
                />
                <span>
                  {isEn
                    ? "Auto-assign palmpesa:auto payment link on VIP posts when empty"
                    : "Weka link ya malipo ya palmpesa:auto kiotomatiki kwenye VIP posts"}
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-zinc-800">
                <button
                  type="button"
                  disabled={testingPayment}
                  onClick={handleTestPalmPesa}
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                >
                  {testingPayment ? "Inakagua..." : "Jaribu Endpoint"}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-500 px-5 py-2 text-xs font-extrabold text-black hover:bg-emerald-400 cursor-pointer"
                >
                  Hifadhi Mipangilio ya PalmPesa
                </button>
              </div>
            </form>
          ) : activeSection === "SETTINGS" ? (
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
                      ? "Customize site name/logo, language, domain/hosting details, AdSense, and custom ads (synced live to /api/settings)."
                      : "Hariri jina na picha ya site, lugha, domain & hosting, AdSense, na matangazo binafsi (husawazishwa moja kwa moja kwenye /api/settings)."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleToggleLanguage()}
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
                      placeholder="moviekitonga.com"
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
                      placeholder="Cloudflare Workers & Pages"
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
                    placeholder="Kumbukumbu za A record, CNAME, SSL au server..."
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
                            ? "Any target link (https://...)"
                            : "Link yoyote ya tangazo (https://...)"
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

                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => void handleAddCustomAd()}
                        className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-black hover:bg-amber-400 cursor-pointer"
                      >
                        + {isEn ? "Add & Publish Ad" : "Ongeza & Chapisha Tangazo"}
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
                                {ad.title}
                              </p>
                              <p className="text-[10px] text-zinc-400">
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
                                      ? "Live on Web"
                                      : "Inaonekana Web"
                                    : isEn
                                    ? "Paused"
                                    : "Limezimwa"}
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleAdActive(ad.id)}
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
                              onClick={() => void handleDeleteCustomAd(ad.id)}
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
                  {isEn ? "SAVE & SYNC ALL" : "HIFADHI & SAWAZISHA YOTE"}
                </button>
              </div>
            </form>
          ) : (
            <>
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
                    {isEn ? "Original Views" : "Views Halisi"}
                  </p>
                  <p className="mt-1 text-lg font-black text-amber-400">
                    {formatCompactCount(totalStats.views)}
                  </p>
                  <p className="text-[10px] text-zinc-400">
                    {isEn ? "Real play counts" : "Halisi (akicheza tu)"}
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <p className="text-[11px] text-zinc-400">
                    {isEn ? "Original Likes" : "Likes Halisi"}
                  </p>
                  <p className="mt-1 text-lg font-black text-rose-400">
                    {formatCompactCount(totalStats.likes)}
                  </p>
                  <p className="text-[10px] text-zinc-400">
                    {isEn ? "Comments" : "Maoni"}: {totalStats.comments}
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <p className="text-[11px] text-zinc-400">
                    {isEn ? "VIP Content" : "Maudhui ya VIP"}
                  </p>
                  <p className="mt-1 text-lg font-black text-sky-400">
                    {totalVip}
                  </p>
                  <p className="text-[10px] text-zinc-400">
                    {isEn ? "Free" : "Bure"}: {totalFree}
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
                    const stats = getPostEngagement(post);
                    const hasPlayableVideo = Boolean(
                      post.teaserUrl ||
                        post.videoUrl ||
                        post.episodes?.[0]?.url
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
                                {post.access === "VIP" && post.paymentLink
                                  ? " • 💳 Link OK"
                                  : ""}
                                {post.episodes?.length > 0
                                  ? ` • ${
                                      isEn ? "Episodes" : "Vipande"
                                    }: ${post.episodes.length}`
                                  : ""}
                              </p>

                              {post.description && (
                                <p className="text-xs text-zinc-300 line-clamp-2">
                                  {post.description}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                                <span className="font-semibold text-amber-400">
                                  👀 {formatCompactCount(stats.views)} views
                                </span>
                                <div className="flex flex-wrap items-center gap-3 text-zinc-400">
                                  <span className="font-semibold text-rose-400">
                                    ❤️ {formatCompactCount(stats.likes)} likes
                                  </span>
                                  <span>
                                    💬 {formatCompactCount(stats.comments)}{" "}
                                    {isEn ? "comments" : "maoni"}
                                  </span>
                                  <span>🕒 {post.createdAt}</span>
                                </div>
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
                              onClick={() => void handleDeletePost(post.id)}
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
                  {isEn ? "Teaser / Link Preview" : "Kionjo / Link Preview"}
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
                activeTeaserSource.includes("drive.google.com") ||
                activeTeaserSource.includes("youtube.com") ||
                activeTeaserSource.includes("youtu.be") ? (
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
                    handleAccessChange(e.target.value === "VIP" ? "VIP" : "Free")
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
                  {isEn ? "Price (VIP only)" : "Bei (Weka bei tu kwa VIP)"}
                </label>
                <input
                  type="text"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="TZS 2,000"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-zinc-300">
                    {isEn
                      ? "Payment Link (Auto-ready for VIP)"
                      : "Link ya Kulipia (Tayari Kiotomatiki kwa VIP)"}
                  </label>
                  {access === "VIP" && (
                    <button
                      type="button"
                      onClick={() =>
                        setPaymentLink(
                          buildAutoPaymentLink(
                            editingPostId || `post_${Date.now()}`,
                            price || defaultVipPrice,
                            settings.palmpesa.userRef
                          )
                        )
                      }
                      className="text-[10px] font-bold text-emerald-400 hover:underline cursor-pointer"
                    >
                      Jaza Link ya Malipo
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={paymentLink}
                  onChange={(e) => setPaymentLink(e.target.value)}
                  placeholder={
                    access === "VIP"
                      ? "palmpesa:auto (tayari kiotomatiki)"
                      : "https://..."
                  }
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
                    ? "Paste image URL or choose a file from device"
                    : "Weka link ya picha au bonyeza Chagua Picha kwenye kifaa chako"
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
                      ? "Main Link / Video (Any URL accepted)"
                      : "Link Kuu / Video (Link yoyote inakubaliwa)"}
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
                      ? "Any URL (video, PDF, audio, drive, etc.)"
                      : "Link yoyote (video, PDF, audio, drive, n.k.)"
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                />

                {videoFileName && (
                  <p className="text-[11px] text-emerald-400 truncate">
                    Video: {videoFileName}
                  </p>
                )}

                {videoUrl &&
                  !videoUrl.includes("drive.google.com") &&
                  /\.(mp4|webm|ogg|m3u8)(\?|$)/i.test(videoUrl) && (
                    <video
                      src={videoUrl}
                      controls
                      className="h-28 w-full rounded-lg bg-black border border-zinc-800"
                    />
                  )}
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-amber-300">
                    {isEn
                      ? "Clip / Teaser / Extra Link"
                      : "Kipande / Kionjo / Link ya Ziada"}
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
                      ? "Any teaser or reference URL"
                      : "Link yoyote ya kionjo au marejeo"
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                />

                {teaserFileName && (
                  <p className="text-[11px] text-emerald-400 truncate">
                    {isEn ? "Teaser" : "Kionjo"}: {teaserFileName}
                  </p>
                )}

                {teaserUrl &&
                  !teaserUrl.includes("drive.google.com") &&
                  /\.(mp4|webm|ogg|m3u8)(\?|$)/i.test(teaserUrl) && (
                    <video
                      src={teaserUrl}
                      controls
                      className="h-28 w-full rounded-lg bg-black border border-zinc-800"
                    />
                  )}
              </div>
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
                    ? "PARTS / EPISODES / LINKS (Any URL accepted)"
                    : "VIPANDE / EPISODES / LINK (Link yoyote inakubaliwa)"}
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
                          placeholder="https://... (link yoyote)"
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
                              placeholder="palmpesa:auto (tayari)"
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
                              onClick={() => handleApplyPackToMatchingEpisodes(ep)}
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
