export default function NeedsPicker({ selectedNeeds, handleNeedsChange, needsOptions }) {
  return (
    <>
      {/* ==================== NEEDS SELECTION ==================== */}
      <div className="mb-8">
        <h3 className="text-base font-medium text-[var(--ink)] mb-4">Immediate needs</h3>

        <div className="flex flex-wrap gap-2">
          {needsOptions.map((need) => (
            <button
              key={need}
              type="button"
              aria-pressed={selectedNeeds.includes(need)}
              onClick={() => handleNeedsChange(need)}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                selectedNeeds.includes(need)
                  ? 'bg-[var(--sea)] text-white border-[var(--sea)]'
                  : 'bg-[var(--surface-muted)] text-[var(--ink)] border-[var(--line)] hover:bg-[var(--mint-tint)]'
              }`}
            >
              {need}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
