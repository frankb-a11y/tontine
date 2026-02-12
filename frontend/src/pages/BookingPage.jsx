import { useState, useEffect } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "../App";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { RadioGroup, RadioGroupItem } from "../components/ui/radio-group";
import { toast } from "sonner";
import { PayPalScriptProvider, PayPalButtons } from "@paypal/react-paypal-js";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  MapPin,
  Calendar,
  Users,
  CreditCard,
  Smartphone,
  CheckCircle,
  Loader2,
  ArrowLeft
} from "lucide-react";

// PayPal Client ID - In production, use environment variable
const PAYPAL_CLIENT_ID = "test"; // Replace with actual PayPal client ID

export const BookingPage = () => {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, token } = useAuth();
  
  const [step, setStep] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState("paypal");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [loading, setLoading] = useState(false);
  const [booking, setBooking] = useState(null);
  const [paymentInfo, setPaymentInfo] = useState(null);

  // Get data from location state
  const { apartment, checkIn, checkOut, guests, totalPrice } = location.state || {};

  useEffect(() => {
    if (!apartment || !checkIn || !checkOut) {
      toast.error("Informations de réservation manquantes");
      navigate(`/apartments/${id}`);
    }
  }, [apartment, checkIn, checkOut, navigate, id]);

  const formatPrice = (price) => {
    return new Intl.NumberFormat('fr-CM', { style: 'decimal' }).format(price);
  };

  const createBooking = async () => {
    setLoading(true);
    try {
      const response = await axios.post(
        `${API}/bookings`,
        {
          apartment_id: id,
          check_in: checkIn,
          check_out: checkOut,
          guests,
          payment_method: paymentMethod
        },
        {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true
        }
      );
      setBooking(response.data);
      return response.data;
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erreur lors de la création de la réservation");
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const initiatePayment = async (bookingData) => {
    try {
      const response = await axios.post(
        `${API}/payments/initiate`,
        {
          booking_id: bookingData.booking_id,
          payment_method: paymentMethod,
          phone_number: phoneNumber || undefined
        },
        {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true
        }
      );
      setPaymentInfo(response.data);
      return response.data;
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erreur lors de l'initiation du paiement");
      throw error;
    }
  };

  const confirmPayment = async (paypalOrderId = null) => {
    try {
      await axios.post(
        `${API}/payments/confirm`,
        {
          payment_id: paymentInfo.payment_id,
          paypal_order_id: paypalOrderId
        },
        {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true
        }
      );
      setStep(3);
      toast.success("Paiement confirmé!");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erreur lors de la confirmation du paiement");
    }
  };

  const handleProceedToPayment = async () => {
    if (paymentMethod === "orange_money" && !phoneNumber) {
      toast.error("Veuillez entrer votre numéro Orange Money");
      return;
    }

    setLoading(true);
    try {
      const bookingData = await createBooking();
      await initiatePayment(bookingData);
      setStep(2);
    } catch (error) {
      // Error already handled
    } finally {
      setLoading(false);
    }
  };

  const handleOrangeMoneyConfirm = () => {
    // In a real implementation, this would verify the payment via Orange Money API
    // For now, we simulate confirmation
    confirmPayment();
  };

  if (!apartment) return null;

  return (
    <div className="min-h-screen bg-[#F9F8F6] py-8" data-testid="booking-page">
      <div className="max-w-4xl mx-auto px-4 md:px-8">
        {/* Back Button */}
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-stone-600 hover:text-stone-900 mb-6"
          data-testid="back-btn"
        >
          <ArrowLeft className="w-5 h-5" />
          Retour
        </button>

        {/* Progress Steps */}
        <div className="flex items-center justify-center gap-4 mb-8">
          {[1, 2, 3].map((s) => (
            <div key={s} className="flex items-center gap-2">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  step >= s
                    ? "bg-[#1A4D2E] text-white"
                    : "bg-stone-200 text-stone-500"
                }`}
              >
                {step > s ? <CheckCircle className="w-5 h-5" /> : s}
              </div>
              {s < 3 && (
                <div className={`w-12 h-0.5 ${step > s ? "bg-[#1A4D2E]" : "bg-stone-200"}`} />
              )}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2">
            {step === 1 && (
              <Card className="rounded-2xl border-stone-200">
                <CardHeader>
                  <CardTitle className="font-['Outfit']">Choisissez votre mode de paiement</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <RadioGroup value={paymentMethod} onValueChange={setPaymentMethod}>
                    {/* Orange Money */}
                    <div className="relative">
                      <RadioGroupItem
                        value="orange_money"
                        id="orange_money"
                        className="peer sr-only"
                      />
                      <Label
                        htmlFor="orange_money"
                        className="flex items-center gap-4 p-4 rounded-xl border-2 border-stone-200 cursor-pointer peer-data-[state=checked]:border-[#FF6600] peer-data-[state=checked]:bg-[#FF6600]/5 transition-all"
                        data-testid="payment-orange-money"
                      >
                        <div className="w-12 h-12 rounded-xl bg-[#FF6600] flex items-center justify-center">
                          <Smartphone className="w-6 h-6 text-white" />
                        </div>
                        <div className="flex-1">
                          <p className="font-semibold text-stone-900">Orange Money</p>
                          <p className="text-sm text-stone-500">Payez avec votre compte Orange Money</p>
                        </div>
                      </Label>
                    </div>

                    {/* PayPal */}
                    <div className="relative">
                      <RadioGroupItem
                        value="paypal"
                        id="paypal"
                        className="peer sr-only"
                      />
                      <Label
                        htmlFor="paypal"
                        className="flex items-center gap-4 p-4 rounded-xl border-2 border-stone-200 cursor-pointer peer-data-[state=checked]:border-[#003087] peer-data-[state=checked]:bg-[#003087]/5 transition-all"
                        data-testid="payment-paypal"
                      >
                        <div className="w-12 h-12 rounded-xl bg-[#003087] flex items-center justify-center">
                          <CreditCard className="w-6 h-6 text-white" />
                        </div>
                        <div className="flex-1">
                          <p className="font-semibold text-stone-900">PayPal</p>
                          <p className="text-sm text-stone-500">Payez avec PayPal ou carte bancaire</p>
                        </div>
                      </Label>
                    </div>
                  </RadioGroup>

                  {/* Phone Number for Orange Money */}
                  {paymentMethod === "orange_money" && (
                    <div className="space-y-2 animate-fade-in-up">
                      <Label htmlFor="phone">Numéro Orange Money</Label>
                      <Input
                        id="phone"
                        type="tel"
                        placeholder="+237 6XX XXX XXX"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        className="h-12 rounded-xl"
                        data-testid="orange-money-phone-input"
                      />
                    </div>
                  )}

                  <Button
                    onClick={handleProceedToPayment}
                    className="w-full h-12 rounded-full bg-[#D97757] hover:bg-[#D97757]/90 btn-press"
                    disabled={loading}
                    data-testid="proceed-to-payment-btn"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Traitement...
                      </>
                    ) : (
                      "Procéder au paiement"
                    )}
                  </Button>
                </CardContent>
              </Card>
            )}

            {step === 2 && paymentInfo && (
              <Card className="rounded-2xl border-stone-200">
                <CardHeader>
                  <CardTitle className="font-['Outfit']">
                    {paymentMethod === "orange_money" ? "Paiement Orange Money" : "Paiement PayPal"}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {paymentMethod === "orange_money" ? (
                    <div className="space-y-6" data-testid="orange-money-instructions">
                      <div className="bg-[#FF6600]/10 p-6 rounded-2xl">
                        <h3 className="font-semibold text-lg mb-4">Instructions de paiement</h3>
                        <ol className="space-y-3 text-stone-700">
                          <li className="flex gap-3">
                            <span className="w-6 h-6 rounded-full bg-[#FF6600] text-white flex items-center justify-center text-sm flex-shrink-0">1</span>
                            <span>Composez *126# sur votre téléphone</span>
                          </li>
                          <li className="flex gap-3">
                            <span className="w-6 h-6 rounded-full bg-[#FF6600] text-white flex items-center justify-center text-sm flex-shrink-0">2</span>
                            <span>Sélectionnez "Paiement marchand"</span>
                          </li>
                          <li className="flex gap-3">
                            <span className="w-6 h-6 rounded-full bg-[#FF6600] text-white flex items-center justify-center text-sm flex-shrink-0">3</span>
                            <span>Entrez le code: <strong className="text-[#FF6600]">{paymentInfo.reference}</strong></span>
                          </li>
                          <li className="flex gap-3">
                            <span className="w-6 h-6 rounded-full bg-[#FF6600] text-white flex items-center justify-center text-sm flex-shrink-0">4</span>
                            <span>Entrez le montant: <strong>{formatPrice(paymentInfo.amount)} XAF</strong></span>
                          </li>
                          <li className="flex gap-3">
                            <span className="w-6 h-6 rounded-full bg-[#FF6600] text-white flex items-center justify-center text-sm flex-shrink-0">5</span>
                            <span>Confirmez avec votre code PIN</span>
                          </li>
                        </ol>
                      </div>

                      <Button
                        onClick={handleOrangeMoneyConfirm}
                        className="w-full h-12 rounded-full bg-[#FF6600] hover:bg-[#FF6600]/90 btn-press"
                        data-testid="confirm-orange-payment-btn"
                      >
                        J'ai effectué le paiement
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-4" data-testid="paypal-payment">
                      <p className="text-stone-600 mb-4">
                        Montant: <strong>{formatPrice(paymentInfo.amount_usd)} USD</strong> ({formatPrice(paymentInfo.amount_xaf)} XAF)
                      </p>
                      
                      <PayPalScriptProvider options={{ clientId: PAYPAL_CLIENT_ID, currency: "USD" }}>
                        <PayPalButtons
                          style={{ layout: "vertical" }}
                          createOrder={(data, actions) => {
                            return actions.order.create({
                              purchase_units: [
                                {
                                  amount: {
                                    value: paymentInfo.amount_usd.toString()
                                  },
                                  description: `Réservation ApartCam - ${apartment.title}`
                                }
                              ]
                            });
                          }}
                          onApprove={async (data, actions) => {
                            const order = await actions.order.capture();
                            confirmPayment(order.id);
                          }}
                          onError={(err) => {
                            console.error("PayPal error:", err);
                            toast.error("Erreur PayPal. Veuillez réessayer.");
                          }}
                        />
                      </PayPalScriptProvider>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {step === 3 && (
              <Card className="rounded-2xl border-stone-200" data-testid="booking-confirmation">
                <CardContent className="py-12 text-center">
                  <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-6">
                    <CheckCircle className="w-10 h-10 text-green-600" />
                  </div>
                  <h2 className="text-2xl font-bold text-stone-900 mb-2 font-['Outfit']">
                    Réservation confirmée!
                  </h2>
                  <p className="text-stone-600 mb-8">
                    Votre réservation a été confirmée. Un email de confirmation vous sera envoyé.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-4 justify-center">
                    <Button
                      onClick={() => navigate("/profile")}
                      variant="outline"
                      className="rounded-full px-8"
                    >
                      Voir mes réservations
                    </Button>
                    <Button
                      onClick={() => navigate("/")}
                      className="rounded-full px-8 bg-[#1A4D2E] hover:bg-[#1A4D2E]/90"
                    >
                      Retour à l'accueil
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Booking Summary Sidebar */}
          <div className="lg:col-span-1">
            <Card className="sticky top-24 rounded-2xl border-stone-200">
              <CardContent className="p-6">
                <h3 className="font-semibold text-lg mb-4">Récapitulatif</h3>
                
                {/* Apartment Info */}
                <div className="flex gap-4 mb-6">
                  <img
                    src={apartment.images?.[0] || "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=200"}
                    alt={apartment.title}
                    className="w-20 h-20 rounded-xl object-cover"
                  />
                  <div>
                    <h4 className="font-medium text-stone-900">{apartment.title}</h4>
                    <p className="text-sm text-stone-500 flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {apartment.city}
                    </p>
                  </div>
                </div>

                <div className="space-y-3 text-sm border-t border-stone-200 pt-4">
                  <div className="flex items-center gap-3 text-stone-600">
                    <Calendar className="w-4 h-4" />
                    <span>
                      {format(new Date(checkIn), "d MMM", { locale: fr })} - {format(new Date(checkOut), "d MMM yyyy", { locale: fr })}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-stone-600">
                    <Users className="w-4 h-4" />
                    <span>{guests} voyageur{guests > 1 ? 's' : ''}</span>
                  </div>
                </div>

                <div className="border-t border-stone-200 pt-4 mt-4">
                  <div className="flex justify-between text-lg font-semibold text-stone-900">
                    <span>Total</span>
                    <span>{formatPrice(totalPrice)} XAF</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};
