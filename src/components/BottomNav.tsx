import { LayoutDashboard, Sun, Power, Save } from "lucide-react";

export type NavTab = "dashboard" | "circadian" | "outlets";

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  hasUnsavedChanges: boolean;
  onRequestSave: () => void;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  hasUnsavedChanges,
  onRequestSave,
}: BottomNavProps) {
  const tabs: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "circadian", label: "Fotoperíodo", icon: Sun },
    { id: "outlets", label: "Tomadas", icon: Power },
  ];

  return (
    <nav className="fixed bottom-4 inset-x-0 px-4 z-20" aria-label="Navegação principal">
      <div className="max-w-2xl mx-auto soft-card rounded-full p-2 flex items-center justify-between gap-1.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-label={tab.label}
              className={`flex-1 py-2.5 px-3 rounded-full text-xs font-medium flex items-center justify-center gap-2 transition ${
                isActive ? "soft-btn-active text-[#e6e8ec]" : "text-[#8b929e]"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          disabled={!hasUnsavedChanges}
          onClick={onRequestSave}
          aria-label="Gravar alterações na memória do ESP32"
          className={`px-4 py-2.5 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 transition ${
            hasUnsavedChanges
              ? "soft-btn text-[#6ee7b7] cursor-pointer"
              : "soft-inset text-[#4b515c] cursor-not-allowed opacity-70"
          }`}
        >
          <Save className="w-4 h-4 shrink-0" />
          <span className="hidden xs:inline sm:inline">Gravar</span>
        </button>
      </div>
    </nav>
  );
}