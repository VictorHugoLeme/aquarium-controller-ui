"use client";

import { useState, FormEvent } from "react";

interface PasswordGateProps {
  error: string | null;
  onSubmit: (password: string) => Promise<boolean>;
}

export function PasswordGate({ error, onSubmit }: PasswordGateProps) {
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    setLoading(true);
    await onSubmit(password);
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <form
        onSubmit={handleSubmit}
        className="soft-card rounded-3xl p-6 w-full max-w-sm space-y-4"
      >
        <div>
          <p className="text-xs uppercase tracking-wider text-[#8b929e]">Acesso Restrito</p>
          <h1 className="text-lg font-semibold text-[#e6e8ec] mt-1">
            Aquário Plantado
          </h1>
          <p className="text-xs text-[#8b929e] mt-1">
            Digite a senha configurada na Vercel para acessar o controlador.
          </p>
        </div>

        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Senha de acesso"
          autoFocus
          className="soft-inset w-full rounded-2xl px-4 py-3 text-sm text-[#e6e8ec] placeholder-[#5a606b] focus:outline-none"
        />

        {error && <p className="text-xs text-[#f87171]">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="soft-btn w-full py-3 rounded-2xl text-xs font-semibold text-[#6ee7b7] disabled:opacity-50"
        >
          {loading ? "Verificando..." : "Entrar"}
        </button>
      </form>
    </div>
  );
}