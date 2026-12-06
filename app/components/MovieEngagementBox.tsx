"use client";

import React, { useEffect, useMemo, useState } from "react";

export type CommentItem = {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  ageMinutes?: number;
  isProvider?: boolean;
  isAuto?: boolean;
};

type EngagementData = {
  views: number;
  likes: number;
  hasLiked?: boolean;
  comments: CommentItem[];
};

export type EngagementStatsSnapshot = {
  views: number;
  likes: number;
  commentsCount: number;
};

type MovieEngagementBoxProps = {
  videoId: string;
  movieTitle?: string;
  category?: string;
  description?: string;
  language?: "sw" | "en";
  externalPlayTick?: number;
  isProvider?: boolean;
  isVip?: boolean;
  isPaid?: boolean;
  priceAmount?: number;
  previewUrl?: string;
  orderId?: string;
  customerRef?: string;
  onVideoUnlocked?: (videoUrl: string) => void;
  onStatsChange?: (stats: EngagementStatsSnapshot) => void;
};

const PROVIDER_PIN = "20031120";
const AUTO_VIEW_INTERVAL_MS = 4000;
const AUTO_LIKE_INTERVAL_MS = 20000;
const AUTO_COMMENT_INTERVAL_MS = 45000;
const PAYMENT_POLL_INTERVAL_MS = 3000;
const INITIAL_VISIBLE_COMMENTS = 6;

const CORE_BLOCKED_TERMS = [
  "tusi",
  "mjinga",
  "mpumbavu",
  "bwege",
  "pumbavu",
  "msenge",
  "shenzi",
  "kuma",
  "mboo",
  "mkundu",
  "mavi",
  "kafir",
  "fala",
  "malaya",
  "kahaba",
  "shoga",
  "mbwa",
  "kichaa",
  "zuzu",
  "bakwa",
  "ubakaji",
  "tabakwa",
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "bastard",
  "dick",
  "pussy",
  "rape",
  "idiot",
  "moron",
  "slut",
  "whore",
  "cunt",
  "cock",
];

const THREAT_PATTERNS: RegExp[] = [
  /\b(nitakuua|nakuua|tutakuua|wakuue|akuue|kuua|kuuawa)\b/i,
  /\b(nitakupiga|nakupiga|tutakupiga|kupiga risasi|kuchoma moto|kuchinja)\b/i,
  /\b(nitakumaliza|nakumaliza|utakiona|utajuta|nitakutafuta|nakutafuta)\b/i,
  /\b(i will kill you|im going to kill you|kill yourself|shoot you|stab you|attack you|bomb you)\b/i,
];

const TZ_AUTHORS = [
  "Juma Mwinyi",
  "Neema Kamau",
  "Baraka Temba",
  "Halima Saidi",
  "Kelvin Daniel",
  "Amina Ramadhan",
  "Salum Hassan",
  "Rehema Paulo",
  "Hassan Mohamed",
  "Grace Nyoni",
  "Ibrahim Lutambi",
  "Zainab Omary",
  "Emmanuel Kisanga",
  "Mariam Joseph",
  "Omary Bakari",
  "Fatuma Ally",
  "Dennis Wilson",
  "Beatrice Mushi",
  "Hamisi Selemani",
  "Christina Maganga",
  "Rashid Mfaume",
  "Joyce Chacha",
  "Ally Kombo",
  "Pendo Msuya",
  "Godfrey Ndunguru",
  "Shamim Abdallah",
  "Paschal Mapunda",
  "Mwanaisha Athumani",
  "Abdulaziz Kassim",
  "Dorcas Mbise",
];

const TZ_CITY_COMMENTS = [
  "Nipo hapa Dar es Salaam nimetulia baada ya shughuli za mchana, hii stori imenishika kweli.",
  "Niko Mwanza huku upepo wa ziwa unavuma, nimeicheki hii na kweli imetulia sana.",
  "Nipo Arusha leo, hii imekaa vizuri kuanzia mwanzo hadi mwisho bila kuchosha.",
  "Nipo Dodoma hapa, ukweli mmejitahidi sana kuleta kitu chenye ubora namna hii.",
  "Niko Mbeya na nimeiangalia mara mbili leo, kuna vipande vinaburudisha na vingine vinafikirisha.",
  "Nipo Zanzibar jioni hii, muonekano uko safi sana na stori inaenda kwa mpangilio mzuri.",
  "Nipo Morogoro hapa, asante sana kwa kuweka na nafasi ya kudownload kirahisi.",
  "Niko Tanga leo, hapa mjini watu wanaizungumzia sana hii, kweli haikukosea.",
];

