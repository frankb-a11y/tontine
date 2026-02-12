import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Calendar } from "../components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Search, CalendarDays, Users, MapPin } from "lucide-react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";

export const SearchBar = ({ variant = "default", initialCity = "" }) => {
  const navigate = useNavigate();
  const [city, setCity] = useState(initialCity);
  const [dateRange, setDateRange] = useState({ from: undefined, to: undefined });
  const [guests, setGuests] = useState("2");

  const handleSearch = () => {
    const params = new URLSearchParams();
    if (city) params.set("city", city);
    if (dateRange.from) params.set("check_in", format(dateRange.from, "yyyy-MM-dd"));
    if (dateRange.to) params.set("check_out", format(dateRange.to, "yyyy-MM-dd"));
    if (guests) params.set("guests", guests);
    
    navigate(`/apartments?${params.toString()}`);
  };

  const isHero = variant === "hero";

  return (
    <div 
      className={`${isHero ? 'bg-white rounded-full shadow-xl p-2' : 'bg-white rounded-2xl shadow-lg p-4 md:p-6'}`}
      data-testid="search-bar"
    >
      <div className={`flex ${isHero ? 'flex-row' : 'flex-col md:flex-row'} gap-3 items-center`}>
        {/* City */}
        <div className={`relative ${isHero ? 'flex-1 min-w-[180px]' : 'flex-1 w-full'}`}>
          <MapPin className={`absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400`} />
          <Input
            placeholder="Ville (Douala, Yaoundé...)"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className={`pl-12 h-12 ${isHero ? 'border-0 bg-transparent' : 'border-stone-200 rounded-xl'} text-base`}
            data-testid="search-city-input"
          />
        </div>

        {/* Divider (Hero only) */}
        {isHero && <div className="w-px h-8 bg-stone-200" />}

        {/* Date Range */}
        <Popover>
          <PopoverTrigger asChild>
            <Button 
              variant="ghost" 
              className={`${isHero ? 'flex-1 justify-start h-12 border-0' : 'w-full md:flex-1 justify-start h-12 border border-stone-200 rounded-xl'} text-left font-normal`}
              data-testid="search-date-trigger"
            >
              <CalendarDays className="mr-2 h-5 w-5 text-stone-400" />
              {dateRange.from ? (
                dateRange.to ? (
                  <span className="text-stone-900">
                    {format(dateRange.from, "d MMM", { locale: fr })} - {format(dateRange.to, "d MMM", { locale: fr })}
                  </span>
                ) : (
                  format(dateRange.from, "d MMM yyyy", { locale: fr })
                )
              ) : (
                <span className="text-stone-500">Dates de séjour</span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="range"
              selected={dateRange}
              onSelect={setDateRange}
              numberOfMonths={2}
              locale={fr}
              disabled={(date) => date < new Date()}
              data-testid="search-calendar"
            />
          </PopoverContent>
        </Popover>

        {/* Divider (Hero only) */}
        {isHero && <div className="w-px h-8 bg-stone-200" />}

        {/* Guests */}
        <div className={`${isHero ? 'min-w-[120px]' : 'w-full md:w-auto'}`}>
          <Select value={guests} onValueChange={setGuests}>
            <SelectTrigger 
              className={`${isHero ? 'border-0 h-12' : 'h-12 border-stone-200 rounded-xl'} min-w-[140px]`}
              data-testid="search-guests-trigger"
            >
              <Users className="mr-2 h-5 w-5 text-stone-400" />
              <SelectValue placeholder="Voyageurs" />
            </SelectTrigger>
            <SelectContent>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((num) => (
                <SelectItem key={num} value={num.toString()}>
                  {num} {num === 1 ? 'voyageur' : 'voyageurs'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Search Button */}
        <Button 
          onClick={handleSearch}
          className={`${isHero ? 'rounded-full w-12 h-12 p-0' : 'w-full md:w-auto rounded-full px-8 h-12'} bg-[#D97757] hover:bg-[#D97757]/90 btn-press`}
          data-testid="search-submit-btn"
        >
          <Search className={`${isHero ? 'w-5 h-5' : 'w-5 h-5 md:mr-2'}`} />
          {!isHero && <span className="hidden md:inline">Rechercher</span>}
        </Button>
      </div>
    </div>
  );
};
