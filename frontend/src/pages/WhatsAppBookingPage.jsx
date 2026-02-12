import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "../App";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { 
  MessageCircle, 
  Building, 
  Car, 
  MapPin, 
  Calendar,
  Users,
  ChevronRight,
  Send,
  ArrowLeft,
  Check,
  Loader2,
  Phone,
  User
} from "lucide-react";
import { format, addDays } from "date-fns";
import { fr } from "date-fns/locale";

// Chat Message Component
const ChatMessage = ({ message, isBot }) => (
  <div className={`flex ${isBot ? 'justify-start' : 'justify-end'} mb-4`}>
    <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${
      isBot 
        ? 'bg-white border border-stone-200 text-stone-800' 
        : 'bg-[#1A4D2E] text-white'
    }`}>
      {isBot && (
        <div className="flex items-center gap-2 mb-2 pb-2 border-b border-stone-100">
          <div className="w-6 h-6 rounded-full bg-[#25D366] flex items-center justify-center">
            <MessageCircle className="w-3 h-3 text-white" />
          </div>
          <span className="text-xs font-medium text-[#25D366]">Assistant ApartCam</span>
        </div>
      )}
      <div className="whitespace-pre-wrap">{message}</div>
    </div>
  </div>
);

// Option Button Component
const OptionButton = ({ icon: Icon, label, sublabel, onClick, selected }) => (
  <button
    onClick={onClick}
    className={`w-full p-4 rounded-xl border-2 transition-all text-left flex items-center gap-4 ${
      selected 
        ? 'border-[#1A4D2E] bg-[#1A4D2E]/5' 
        : 'border-stone-200 hover:border-[#1A4D2E]/50'
    }`}
  >
    <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
      selected ? 'bg-[#1A4D2E] text-white' : 'bg-stone-100 text-stone-600'
    }`}>
      <Icon className="w-6 h-6" />
    </div>
    <div className="flex-1">
      <p className="font-medium text-stone-900">{label}</p>
      {sublabel && <p className="text-sm text-stone-500">{sublabel}</p>}
    </div>
    {selected && <Check className="w-5 h-5 text-[#1A4D2E]" />}
  </button>
);

// Result Card Component
const ResultCard = ({ item, type, onSelect }) => {
  const formatPrice = (price) => new Intl.NumberFormat('fr-CM').format(price);
  const isApartment = type === "apartment";
  
  return (
    <div 
      onClick={onSelect}
      className="bg-white rounded-xl border border-stone-200 overflow-hidden cursor-pointer hover:shadow-lg transition-shadow"
    >
      <img 
        src={item.images?.[0] || "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=400"} 
        alt={isApartment ? item.title : `${item.brand} ${item.model}`}
        className="w-full h-32 object-cover"
      />
      <div className="p-3">
        <h4 className="font-medium text-stone-900 truncate">
          {isApartment ? item.title : `${item.brand} ${item.model}`}
        </h4>
        <p className="text-sm text-stone-500 flex items-center gap-1">
          <MapPin className="w-3 h-3" />
          {item.city}
        </p>
        <p className="text-lg font-bold text-[#1A4D2E] mt-2">
          {formatPrice(isApartment ? item.price_per_night : item.price_per_day)} XAF
          <span className="text-xs font-normal text-stone-500">/{isApartment ? 'nuit' : 'jour'}</span>
        </p>
      </div>
    </div>
  );
};

