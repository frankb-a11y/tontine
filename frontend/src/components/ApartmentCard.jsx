import { Link } from "react-router-dom";
import { Card, CardContent } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Star, Bed, Bath, MapPin } from "lucide-react";

export const ApartmentCard = ({ apartment }) => {
  const formatPrice = (price) => {
    return new Intl.NumberFormat('fr-CM', { style: 'decimal' }).format(price);
  };

  return (
    <Link to={`/apartments/${apartment.apartment_id}`} data-testid={`apartment-card-${apartment.apartment_id}`}>
      <Card className="group relative overflow-hidden rounded-2xl bg-white border border-stone-100 shadow-sm hover:shadow-xl transition-all duration-300 card-hover">
        {/* Image */}
        <div className="relative aspect-[4/3] overflow-hidden">
          <img 
            src={apartment.images?.[0] || "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800"} 
            alt={apartment.title}
            className="w-full h-full object-cover img-zoom"
          />
          <div className="absolute top-3 left-3">
            <Badge className="bg-white/90 text-stone-900 backdrop-blur-sm hover:bg-white">
              {apartment.city}
            </Badge>
          </div>
          {apartment.rating > 0 && (
            <div className="absolute top-3 right-3 flex items-center gap-1 bg-white/90 backdrop-blur-sm px-2 py-1 rounded-full">
              <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
              <span className="text-sm font-medium">{apartment.rating.toFixed(1)}</span>
            </div>
          )}
        </div>

        {/* Content */}
        <CardContent className="p-4">
          <h3 className="font-semibold text-lg text-stone-900 mb-1 line-clamp-1 group-hover:text-[#1A4D2E] transition-colors">
            {apartment.title}
          </h3>
          
          <div className="flex items-center gap-1 text-stone-500 text-sm mb-3">
            <MapPin className="w-4 h-4" />
            <span className="line-clamp-1">{apartment.location}</span>
          </div>

          <div className="flex items-center gap-4 text-stone-600 text-sm mb-4">
            <div className="flex items-center gap-1">
              <Bed className="w-4 h-4" />
              <span>{apartment.bedrooms} ch.</span>
            </div>
            <div className="flex items-center gap-1">
              <Bath className="w-4 h-4" />
              <span>{apartment.bathrooms} sdb.</span>
            </div>
          </div>

          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-bold text-[#1A4D2E]">{formatPrice(apartment.price_per_night)}</span>
            <span className="text-stone-500 text-sm">XAF / nuit</span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
};
