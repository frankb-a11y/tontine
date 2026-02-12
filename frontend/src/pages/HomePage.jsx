import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { API } from "../App";
import { Button } from "../components/ui/button";
import { ApartmentCard } from "../components/ApartmentCard";
import { SearchBar } from "../components/SearchBar";
import { 
  ArrowRight, 
  Shield, 
  CreditCard, 
  MessageCircle, 
  Building, 
  MapPin,
  Star,
  ChevronRight
} from "lucide-react";

export const HomePage = () => {
  const [featuredApartments, setFeaturedApartments] = useState([]);
  const [cities, setCities] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Seed database first
        await axios.post(`${API}/seed`);
        
        const [apartmentsRes, citiesRes] = await Promise.all([
          axios.get(`${API}/apartments/featured`),
          axios.get(`${API}/cities`)
        ]);
        setFeaturedApartments(apartmentsRes.data);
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
      description: "Tous nos appartements sont vérifiés et nos paiements sécurisés"
    },
    {
      icon: CreditCard,
      title: "Paiement Flexible",
      description: "Payez par Orange Money ou PayPal selon votre préférence"
    },
    {
      icon: MessageCircle,
      title: "Contact Direct",
      description: "Communiquez directement avec les propriétaires via WhatsApp"
    }
  ];

  return (
    <div className="min-h-screen" data-testid="home-page">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#1A4D2E]/5 to-transparent pt-8 pb-20 md:pt-16 md:pb-32">
        {/* Background Pattern */}
        <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-[0.03]" />
        
        <div className="max-w-7xl mx-auto px-4 md:px-8 relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Text Content */}
            <div className="lg:col-span-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 bg-[#1A4D2E]/10 px-4 py-2 rounded-full mb-6 animate-fade-in-up">
                <Building className="w-4 h-4 text-[#1A4D2E]" />
                <span className="text-sm font-medium text-[#1A4D2E]">+500 appartements au Cameroun</span>
              </div>
              
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.1] text-stone-900 mb-6 animate-fade-in-up animation-delay-100 font-['Outfit']">
                Trouvez votre{" "}
                <span className="text-[#1A4D2E]">chez-vous</span>{" "}
                au Cameroun
              </h1>
              
              <p className="text-lg md:text-xl text-stone-600 mb-8 max-w-xl mx-auto lg:mx-0 animate-fade-in-up animation-delay-200">
                Découvrez les meilleurs appartements meublés à Douala, Yaoundé, Kribi et partout au Cameroun. Réservation simple, paiement sécurisé.
              </p>

              {/* Search Bar - Desktop */}
              <div className="hidden lg:block animate-fade-in-up animation-delay-300">
                <SearchBar variant="hero" />
              </div>

              {/* CTA Buttons - Mobile */}
              <div className="lg:hidden flex flex-col sm:flex-row gap-4 justify-center animate-fade-in-up animation-delay-300">
                <Link to="/apartments">
                  <Button size="lg" className="rounded-full px-8 bg-[#1A4D2E] hover:bg-[#1A4D2E]/90 btn-press w-full sm:w-auto" data-testid="hero-cta-primary">
                    Explorer les appartements
                    <ArrowRight className="ml-2 w-5 h-5" />
                  </Button>
                </Link>
                <Link to="/register">
                  <Button size="lg" variant="outline" className="rounded-full px-8 border-2 btn-press w-full sm:w-auto" data-testid="hero-cta-owner">
                    Je suis propriétaire
                  </Button>
                </Link>
              </div>
            </div>

            {/* Hero Image */}
            <div className="lg:col-span-6 relative animate-fade-in-up animation-delay-400">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <img 
                  src="https://images.unsplash.com/photo-1600494448644-50b41080adbd?w=800&q=80" 
                  alt="Appartement moderne au Cameroun"
                  className="w-full aspect-[4/3] object-cover"
                />
                {/* Floating Card */}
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

          {/* Mobile Search Bar */}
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {features.map((feature, index) => (
              <div 
                key={index}
                className="p-8 rounded-3xl bg-stone-50 border border-stone-100 hover:bg-white hover:shadow-md transition-all duration-300"
                data-testid={`feature-card-${index}`}
              >
                <div className="w-14 h-14 rounded-2xl bg-[#1A4D2E]/10 flex items-center justify-center mb-6">
                  <feature.icon className="w-7 h-7 text-[#1A4D2E]" />
                </div>
                <h3 className="text-xl font-semibold text-stone-900 mb-3">{feature.title}</h3>
                <p className="text-stone-600">{feature.description}</p>
              </div>
            ))}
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
            <Link to="/apartments" className="hidden md:flex items-center gap-2 text-[#1A4D2E] font-medium hover:underline">
              Voir tout <ChevronRight className="w-5 h-5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
            {cities.slice(0, 4).map((city, index) => (
              <Link 
                to={`/apartments?city=${city.name}`} 
                key={city.name}
                className="group relative rounded-2xl overflow-hidden aspect-[3/4] md:aspect-square"
                data-testid={`city-card-${city.name}`}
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
                    {city.apartments_count} {city.apartments_count > 1 ? 'appartements' : 'appartement'}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Apartments */}
      <section className="py-16 md:py-24 bg-white">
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
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8" data-testid="featured-apartments-grid">
              {featuredApartments.map((apartment) => (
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

      {/* CTA Section */}
      <section className="py-16 md:py-24">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="relative rounded-3xl overflow-hidden bg-[#1A4D2E] p-8 md:p-16">
            <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10" />
            <div className="relative grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
              <div>
                <h2 className="text-3xl md:text-4xl font-semibold text-white mb-4 font-['Outfit']">
                  Vous êtes propriétaire?
                </h2>
                <p className="text-lg text-white/80 mb-8">
                  Mettez votre appartement en ligne et atteignez des milliers de locataires potentiels au Cameroun. Gestion simple, paiements sécurisés.
                </p>
                <Link to="/register?owner=true">
                  <Button size="lg" className="rounded-full px-8 bg-[#D97757] hover:bg-[#D97757]/90 btn-press" data-testid="cta-owner-btn">
                    Publier mon appartement
                    <ArrowRight className="ml-2 w-5 h-5" />
                  </Button>
                </Link>
              </div>
              <div className="hidden lg:block">
                <img 
                  src="https://images.unsplash.com/photo-1758523669372-f3676b3c2497?w=600&q=80" 
                  alt="Propriétaire heureux"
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
                La première plateforme de réservation d'appartements meublés au Cameroun.
              </p>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Explorer</h4>
              <ul className="space-y-2 text-stone-400 text-sm">
                <li><Link to="/apartments?city=Douala" className="hover:text-white transition-colors">Douala</Link></li>
                <li><Link to="/apartments?city=Yaoundé" className="hover:text-white transition-colors">Yaoundé</Link></li>
                <li><Link to="/apartments?city=Kribi" className="hover:text-white transition-colors">Kribi</Link></li>
                <li><Link to="/apartments?city=Limbe" className="hover:text-white transition-colors">Limbe</Link></li>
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
            © 2025 ApartCam. Tous droits réservés.
          </div>
        </div>
      </footer>
    </div>
  );
};
