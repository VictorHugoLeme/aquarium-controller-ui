"use client";

import { useEffect, useState } from "react";
import { useAquariumControl } from "@/hooks/useAquariumControl";
import { HeaderStatus } from "@/components/HeaderStatus";
import { CircadianChart } from "@/components/CircadianChart";
import { LightScenesCard } from "@/components/LightScenesCard";
import { LightScheduleCard } from "@/components/LightScheduleCard";
import { Co2ScheduleCard } from "@/components/Co2ScheduleCard";
import { RelaysControlView } from "@/components/RelaysControlView";
import { BottomNav } from "@/components/BottomNav";
import { SaveConfirmModal } from "@/components/SaveConfirmModal";
import { DashboardView } from "@/components/dashboard/DashboardView";
import { PasswordGate } from "@/components/PasswordGate";

export default function HomePage() {
  const {
    status,
    telemetry,
    config,
    history,
    refreshHistory,
    setConfig,
    sendCommand,
    saveConfigToEsp,
    needsAuth,
    authError,
    loginWithPassword,
  } = useAquariumControl();

  const [activeTab, setActiveTab] = useState<"dashboard" | "circadian" | "outlets">("dashboard");
  const [simMinute, setSimMinute] = useState<number>(12 * 60);
  const [nowMinute, setNowMinute] = useState(12 * 60); // placeholder estável no prerender
  const [persistedConfig, setPersistedConfig] = useState(config);
  const [dirty, setDirty] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Relógio local para o anel do dashboard (só no client — evita Date no prerender)
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setNowMinute(now.getHours() * 60 + now.getMinutes());
    };
    tick();
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, []);

  // Sincroniza referência base quando o broker entrega o estado salvo e não há edições locais
  useEffect(() => {
    if (!dirty) {
      setPersistedConfig(config);
    }
  }, [config, dirty]);

  if (needsAuth) {
    return <PasswordGate error={authError} onSubmit={loginWithPassword} />;
  }

  const handleConfigEdit = (next: typeof config) => {
    setConfig(next);
    setDirty(JSON.stringify(next) !== JSON.stringify(persistedConfig));
  };

  const handleConfirmSave = () => {
    saveConfigToEsp(config);
    setPersistedConfig(config);
    setDirty(false);
    setConfirmOpen(false);
  };

  const handleDiscard = () => {
    setConfig(persistedConfig);
    setDirty(false);
    setConfirmOpen(false);
  };

  return (
    <main className="max-w-2xl mx-auto px-4 pt-5 pb-28 space-y-5">
      <HeaderStatus status={status} telemetry={telemetry} />

      {activeTab === "dashboard" ? (
        <DashboardView
          telemetry={telemetry}
          config={config}
          history={history}
          currentMinute={nowMinute}
          onChangeRange={refreshHistory}
        />
      ) : activeTab === "circadian" ? (
        <div className="space-y-5">
          <CircadianChart
            config={config}
            simMinute={simMinute}
            onChangeSimMinute={setSimMinute}
          />
          <LightScenesCard
            config={config}
            activeCena={telemetry.cena}
            onChangeConfig={handleConfigEdit}
            onToggleNuvensAuto={(nextValue) => {
              const updated = { ...config, nuvensAuto: nextValue };
              saveConfigToEsp(updated);
              setPersistedConfig(updated);
              setDirty(false);
            }}
            onCommand={sendCommand}
          />
          <LightScheduleCard config={config} onChange={handleConfigEdit} />
          <Co2ScheduleCard config={config} onChange={handleConfigEdit} />
        </div>
      ) : (
        <RelaysControlView
          telemetry={telemetry}
          config={config}
          onCommand={sendCommand}
          onChangeConfig={handleConfigEdit}
        />
      )}

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        hasUnsavedChanges={dirty}
        onRequestSave={() => setConfirmOpen(true)}
      />

      <SaveConfirmModal
        open={confirmOpen}
        savedConfig={persistedConfig}
        draftConfig={config}
        onClose={() => setConfirmOpen(false)}
        onDiscard={handleDiscard}
        onConfirm={handleConfirmSave}
      />
    </main>
  );
}