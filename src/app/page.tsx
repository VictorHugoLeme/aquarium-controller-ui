"use client";

import { useState } from "react";
import { useAquariumMqtt } from "@/hooks/useAquariumMqtt";
import { HeaderStatus } from "@/components/HeaderStatus";
import { CircadianChart } from "@/components/CircadianChart";
import { LightScheduleCard } from "@/components/LightScheduleCard";
import { Co2ScheduleCard } from "@/components/Co2ScheduleCard";
import { RelaysControlView } from "@/components/RelaysControlView";
import { BottomNav } from "@/components/BottomNav";

export default function HomePage() {
  const { status, telemetry, config, setConfig, sendCommand, saveConfigToEsp } = useAquariumMqtt();
  const [activeTab, setActiveTab] = useState<"circadian" | "outlets">("circadian");
  const [simMinute, setSimMinute] = useState<number>(12 * 60);
  const [dirty, setDirty] = useState(false);

  const handleConfigEdit = (next: typeof config) => {
    setConfig(next);
    setDirty(true);
  };

  const handleSave = () => {
    saveConfigToEsp(config);
    setDirty(false);
  };

  return (
    <main className="max-w-2xl mx-auto px-4 pt-5 pb-28 space-y-5">
      <HeaderStatus status={status} telemetry={telemetry} />

      {activeTab === "circadian" ? (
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
        onSave={handleSave}
      />
    </main>
  );
}