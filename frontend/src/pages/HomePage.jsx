import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { API } from "../App";
import { Button } from "../components/ui/button";
import { ApartmentCard } from "../components/ApartmentCard";
import { CarCard } from "../components/CarCard";
import { SearchBar } from "../components/SearchBar";
import { 
  ArrowRight, 
  Shield, 
  CreditCard, 
  MessageCircle, 
  Building, 
  Car,
  MapPin,
  Star,
  ChevronRight,
  Percent
} from "lucide-react";

export const HomePage = () => {
  const [featuredApartments, setFeaturedApartments] = useState([]);
  const [featuredCars, setFeaturedCars] = useState([]);
  const [cities, setCities] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Seed database first
        await axios.post(`${API}/seed`);
        
        const [apartmentsRes, carsRes, citiesRes] = await Promise.all([
          axios.get(`${API}/apartments/featured`),
          axios.get(`${API}/cars/featured`),
          axios.get(`${API}/cities`)
        ]);
        setFeaturedApartments(apartmentsRes.data);
        setFeaturedCars(carsRes.data);
        setCities(citiesRes.data);
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const features = [
    {
      icon: Shield,
      title: "Réservation Sécurisée",
      description: "Appartements et voitures vérifiés, paiements sécurisés"
    },
    {
      icon: CreditCard,
      title: "Paiement Flexible",
      description: "Payez par Orange Money ou PayPal. Commission 10%"
    },
    {
      icon: MessageCircle,
      title: "Contact Direct",
      description: "Communiquez directement via WhatsApp"
    },
    {
      icon: Percent,
      title: "Réductions Location",
      description: "Jusqu'à -30% sur les locations longue durée"
    }
  ];

  return (
    <div className="min-h-screen" data-testid="home-page">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#1A4D2E]/5 to-transparent pt-8 pb-20 md:pt-16 md:pb-32">
        <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-[0.03]" />
        
        <div className="max-w-7xl mx-auto px-4 md:px-8 relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 bg-[#1A4D2E]/10 px-4 py-2 rounded-full mb-6 animate-fade-in-up">
                <Building className="w-4 h-4 text-[#1A4D2E]" />
                <span className="text-sm font-medium text-[#1A4D2E]">Appartements & Voitures au Cameroun</span>
              </div>
              
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.1] text-stone-900 mb-6 animate-fade-in-up animation-delay-100 font-['Outfit']">
                Réservez votre{" "}
                <span className="text-[#1A4D2E]">séjour</span>{" "}
                au Cameroun
              </h1>
              
              <p className="text-lg md:text-xl text-stone-600 mb-8 max-w-xl mx-auto lg:mx-0 animate-fade-in-up animation-delay-200">
                Appartements meublés et voitures avec ou sans chauffeur. Paiement sécurisé, réductions longue durée.
              </p>

              <div className="hidden lg:block animate-fade-in-up animation-delay-300">
                <SearchBar variant="hero" />
              </div>

              <div className="lg:hidden flex flex-col sm:flex-row gap-4 justify-center animate-fade-in-up animation-delay-300">
                <Link to="/apartments">
                  <Button size="lg" className="rounded-full px-8 bg-[#1A4D2E] hover:bg-[#1A4D2E]/90 btn-press w-full sm:w-auto">
                    <Building className="w-5 h-5 mr-2" />
                    Appartements
                  </Button>
                </Link>
                <Link to="/cars">
                  <Button size="lg" variant="outline" className="rounded-full px-8 border-2 btn-press w-full sm:w-auto">
                    <Car className="w-5 h-5 mr-2" />
                    Voitures
                  </Button>
                </Link>
              </div>
              
              {/* WhatsApp Booking CTA */}
              <div className="mt-6 animate-fade-in-up animation-delay-400">
                <Link to="/whatsapp-booking">
                  <Button size="lg" className="rounded-full px-8 bg-[#25D366] hover:bg-[#25D366]/90 btn-press w-full sm:w-auto">
                    <MessageCircle className="w-5 h-5 mr-2" />
                    Réserver via WhatsApp
                  </Button>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6 relative animate-fade-in-up animation-delay-400">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <img 
                  src="https://images.unsplash.com/photo-1600494448644-50b41080adbd?w=800&q=80" 
                  alt="Appartement moderne au Cameroun"
                  className="w-full aspect-[4/3] object-cover"
                />
                <div className="absolute bottom-4 left-4 right-4 md:left-auto md:right-6 md:bottom-6 md:w-64 bg-white/95 backdrop-blur-sm rounded-2xl p-4 shadow-lg">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-10 h-10 rounded-full bg-[#1A4D2E]/10 flex items-center justify-center">
                      <Star className="w-5 h-5 text-[#1A4D2E] fill-[#1A4D2E]" />
                    </div>
                    <div>
                      <p className="font-semibold text-stone-900">4.9/5 en moyenne</p>
                      <p className="text-sm text-stone-500">Basé sur 2500+ avis</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:hidden mt-8 animate-fade-in-up animation-delay-500">
            <SearchBar />
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-16 md:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-stone-900 mb-4 font-['Outfit']">
              Pourquoi choisir ApartCam?
            </h2>
            <p className="text-lg text-stone-500 max-w-2xl mx-auto">
              Une plateforme pensée pour les Camerounais, avec des solutions de paiement locales
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => (
              <div 
                key={index}
                className="p-6 rounded-3xl bg-stone-50 border border-stone-100 hover:bg-white hover:shadow-md transition-all duration-300"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#1A4D2E]/10 flex items-center justify-center mb-4">
                  <feature.icon className="w-6 h-6 text-[#1A4D2E]" />
                </div>
                <h3 className="text-lg font-semibold text-stone-900 mb-2">{feature.title}</h3>
                <p className="text-stone-600 text-sm">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Apartments */}
      <section className="py-16 md:py-24">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="flex items-end justify-between mb-10">
            <div>
              <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-stone-900 mb-2 font-['Outfit']">
                Appartements populaires
              </h2>
              <p className="text-lg text-stone-500">Les mieux notés par nos utilisateurs</p>
            </div>
            <Link to="/apartments" className="hidden md:flex items-center gap-2 text-[#1A4D2E] font-medium hover:underline">
              Voir tout <ChevronRight className="w-5 h-5" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {[1, 2, 3].map((i) => (
                <div key={i} className="rounded-2xl bg-stone-100 animate-pulse h-[380px]" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {featuredApartments.slice(0, 3).map((apartment) => (
                <ApartmentCard key={apartment.apartment_id} apartment={apartment} />
              ))}
            </div>
          )}

          <div className="text-center mt-10 md:hidden">
            <Link to="/apartments">
              <Button variant="outline" className="rounded-full px-8">
                Voir tous les appartements
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Featured Cars */}
      <section className="py-16 md:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="flex items-end justify-between mb-10">
            <div>
              <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-stone-900 mb-2 font-['Outfit']">
                Voitures disponibles
              </h2>
              <p className="text-lg text-stone-500">Avec ou sans chauffeur, à vous de choisir</p>
            </div>
            <Link to="/cars" className="hidden md:flex items-center gap-2 text-[#1A4D2E] font-medium hover:underline">
              Voir tout <ChevronRight className="w-5 h-5" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {[1, 2, 3].map((i) => (
                <div key={i} className="rounded-2xl bg-stone-100 animate-pulse h-[380px]" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {featuredCars.slice(0, 3).map((car) => (
                <CarCard key={car.car_id} car={car} />
              ))}
            </div>
          )}

          <div className="text-center mt-10 md:hidden">
            <Link to="/cars">
              <Button variant="outline" className="rounded-full px-8">
                Voir toutes les voitures
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Cities Section */}
      <section className="py-16 md:py-24">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="flex items-end justify-between mb-10">
            <div>
              <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-stone-900 mb-2 font-['Outfit']">
                Explorez par ville
              </h2>
              <p className="text-lg text-stone-500">Les destinations les plus populaires</p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
            {cities.slice(0, 4).map((city, index) => (
              <Link 
                to={`/apartments?city=${city.name}`} 
                key={city.name}
                className="group relative rounded-2xl overflow-hidden aspect-[3/4] md:aspect-square"
              >
                <img 
                  src={`https://images.unsplash.com/photo-${['1600494448644-50b41080adbd', '1522708323590-d24dbb6b0267', '1613490493576-7fde63acd811', '1502672260266-1c1ef2d93688'][index]}?w=400&q=80`}
                  alt={city.name}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                <div className="absolute bottom-4 left-4">
                  <h3 className="text-xl font-semibold text-white mb-1">{city.name}</h3>
                  <p className="text-white/80 text-sm">
                    {city.apartments_count} apt. • {city.cars_count} voitures
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 md:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="relative rounded-3xl overflow-hidden bg-[#1A4D2E] p-8 md:p-16">
            <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10" />
            <div className="relative grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
              <div>
                <h2 className="text-3xl md:text-4xl font-semibold text-white mb-4 font-['Outfit']">
                  Vous êtes propriétaire?
                </h2>
                <p className="text-lg text-white/80 mb-8">
                  Mettez vos appartements ou voitures en ligne. Commission de 10% uniquement sur les réservations confirmées.
                </p>
                <Link to="/register?owner=true">
                  <Button size="lg" className="rounded-full px-8 bg-[#D97757] hover:bg-[#D97757]/90 btn-press">
                    Devenir propriétaire
                    <ArrowRight className="ml-2 w-5 h-5" />
                  </Button>
                </Link>
              </div>
              <div className="hidden lg:block">
                <img 
                  src="https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=600&q=80" 
                  alt="Propriétaire"
                  className="rounded-2xl shadow-2xl"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-stone-900 text-white py-12">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
                  <Building className="w-5 h-5 text-white" />
                </div>
                <span className="font-bold text-xl font-['Outfit']">ApartCam</span>
              </div>
              <p className="text-stone-400 text-sm">
                Plateforme de réservation d'appartements et voitures au Cameroun.
              </p>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Explorer</h4>
              <ul className="space-y-2 text-stone-400 text-sm">
                <li><Link to="/apartments" className="hover:text-white transition-colors">Appartements</Link></li>
                <li><Link to="/cars" className="hover:text-white transition-colors">Voitures</Link></li>
                <li><Link to="/apartments?city=Douala" className="hover:text-white transition-colors">Douala</Link></li>
                <li><Link to="/apartments?city=Yaoundé" className="hover:text-white transition-colors">Yaoundé</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Support</h4>
              <ul className="space-y-2 text-stone-400 text-sm">
                <li><a href="#" className="hover:text-white transition-colors">Centre d'aide</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Contact</a></li>
                <li><a href="#" className="hover:text-white transition-colors">FAQ</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Légal</h4>
              <ul className="space-y-2 text-stone-400 text-sm">
                <li><a href="#" className="hover:text-white transition-colors">Conditions d'utilisation</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Politique de confidentialité</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-stone-800 mt-12 pt-8 text-center text-stone-400 text-sm">
            © 2025 ApartCam. Tous droits réservés. Commission 10% sur réservations.
          </div>
        </div>
      </footer>
    </div>
  );
};
