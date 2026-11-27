interface Props {
    activeTab: "circadian" | "outlets";
    onSelectTab: (tab: "circadian" | "outlets") => void;
    hasUnsavedChanges: boolean;
    onSave: () => void;
  }
  
  export function BottomNav({ activeTab, onSelectTab, hasUnsavedChanges, onSave }: Props) {
    return (
      <div className="fixed bottom-4 inset-x-0 px-4 z-20">
        <div className="max-w-2xl mx-auto soft-card rounded-full p-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectTab("circadian")}
            className={`flex-1 py-2.5 rounded-full text-xs font-medium transition ${
              activeTab === "circadian"
                ? "soft-btn-active text-[#e6e8ec]"
                : "text-[#8b929e]"
            }`}
          >
            Fotoperíodo & CO₂
          </button>
  
          <button
            type="button"
            onClick={() => onSelectTab("outlets")}
            className={`flex-1 py-2.5 rounded-full text-xs font-medium transition ${
              activeTab === "outlets"
                ? "soft-btn-active text-[#e6e8ec]"
                : "text-[#8b929e]"
            }`}
          >
            Tomadas & Clima
          </button>
  
          {hasUnsavedChanges && (
            <button
              type="button"
              onClick={onSave}
              className="px-4 py-2.5 rounded-full text-xs font-semibold bg-[#232730] text-[#6ee7b7]"
            >
              Gravar NVS
            </button>
          )}
        </div>
      </div>
    );
  }