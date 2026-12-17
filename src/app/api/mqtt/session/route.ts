import { NextRequest, NextResponse } from "next/server";
import { verifyRequestAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  if (!verifyRequestAuth(req)) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const url = process.env.MQTT_WS_URL || "";
  const username = process.env.MQTT_USER || "";
  const password = process.env.MQTT_PASS || "";

  if (!url) {
    return NextResponse.json(
      { error: "MQTT_WS_URL não configurada no servidor" },
      { status: 503 }
    );
  }

  return NextResponse.json(
    { url, username, password },
    { headers: { "Cache-Control": "no-store" } }
  );
}