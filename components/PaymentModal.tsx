"use client";

import React, { useMemo, useState } from "react";

type PlanKey = "DAY" | "WEEK" | "MONTH" | "MOVIE";

type NetworkKey = "MPESA" | "AIRTEL" | "YAS" | "HALOTEL";

interface PaymentModalProps {
  open: boolean;
  onClose: () => void;
  movieTitle: string;
  moviePrice: number;
  phone: string;
  onPhoneChange: (val: string) => void;
  statusText?: string;
  isWaitingPin?: boolean;
  onInitiate: (params: {
    planType: PlanKey;
    phone: string;
    network: NetworkKey;
  }) => Promise<void> | void;
  onCheckStatus: () => Promise<void> | void;
}

const NETWORKS: Array<{
  id: NetworkKey;
  label: string;
  short: string;
  accent: string;
  prefixes: string[];
}> = [
  {
    id: "MPESA",
    label: "M-Pesa",
    short: "Voda",
    accent: "#E60000",
    prefixes: ["074", "075", "076"],
  },
  {
    id: "AIRTEL",
    label: "Airtel Money",
    short: "Airtel",
    accent: "#FF0000",
    prefixes: ["078", "068", "069"],
  },
  {
    id: "YAS",
    label: "Mixx by Yas",
    short: "Yas",
    accent: "#FFD100",
    prefixes: ["071", "065", "066", "067"],
  },
  {
    id: "HALOTEL",
    label: "HaloPesa",
    short: "Halo",
    accent: "#F26522",
    prefixes: ["062", "061"],
  },
];

function detectNetwork(phone: string): NetworkKey | null {
  const digits = phone.replace(/\D/g, "");
  const local = digits.startsWith("255") ? `0${digits.slice(3)}` : digits;
  for (const net of NETWORKS) {
    if (net.prefixes.some((p) => local.startsWith(p))) return net.id;
  }
  return null;
}

function NetworkBadge({ id }: { id: NetworkKey }) {
  const net = NETWORKS.find((n) => n.id === id)!;
  return (
    <span
      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[10px] font-extrabold tracking-tight shadow-sm"
      style={{
        backgroundColor: net.accent,
        color: id === "YAS" ? "#111827" : "#FFFFFF",
      }}
      aria-hidden="true"
    >
      {net.short}
    </span>
  );
}

export default function PaymentModal({
  open,
  onClose,
  movieTitle,
  moviePrice,
  phone,
  onPhoneChange,
  statusText,
  isWaitingPin,
  onInitiate,
  onCheckStatus,
}: PaymentModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<PlanKey>("MOVIE");
  const [selectedNetwork, setSelectedNetwork] = useState<NetworkKey>("MPESA");
  const [submitting, setSubmitting] = useState(false);

  const plans = useMemo(
    () => [
      { key: "DAY" as PlanKey, tag: "HARAKA", title: "Siku (VIP Zote)", price: 1500 },
      { key: "WEEK" as PlanKey, tag: "PENDWA", title: "Wiki (VIP Zote)", price: 5000 },
      { key: "MONTH" as PlanKey, tag: "THAMANI", title: "Mwezi (VIP Zote)", price: 15000 },
      { key: "MOVIE" as PlanKey, tag: "KIPANDE", title: "Filamu Hii Tu", price: moviePrice },
    ],
    [moviePrice]
  );

  if (!open) return null;

  const activePlan = plans.find((p) => p.key === selectedPlan) ?? plans[3];

  const handlePhoneInput = (value: string) => {
    onPhoneChange(value);
    const detected = detectNetwork(value);
    if (detected) setSelectedNetwork(detected);
  };

  const handlePay = async () => {
    setSubmitting(true);
    try {
      await onInitiate({
        planType: selectedPlan,
        phone: phone.trim(),
        network: selectedNetwork,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-amber-500/30 bg-zinc-950 text-zinc-100 shadow-2xl">
        {/* Header ya Brand ya Movie Kitonga */}
        <div className="flex items-start justify-between border-b border-zinc-800 bg-gradient-to-r from-amber-500/15 via-zinc-900 to-zinc-950 px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-amber-500 px-2 py-0.5 text-[11px] font-black tracking-wide text-zinc-950">
                MOVIE KITONGA
              </span>
              <span className="text-[11px] font-medium text-amber-300/90">
                VIP Checkout · Hadi Vifaa 2
              </span>
            </div>
            <h3 className="mt-1.5 line-clamp-1 text-sm font-semibold text-white">
              {movieTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
            aria-label="Funga"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Vifurushi */}
          <div className="grid grid-cols-2 gap-2.5">
            {plans.map((plan) => {
              const active = plan.key === selectedPlan;
              return (
                <button
                  key={plan.key}
                  type="button"
                  onClick={() => setSelectedPlan(plan.key)}
                  className={`rounded-xl border p-3 text-left transition ${
                    active
                      ? "border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/50"
                      : "border-zinc-800 bg-zinc-900/70 hover:border-zinc-700"
                  }`}
                >
                  <div className="text-[10px] font-bold tracking-wider text-amber-400">
                    {plan.tag}
                  </div>
                  <div className="mt-0.5 text-xs font-medium text-zinc-200">
                    {plan.title}
                  </div>
                  <div className="mt-1 text-sm font-extrabold text-white">
                    {plan.price.toLocaleString()} TZS
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mitandao ya Simu Tanzania */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs text-zinc-400">
              <span>Chagua Mtandao (Tanzania)</span>
              <span className="text-[11px] text-emerald-400">Inatambua kiotomatiki</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {NETWORKS.map((net) => {
                const active = net.id === selectedNetwork;
                return (
                  <button
                    key={net.id}
                    type="button"
                    onClick={() => setSelectedNetwork(net.id)}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                      active
                        ? "border-amber-400 bg-zinc-900 text-white"
                        : "border-zinc-800 bg-zinc-900/40 text-zinc-300 hover:border-zinc-700"
                    }`}
                  >
                    <NetworkBadge id={net.id} />
                    <span className="truncate">{net.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Namba ya simu */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Namba ya Simu (Kitambulisho cha vifaa 2)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => handlePhoneInput(e.target.value)}
              placeholder="0758041329"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-amber-400"
            />
          </div>

          {/* Hali ya malipo */}
          {(statusText || isWaitingPin) && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-200">
              {statusText ||
                "Tumeanzisha ombi la malipo kwenye simu yako. Thibitisha PIN ili kufungua video mara moja."}
            </div>
          )}

          {/* Vitendo */}
          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={handlePay}
              className="flex-1 rounded-xl bg-amber-500 px-4 py-3 text-sm font-extrabold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-60"
            >
              {isWaitingPin
                ? "Inasubiri PIN yako..."
                : submitting
                ? "Inatuma ombi..."
                : `Lipia ${activePlan.price.toLocaleString()} TZS`}
            </button>
            <button
              type="button"
              onClick={onCheckStatus}
              className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-3 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
            >
              Thibitisha
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
