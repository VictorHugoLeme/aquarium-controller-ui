"use client";

import { useCallback, useEffect, useState } from "react";
import type { GradientPreset, GradientPresetInput } from "@/lib/gradient";

type Status = "loading" | "ready" | "unavailable" | "error";

async function parseError(res: Response): Promise<string> {
  const data = await res.json().catch(() => ({}));
  return typeof data?.error === "string" ? data.error : `Falha (${res.status})`;
}

/** CRUD dos presets de gradiente salvos no Supabase (via /api/gradients). */
export function useGradientPresets() {
  const [presets, setPresets] = useState<GradientPreset[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/gradients", { cache: "no-store" });
      if (res.status === 503) {
        setStatus("unavailable");
        return;
      }
      if (!res.ok) {
        setStatus("error");
        setError(await parseError(res));
        return;
      }
      const data = (await res.json()) as { presets: GradientPreset[] };
      setPresets(data.presets);
      setStatus("ready");
      setError(null);
    } catch {
      setStatus("error");
      setError("Sem conexão com o servidor");
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(reload, 0);
    return () => clearTimeout(id);
  }, [reload]);

  const mutate = useCallback(
    async (url: string, method: "POST" | "PUT" | "DELETE", body?: GradientPresetInput) => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch(url, {
          method,
          headers: body ? { "Content-Type": "application/json" } : undefined,
          body: body ? JSON.stringify(body) : undefined,
        });
        if (!res.ok) {
          setError(await parseError(res));
          return null;
        }
        return (await res.json()) as { preset?: GradientPreset };
      } catch {
        setError("Sem conexão com o servidor");
        return null;
      } finally {
        setBusy(false);
      }
    },
    []
  );

  const create = useCallback(
    async (input: GradientPresetInput) => {
      const data = await mutate("/api/gradients", "POST", input);
      if (!data?.preset) return null;
      setPresets((prev) => [...prev, data.preset!]);
      return data.preset;
    },
    [mutate]
  );

  const update = useCallback(
    async (id: string, input: GradientPresetInput) => {
      const data = await mutate(`/api/gradients/${id}`, "PUT", input);
      if (!data?.preset) return null;
      setPresets((prev) => prev.map((p) => (p.id === id ? data.preset! : p)));
      return data.preset;
    },
    [mutate]
  );

  const remove = useCallback(
    async (id: string) => {
      const data = await mutate(`/api/gradients/${id}`, "DELETE");
      if (!data) return false;
      setPresets((prev) => prev.filter((p) => p.id !== id));
      return true;
    },
    [mutate]
  );

  return { presets, status, error, busy, reload, create, update, remove };
}
