"use client";

import React from "react";

export interface VipPaymentButtonProps {
  paymentUrl?: string | null;
  amount?: number;
  currency?: string;
  label?: string;
  openInNewTab?: boolean;
  className?: string;
  onBeforeRedirect?: () => void;
}

export function VipPaymentButton({
  paymentUrl,
  amount = 200,
  currency = "TZS",
  label,
  openInNewTab = true,
  className = "",
  onBeforeRedirect,
}: VipPaymentButtonProps) {
  const buttonText = label ?? `Lipia ${amount} ${currency}`;
  const cleanUrl = paymentUrl?.trim() ?? "";
  const hasValidUrl = cleanUrl.length > 0;

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => {
    if (!hasValidUrl) {
      e.preventDefault();
      console.warn("Link ya malipo haijawekwa kwa maudhui haya.");
      return;
    }

    if (onBeforeRedirect) {
      onBeforeRedirect();
    }
  };

  if (!hasValidUrl) {
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        className={`inline-flex items-center justify-center rounded-lg bg-neutral-700 px-5 py-2.5 text-sm font-semibold text-neutral-400 cursor-not-allowed ${className}`}
      >
        Link ya malipo haipo
      </button>
    );
  }

  return (
    <a
      href={cleanUrl}
      target={openInNewTab ? "_blank" : "_self"}
      rel={openInNewTab ? "noopener noreferrer" : undefined}
      onClick={handleClick}
      className={`inline-flex items-center justify-center rounded-lg bg-[#f59e0b] px-5 py-2.5 text-sm font-bold text-black hover:bg-[#d97706] active:scale-[0.99] transition ${className}`}
    >
      {buttonText}
    </a>
  );
}

export default VipPaymentButton;
