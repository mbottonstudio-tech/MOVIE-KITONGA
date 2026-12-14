import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const headers = req.headers;

  const country = (headers.get("cf-ipcountry") || "").trim().toUpperCase();
  const connectingIp = (headers.get("cf-connecting-ip") || "").trim();
  const forwardedFor = (headers.get("x-forwarded-for") || "").trim();

  const proxyHeaders = [
    "via",
    "x-proxy-id",
    "x-forwarded-host",
    "x-real-ip",
    "forwarded",
    "client-ip",
  ];

  const hasProxyHeader = proxyHeaders.some((name) => {
    const val = (headers.get(name) || "").trim();
    return val.length > 0 && val.toLowerCase() !== "unknown";
  });

  const multipleIps =
    forwardedFor.split(",").map((ip) => ip.trim()).filter(Boolean).length > 1;

  const isTorOrUnknownCountry = country === "T1" || country === "XX";
  const isVpnOrProxy = Boolean(
    hasProxyHeader || multipleIps || isTorOrUnknownCountry
  );

  return NextResponse.json(
    {
      vpn: isVpnOrProxy,
      proxy: hasProxyHeader || multipleIps,
      country: country || null,
      hasIp: Boolean(connectingIp || forwardedFor),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}
