import { NextRequest, NextResponse } from "next/server";

const INFINITYPAY_API_KEY = process.env.INFINITYPAY_API_KEY?.trim() || "";
const INFINITYPAY_VERIFY_URL =
  process.env.INFINITYPAY_VERIFY_URL?.trim() ||
  "https://api.infinitypay.me/v1/collections";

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

    if (!INFINITYPAY_API_KEY) {
      return NextResponse.json(
        {
          paid: false,
          status: "CONFIG_REQUIRED",
          message: "Add INFINITYPAY_API_KEY in Cloudflare Workers secrets.",
        },
        { status: 200 }
      );
    }

    const lookupId = encodeURIComponent(orderId || customerRef || phone);
    const res = await fetch(`${INFINITYPAY_VERIFY_URL}/${lookupId}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${INFINITYPAY_API_KEY}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json(
        { paid: false, status: "PENDING" },
        { status: 200 }
      );
    }

    const data = await res.json();
    const status =
      data?.status ??
      data?.data?.status ??
      data?.collection?.status ??
      "PENDING";

    return NextResponse.json(
      {
        paid: isPaidStatus(status),
        status: String(status).toUpperCase(),
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { paid: false, status: "ERROR" },
      { status: 200 }
    );
  }
}
