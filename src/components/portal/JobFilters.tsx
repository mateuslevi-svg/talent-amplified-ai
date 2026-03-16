interface JobFiltersProps {
  selectedArea: string;
  onAreaChange: (area: string) => void;
  areas?: string[];
  selectedJobType: string;
  onJobTypeChange: (type: string) => void;
}

const JobFilters = ({ selectedArea, onAreaChange, areas = [], selectedJobType, onJobTypeChange }: JobFiltersProps) => {
  return (
    <div className="space-y-3">
      {/* Job Type Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => onJobTypeChange("")}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            selectedJobType === ""
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
          }`}
        >
          Todas
        </button>
        <button
          onClick={() => onJobTypeChange("aberta")}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            selectedJobType === "aberta"
              ? "bg-emerald-600 text-white"
              : "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
          }`}
        >
          Em Aberto
        </button>
        <button
          onClick={() => onJobTypeChange("banco_talentos")}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            selectedJobType === "banco_talentos"
              ? "bg-amber-600 text-white"
              : "bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100"
          }`}
        >
          Banco de Talentos
        </button>
      </div>

      {/* Area Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => onAreaChange("")}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            selectedArea === ""
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
          }`}
        >
          Todas as áreas
        </button>
        {areas.map((area) => (
          <button
            key={area}
            onClick={() => onAreaChange(area === selectedArea ? "" : area)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              selectedArea === area
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
            }`}
          >
            {area}
          </button>
        ))}
      </div>
    </div>
  );
};

export default JobFilters;
