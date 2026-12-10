import { NextRequest, NextResponse } from "next/server";
import { verifyRequestAuth } from "@/lib/auth";

const ALLOWED_GET_PINS = new Set(["V0", "V2"]);
const ALLOWED_WRITE_PINS = new Set(["V1", "V2"]);

function getBlynkConfig() {
  const server = (process.env.BLYNK_SERVER || "blynk.cloud").replace(/^https?:\/\//, "");
  const token = process.env.BLYNK_TOKEN || "";
  return { server, token };
}

export async function GET(req: NextRequest) {
  if (!verifyRequestAuth(req)) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { server, token } = getBlynkConfig();
  if (!token) {
    return NextResponse.json({ error: "BLYNK_TOKEN não configurado" }, { status: 503 });
  }

  const pin = req.nextUrl.searchParams.get("pin") || "V0";
  if (!ALLOWED_GET_PINS.has(pin)) {
    return NextResponse.json({ error: "Pino não permitido" }, { status: 400 });
  }

  try {
    const url = `https://${server}/external/api/get?token=${encodeURIComponent(token)}&${pin}&_t=${Date.now()}`;
    const upstream = await fetch(url, { cache: "no-store" });
    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Falha ao consultar Blynk Cloud" }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  if (!verifyRequestAuth(req)) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { server, token } = getBlynkConfig();
  if (!token) {
    return NextResponse.json({ error: "BLYNK_TOKEN não configurado" }, { status: 503 });
  }

  try {
    const body = await req.json();
    const pin = typeof body?.pin === "string" ? body.pin : "V1";
    const value = typeof body?.value === "string" ? body.value : "";

    if (!ALLOWED_WRITE_PINS.has(pin) || !value) {
      return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
    }

    const url = `https://${server}/external/api/update?token=${encodeURIComponent(
      token
    )}&${pin}=${encodeURIComponent(value)}&_t=${Date.now()}`;
    const upstream = await fetch(url, { cache: "no-store" });
    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Falha ao enviar comando ao Blynk" }, { status: 502 });
  }
}