const TZ_NO_CITY_COMMENTS = [
  "Kwa kweli nimevutiwa na namna matukio yalivyopangwa, hakuna sehemu ya kujaza upepo.",
  "Sikuwahi kudhani itageuka hivi katikati, ile sehemu imenifanya nikae vizuri kwenye kiti.",
  "Big up sana kwa timu nzima, maudhui mapya kila siku yanafanya mtu arudi tena.",
  "Nimetulia zangu naangalia taratibu, ubora wa picha na mwendo wa stori vimeendana vizuri.",
  "Hii si ya kukosa kabisa, kama bado hujaicheki tafuta muda utulie nayo.",
  "Kuna kipande kimoja mle ndani kimenigusa sana, uhalisia wake upo juu sana.",
  "Kazi nzuri sana wadau, muendelee na kasi hii ya kutuletea vitu vipya kila siku.",
  "Stori imenyooka vizuri, haina kuchosha na mwisho wake umekaa poa sana.",
];

const AFRICA_AUTHORS = [
  "Wanjiku Mwangi",
  "Brian Otieno",
  "David Mukasa",
  "Claire Uwase",
  "Chinedu Eze",
  "Amara Okafor",
  "Kwame Mensah",
  "Akosua Boateng",
  "Thabo Mokoena",
  "Lerato Dlamini",
  "Mulenga Banda",
  "Tendai Moyo",
];

const AFRICA_CITY_COMMENTS = [
  "Niko Nairobi hapa leo, stori imekaza vizuri sana na haikuchoshi ukiwa unaangalia.",
  "Nipo Kampala huku jioni imetulia, kwa kweli hii kitu kimeenda poa sana.",
  "Niko Kigali leo, mpangilio wa matukio umeenda vizuri sana kuanzia mwanzo hadi mwisho.",
  "Checking in from Nairobi right now — really solid pacing and engaging scenes throughout.",
  "Watching from Kampala tonight, clean stream and the story kept my attention the whole way.",
  "Tuning in from Lagos, great energy and very easy to watch from start to finish.",
  "From Accra here, loved how the plot unfolded without dragging at any point.",
  "Watching from Johannesburg today, smooth playback and a really enjoyable watch overall.",
];

const AFRICA_NO_CITY_COMMENTS = [
  "The way the scenes connected from start to finish really kept me locked in.",
  "Very solid watch overall, good energy and clean presentation.",
  "Didn't expect that twist in the middle, made the whole watch much better.",
  "Smooth flow and nice quality, worth sitting down to watch in full.",
];

const WORLD_AUTHORS = [
  "Liam Kelly",
  "Lucas Morales",
  "Sofia Rossi",
  "Kenji Takahashi",
  "Noah Brooks",
  "Elena Petrov",
  "Tariq Al-Mansoor",
  "Chloe Dubois",
  "Mateo Silva",
  "Hannah Miller",
  "Daniel Cho",
  "Maya Patel",
];

const WORLD_CITY_COMMENTS = [
  "Watching from London tonight — clean stream and the pacing kept me hooked the whole way.",
  "Checking in from New York, really enjoyed how the story built up without feeling rushed.",
  "Watching from Toronto today, crisp picture quality and an easy watch from start to finish.",
  "Tuning in from Madrid this evening, strong flow and engaging scenes throughout.",
  "Checking in from Tokyo, smooth playback and a well-put-together watch overall.",
  "Watching from Dubai right now, great energy and solid storytelling all the way through.",
  "From Sydney here, really liked the rhythm of the scenes and how it played out.",
  "Watching from Paris tonight, sharp visuals and entertaining from beginning to end.",
];

const WORLD_NO_CITY_COMMENTS = [
  "Great pacing and solid storyline all the way through, really enjoyed it.",
  "Clean stream and entertaining watch from start to finish.",
  "Nice vibe on this one, definitely worth a watch.",
  "Smooth playback and engaging scenes from beginning to end.",
];

function isMeaningfulTitle(title?: string): boolean {
  const clean = (title || "").trim();
  if (clean.length < 4) return false;
  const words = clean.split(/\s+/);
  return words.some((w) => {
    const lettersOnly = w.replace(/[^a-zA-Z0-9]/g, "");
    if (lettersOnly.length < 3) return false;
    const uniqueChars = new Set(lettersOnly.toLowerCase().split(""));
    return uniqueChars.size > 1;
  });
}

