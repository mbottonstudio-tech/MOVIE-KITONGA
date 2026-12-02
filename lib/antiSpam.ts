const BLOCKED_KEY = "movie_kitonga_blocked_v1";
const LAST_SUBMIT_KEY = "movie_kitonga_last_submit_v1";

const SPAM_PATTERNS = [
  /https?:\/\//i,
  /t\.me\//i,
  /wa\.me\//i,
  /free\s+money/i,
  /crypto\s+signal/i,
  /casino/i,
];

export function getBlockedAccounts(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(BLOCKED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map((x) => String(x).toLowerCase()) : [];
  } catch {
    return [];
  }
}

export function blockAccount(accountId: string): string[] {
  const clean = accountId.trim().toLowerCase();
  const current = getBlockedAccounts();
  if (!clean || current.includes(clean)) return current;
  const updated = [...current, clean];
  try {
    localStorage.setItem(BLOCKED_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
  return updated;
}

export function validateAntiSpam(
  sender: string,
  message: string,
  cooldownSec = 8
): { ok: boolean; reason?: string } {
  const cleanSender = sender.trim().toLowerCase();
  const cleanMsg = message.trim();

  if (cleanSender && getBlockedAccounts().includes(cleanSender)) {
    return { ok: false, reason: "Akaunti hii imezuiwa." };
  }

  if (!cleanMsg || cleanMsg.length < 2) {
    return { ok: false, reason: "Ujumbe mfupi sana." };
  }

  if (SPAM_PATTERNS.some((rx) => rx.test(cleanMsg))) {
    return { ok: false, reason: "Ujumbe umezuiwa kwa kuhisiwa kuwa spam/kiungo." };
  }

  try {
    const last = Number(sessionStorage.getItem(LAST_SUBMIT_KEY) || "0");
    const now = Date.now();
    if (now - last < cooldownSec * 1000) {
      return {
        ok: false,
        reason: `Subiri sekunde ${cooldownSec} kabla ya kutuma tena.`,
      };
    }
    sessionStorage.setItem(LAST_SUBMIT_KEY, String(now));
  } catch {
    // Ignore storage errors
  }

  return { ok: true };
}