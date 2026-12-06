import { NextResponse } from "next/server";
import { ASK_API_URL } from "../../../lib/ask/client";

export const runtime = "nodejs";
export const maxDuration = 180;

/**
 * Temporary server-side proxy for Ask the Index: reads OPEN_ROUTER_API_KEY and
 * MODEEL (or MODEL) from server env so visitors don't need to supply a key and
 * the key never reaches the browser.
 */
export async function POST(req: Request) {
  const apiKey = process.env.OPEN_ROUTER_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: { code: "missing_key", message: "Server API key is not configured." } },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: { code: "bad_request", message: "That request was not understood." } },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const model = (process.env.MODEEL ?? process.env.MODEL)?.trim();
  const payload = {
    ...body,
    provider: "openrouter",
    ...(model ? { model } : {}),
  };

  let upstream: Response;
  try {
    upstream = await fetch(`${ASK_API_URL}/ask`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-llm-key": apiKey,
      },
      body: JSON.stringify(payload),
      signal: req.signal,
    });
  } catch {
    return NextResponse.json(
      { error: { code: "network", message: "Could not reach the ClimateIQ Agent service. Check your connection and try again." } },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      "content-type": upstream.headers.get("content-type") ?? "application/x-ndjson",
      "cache-control": "no-store",
    },
  });
}
