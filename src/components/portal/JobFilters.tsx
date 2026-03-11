interface JobFiltersProps {
  selectedArea: string;
  selectedCity: string;
  onAreaChange: (area: string) => void;
  onCityChange: (city: string) => void;
  areas?: string[];
  cities?: string[];
}

const JobFilters = ({ selectedArea, selectedCity, onAreaChange, onCityChange, areas = [], cities = [] }: JobFiltersProps) => {
  return (
    <div className="flex flex-wrap items-center gap-3">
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

      {cities.length > 0 && (
        <>
          <div className="h-6 w-px bg-border" />
          <select
            value={selectedCity}
            onChange={(e) => onCityChange(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="">Todas as cidades</option>
            {cities.map((city) => (
              <option key={city} value={city}>{city}</option>
            ))}
          </select>
        </>
      )}
    </div>
  );
};

export default JobFilters;
