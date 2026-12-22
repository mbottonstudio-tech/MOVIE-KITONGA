import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function isPaidStatus(statusVal: unknown): boolean {
  const s = String(statusVal || "")
    .trim()
    .toUpperCase();
  return (
    s === "SUCCESS" ||
    s === "SUCCEEDED" ||
    s === "PAID" ||
    s === "COMPLETED" ||
    s === "SETTLED"
  );
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.INFINITYPAY_API_KEY?.trim() || "";
    const verifyUrl = (
      process.env.INFINITYPAY_VERIFY_URL?.trim() ||
      "https://api.infinitypay.me/v1/collections"
    ).replace(/\/+$/, "");

    const body = await req.json();
    const orderId = String(body?.orderId || "").trim();
    const customerRef = String(body?.customerRef || "").trim();
    const phone = String(body?.phone || "").trim();

    if (!orderId && !customerRef && !phone) {
      return NextResponse.json(
        { paid: false, status: "MISSING_REFERENCE" },
        { status: 400 }
      );
    }

    if (!apiKey) {
      return NextResponse.json(
        {
          paid: false,
          status: "CONFIG_REQUIRED",
          message: "Add INFINITYPAY_API_KEY in Cloudflare Workers secrets.",
        },
        { status: 200 }
      );
    }

    const candidates = [orderId, customerRef, phone].filter(Boolean);
    let lastStatus = "PENDING";

    for (const ref of candidates) {
      const lookupId = encodeURIComponent(ref);
      const res = await fetch(`${verifyUrl}/${lookupId}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      });

      if (!res.ok) continue;

      const data = await res.json();
      const status =
        data?.status ??
        data?.data?.status ??
        data?.collection?.status ??
        "PENDING";

      lastStatus = String(status).toUpperCase();
      if (isPaidStatus(status)) {
        return NextResponse.json(
          { paid: true, status: lastStatus, matchedRef: ref },
          { status: 200 }
        );
      }
    }

    return NextResponse.json(
      { paid: false, status: lastStatus },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { paid: false, status: "ERROR" },
      { status: 200 }
    );
  }
}
