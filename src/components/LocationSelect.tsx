import { useEffect, useMemo, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const UFS: { sigla: string; nome: string }[] = [
  { sigla: "AC", nome: "Acre" },
  { sigla: "AL", nome: "Alagoas" },
  { sigla: "AP", nome: "Amapá" },
  { sigla: "AM", nome: "Amazonas" },
  { sigla: "BA", nome: "Bahia" },
  { sigla: "CE", nome: "Ceará" },
  { sigla: "DF", nome: "Distrito Federal" },
  { sigla: "ES", nome: "Espírito Santo" },
  { sigla: "GO", nome: "Goiás" },
  { sigla: "MA", nome: "Maranhão" },
  { sigla: "MT", nome: "Mato Grosso" },
  { sigla: "MS", nome: "Mato Grosso do Sul" },
  { sigla: "MG", nome: "Minas Gerais" },
  { sigla: "PA", nome: "Pará" },
  { sigla: "PB", nome: "Paraíba" },
  { sigla: "PR", nome: "Paraná" },
  { sigla: "PE", nome: "Pernambuco" },
  { sigla: "PI", nome: "Piauí" },
  { sigla: "RJ", nome: "Rio de Janeiro" },
  { sigla: "RN", nome: "Rio Grande do Norte" },
  { sigla: "RS", nome: "Rio Grande do Sul" },
  { sigla: "RO", nome: "Rondônia" },
  { sigla: "RR", nome: "Roraima" },
  { sigla: "SC", nome: "Santa Catarina" },
  { sigla: "SP", nome: "São Paulo" },
  { sigla: "SE", nome: "Sergipe" },
  { sigla: "TO", nome: "Tocantins" },
];

interface LocationSelectProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
}

const cityCache: Record<string, string[]> = {};

export function LocationSelect({ value, onChange, disabled, invalid }: LocationSelectProps) {
  const initial = useMemo(() => {
    const m = value?.match(/^(.+),\s*([A-Z]{2})$/);
    return m ? { city: m[1], uf: m[2] } : { city: "", uf: "" };
  }, []);

  const [uf, setUf] = useState(initial.uf);
  const [city, setCity] = useState(initial.city);
  const [cities, setCities] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!uf) {
      setCities([]);
      return;
    }
    if (cityCache[uf]) {
      setCities(cityCache[uf]);
      return;
    }
    setLoading(true);
    setError(false);
    const tryFetch = async (url: string) =>
      fetch(url).then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<{ nome: string }[]>;
      });

    tryFetch(`https://servicos.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios`)
      .catch(() =>
        tryFetch(`https://brasilapi.com.br/api/ibge/municipios/v1/${uf}?providers=dados-abertos-br,gov,wikipedia`),
      )
      .then((data) => {
        const names = data
          .map((d: any) => d.nome)
          .filter(Boolean)
          .sort((a: string, b: string) => a.localeCompare(b, "pt-BR"));
        cityCache[uf] = names;
        setCities(names);
      })
      .catch(() => {
        setCities([]);
        setError(true);
      })
      .finally(() => setLoading(false));
  }, [uf]);

  const normalize = (s: string) =>
    s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const filteredCities = useMemo(() => {
    if (!search.trim()) return cities;
    const q = normalize(search);
    return cities.filter((c) => normalize(c).includes(q));
  }, [cities, search]);

  const handleUfChange = (newUf: string) => {
    setUf(newUf);
    setCity("");
    onChange("");
  };

  const handleCityChange = (newCity: string) => {
    setCity(newCity);
    onChange(`${newCity}, ${uf}`);
    setOpen(false);
  };

  return (
    <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
      <Select value={uf} onValueChange={handleUfChange} disabled={disabled}>
        <SelectTrigger
          aria-invalid={invalid}
          className={cn(invalid && !uf && "border-destructive focus:ring-destructive")}
        >
          <SelectValue placeholder="Estado" />
        </SelectTrigger>
        <SelectContent className="max-h-[280px]">
          {UFS.map((u) => (
            <SelectItem key={u.sigla} value={u.sigla}>
              {u.sigla} — {u.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            disabled={disabled || !uf || loading}
            aria-invalid={invalid}
            className={cn(
              "w-full justify-between font-normal",
              !city && "text-muted-foreground",
              invalid && !city && "border-destructive focus:ring-destructive",
            )}
          >
            {city || (loading ? "Carregando cidades..." : !uf ? "Selecione o estado primeiro" : "Selecione a cidade")}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder="Buscar cidade..."
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              <CommandEmpty>
                {error
                  ? "Falha ao carregar cidades. Tente novamente."
                  : cities.length === 0
                    ? "Carregando..."
                    : "Nenhuma cidade encontrada."}
              </CommandEmpty>
              <CommandGroup>
                {filteredCities.map((c) => (
                  <CommandItem key={c} value={c} onSelect={() => handleCityChange(c)}>
                    <Check className={cn("mr-2 h-4 w-4", city === c ? "opacity-100" : "opacity-0")} />
                    {c}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
