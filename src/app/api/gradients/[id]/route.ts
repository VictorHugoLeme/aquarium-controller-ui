import { NextRequest } from "next/server";
import { verifyRequestAuth } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { validarPresetInput } from "@/lib/gradient";
import {
  PRESET_COLUMNS,
  PresetRow,
  UUID_RE,
  dbUnavailable,
  json,
  readJson,
  rowToPreset,
  serverError,
  unauthorized,
} from "@/lib/gradientApi";

export async function PUT(req: NextRequest, ctx: RouteContext<"/api/gradients/[id]">) {
  if (!verifyRequestAuth(req)) return unauthorized();
  const pool = getPool();
  if (!pool) return dbUnavailable();

  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return json({ error: "id inválido" }, 400);

  const parsed = validarPresetInput(await readJson(req));
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  const { name, brilho, stops } = parsed.value;

  try {
    const { rows } = await pool.query<PresetRow>(
      `UPDATE gradient_presets
          SET name = $2, brilho = $3, stops = $4::jsonb, updated_at = now()
        WHERE id = $1
        RETURNING ${PRESET_COLUMNS}`,
      [id, name, brilho, JSON.stringify(stops)]
    );
    if (rows.length === 0) return json({ error: "Preset não encontrado" }, 404);
    return json({ preset: rowToPreset(rows[0]) });
  } catch (err) {
    return serverError("PUT", err);
  }
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/gradients/[id]">) {
  if (!verifyRequestAuth(req)) return unauthorized();
  const pool = getPool();
  if (!pool) return dbUnavailable();

  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return json({ error: "id inválido" }, 400);

  try {
    const { rowCount } = await pool.query(`DELETE FROM gradient_presets WHERE id = $1`, [id]);
    if (!rowCount) return json({ error: "Preset não encontrado" }, 404);
    return json({ ok: true });
  } catch (err) {
    return serverError("DELETE", err);
  }
}
