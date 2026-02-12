import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "../App";
import { Button } from "../components/ui/button";
import { Calendar } from "../components/ui/calendar";
import { Badge } from "../components/ui/badge";
import { Card, CardContent } from "../components/ui/card";
import { WhatsAppButton } from "../components/WhatsAppButton";
import { toast } from "sonner";
import { format, differenceInDays } from "date-fns";
import { fr } from "date-fns/locale";
import { 
  MapPin, 
  Star, 
  Bed, 
  Bath, 
  Users,
  Wifi,
  Car,
  Snowflake,
  Tv,
  ChefHat,
  Waves,
  Shield,
  ChevronLeft,
  ChevronRight,
  Share,
  Heart,
  Loader2
} from "lucide-react";

const amenityIcons = {
  "WiFi": Wifi,
  "Parking": Car,
  "Climatisation": Snowflake,
  "TV": Tv,
  "Cuisine équipée": ChefHat,
  "Piscine": Waves,
  "Sécurité 24h": Shield
};

export const ApartmentDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [apartment, setApartment] = useState(null);
  const [unavailableDates, setUnavailableDates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [dateRange, setDateRange] = useState({ from: undefined, to: undefined });
  const [guests, setGuests] = useState(2);

  useEffect(() => {
    const fetchApartment = async () => {
      try {
        const [apartmentRes, availabilityRes] = await Promise.all([
          axios.get(`${API}/apartments/${id}`),
          axios.get(`${API}/apartments/${id}/availability`)
        ]);
        setApartment(apartmentRes.data);
        setUnavailableDates(availabilityRes.data.unavailable_dates.map(d => new Date(d)));
      } catch (error) {
        console.error("Error fetching apartment:", error);
        toast.error("Appartement non trouvé");
        navigate("/apartments");
      } finally {
        setLoading(false);
      }
    };

    fetchApartment();
  }, [id, navigate]);

  const formatPrice = (price) => {
    return new Intl.NumberFormat('fr-CM', { style: 'decimal' }).format(price);
  };

  const calculateTotal = () => {
    if (!dateRange.from || !dateRange.to || !apartment) return 0;
    const nights = differenceInDays(dateRange.to, dateRange.from);
    return nights * apartment.price_per_night;
  };

  const handleBooking = () => {
    if (!user) {
      toast.error("Veuillez vous connecter pour réserver");
      navigate("/login");
      return;
    }

    if (!dateRange.from || !dateRange.to) {
      toast.error("Veuillez sélectionner vos dates de séjour");
      return;
    }

    const nights = differenceInDays(dateRange.to, dateRange.from);
    if (nights < 1) {
      toast.error("Séjour minimum d'une nuit requis");
      return;
    }

    // Navigate to booking page with details
    navigate(`/booking/${id}`, {
      state: {
        apartment,
        checkIn: dateRange.from.toISOString(),
        checkOut: dateRange.to.toISOString(),
        guests,
        totalPrice: calculateTotal()
      }
    });
  };

  const nextImage = () => {
    if (apartment?.images?.length > 1) {
      setCurrentImageIndex((prev) => (prev + 1) % apartment.images.length);
    }
  };

  const prevImage = () => {
    if (apartment?.images?.length > 1) {
      setCurrentImageIndex((prev) => (prev - 1 + apartment.images.length) % apartment.images.length);
    }
  };

  const isDateUnavailable = (date) => {
    return unavailableDates.some(
      unavailable => 
        date.getFullYear() === unavailable.getFullYear() &&
        date.getMonth() === unavailable.getMonth() &&
        date.getDate() === unavailable.getDate()
    ) || date < new Date();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F9F8F6]">
        <Loader2 className="w-8 h-8 animate-spin text-[#1A4D2E]" />
      </div>
    );
  }

  if (!apartment) return null;

  const nights = dateRange.from && dateRange.to ? differenceInDays(dateRange.to, dateRange.from) : 0;

  return (
    <div className="min-h-screen bg-[#F9F8F6]" data-testid="apartment-detail-page">
      {/* Image Gallery */}
      <div className="relative bg-black">
        <div className="max-w-7xl mx-auto">
          <div className="relative aspect-[16/9] md:aspect-[21/9]">
            <img
              src={apartment.images?.[currentImageIndex] || "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1200"}
              alt={apartment.title}
              className="w-full h-full object-cover"
            />
            
            {/* Navigation Arrows */}
            {apartment.images?.length > 1 && (
              <>
                <button
                  onClick={prevImage}
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center hover:bg-white transition-colors"
                  data-testid="gallery-prev-btn"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  onClick={nextImage}
                  className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center hover:bg-white transition-colors"
                  data-testid="gallery-next-btn"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}

            {/* Image Counter */}
            {apartment.images?.length > 1 && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3 py-1.5 bg-black/50 backdrop-blur-sm rounded-full text-white text-sm">
                {currentImageIndex + 1} / {apartment.images.length}
              </div>
            )}

            {/* Action Buttons */}
            <div className="absolute top-4 right-4 flex gap-2">
              <button className="w-10 h-10 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center hover:bg-white transition-colors">
                <Share className="w-5 h-5" />
              </button>
              <button className="w-10 h-10 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center hover:bg-white transition-colors">
                <Heart className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-8">
            {/* Header */}
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Badge className="bg-[#1A4D2E]/10 text-[#1A4D2E] hover:bg-[#1A4D2E]/20">
                  {apartment.city}
                </Badge>
                {apartment.rating > 0 && (
                  <div className="flex items-center gap-1">
                    <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                    <span className="font-medium">{apartment.rating.toFixed(1)}</span>
                    <span className="text-stone-500">({apartment.reviews_count} avis)</span>
                  </div>
                )}
              </div>
              
              <h1 className="text-3xl md:text-4xl font-bold text-stone-900 mb-2 font-['Outfit']" data-testid="apartment-title">
                {apartment.title}
              </h1>
              
              <div className="flex items-center gap-1 text-stone-600">
                <MapPin className="w-5 h-5" />
                <span>{apartment.location}</span>
              </div>
            </div>

            {/* Quick Stats */}
            <div className="flex flex-wrap gap-6 py-6 border-y border-stone-200">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-full bg-stone-100 flex items-center justify-center">
                  <Bed className="w-5 h-5 text-stone-600" />
                </div>
                <div>
                  <p className="font-medium text-stone-900">{apartment.bedrooms}</p>
                  <p className="text-sm text-stone-500">Chambre{apartment.bedrooms > 1 ? 's' : ''}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-full bg-stone-100 flex items-center justify-center">
                  <Bath className="w-5 h-5 text-stone-600" />
                </div>
                <div>
                  <p className="font-medium text-stone-900">{apartment.bathrooms}</p>
                  <p className="text-sm text-stone-500">Salle{apartment.bathrooms > 1 ? 's' : ''} de bain</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-full bg-stone-100 flex items-center justify-center">
                  <Users className="w-5 h-5 text-stone-600" />
                </div>
                <div>
                  <p className="font-medium text-stone-900">{apartment.bedrooms * 2}</p>
                  <p className="text-sm text-stone-500">Voyageurs max</p>
                </div>
              </div>
            </div>

            {/* Description */}
            <div>
              <h2 className="text-xl font-semibold text-stone-900 mb-4">À propos de cet appartement</h2>
              <p className="text-stone-600 leading-relaxed" data-testid="apartment-description">
                {apartment.description}
              </p>
            </div>

            {/* Amenities */}
            <div>
              <h2 className="text-xl font-semibold text-stone-900 mb-4">Équipements</h2>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {apartment.amenities.map((amenity, index) => {
                  const Icon = amenityIcons[amenity] || Shield;
                  return (
                    <div 
                      key={index} 
                      className="flex items-center gap-3 p-3 rounded-xl bg-stone-50"
                      data-testid={`amenity-${index}`}
                    >
                      <Icon className="w-5 h-5 text-[#1A4D2E]" />
                      <span className="text-stone-700">{amenity}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Location Map Placeholder */}
            <div>
              <h2 className="text-xl font-semibold text-stone-900 mb-4">Localisation</h2>
              <div className="rounded-2xl overflow-hidden bg-stone-100 aspect-video flex items-center justify-center">
                <div className="text-center text-stone-500">
                  <MapPin className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>{apartment.location}, {apartment.city}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Booking Sidebar */}
          <div className="lg:col-span-1">
            <Card className="sticky top-24 rounded-2xl border-stone-200 shadow-lg">
              <CardContent className="p-6">
                {/* Price */}
                <div className="flex items-baseline gap-2 mb-6">
                  <span className="text-3xl font-bold text-[#1A4D2E]">
                    {formatPrice(apartment.price_per_night)}
                  </span>
                  <span className="text-stone-500">XAF / nuit</span>
                </div>

                {/* Date Picker */}
                <div className="mb-4">
                  <label className="text-sm font-medium text-stone-700 mb-2 block">
                    Dates de séjour
                  </label>
                  <div className="border border-stone-200 rounded-xl overflow-hidden">
                    <Calendar
                      mode="range"
                      selected={dateRange}
                      onSelect={setDateRange}
                      locale={fr}
                      disabled={isDateUnavailable}
                      className="w-full"
                      data-testid="booking-calendar"
                    />
                  </div>
                </div>

                {/* Guests */}
                <div className="mb-6">
                  <label className="text-sm font-medium text-stone-700 mb-2 block">
                    Nombre de voyageurs
                  </label>
                  <select
                    value={guests}
                    onChange={(e) => setGuests(Number(e.target.value))}
                    className="w-full h-12 px-4 rounded-xl border border-stone-200 bg-white"
                    data-testid="booking-guests-select"
                  >
                    {Array.from({ length: apartment.bedrooms * 2 }, (_, i) => i + 1).map(num => (
                      <option key={num} value={num}>
                        {num} voyageur{num > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Price Breakdown */}
                {nights > 0 && (
                  <div className="border-t border-stone-200 pt-4 mb-6 space-y-2">
                    <div className="flex justify-between text-stone-600">
                      <span>{formatPrice(apartment.price_per_night)} XAF × {nights} nuit{nights > 1 ? 's' : ''}</span>
                      <span>{formatPrice(calculateTotal())} XAF</span>
                    </div>
                    <div className="flex justify-between font-semibold text-stone-900 text-lg pt-2 border-t border-stone-200">
                      <span>Total</span>
                      <span>{formatPrice(calculateTotal())} XAF</span>
                    </div>
                  </div>
                )}

                {/* Book Button */}
                <Button
                  onClick={handleBooking}
                  className="w-full h-12 rounded-full bg-[#D97757] hover:bg-[#D97757]/90 text-lg btn-press"
                  disabled={!dateRange.from || !dateRange.to}
                  data-testid="book-now-btn"
                >
                  Réserver maintenant
                </Button>

                {/* WhatsApp */}
                <div className="mt-4">
                  <WhatsAppButton 
                    phoneNumber={apartment.whatsapp_number}
                    apartmentTitle={apartment.title}
                    className="w-full"
                  />
                </div>

                {/* Info */}
                <p className="text-center text-sm text-stone-500 mt-4">
                  Vous ne serez pas débité maintenant
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};
