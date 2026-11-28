"use client";

import { useEffect, useState } from "react";
import { useAquariumMqtt } from "@/hooks/useAquariumMqtt";
import { HeaderStatus } from "@/components/HeaderStatus";
import { CircadianChart } from "@/components/CircadianChart";
import { LightScheduleCard } from "@/components/LightScheduleCard";
import { Co2ScheduleCard } from "@/components/Co2ScheduleCard";
import { RelaysControlView } from "@/components/RelaysControlView";
import { BottomNav } from "@/components/BottomNav";
import { SaveConfirmModal } from "@/components/SaveConfirmModal";
import { DashboardView } from "@/components/dashboard/DashboardView";

export default function HomePage() {
  const { status, telemetry, config, history, setConfig, sendCommand, saveConfigToEsp } = useAquariumMqtt();
  const [activeTab, setActiveTab] = useState<"dashboard" | "circadian" | "outlets">("circadian");
  const [simMinute, setSimMinute] = useState<number>(12 * 60);
  const [persistedConfig, setPersistedConfig] = useState(config);
  const [dirty, setDirty] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Sincroniza referência base quando o broker entrega o estado retido e não há edições locais
  useEffect(() => {
    if (!dirty) {
      setPersistedConfig(config);
    }
  }, [config, dirty]);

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
          currentMinute={simMinute}
        />
      ) : activeTab === "circadian" ? (
        <div className="space-y-5">
          <CircadianChart
            config={config}
            simMinute={simMinute}
            onChangeSimMinute={setSimMinute}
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