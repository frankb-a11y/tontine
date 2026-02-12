import { Link } from "react-router-dom";
import { Card, CardContent } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Star, Users, Fuel, Settings } from "lucide-react";

export const CarCard = ({ car }) => {
  const formatPrice = (price) => {
    return new Intl.NumberFormat('fr-CM', { style: 'decimal' }).format(price);
  };

  return (
    <Link to={`/cars/${car.car_id}`} data-testid={`car-card-${car.car_id}`}>
      <Card className="group relative overflow-hidden rounded-2xl bg-white border border-stone-100 shadow-sm hover:shadow-xl transition-all duration-300 card-hover">
        {/* Image */}
        <div className="relative aspect-[4/3] overflow-hidden">
          <img 
            src={car.images?.[0] || "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=800"} 
            alt={`${car.brand} ${car.model}`}
            className="w-full h-full object-cover img-zoom"
          />
          <div className="absolute top-3 left-3">
            <Badge className="bg-white/90 text-stone-900 backdrop-blur-sm hover:bg-white">
              {car.city}
            </Badge>
          </div>
          {car.rating > 0 && (
            <div className="absolute top-3 right-3 flex items-center gap-1 bg-white/90 backdrop-blur-sm px-2 py-1 rounded-full">
              <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
              <span className="text-sm font-medium">{car.rating.toFixed(1)}</span>
            </div>
          )}
        </div>

        {/* Content */}
        <CardContent className="p-4">
          <h3 className="font-semibold text-lg text-stone-900 mb-1 line-clamp-1 group-hover:text-[#1A4D2E] transition-colors">
            {car.brand} {car.model}
          </h3>
          
          <p className="text-sm text-stone-500 mb-3">{car.year}</p>

          <div className="flex items-center gap-4 text-stone-600 text-sm mb-4">
            <div className="flex items-center gap-1">
              <Users className="w-4 h-4" />
              <span>{car.seats} places</span>
            </div>
            <div className="flex items-center gap-1">
              <Settings className="w-4 h-4" />
              <span>{car.transmission === "automatic" ? "Auto" : "Manuel"}</span>
            </div>
            <div className="flex items-center gap-1">
              <Fuel className="w-4 h-4" />
              <span className="capitalize">{car.fuel_type}</span>
            </div>
          </div>

          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-bold text-[#1A4D2E]">{formatPrice(car.price_per_day)}</span>
            <span className="text-stone-500 text-sm">XAF / jour</span>
          </div>
          
          {car.price_with_driver > 0 && (
            <p className="text-xs text-stone-500 mt-1">
              +{formatPrice(car.price_with_driver)} XAF avec chauffeur
            </p>
          )}
        </CardContent>
      </Card>
    </Link>
  );
};
