import { NextResponse } from "next/server";
import type { GradientPreset, GradientStop } from "@/lib/gradient";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PRESET_COLUMNS = "id, name, brilho, stops, sort_order, updated_at";

export interface PresetRow {
  id: string;
  name: string;
  brilho: number;
  stops: GradientStop[];
  sort_order: number;
  updated_at: Date | string;
}

export function rowToPreset(r: PresetRow): GradientPreset {
  return {
    id: r.id,
    name: r.name,
    brilho: Number(r.brilho),
    stops: r.stops,
    sortOrder: Number(r.sort_order),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const unauthorized = () => json({ error: "Não autenticado" }, 401);
export const dbUnavailable = () => json({ error: "Banco não configurado" }, 503);

export function serverError(scope: string, err: unknown) {
  console.error(`[api/gradients] ${scope}`, err);
  return json({ error: "Erro ao acessar presets de gradiente" }, 500);
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}
