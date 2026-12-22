import { NextRequest } from "next/server";
import { verifyRequestAuth } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { validarPresetInput } from "@/lib/gradient";
import {
  PRESET_COLUMNS,
  PresetRow,
  dbUnavailable,
  json,
  readJson,
  rowToPreset,
  serverError,
  unauthorized,
} from "@/lib/gradientApi";

export async function GET(req: NextRequest) {
  if (!verifyRequestAuth(req)) return unauthorized();
  const pool = getPool();
  if (!pool) return dbUnavailable();

  try {
    const { rows } = await pool.query<PresetRow>(
      `SELECT ${PRESET_COLUMNS} FROM gradient_presets ORDER BY sort_order, created_at`
    );
    return json({ presets: rows.map(rowToPreset) });
  } catch (err) {
    return serverError("GET", err);
  }
}

export async function POST(req: NextRequest) {
  if (!verifyRequestAuth(req)) return unauthorized();
  const pool = getPool();
  if (!pool) return dbUnavailable();

  const parsed = validarPresetInput(await readJson(req));
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  const { name, brilho, stops } = parsed.value;

  try {
    const { rows } = await pool.query<PresetRow>(
      `INSERT INTO gradient_presets (name, brilho, stops, sort_order)
       VALUES ($1, $2, $3::jsonb, COALESCE((SELECT MAX(sort_order) + 1 FROM gradient_presets), 0))
       RETURNING ${PRESET_COLUMNS}`,
      [name, brilho, JSON.stringify(stops)]
    );
    return json({ preset: rowToPreset(rows[0]) }, 201);
  } catch (err) {
    return serverError("POST", err);
  }
}
