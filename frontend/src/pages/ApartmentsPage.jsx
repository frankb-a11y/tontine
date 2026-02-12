import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { API } from "../App";
import { ApartmentCard } from "../components/ApartmentCard";
import { SearchBar } from "../components/SearchBar";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Slider } from "../components/ui/slider";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "../components/ui/sheet";
import { SlidersHorizontal, X, Loader2 } from "lucide-react";

export const ApartmentsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [apartments, setApartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    city: searchParams.get("city") || "",
    minPrice: searchParams.get("min_price") || "",
    maxPrice: searchParams.get("max_price") || "",
    bedrooms: searchParams.get("bedrooms") || ""
  });
  const [priceRange, setPriceRange] = useState([0, 100000]);

  const fetchApartments = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.city) params.set("city", filters.city);
      if (filters.minPrice) params.set("min_price", filters.minPrice);
      if (filters.maxPrice) params.set("max_price", filters.maxPrice);
      if (filters.bedrooms) params.set("bedrooms", filters.bedrooms);

      const response = await axios.get(`${API}/apartments?${params.toString()}`);
      setApartments(response.data);
    } catch (error) {
      console.error("Error fetching apartments:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApartments();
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
    fetchApartments();
  };

  const clearFilters = () => {
    setFilters({ city: "", minPrice: "", maxPrice: "", bedrooms: "" });
    setSearchParams({});
    setPriceRange([0, 100000]);
    fetchApartments();
  };

  const cities = ["Douala", "Yaoundé", "Kribi", "Limbe", "Bafoussam", "Bamenda", "Garoua", "Maroua"];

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
        <label className="text-sm font-medium text-stone-700 mb-2 block">
          Budget par nuit (XAF)
        </label>
        <div className="pt-6 pb-2">
          <Slider
            value={priceRange}
            onValueChange={(value) => {
              setPriceRange(value);
              handleFilterChange("minPrice", value[0]);
              handleFilterChange("maxPrice", value[1]);
            }}
            max={100000}
            step={5000}
            className="w-full"
            data-testid="filter-price-slider"
          />
        </div>
        <div className="flex items-center gap-4 mt-2">
          <Input
            type="number"
            placeholder="Min"
            value={filters.minPrice}
            onChange={(e) => handleFilterChange("minPrice", e.target.value)}
            className="flex-1"
            data-testid="filter-min-price"
          />
          <span className="text-stone-400">-</span>
          <Input
            type="number"
            placeholder="Max"
            value={filters.maxPrice}
            onChange={(e) => handleFilterChange("maxPrice", e.target.value)}
            className="flex-1"
            data-testid="filter-max-price"
          />
        </div>
      </div>

      {/* Bedrooms */}
      <div>
        <label className="text-sm font-medium text-stone-700 mb-2 block">Chambres minimum</label>
        <Select value={filters.bedrooms || "all"} onValueChange={(v) => handleFilterChange("bedrooms", v === "all" ? "" : v)}>
          <SelectTrigger className="w-full" data-testid="filter-bedrooms">
            <SelectValue placeholder="Nombre de chambres" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous</SelectItem>
            {[1, 2, 3, 4, 5].map(num => (
              <SelectItem key={num} value={num.toString()}>
                {num}+ {num === 1 ? "chambre" : "chambres"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Actions */}
      <div className="flex gap-3 pt-4">
        <Button 
          variant="outline" 
          onClick={clearFilters} 
          className="flex-1 rounded-full"
          data-testid="filter-clear-btn"
        >
          Effacer
        </Button>
        <Button 
          onClick={applyFilters} 
          className="flex-1 rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90"
          data-testid="filter-apply-btn"
        >
          Appliquer
        </Button>
      </div>
    </div>
  );

  const hasActiveFilters = Object.values(filters).some(v => v);

  return (
    <div className="min-h-screen bg-[#F9F8F6]" data-testid="apartments-page">
      {/* Header */}
      <div className="bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-6">
          <SearchBar initialCity={filters.city} />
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
                  <button 
                    onClick={clearFilters}
                    className="text-sm text-[#D97757] hover:underline"
                  >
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
                  <Button variant="outline" className="rounded-full" data-testid="mobile-filter-btn">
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
                {loading ? (
                  "Chargement..."
                ) : (
                  <>
                    {apartments.length} appartement{apartments.length !== 1 ? "s" : ""} trouvé{apartments.length !== 1 ? "s" : ""}
                    {filters.city && ` à ${filters.city}`}
                  </>
                )}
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
                {(filters.minPrice || filters.maxPrice) && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 bg-[#1A4D2E]/10 text-[#1A4D2E] rounded-full text-sm">
                    {filters.minPrice || "0"} - {filters.maxPrice || "∞"} XAF
                    <button onClick={() => { handleFilterChange("minPrice", ""); handleFilterChange("maxPrice", ""); }}>
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {filters.bedrooms && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 bg-[#1A4D2E]/10 text-[#1A4D2E] rounded-full text-sm">
                    {filters.bedrooms}+ chambres
                    <button onClick={() => handleFilterChange("bedrooms", "")}>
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
            ) : apartments.length === 0 ? (
              <div className="text-center py-20">
                <div className="w-20 h-20 rounded-full bg-stone-100 flex items-center justify-center mx-auto mb-4">
                  <SlidersHorizontal className="w-8 h-8 text-stone-400" />
                </div>
                <h3 className="text-xl font-semibold text-stone-900 mb-2">Aucun appartement trouvé</h3>
                <p className="text-stone-500 mb-6">Essayez de modifier vos filtres pour voir plus de résultats</p>
                <Button onClick={clearFilters} variant="outline" className="rounded-full">
                  Réinitialiser les filtres
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6" data-testid="apartments-grid">
                {apartments.map((apartment) => (
                  <ApartmentCard key={apartment.apartment_id} apartment={apartment} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
