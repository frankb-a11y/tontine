import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { API } from "../App";
import { CarCard } from "../components/CarCard";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "../components/ui/sheet";
import { SlidersHorizontal, X, Loader2, Car } from "lucide-react";

export const CarsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [cars, setCars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    city: searchParams.get("city") || "",
    minPrice: searchParams.get("min_price") || "",
    maxPrice: searchParams.get("max_price") || "",
    seats: searchParams.get("seats") || "",
    transmission: searchParams.get("transmission") || ""
  });

  const fetchCars = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.city) params.set("city", filters.city);
      if (filters.minPrice) params.set("min_price", filters.minPrice);
      if (filters.maxPrice) params.set("max_price", filters.maxPrice);
      if (filters.seats) params.set("seats", filters.seats);
      if (filters.transmission) params.set("transmission", filters.transmission);

      const response = await axios.get(`${API}/cars?${params.toString()}`);
      setCars(response.data);
    } catch (error) {
      console.error("Error fetching cars:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCars();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  const applyFilters = () => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    setSearchParams(params);
    fetchCars();
  };

  const clearFilters = () => {
    setFilters({ city: "", minPrice: "", maxPrice: "", seats: "", transmission: "" });
    setSearchParams({});
    fetchCars();
  };

  const cities = ["Douala", "Yaoundé", "Kribi", "Limbe", "Bafoussam", "Bamenda"];

  const FilterContent = () => (
    <div className="space-y-6">
      {/* City */}
      <div>
        <label className="text-sm font-medium text-stone-700 mb-2 block">Ville</label>
        <Select value={filters.city || "all"} onValueChange={(v) => handleFilterChange("city", v === "all" ? "" : v)}>
          <SelectTrigger className="w-full" data-testid="filter-city">
            <SelectValue placeholder="Toutes les villes" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les villes</SelectItem>
            {cities.map(city => (
              <SelectItem key={city} value={city}>{city}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Price Range */}
      <div>
        <label className="text-sm font-medium text-stone-700 mb-2 block">Budget par jour (XAF)</label>
        <div className="flex items-center gap-4 mt-2">
          <Input
            type="number"
            placeholder="Min"
            value={filters.minPrice}
            onChange={(e) => handleFilterChange("minPrice", e.target.value)}
            className="flex-1"
          />
          <span className="text-stone-400">-</span>
          <Input
            type="number"
            placeholder="Max"
            value={filters.maxPrice}
            onChange={(e) => handleFilterChange("maxPrice", e.target.value)}
            className="flex-1"
          />
        </div>
      </div>

      {/* Seats */}
      <div>
        <label className="text-sm font-medium text-stone-700 mb-2 block">Places minimum</label>
        <Select value={filters.seats || "all"} onValueChange={(v) => handleFilterChange("seats", v === "all" ? "" : v)}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Nombre de places" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous</SelectItem>
            {[2, 4, 5, 7, 9].map(num => (
              <SelectItem key={num} value={num.toString()}>{num}+ places</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Transmission */}
      <div>
        <label className="text-sm font-medium text-stone-700 mb-2 block">Transmission</label>
        <Select value={filters.transmission || "all"} onValueChange={(v) => handleFilterChange("transmission", v === "all" ? "" : v)}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Type de transmission" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous</SelectItem>
            <SelectItem value="automatic">Automatique</SelectItem>
            <SelectItem value="manual">Manuelle</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Actions */}
      <div className="flex gap-3 pt-4">
        <Button variant="outline" onClick={clearFilters} className="flex-1 rounded-full">
          Effacer
        </Button>
        <Button onClick={applyFilters} className="flex-1 rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90">
          Appliquer
        </Button>
      </div>
    </div>
  );

  const hasActiveFilters = Object.values(filters).some(v => v);

  return (
    <div className="min-h-screen bg-[#F9F8F6]" data-testid="cars-page">
      {/* Header */}
      <div className="bg-[#1A4D2E] text-white py-12">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="flex items-center gap-3 mb-4">
            <Car className="w-8 h-8" />
            <h1 className="text-3xl md:text-4xl font-bold font-['Outfit']">Location de Voitures</h1>
          </div>
          <p className="text-white/80 text-lg">Avec ou sans chauffeur, trouvez la voiture idéale</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="px-3 py-1 bg-white/20 rounded-full text-sm">3+ jours: -10%</span>
            <span className="px-3 py-1 bg-white/20 rounded-full text-sm">7+ jours: -20%</span>
            <span className="px-3 py-1 bg-white/20 rounded-full text-sm">30+ jours: -30%</span>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8">
        <div className="flex gap-8">
          {/* Desktop Filters Sidebar */}
          <div className="hidden lg:block w-72 flex-shrink-0">
            <div className="sticky top-24 bg-white rounded-2xl p-6 border border-stone-200">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-semibold text-lg">Filtres</h3>
                {hasActiveFilters && (
                  <button onClick={clearFilters} className="text-sm text-[#D97757] hover:underline">
                    Réinitialiser
                  </button>
                )}
              </div>
              <FilterContent />
            </div>
          </div>

          {/* Main Content */}
          <div className="flex-1">
            {/* Mobile Filter Button */}
            <div className="lg:hidden mb-6">
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline" className="rounded-full">
                    <SlidersHorizontal className="w-4 h-4 mr-2" />
                    Filtres
                    {hasActiveFilters && (
                      <span className="ml-2 w-5 h-5 rounded-full bg-[#1A4D2E] text-white text-xs flex items-center justify-center">
                        {Object.values(filters).filter(v => v).length}
                      </span>
                    )}
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-full sm:w-96">
                  <SheetHeader>
                    <SheetTitle>Filtres</SheetTitle>
                  </SheetHeader>
                  <div className="mt-6">
                    <FilterContent />
                  </div>
                </SheetContent>
              </Sheet>
            </div>

            {/* Results Header */}
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-stone-900">
                {loading ? "Chargement..." : `${cars.length} voiture${cars.length !== 1 ? "s" : ""} disponible${cars.length !== 1 ? "s" : ""}`}
              </h2>
            </div>

            {/* Active Filters Tags */}
            {hasActiveFilters && (
              <div className="flex flex-wrap gap-2 mb-6">
                {filters.city && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 bg-[#1A4D2E]/10 text-[#1A4D2E] rounded-full text-sm">
                    {filters.city}
                    <button onClick={() => handleFilterChange("city", "")}>
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {filters.transmission && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 bg-[#1A4D2E]/10 text-[#1A4D2E] rounded-full text-sm">
                    {filters.transmission === "automatic" ? "Automatique" : "Manuelle"}
                    <button onClick={() => handleFilterChange("transmission", "")}>
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>
            )}

            {/* Results Grid */}
            {loading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-[#1A4D2E]" />
              </div>
            ) : cars.length === 0 ? (
              <div className="text-center py-20">
                <div className="w-20 h-20 rounded-full bg-stone-100 flex items-center justify-center mx-auto mb-4">
                  <Car className="w-8 h-8 text-stone-400" />
                </div>
                <h3 className="text-xl font-semibold text-stone-900 mb-2">Aucune voiture trouvée</h3>
                <p className="text-stone-500 mb-6">Essayez de modifier vos filtres</p>
                <Button onClick={clearFilters} variant="outline" className="rounded-full">
                  Réinitialiser les filtres
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6" data-testid="cars-grid">
                {cars.map((car) => (
                  <CarCard key={car.car_id} car={car} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
