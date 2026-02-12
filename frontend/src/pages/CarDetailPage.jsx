import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "../App";
import { Button } from "../components/ui/button";
import { Calendar } from "../components/ui/calendar";
import { Badge } from "../components/ui/badge";
import { Card, CardContent } from "../components/ui/card";
import { Switch } from "../components/ui/switch";
import { Label } from "../components/ui/label";
import { WhatsAppButton } from "../components/WhatsAppButton";
import { toast } from "sonner";
import { format, differenceInDays } from "date-fns";
import { fr } from "date-fns/locale";
import { 
  MapPin, 
  Star, 
  Users,
  Fuel,
  Settings,
  ChevronLeft,
  ChevronRight,
  Share,
  Heart,
  Loader2,
  User,
  Percent
} from "lucide-react";

// Multi-day discounts
const CAR_DISCOUNTS = { 3: 10, 7: 20, 30: 30 };

export const CarDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [car, setCar] = useState(null);
  const [unavailableDates, setUnavailableDates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [dateRange, setDateRange] = useState({ from: undefined, to: undefined });
  const [withDriver, setWithDriver] = useState(false);

  useEffect(() => {
    const fetchCar = async () => {
      try {
        const [carRes, availabilityRes] = await Promise.all([
          axios.get(`${API}/cars/${id}`),
          axios.get(`${API}/cars/${id}/availability`)
        ]);
        setCar(carRes.data);
        setUnavailableDates(availabilityRes.data.unavailable_dates.map(d => new Date(d)));
      } catch (error) {
        console.error("Error fetching car:", error);
        toast.error("Voiture non trouvée");
        navigate("/cars");
      } finally {
        setLoading(false);
      }
    };

    fetchCar();
  }, [id, navigate]);

  const formatPrice = (price) => {
    return new Intl.NumberFormat('fr-CM', { style: 'decimal' }).format(price);
  };

  const calculateDiscount = (days) => {
    let discount = 0;
    for (const [minDays, disc] of Object.entries(CAR_DISCOUNTS).sort((a, b) => b[0] - a[0])) {
      if (days >= parseInt(minDays)) {
        discount = disc;
        break;
      }
    }
    return discount;
  };

  const calculateTotal = () => {
    if (!dateRange.from || !dateRange.to || !car) return { subtotal: 0, discount: 0, total: 0 };
    const days = differenceInDays(dateRange.to, dateRange.from);
    if (days <= 0) return { subtotal: 0, discount: 0, total: 0 };

    let pricePerDay = car.price_per_day;
    if (withDriver) pricePerDay += car.price_with_driver;

    const subtotal = days * pricePerDay;
    const discountPercent = calculateDiscount(days);
    const discountAmount = subtotal * (discountPercent / 100);
    const total = subtotal - discountAmount;

    return { subtotal, discount: discountPercent, discountAmount, total, days };
  };

  const handleBooking = () => {
    if (!user) {
      toast.error("Veuillez vous connecter pour réserver");
      navigate("/login");
      return;
    }

    if (!dateRange.from || !dateRange.to) {
      toast.error("Veuillez sélectionner vos dates de location");
      return;
    }

    const { total, days } = calculateTotal();
    if (days < 1) {
      toast.error("Location minimum d'un jour requise");
      return;
    }

    navigate(`/booking/car/${id}`, {
      state: {
        item: car,
        itemType: "car",
        checkIn: dateRange.from.toISOString(),
        checkOut: dateRange.to.toISOString(),
        withDriver,
        totalPrice: total
      }
    });
  };

  const nextImage = () => {
    if (car?.images?.length > 1) {
      setCurrentImageIndex((prev) => (prev + 1) % car.images.length);
    }
  };

  const prevImage = () => {
    if (car?.images?.length > 1) {
      setCurrentImageIndex((prev) => (prev - 1 + car.images.length) % car.images.length);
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

  if (!car) return null;

  const { subtotal, discount, discountAmount, total, days } = calculateTotal();

  return (
    <div className="min-h-screen bg-[#F9F8F6]" data-testid="car-detail-page">
      {/* Image Gallery */}
      <div className="relative bg-black">
        <div className="max-w-7xl mx-auto">
          <div className="relative aspect-[16/9] md:aspect-[21/9]">
            <img
              src={car.images?.[currentImageIndex] || "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=1200"}
              alt={`${car.brand} ${car.model}`}
              className="w-full h-full object-cover"
            />
            
            {car.images?.length > 1 && (
              <>
                <button
                  onClick={prevImage}
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center hover:bg-white transition-colors"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  onClick={nextImage}
                  className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center hover:bg-white transition-colors"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}

            {car.images?.length > 1 && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3 py-1.5 bg-black/50 backdrop-blur-sm rounded-full text-white text-sm">
                {currentImageIndex + 1} / {car.images.length}
              </div>
            )}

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
                  {car.city}
                </Badge>
                {car.rating > 0 && (
                  <div className="flex items-center gap-1">
                    <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                    <span className="font-medium">{car.rating.toFixed(1)}</span>
                    <span className="text-stone-500">({car.reviews_count} avis)</span>
                  </div>
                )}
              </div>
              
              <h1 className="text-3xl md:text-4xl font-bold text-stone-900 mb-2 font-['Outfit']" data-testid="car-title">
                {car.brand} {car.model} {car.year}
              </h1>
              
              <div className="flex items-center gap-1 text-stone-600">
                <MapPin className="w-5 h-5" />
                <span>{car.location}</span>
              </div>
            </div>

            {/* Quick Stats */}
            <div className="flex flex-wrap gap-6 py-6 border-y border-stone-200">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-full bg-stone-100 flex items-center justify-center">
                  <Users className="w-5 h-5 text-stone-600" />
                </div>
                <div>
                  <p className="font-medium text-stone-900">{car.seats}</p>
                  <p className="text-sm text-stone-500">Places</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-full bg-stone-100 flex items-center justify-center">
                  <Settings className="w-5 h-5 text-stone-600" />
                </div>
                <div>
                  <p className="font-medium text-stone-900">{car.transmission === "automatic" ? "Auto" : "Manuel"}</p>
                  <p className="text-sm text-stone-500">Transmission</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-full bg-stone-100 flex items-center justify-center">
                  <Fuel className="w-5 h-5 text-stone-600" />
                </div>
                <div>
                  <p className="font-medium text-stone-900 capitalize">{car.fuel_type}</p>
                  <p className="text-sm text-stone-500">Carburant</p>
                </div>
              </div>
            </div>

            {/* Description */}
            <div>
              <h2 className="text-xl font-semibold text-stone-900 mb-4">À propos de cette voiture</h2>
              <p className="text-stone-600 leading-relaxed">{car.description}</p>
            </div>

            {/* Features */}
            <div>
              <h2 className="text-xl font-semibold text-stone-900 mb-4">Équipements</h2>
              <div className="flex flex-wrap gap-2">
                {car.features.map((feature, index) => (
                  <Badge key={index} variant="secondary" className="px-3 py-1">
                    {feature}
                  </Badge>
                ))}
              </div>
            </div>

            {/* Discounts Info */}
            <div className="bg-green-50 rounded-2xl p-6 border border-green-200">
              <h2 className="text-xl font-semibold text-green-800 mb-4 flex items-center gap-2">
                <Percent className="w-5 h-5" />
                Réductions longue durée
              </h2>
              <div className="grid grid-cols-3 gap-4 text-center">
                <div className="bg-white rounded-xl p-4">
                  <p className="text-2xl font-bold text-green-600">-10%</p>
                  <p className="text-sm text-stone-600">3+ jours</p>
                </div>
                <div className="bg-white rounded-xl p-4">
                  <p className="text-2xl font-bold text-green-600">-20%</p>
                  <p className="text-sm text-stone-600">7+ jours</p>
                </div>
                <div className="bg-white rounded-xl p-4">
                  <p className="text-2xl font-bold text-green-600">-30%</p>
                  <p className="text-sm text-stone-600">30+ jours</p>
                </div>
              </div>
            </div>
          </div>

          {/* Booking Sidebar */}
          <div className="lg:col-span-1">
            <Card className="sticky top-24 rounded-2xl border-stone-200 shadow-lg">
              <CardContent className="p-6">
                {/* Price */}
                <div className="mb-6">
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold text-[#1A4D2E]">
                      {formatPrice(car.price_per_day)}
                    </span>
                    <span className="text-stone-500">XAF / jour</span>
                  </div>
                  {car.price_with_driver > 0 && (
                    <p className="text-sm text-stone-500 mt-1">
                      +{formatPrice(car.price_with_driver)} XAF/jour avec chauffeur
                    </p>
                  )}
                </div>

                {/* With Driver Option */}
                <div className="flex items-center justify-between p-4 bg-stone-50 rounded-xl mb-4">
                  <div className="flex items-center gap-3">
                    <User className="w-5 h-5 text-[#1A4D2E]" />
                    <div>
                      <Label htmlFor="with-driver" className="font-medium">Avec chauffeur</Label>
                      <p className="text-xs text-stone-500">+{formatPrice(car.price_with_driver)} XAF/jour</p>
                    </div>
                  </div>
                  <Switch
                    id="with-driver"
                    checked={withDriver}
                    onCheckedChange={setWithDriver}
                    data-testid="with-driver-switch"
                  />
                </div>

                {/* Date Picker */}
                <div className="mb-4">
                  <label className="text-sm font-medium text-stone-700 mb-2 block">
                    Dates de location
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

                {/* Price Breakdown */}
                {days > 0 && (
                  <div className="border-t border-stone-200 pt-4 mb-6 space-y-2">
                    <div className="flex justify-between text-stone-600">
                      <span>{formatPrice(withDriver ? car.price_per_day + car.price_with_driver : car.price_per_day)} XAF × {days} jour{days > 1 ? 's' : ''}</span>
                      <span>{formatPrice(subtotal)} XAF</span>
                    </div>
                    {discount > 0 && (
                      <div className="flex justify-between text-green-600">
                        <span>Réduction ({discount}%)</span>
                        <span>-{formatPrice(discountAmount)} XAF</span>
                      </div>
                    )}
                    <div className="flex justify-between font-semibold text-stone-900 text-lg pt-2 border-t border-stone-200">
                      <span>Total</span>
                      <span>{formatPrice(total)} XAF</span>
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
                    phoneNumber={car.whatsapp_number}
                    apartmentTitle={`${car.brand} ${car.model}`}
                    className="w-full"
                  />
                </div>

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