export const WhatsAppBookingPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const chatEndRef = useRef(null);
  
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([]);
  const [selections, setSelections] = useState({
    type: null,
    city: null,
    checkIn: null,
    checkOut: null,
    guests: 2,
    withDriver: false,
    item: null
  });
  const [results, setResults] = useState([]);
  const [guestName, setGuestName] = useState(user?.name || "");
  const [guestPhone, setGuestPhone] = useState(user?.phone || "");

  const cities = ["Douala", "Yaoundé", "Kribi", "Limbe", "Bafoussam"];

  // Auto-scroll to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, step]);

  // Initialize conversation
  useEffect(() => {
    addBotMessage("Bienvenue sur l'Assistant de Réservation ApartCam ! 🏠🚗\n\nJe vais vous aider à trouver et réserver le logement ou véhicule parfait.\n\nQue recherchez-vous ?");
  }, []);

  const addBotMessage = (text) => {
    setMessages(prev => [...prev, { text, isBot: true }]);
  };

  const addUserMessage = (text) => {
    setMessages(prev => [...prev, { text, isBot: false }]);
  };

  const handleTypeSelect = (type) => {
    setSelections(prev => ({ ...prev, type }));
    addUserMessage(type === "apartment" ? "🏠 Un appartement" : "🚗 Une voiture");
    setTimeout(() => {
      addBotMessage("Parfait ! Dans quelle ville souhaitez-vous réserver ?");
      setStep(1);
    }, 500);
  };

  const handleCitySelect = (city) => {
    setSelections(prev => ({ ...prev, city }));
    addUserMessage(`📍 ${city}`);
    setTimeout(() => {
      addBotMessage("Quand souhaitez-vous arriver ? (Date d'arrivée)");
      setStep(2);
    }, 500);
  };

  const handleDateSelect = (dateType, date) => {
    if (dateType === "checkIn") {
      setSelections(prev => ({ ...prev, checkIn: date }));
      addUserMessage(`📅 Arrivée: ${format(date, "d MMMM yyyy", { locale: fr })}`);
      setTimeout(() => {
        addBotMessage("Et quand repartez-vous ? (Date de départ)");
        setStep(3);
      }, 500);
    } else {
      setSelections(prev => ({ ...prev, checkOut: date }));
      addUserMessage(`📅 Départ: ${format(date, "d MMMM yyyy", { locale: fr })}`);
      setTimeout(() => {
        if (selections.type === "car") {
          addBotMessage("Souhaitez-vous un chauffeur ?");
          setStep(4);
        } else {
          addBotMessage("Combien de personnes ?");
          setStep(5);
        }
      }, 500);
    }
  };

  const handleDriverSelect = (withDriver) => {
    setSelections(prev => ({ ...prev, withDriver }));
    addUserMessage(withDriver ? "👤 Oui, avec chauffeur" : "🚗 Non, sans chauffeur");
    setTimeout(() => {
      searchItems();
    }, 500);
  };

  const handleGuestsSelect = (guests) => {
    setSelections(prev => ({ ...prev, guests }));
    addUserMessage(`👥 ${guests} personne${guests > 1 ? 's' : ''}`);
    setTimeout(() => {
      searchItems();
    }, 500);
  };

  const searchItems = async () => {
    setLoading(true);
    addBotMessage("Je recherche les meilleures options pour vous... 🔍");
    setStep(6);

    try {
      const endpoint = selections.type === "apartment" ? "apartments" : "cars";
      const response = await axios.get(`${API}/${endpoint}?city=${selections.city}&limit=6`);
      setResults(response.data);
      
      setTimeout(() => {
        if (response.data.length > 0) {
          addBotMessage(`J'ai trouvé ${response.data.length} ${selections.type === "apartment" ? "appartement" : "voiture"}${response.data.length > 1 ? "s" : ""} disponible${response.data.length > 1 ? "s" : ""} à ${selections.city} ! 🎉\n\nSélectionnez celui qui vous intéresse :`);
        } else {
          addBotMessage(`Désolé, je n'ai pas trouvé de ${selections.type === "apartment" ? "appartement" : "voiture"} disponible à ${selections.city} pour ces dates. 😔\n\nVoulez-vous essayer une autre ville ?`);
        }
        setStep(7);
      }, 1000);
    } catch (error) {
      addBotMessage("Oups, une erreur est survenue. Veuillez réessayer.");
    } finally {
      setLoading(false);
    }
  };

  const handleItemSelect = (item) => {
    setSelections(prev => ({ ...prev, item }));
    const isApartment = selections.type === "apartment";
    const title = isApartment ? item.title : `${item.brand} ${item.model}`;
    addUserMessage(`✅ ${title}`);
    
    setTimeout(() => {
      addBotMessage(`Excellent choix ! 🌟\n\nPour finaliser votre réservation via WhatsApp, j'ai besoin de quelques informations :`);
      setStep(8);
    }, 500);
  };

  const generateWhatsAppMessage = () => {
    const { type, city, checkIn, checkOut, guests, withDriver, item } = selections;
    const isApartment = type === "apartment";
    const title = isApartment ? item.title : `${item.brand} ${item.model}`;
    const days = Math.ceil((checkOut - checkIn) / (1000 * 60 * 60 * 24));
    const pricePerDay = isApartment ? item.price_per_night : (item.price_per_day + (withDriver ? item.price_with_driver : 0));
    const totalPrice = days * pricePerDay;

    const message = `🏷️ *DEMANDE DE RÉSERVATION APARTCAM*

📋 *Détails de la réservation:*
${isApartment ? '🏠' : '🚗'} ${title}
📍 ${city}
📅 Du ${format(checkIn, "d MMM yyyy", { locale: fr })} au ${format(checkOut, "d MMM yyyy", { locale: fr })}
⏱️ ${days} ${isApartment ? 'nuit' : 'jour'}${days > 1 ? 's' : ''}
${isApartment ? `👥 ${guests} personne${guests > 1 ? 's' : ''}` : `👤 ${withDriver ? 'Avec chauffeur' : 'Sans chauffeur'}`}

💰 *Estimation:* ${new Intl.NumberFormat('fr-CM').format(totalPrice)} XAF

👤 *Client:*
Nom: ${guestName}
Téléphone: ${guestPhone}

Merci de confirmer la disponibilité et le prix final.`;

    return encodeURIComponent(message);
  };

  const openWhatsApp = () => {
    if (!guestName || !guestPhone) {
      return;
    }
    
    const message = generateWhatsAppMessage();
    const phoneNumber = selections.item.whatsapp_number.replace(/\D/g, '');
    const whatsappUrl = `https://wa.me/${phoneNumber}?text=${message}`;
    
    addUserMessage("📱 Ouverture de WhatsApp...");
    
    setTimeout(() => {
      addBotMessage("Parfait ! WhatsApp va s'ouvrir avec votre demande de réservation pré-remplie. 🚀\n\nLe propriétaire vous répondra directement.\n\nMerci d'utiliser ApartCam ! 💚");
      window.open(whatsappUrl, '_blank');
    }, 500);
  };

  const resetChat = () => {
    setStep(0);
    setMessages([]);
    setSelections({
      type: null,
      city: null,
      checkIn: null,
      checkOut: null,
      guests: 2,
      withDriver: false,
      item: null
    });
    setResults([]);
    setTimeout(() => {
      addBotMessage("Bienvenue sur l'Assistant de Réservation ApartCam ! 🏠🚗\n\nJe vais vous aider à trouver et réserver le logement ou véhicule parfait.\n\nQue recherchez-vous ?");
    }, 100);
  };

  return (
    <div className="min-h-screen bg-[#F9F8F6]" data-testid="whatsapp-booking-page">
      {/* Header */}
      <div className="bg-[#25D366] text-white py-4 sticky top-0 z-50">
        <div className="max-w-2xl mx-auto px-4 flex items-center gap-4">
          <button onClick={() => navigate(-1)} className="p-2 hover:bg-white/20 rounded-full">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center">
              <MessageCircle className="w-5 h-5 text-[#25D366]" />
            </div>
            <div>
              <h1 className="font-semibold">Assistant Réservation</h1>
              <p className="text-xs text-white/80">Réservez via WhatsApp</p>
            </div>
          </div>
        </div>
      </div>

      {/* Chat Container */}
      <div className="max-w-2xl mx-auto">
        <div className="min-h-[calc(100vh-180px)] p-4 pb-32">
          {/* Messages */}
          {messages.map((msg, idx) => (
            <ChatMessage key={idx} message={msg.text} isBot={msg.isBot} />
          ))}

          {/* Step 0: Type Selection */}
          {step === 0 && (
            <div className="space-y-3 mt-4">
              <OptionButton
                icon={Building}
                label="Appartement"
                sublabel="Logement meublé"
                onClick={() => handleTypeSelect("apartment")}
                selected={selections.type === "apartment"}
              />
              <OptionButton
                icon={Car}
                label="Voiture"
                sublabel="Avec ou sans chauffeur"
                onClick={() => handleTypeSelect("car")}
                selected={selections.type === "car"}
              />
            </div>
          )}

          {/* Step 1: City Selection */}
          {step === 1 && (
            <div className="flex flex-wrap gap-2 mt-4">
              {cities.map(city => (
                <button
                  key={city}
                  onClick={() => handleCitySelect(city)}
                  className="px-4 py-2 rounded-full bg-white border border-stone-200 hover:border-[#1A4D2E] hover:bg-[#1A4D2E]/5 transition-colors"
                >
                  📍 {city}
                </button>
              ))}
            </div>
          )}

          {/* Step 2: Check-in Date */}
          {step === 2 && (
            <div className="flex flex-wrap gap-2 mt-4">
              {[0, 1, 2, 3, 7, 14].map(daysFromNow => {
                const date = addDays(new Date(), daysFromNow);
                return (
                  <button
                    key={daysFromNow}
                    onClick={() => handleDateSelect("checkIn", date)}
                    className="px-4 py-2 rounded-full bg-white border border-stone-200 hover:border-[#1A4D2E] hover:bg-[#1A4D2E]/5 transition-colors"
                  >
                    {daysFromNow === 0 ? "Aujourd'hui" : 
                     daysFromNow === 1 ? "Demain" : 
                     format(date, "d MMM", { locale: fr })}
                  </button>
                );
              })}
            </div>
          )}

          {/* Step 3: Check-out Date */}
          {step === 3 && selections.checkIn && (
            <div className="flex flex-wrap gap-2 mt-4">
              {[1, 2, 3, 5, 7, 14, 30].map(daysAfter => {
                const date = addDays(selections.checkIn, daysAfter);
                return (
                  <button
                    key={daysAfter}
                    onClick={() => handleDateSelect("checkOut", date)}
                    className="px-4 py-2 rounded-full bg-white border border-stone-200 hover:border-[#1A4D2E] hover:bg-[#1A4D2E]/5 transition-colors"
                  >
                    {format(date, "d MMM", { locale: fr })} ({daysAfter}j)
                  </button>
                );
              })}
            </div>
          )}

          {/* Step 4: Driver Option (Cars only) */}
          {step === 4 && (
            <div className="space-y-3 mt-4">
              <OptionButton
                icon={User}
                label="Avec chauffeur"
                sublabel="Chauffeur professionnel inclus"
                onClick={() => handleDriverSelect(true)}
                selected={selections.withDriver === true}
              />
              <OptionButton
                icon={Car}
                label="Sans chauffeur"
                sublabel="Vous conduisez"
                onClick={() => handleDriverSelect(false)}
                selected={selections.withDriver === false}
              />
            </div>
          )}

          {/* Step 5: Guests (Apartments only) */}
          {step === 5 && (
            <div className="flex flex-wrap gap-2 mt-4">
              {[1, 2, 3, 4, 5, 6].map(num => (
                <button
                  key={num}
                  onClick={() => handleGuestsSelect(num)}
                  className="px-4 py-3 rounded-full bg-white border border-stone-200 hover:border-[#1A4D2E] hover:bg-[#1A4D2E]/5 transition-colors"
                >
                  👥 {num} personne{num > 1 ? 's' : ''}
                </button>
              ))}
            </div>
          )}

          {/* Step 6: Loading */}
          {step === 6 && loading && (
            <div className="flex justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-[#25D366]" />
            </div>
          )}

          {/* Step 7: Results */}
          {step === 7 && results.length > 0 && (
            <div className="grid grid-cols-2 gap-3 mt-4">
              {results.map(item => (
                <ResultCard
                  key={selections.type === "apartment" ? item.apartment_id : item.car_id}
                  item={item}
                  type={selections.type}
                  onSelect={() => handleItemSelect(item)}
                />
              ))}
            </div>
          )}

          {/* Step 8: Guest Info */}
          {step === 8 && (
            <Card className="mt-4 rounded-2xl border-stone-200">
              <CardContent className="p-4 space-y-4">
                <div>
                  <label className="text-sm font-medium text-stone-700 mb-1 block">Votre nom</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
                    <Input
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Jean Dupont"
                      className="pl-10"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-stone-700 mb-1 block">Votre WhatsApp</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
                    <Input
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="+237 6XX XXX XXX"
                      className="pl-10"
                    />
                  </div>
                </div>
                <Button
                  onClick={openWhatsApp}
                  disabled={!guestName || !guestPhone}
                  className="w-full h-12 rounded-full bg-[#25D366] hover:bg-[#25D366]/90"
                >
                  <MessageCircle className="w-5 h-5 mr-2" />
                  Envoyer via WhatsApp
                </Button>
              </CardContent>
            </Card>
          )}

          <div ref={chatEndRef} />
        </div>
      </div>

      {/* Bottom Actions */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-stone-200 p-4">
        <div className="max-w-2xl mx-auto flex gap-3">
          <Button
            onClick={resetChat}
            variant="outline"
            className="flex-1 rounded-full"
          >
            Nouvelle recherche
          </Button>
          <Button
            onClick={() => navigate("/")}
            variant="ghost"
            className="rounded-full"
          >
            Retour à l'accueil
          </Button>
        </div>
      </div>
    </div>
  );
};
