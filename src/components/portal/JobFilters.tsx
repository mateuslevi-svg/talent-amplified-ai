interface JobFiltersProps {
  selectedArea: string;
  onAreaChange: (area: string) => void;
  areas?: string[];
}

const JobFilters = ({ selectedArea, onAreaChange, areas = [] }: JobFiltersProps) => {
  return (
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
  );
};

export default JobFilters;