function buildContextAwareComments(
  title?: string,
  category?: string,
  description?: string
): string[] {
  const cleanTitle = (title || "").trim();
  const hasRealTitle = isMeaningfulTitle(cleanTitle);
  const combined =
    `${hasRealTitle ? cleanTitle : ""} ${category || ""} ${description || ""}`
      .toLowerCase()
      .trim();

  const contextLines: string[] = [];

  if (hasRealTitle) {
    contextLines.push(
      `Hii "${cleanTitle}" imetulia sana, namna stori inavyokwenda inakufanya usibofye pause.`
    );
  }

  if (
    combined.includes("soccer") ||
    combined.includes("football") ||
    combined.includes("soka") ||
    combined.includes("mpira")
  ) {
    contextLines.push(
      "Mchanganyiko wa soka na mikasa humo ndani umeifanya iwe ya kipekee na yenye mvuto."
    );
  }

  if (combined.includes("season") || combined.includes("kipindi")) {
    contextLines.push(
      "Kwa mwendo huu wa season, hamu ya kuona kinachofuata inazidi kupanda kila siku."
    );
  }

  if (
    combined.includes("simulizi") ||
    combined.includes("stori") ||
    combined.includes("story")
  ) {
    contextLines.push(
      "Simulizi imepangiliwa kwa utulivu na uhalisia, inafanya ufuatilie kila tukio."
    );
  }

  if (combined.includes("cartoon") || combined.includes("uhuisishaji")) {
    contextLines.push(
      "Muonekano na ubunifu wake vimetulia sana, inaburudisha kuangalia."
    );
  }

  if (
    combined.includes("mapenzi") ||
    combined.includes("ndoa") ||
    combined.includes("familia") ||
    combined.includes("love") ||
    combined.includes("family") ||
    combined.includes("mama") ||
    combined.includes("binti")
  ) {
    contextLines.push(
      "Hisia na mahusiano yaliyoonyeshwa humo ndani yanaakisi maisha ya kawaida kabisa."
    );
  }

  if (
    combined.includes("action") ||
    combined.includes("vita") ||
    combined.includes("siri") ||
    combined.includes("mwizi") ||
    combined.includes("crime") ||
    combined.includes("bodyguard") ||
    combined.includes("kung")
  ) {
    contextLines.push(
      "Mivutano na mabadiliko ya ghafla kwenye stori vimefanya isichoshe hata kidogo."
    );
  }

  return contextLines;
}

export function formatShortCount(value: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
  if (safe >= 1000) {
    const kVal = safe / 1000;
    const formatted =
      kVal >= 10
        ? Math.round(kVal).toString()
        : kVal.toFixed(1).replace(/\.0$/, "");
    return `${formatted}k`;
  }
  return safe.toString();
}

function formatAgeFromMinutes(totalMinutesAgo: number): string {
  const mins = Math.max(1, Math.floor(totalMinutesAgo));
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w`;
  const months = Math.floor(days / 30);
  return `${Math.max(1, months)}mo`;
}

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

export function getBaseMovieViews(
  videoId: string,
  movieTitle?: string,
  category?: string
): number {
  const seed = hashSeed(
    `${videoId || "default_movie"}_${movieTitle || ""}_${category || ""}`
  );
  return 850 + (seed % 3450);
}

function buildAutoEngagement(
  videoId: string,
  currentRealViews: number,
  currentRealLikes: number,
  liveExtraComments: number,
  nowMs: number,
  movieTitle?: string,
  category?: string,
  description?: string
) {
  const seed = hashSeed(
    `${videoId || "default_movie"}_${movieTitle || ""}_${category || ""}`
  );
  const baseViews = getBaseMovieViews(videoId, movieTitle, category);
  const autoViews = baseViews;
  const totalViewsEstimate = autoViews + currentRealViews;

  const baseLikes = Math.max(
    240,
    Math.round(baseViews * (0.36 + ((seed % 14) / 100)))
  );
  const autoLikes = baseLikes;

  const rawCommentTarget = Math.round(
    totalViewsEstimate * (0.12 + ((seed % 8) / 100))
  );
  const targetCommentsCount = Math.max(
    120,
    Math.min(900, Math.min(autoLikes - 40, rawCommentTarget))
  );

  const contextComments = buildContextAwareComments(
    movieTitle,
    category,
    description
  );
  const autoComments: CommentItem[] = [];
  const elapsedMinutesSinceEpoch = Math.floor(nowMs / 60000);

  for (let n = liveExtraComments; n >= 1; n--) {
    const idx = seed + n * 19 + currentRealLikes;
    const regionSlot = idx % 20;
    const mentionCity = (idx * 3) % 2 === 0;

    let authorsList = TZ_AUTHORS;
    let commentsList = mentionCity ? TZ_CITY_COMMENTS : TZ_NO_CITY_COMMENTS;

    if (regionSlot >= 11 && regionSlot < 15) {
      authorsList = AFRICA_AUTHORS;
      commentsList = mentionCity
        ? AFRICA_CITY_COMMENTS
        : AFRICA_NO_CITY_COMMENTS;
    } else if (regionSlot >= 15) {
      authorsList = WORLD_AUTHORS;
      commentsList = mentionCity ? WORLD_CITY_COMMENTS : WORLD_NO_CITY_COMMENTS;
    }

    const useContextLine =
      contextComments.length > 0 && regionSlot < 15 && n % 4 === 0;
    const text = useContextLine
      ? contextComments[idx % contextComments.length]
      : commentsList[(idx * 7) % commentsList.length];
    const author = authorsList[(idx * 5) % authorsList.length];
    const minsAgo = Math.max(1, liveExtraComments - n + 1);

    autoComments.push({
      id: `live_cmt_${videoId}_${n}`,
      author,
      text,
      ageMinutes: minsAgo,
      createdAt: formatAgeFromMinutes(minsAgo),
      isAuto: true,
    });
  }

  for (let i = 0; i < targetCommentsCount; i++) {
    const regionSlot = (seed + i) % 20;
    const mentionCity = (seed + i * 3) % 2 === 0;

    let authorsList = TZ_AUTHORS;
    let commentsList = mentionCity ? TZ_CITY_COMMENTS : TZ_NO_CITY_COMMENTS;

    if (regionSlot >= 11 && regionSlot < 15) {
      authorsList = AFRICA_AUTHORS;
      commentsList = mentionCity
        ? AFRICA_CITY_COMMENTS
        : AFRICA_NO_CITY_COMMENTS;
    } else if (regionSlot >= 15) {
      authorsList = WORLD_AUTHORS;
      commentsList = mentionCity ? WORLD_CITY_COMMENTS : WORLD_NO_CITY_COMMENTS;
    }

    const useContextLine =
      contextComments.length > 0 && regionSlot < 15 && i % 10 === 7;
    const text = useContextLine
      ? contextComments[(seed + i) % contextComments.length]
      : commentsList[
          (seed * 5 + i * 13 + Math.floor(i / 4) * 3) % commentsList.length
        ];

    const author =
      authorsList[
        (seed * 3 + i * 11 + Math.floor(i / 5) * 7) % authorsList.length
      ];

    const initialAgeMinutes = 8 + ((seed + i * 97) % 30240);
    const liveAgeMinutes =
      initialAgeMinutes + Math.max(0, elapsedMinutesSinceEpoch % 1440);

    autoComments.push({
      id: `auto_cmt_${videoId}_${i}`,
      author,
      text,
      ageMinutes: liveAgeMinutes,
      createdAt: formatAgeFromMinutes(liveAgeMinutes),
      isAuto: true,
    });
  }

  autoComments.sort((a, b) => (a.ageMinutes ?? 0) - (b.ageMinutes ?? 0));

  return {
    autoViews,
    autoLikes,
    autoComments,
  };
}

function normalizeTextForFilter(input: string): string {
  return input
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/[3]/g, "e")
    .replace(/[1!|]/g, "i")
    .replace(/[0]/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/[7]/g, "t")
    .replace(/(.)\1{2,}/g, "$1$1")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsProfanity(input: string): boolean {
  const normalized = normalizeTextForFilter(input);
  if (!normalized) return false;

  const words = normalized.split(" ");
  for (const word of words) {
    if (CORE_BLOCKED_TERMS.includes(word)) {
      return true;
    }
  }

  for (const term of CORE_BLOCKED_TERMS) {
    if (term.length >= 4 && normalized.includes(term)) {
      return true;
    }
  }

  return false;
}

function containsPeaceThreat(input: string): boolean {
  const normalized = normalizeTextForFilter(input);
  if (!normalized) return false;

  for (const pattern of THREAT_PATTERNS) {
    if (pattern.test(input) || pattern.test(normalized)) {
      return true;
    }
  }
  return false;
}

function containsLink(input: string): boolean {
  const urlPattern =
    /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|io|co|tz|ke|ug|me|tv|gg|app|xyz|info|biz|link|ly|be|site|online)(\/|\s|$))/i;
  return urlPattern.test(input);
}

function getStorageKey(videoId: string): string {
  return `movie_kitonga_engagement_${videoId}`;
}

function loadEngagement(videoId: string): EngagementData {
  if (typeof window === "undefined") {
    return { views: 0, likes: 0, hasLiked: false, comments: [] };
  }
  try {
    const raw = localStorage.getItem(getStorageKey(videoId));
    if (!raw) return { views: 0, likes: 0, hasLiked: false, comments: [] };
    const parsed = JSON.parse(raw);
    const cleanComments = Array.isArray(parsed.comments)
      ? parsed.comments.filter((c: CommentItem) => !c.isAuto)
      : [];
    return {
      views: typeof parsed.views === "number" ? parsed.views : 0,
      likes: typeof parsed.likes === "number" ? parsed.likes : 0,
      hasLiked: Boolean(parsed.hasLiked),
      comments: cleanComments,
    };
  } catch {
    return { views: 0, likes: 0, hasLiked: false, comments: [] };
  }
}

function saveEngagement(videoId: string, data: EngagementData) {
  if (typeof window === "undefined") return;
  try {
    const cleanData: EngagementData = {
      views: data.views,
      likes: data.likes,
      hasLiked: Boolean(data.hasLiked),
      comments: data.comments.filter((c) => !c.isAuto),
    };
    localStorage.setItem(getStorageKey(videoId), JSON.stringify(cleanData));
  } catch {}
}

export default function MovieEngagementBox({
  videoId,
  movieTitle,
  category,
  description,
  language = "en",
  externalPlayTick = 0,
  isProvider = false,
  isVip = false,
  isPaid = false,
  priceAmount = 1500,
  previewUrl,
  orderId,
  customerRef,
  onVideoUnlocked,
  onStatsChange,
}: MovieEngagementBoxProps) {
  const isEn = language !== "sw";

  const [data, setData] = useState<EngagementData>(() =>
    loadEngagement(videoId)
  );
  const [providerLoggedIn, setProviderLoggedIn] = useState<boolean>(isProvider);
  const [showPinBox, setShowPinBox] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState<string>("");
  const [author, setAuthor] = useState("");
  const [commentText, setCommentText] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [showAllComments, setShowAllComments] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [liveExtraComments, setLiveExtraComments] = useState<number>(0);

  // Hali ya kufungua video kamili AUTO baada ya malipo ya kiasi kamili kuthibitishwa
  const [unlockedVideoUrl, setUnlockedVideoUrl] = useState<string | null>(null);
  const [isAutoUnlocked, setIsAutoUnlocked] = useState<boolean>(
    Boolean(isPaid)
  );

  // Video kamili inacheza tu kama si VIP au imethibitishwa malipo
  const isFullVideoAllowed = !isVip || isAutoUnlocked;
  // Kionjo kinaruhusiwa kuchezwa kama kawaida hata kama video kamili ya VIP imefungwa
  const canPlayPreview = Boolean(isVip && !isAutoUnlocked && previewUrl);

  useEffect(() => {
    setIsAutoUnlocked(Boolean(isPaid));
  }, [isPaid, videoId]);

  useEffect(() => {
    if (!orderId || isAutoUnlocked) return;

    let active = true;

    const checkPaymentStatus = async () => {
      try {
        const query = new URLSearchParams({
          orderId,
          videoId,
        });
        if (customerRef) {
          query.set("customerRef", customerRef);
        }

        const res = await fetch(`/api/payments/status?${query.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;

        const payload = await res.json();
        if (active && payload?.unlocked && payload?.videoUrl) {
          setUnlockedVideoUrl(String(payload.videoUrl));
          setIsAutoUnlocked(true);
          onVideoUnlocked?.(String(payload.videoUrl));
          setStatusMsg(
            isEn
              ? "Exact payment verified! Full video unlocked automatically."
              : "Malipo ya kiasi kamili yamethibitishwa! Video kamili imefunguka auto."
          );
        }
      } catch {
        // Itaendelea kuangalia mpaka malipo ya kiasi kamili yathibitishwe
      }
    };

    checkPaymentStatus();
    const pollTimer = window.setInterval(
      checkPaymentStatus,
      PAYMENT_POLL_INTERVAL_MS
    );

    return () => {
      active = false;
      window.clearInterval(pollTimer);
    };
  }, [orderId, customerRef, videoId, isAutoUnlocked, isEn, onVideoUnlocked]);

  useEffect(() => {
    const clockTimer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60000);
    return () => window.clearInterval(clockTimer);
  }, []);

  const autoEngagement = useMemo(
    () =>
      buildAutoEngagement(
        videoId,
        data.views,
        data.likes,
        liveExtraComments,
        nowMs,
        movieTitle,
        category,
        description
      ),
    [
      videoId,
      data.views,
      data.likes,
      liveExtraComments,
      nowMs,
      movieTitle,
      category,
      description,
    ]
  );

  const displayedViews = autoEngagement.autoViews + data.views;
  const displayedLikes = autoEngagement.autoLikes + data.likes;
  const combinedComments = useMemo(
    () => [...data.comments, ...autoEngagement.autoComments],
    [data.comments, autoEngagement.autoComments]
  );
  const displayedCommentsCount = combinedComments.length;
  const visibleComments = showAllComments
    ? combinedComments
    : combinedComments.slice(0, INITIAL_VISIBLE_COMMENTS);

  useEffect(() => {
    onStatsChange?.({
      views: displayedViews,
      likes: displayedLikes,
      commentsCount: displayedCommentsCount,
    });
  }, [displayedViews, displayedLikes, displayedCommentsCount, onStatsChange]);

  useEffect(() => {
    setData(loadEngagement(videoId));
    setLiveExtraComments(0);
    setErrorMsg("");
    setStatusMsg("");
    setShowAllComments(false);
    setUnlockedVideoUrl(null);
    setIsAutoUnlocked(Boolean(isPaid));
  }, [videoId, isPaid]);

  useEffect(() => {
    setProviderLoggedIn((prev) => prev || isProvider);
  }, [isProvider]);

  useEffect(() => {
    if (!isFullVideoAllowed || externalPlayTick <= 0) return;
    setData((prev) => {
      const next = { ...prev, views: prev.views + 2 };
      saveEngagement(videoId, next);
      return next;
    });
  }, [externalPlayTick, videoId, isFullVideoAllowed]);

  useEffect(() => {
    if (!isFullVideoAllowed) return;
    const viewTimer = window.setInterval(() => {
      setData((prev) => {
        const next = { ...prev, views: prev.views + 1 };
        saveEngagement(videoId, next);
        return next;
      });
    }, AUTO_VIEW_INTERVAL_MS);

    return () => window.clearInterval(viewTimer);
  }, [videoId, isFullVideoAllowed]);

  useEffect(() => {
    const likeTimer = window.setInterval(() => {
      setData((prev) => {
        const next = { ...prev, likes: prev.likes + 1 };
        saveEngagement(videoId, next);
        return next;
      });
    }, AUTO_LIKE_INTERVAL_MS);

    return () => window.clearInterval(likeTimer);
  }, [videoId]);

  useEffect(() => {
    const commentTimer = window.setInterval(() => {
      setLiveExtraComments((prev) => Math.min(30, prev + 1));
    }, AUTO_COMMENT_INTERVAL_MS);

    return () => window.clearInterval(commentTimer);
  }, [videoId]);

  const handleLike = () => {
    setData((prev) => {
      if (prev.hasLiked) {
        return prev;
      }
      const next = { ...prev, likes: prev.likes + 1, hasLiked: true };
      saveEngagement(videoId, next);
      return next;
    });
    setStatusMsg(
      isEn ? "Thanks for liking this video." : "Asante kwa kupenda video hii."
    );
  };

  const handleProviderButtonClick = () => {
    setErrorMsg("");
    setStatusMsg("");

    if (providerLoggedIn) {
      setProviderLoggedIn(false);
      setShowPinBox(false);
      setPinInput("");
      setStatusMsg(
        isEn
          ? "Signed out of provider account."
          : "Umetoka kwenye akaunti ya mtoa huduma."
      );
      return;
    }

    setShowPinBox((prev) => !prev);
  };

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");

    if (pinInput.trim() === PROVIDER_PIN) {
      setProviderLoggedIn(true);
      setShowPinBox(false);
      setPinInput("");
      setStatusMsg(
        isEn
          ? "PIN verified! Signed in as provider: you can post links and delete comments."
          : "PIN sahihi! Umeingia kama mtoa huduma: unaweza kutuma link na kufuta maoni."
      );
    } else {
      setErrorMsg(
        isEn
          ? "Incorrect PIN / password. Please try again."
          : "Nenosiri / PIN si sahihi. Jaribu tena."
      );
    }
  };

  const handleDeleteComment = (commentId: string) => {
    if (!providerLoggedIn) return;
    setData((prev) => {
      const next = {
        ...prev,
        comments: prev.comments.filter((c) => c.id !== commentId),
      };
      saveEngagement(videoId, next);
      return next;
    });
  };

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");

    const trimmedComment = commentText.trim();
    const trimmedAuthor = author.trim();

    if (!trimmedComment) {
      setErrorMsg(
        isEn
          ? "Please write your comment before submitting."
          : "Tafadhali andika maoni yako kabla ya kutuma."
      );
      return;
    }

    if (
      containsPeaceThreat(trimmedComment) ||
      containsPeaceThreat(trimmedAuthor)
    ) {
      setErrorMsg(
        isEn
          ? "Comment blocked: threats or statements that endanger peace are not allowed."
          : "Maoni yamezuiwa: kauli za vitisho au kuhatarisha amani haziruhusiwi."
      );
      return;
    }

    if (containsProfanity(trimmedAuthor) || containsProfanity(trimmedComment)) {
      setErrorMsg(
        isEn
          ? "Comment blocked: please keep language respectful and avoid profanity."
          : "Maoni yamezuiwa: tafadhali tumia lugha safi na epuka matusi au maneno machafu."
      );
      return;
    }

    if (!providerLoggedIn && containsLink(trimmedComment)) {
      setErrorMsg(
        isEn
          ? "Posting links is restricted for viewers. Only Movie Kitonga providers can share links."
          : "Kutuma link kumezuiwa kwa watazamaji. Watoa huduma wa Movie Kitonga pekee ndio wenye uwezo wa kutuma link."
      );
      return;
    }

    const newComment: CommentItem = {
      id: `cmt_${Date.now()}`,
      author:
        trimmedAuthor ||
        (providerLoggedIn
          ? isEn
            ? "Provider · Movie Kitonga"
            : "Mtoa Huduma · Movie Kitonga"
          : isEn
          ? "Viewer"
          : "Mtazamaji"),
      text: trimmedComment,
      ageMinutes: 0,
      createdAt: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      isProvider: providerLoggedIn,
      isAuto: false,
    };

    setData((prev) => {
      const next: EngagementData = {
        ...prev,
        comments: [newComment, ...prev.comments],
      };
      saveEngagement(videoId, next);
      return next;
    });

    setCommentText("");
    setStatusMsg(
      isEn ? "Your comment has been posted." : "Maoni yako yametumwa."
    );
  };

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5 space-y-3">
      {isVip && !isAutoUnlocked && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 space-y-2">
          <div className="text-[11px] font-extrabold text-amber-300">
            {isEn
              ? `VIP Full Video Locked · Pay ${priceAmount.toLocaleString()} TZS to unlock`
              : `Video Kamili ya VIP Imefungwa · Lipa ${priceAmount.toLocaleString()} TZS kufungua`}
          </div>
          <p className="text-[11px] text-amber-100/90">
            {isEn
              ? "Preview plays normally when available, while full video and download stay locked until exact payment is verified."
              : "Kionjo hucheza kama kawaida kikiwepo, lakini video kamili na upakuaji hubaki vimefungwa mpaka malipo ya kiasi kamili yathibitishwe."}
          </p>

          {canPlayPreview && previewUrl && (
            <div className="space-y-1 pt-1">
              <div className="text-[10px] font-bold text-amber-200">
                {isEn ? "🎬 Preview / Trailer" : "🎬 Kionjo / Trailer"}
              </div>
              <video
                src={previewUrl}
                controls
                controlsList="nodownload"
                playsInline
                className="w-full rounded-lg bg-black"
              />
            </div>
          )}
        </div>
      )}

      {isFullVideoAllowed && isAutoUnlocked && unlockedVideoUrl && (
        <div className="rounded-xl border border-emerald-500/40 bg-zinc-900/90 p-2.5 space-y-2">
          <div className="text-[11px] font-bold text-emerald-300">
            {isEn
              ? "Unlocked Automatically After Exact Payment"
              : "Imefunguka Auto Baada ya Malipo Kamili"}
          </div>
          <video
            src={unlockedVideoUrl}
            controls
            autoPlay
            playsInline
            className="w-full rounded-lg bg-black"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h4 className="text-xs font-extrabold text-white">
            💬 {isEn ? "Comments & Stats" : "Maoni & Takwimu"}
          </h4>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-md bg-zinc-900 border border-zinc-800 px-2 py-0.5 font-bold text-amber-400">
              👁️ {formatShortCount(displayedViews)}{" "}
              {isEn ? "VIEWS" : "WATAZAMAJI"}
            </span>
            <span className="rounded-md bg-zinc-900 border border-zinc-800 px-2 py-0.5 font-semibold text-rose-300">
              ❤️ {formatShortCount(displayedLikes)}{" "}
              {isEn ? "likes" : "kupenda"}
            </span>
            <span className="rounded-md bg-zinc-900 border border-zinc-800 px-2 py-0.5 font-semibold text-zinc-300">
              💬 {formatShortCount(displayedCommentsCount)}{" "}
              {isEn ? "comments" : "maoni"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleProviderButtonClick}
            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
              providerLoggedIn
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                : "border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
            }`}
          >
            {providerLoggedIn
              ? isEn
                ? "✓ Sign Out Provider"
                : "✓ Toka Mtoa Huduma"
              : isEn
              ? "Sign in as Movie Kitonga provider"
              : "Ingia kama watoa huduma wa Movie kitonga"}
          </button>

          <button
            type="button"
            onClick={handleLike}
            disabled={Boolean(data.hasLiked)}
            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
              data.hasLiked
                ? "border-rose-500/40 bg-rose-500/15 text-rose-200 cursor-default"
                : "border-zinc-700 bg-zinc-900 text-zinc-100 hover:bg-zinc-800 cursor-pointer"
            }`}
          >
            {data.hasLiked
              ? isEn
                ? "❤️ Liked"
                : "❤️ Umependa"
              : isEn
              ? "👍 Like"
              : "👍 Kupenda"}{" "}
            ({formatShortCount(displayedLikes)})
          </button>
        </div>
      </div>

      {showPinBox && !providerLoggedIn && (
        <form
          onSubmit={handleVerifyPin}
          className="flex flex-col sm:flex-row gap-2 rounded-lg border border-amber-500/30 bg-zinc-900/90 p-2.5"
        >
          <input
            type="password"
            value={pinInput}
            onChange={(e) => {
              setPinInput(e.target.value);
              if (errorMsg) setErrorMsg("");
            }}
            placeholder={
              isEn
                ? "Enter provider PIN / password..."
                : "Weka nenosiri / PIN ya mtoa huduma..."
            }
            className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-black hover:bg-amber-400 transition cursor-pointer shrink-0"
          >
            🔐 {isEn ? "Verify PIN" : "Thibitisha PIN"}
          </button>
        </form>
      )}

      <form onSubmit={handleSubmitComment} className="space-y-2">
        <input
          type="text"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder={
            isEn
              ? "Your name (optional - e.g. Viewer)"
              : "Jina lako (hiari - mf. Mtazamaji)"
          }
          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
        />

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={commentText}
            onChange={(e) => {
              setCommentText(e.target.value);
              if (errorMsg) setErrorMsg("");
            }}
            placeholder={
              providerLoggedIn
                ? isEn
                  ? "Write your comment or link as a provider..."
                  : "Andika maoni au link yako kama mtoa huduma..."
                : isEn
                ? "Write your comment on this video (links, profanity, and threats are not allowed)..."
                : "Andika maoni yako kuhusu video hii (link, matusi na vitisho haviruhusiwi)..."
            }
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-extrabold text-black hover:bg-amber-400 transition cursor-pointer shrink-0"
          >
            💬 {isEn ? "Post" : "Tuma"}
          </button>
        </div>

        {errorMsg && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-1.5 text-[11px] font-semibold text-rose-200">
            {errorMsg}
          </p>
        )}

        {statusMsg && !errorMsg && (
          <p className="text-[11px] font-semibold text-emerald-400">
            {statusMsg}
          </p>
        )}
      </form>

      <div className="space-y-1.5 pt-1">
        {visibleComments.length > 0 ? (
          <>
            {visibleComments.map((cmt) => (
              <div
                key={cmt.id}
                className="rounded-lg border border-zinc-800/80 bg-zinc-900/70 px-3 py-2 text-xs space-y-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-amber-300">
                    {cmt.author}
                    {cmt.isProvider && (
                      <span className="ml-1.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-300">
                        {isEn ? "PROVIDER" : "MTOA HUDUMA"}
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-zinc-500">
                      {cmt.createdAt}
                    </span>
                    {providerLoggedIn && !cmt.isAuto && (
                      <button
                        type="button"
                        onClick={() => handleDeleteComment(cmt.id)}
                        className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-rose-300 hover:bg-rose-950/60 cursor-pointer"
                      >
                        🗑️ {isEn ? "Delete" : "Futa"}
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-zinc-200 break-words">{cmt.text}</p>
              </div>
            ))}

            {combinedComments.length > INITIAL_VISIBLE_COMMENTS && (
              <button
                type="button"
                onClick={() => setShowAllComments((prev) => !prev)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 py-1.5 text-[11px] font-bold text-zinc-300 hover:border-amber-500/40 transition cursor-pointer"
              >
                {showAllComments
                  ? isEn
                    ? "Show fewer comments"
                    : "Punguza maoni yanayoonekana"
                  : isEn
                  ? `Show all comments (${formatShortCount(displayedCommentsCount)})`
                  : `Onyesha maoni yote (${formatShortCount(displayedCommentsCount)})`}
              </button>
            )}
          </>
        ) : (
          <p className="text-xs text-zinc-400">
            💬{" "}
            {isEn
              ? "No comments yet. Be the first to share your thoughts."
              : "Bado hakuna comment. Kuwa wa kwanza kusoma na kutoa maoni."}
          </p>
        )}
      </div>
    </div>
  );
}
