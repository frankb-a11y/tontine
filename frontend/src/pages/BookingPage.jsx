import { useState, useEffect, useRef } from "react";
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
  ArrowLeft,
  Car,
  Building,
  User,
  Upload,
  Clock,
  Phone,
  Image as ImageIcon,
  Copy
} from "lucide-react";

const PAYPAL_CLIENT_ID = "test";

export const BookingPage = () => {
  const { type, id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const fileInputRef = useRef(null);

  const [step, setStep] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState("orange_money");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [loading, setLoading] = useState(false);
  const [booking, setBooking] = useState(null);
  const [paymentInfo, setPaymentInfo] = useState(null);
  const [proofScreenshot, setProofScreenshot] = useState(null);
  const [proofPreview, setProofPreview] = useState(null);
  const [transactionId, setTransactionId] = useState("");
  const [uploading, setUploading] = useState(false);

  const { item, itemType, checkIn, checkOut, guests, withDriver, totalPrice } = location.state || {};

  useEffect(() => {
    if (!item || !checkIn || !checkOut) {
      toast.error("Informations de réservation manquantes");
      navigate(type === "car" ? `/cars/${id}` : `/apartments/${id}`);
    }
  }, [item, checkIn, checkOut, navigate, type, id]);

  const formatPrice = (price) => {
    return new Intl.NumberFormat('fr-CM', { style: 'decimal' }).format(price);
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text).then(() => {
      toast.success("Copié!");
    }).catch(() => {
      toast.error("Impossible de copier");
    });
  };

  const createBooking = async () => {
    setLoading(true);
    try {
      const response = await axios.post(
        `${API}/bookings`,
        {
          item_type: itemType,
          item_id: id,
          check_in: checkIn,
          check_out: checkOut,
          guests: guests || 1,
          with_driver: withDriver || false,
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
      setStep(4);
      toast.success("Paiement confirmé!");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erreur lors de la confirmation du paiement");
    }
  };

  const handleProceedToPayment = async () => {
    setLoading(true);
    try {
      const bookingData = await createBooking();
      await initiatePayment(bookingData);
      setStep(2);
    } catch (error) {
      // Error handled
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error("La taille du fichier ne doit pas dépasser 5 Mo");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setProofScreenshot(event.target.result);
      setProofPreview(event.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadProof = async () => {
    if (!proofScreenshot) {
      toast.error("Veuillez sélectionner une capture d'écran");
      return;
    }

    setUploading(true);
    try {
      await axios.post(
        `${API}/payments/upload-proof`,
        {
          payment_id: paymentInfo.payment_id,
          proof_screenshot: proofScreenshot,
          transaction_id: transactionId || null
        },
        {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true
        }
      );
      setStep(3);
      toast.success("Preuve envoyée! En attente de confirmation du propriétaire.");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erreur lors de l'envoi de la preuve");
    } finally {
      setUploading(false);
    }
  };

  if (!item) return null;

  const itemTitle = itemType === "car" ? `${item.brand} ${item.model}` : item.title;
  const itemImage = item.images?.[0] || (itemType === "car"
    ? "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=200"
    : "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=200");

  const isMobileMoney = paymentMethod === "orange_money" || paymentMethod === "mtn_momo";

  return (
    <div className="min-h-screen bg-[#F9F8F6] py-8" data-testid="booking-page">
      <div className="max-w-4xl mx-auto px-4 md:px-8">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-stone-600 hover:text-stone-900 mb-6"
        >
          <ArrowLeft className="w-5 h-5" />
          Retour
        </button>

        {/* Progress Steps */}
        <div className="flex items-center justify-center gap-2 mb-8">
          {[
            { num: 1, label: "Paiement" },
            { num: 2, label: isMobileMoney ? "Transfert" : "Payer" },
            { num: 3, label: isMobileMoney ? "Preuve" : "Confirmé" },
            { num: 4, label: "Terminé" }
          ].map((s, i) => (
            <div key={s.num} className="flex items-center gap-2">
              <div className="flex flex-col items-center gap-1">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                    step >= s.num ? "bg-[#1A4D2E] text-white" : "bg-stone-200 text-stone-500"
                  }`}
                >
                  {step > s.num ? <CheckCircle className="w-5 h-5" /> : s.num}
                </div>
                <span className="text-xs text-stone-500 hidden sm:block">{s.label}</span>
              </div>
              {i < 3 && (
                <div className={`w-8 sm:w-12 h-0.5 ${step > s.num ? "bg-[#1A4D2E]" : "bg-stone-200"}`} />
              )}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2">
            {/* Step 1: Choose payment method */}
            {step === 1 && (
              <Card className="rounded-2xl border-stone-200">
                <CardHeader>
                  <CardTitle className="font-['Outfit']">Choisissez votre mode de paiement</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <RadioGroup value={paymentMethod} onValueChange={setPaymentMethod}>
                    {/* Orange Money */}
                    <div className="relative">
                      <RadioGroupItem value="orange_money" id="orange_money" className="peer sr-only" />
                      <Label
                        htmlFor="orange_money"
                        className="flex items-center gap-4 p-4 rounded-xl border-2 border-stone-200 cursor-pointer peer-data-[state=checked]:border-[#FF6600] peer-data-[state=checked]:bg-[#FF6600]/5 transition-all"
                      >
                        <div className="w-12 h-12 rounded-xl bg-[#FF6600] flex items-center justify-center">
                          <Smartphone className="w-6 h-6 text-white" />
                        </div>
                        <div className="flex-1">
                          <p className="font-semibold text-stone-900">Orange Money</p>
                          <p className="text-sm text-stone-500">Transfert direct vers le propriétaire</p>
                        </div>
                      </Label>
                    </div>

                    {/* MTN MoMo */}
                    <div className="relative">
                      <RadioGroupItem value="mtn_momo" id="mtn_momo" className="peer sr-only" />
                      <Label
                        htmlFor="mtn_momo"
                        className="flex items-center gap-4 p-4 rounded-xl border-2 border-stone-200 cursor-pointer peer-data-[state=checked]:border-[#FFCC00] peer-data-[state=checked]:bg-[#FFCC00]/5 transition-all"
                      >
                        <div className="w-12 h-12 rounded-xl bg-[#FFCC00] flex items-center justify-center">
                          <Smartphone className="w-6 h-6 text-stone-900" />
                        </div>
                        <div className="flex-1">
                          <p className="font-semibold text-stone-900">MTN Mobile Money</p>
                          <p className="text-sm text-stone-500">Transfert direct vers le propriétaire</p>
                        </div>
                      </Label>
                    </div>

                    {/* PayPal */}
                    <div className="relative">
                      <RadioGroupItem value="paypal" id="paypal" className="peer sr-only" />
                      <Label
                        htmlFor="paypal"
                        className="flex items-center gap-4 p-4 rounded-xl border-2 border-stone-200 cursor-pointer peer-data-[state=checked]:border-[#003087] peer-data-[state=checked]:bg-[#003087]/5 transition-all"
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

                  <Button
                    onClick={handleProceedToPayment}
                    className="w-full h-12 rounded-full bg-[#D97757] hover:bg-[#D97757]/90 btn-press"
                    disabled={loading}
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

            {/* Step 2: Payment instructions (Mobile Money) or PayPal */}
            {step === 2 && paymentInfo && (
              <Card className="rounded-2xl border-stone-200">
                <CardHeader>
                  <CardTitle className="font-['Outfit']">
                    {paymentMethod === "orange_money" ? "Paiement Orange Money" :
                     paymentMethod === "mtn_momo" ? "Paiement MTN Mobile Money" :
                     "Paiement PayPal"}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {isMobileMoney ? (
                    <div className="space-y-6">
                      {/* Owner's phone number to send money to */}
                      <div className={`p-6 rounded-2xl ${
                        paymentMethod === "orange_money" ? "bg-[#FF6600]/10" : "bg-[#FFCC00]/10"
                      }`}>
                        <h3 className="font-semibold text-lg mb-2">Envoyez l'argent au propriétaire</h3>
                        <p className="text-sm text-stone-600 mb-4">
                          Faites un transfert {paymentMethod === "orange_money" ? "Orange Money" : "MTN MoMo"} classique vers ce numéro :
                        </p>

                        {/* Phone number */}
                        <div className="bg-white rounded-xl p-4 flex items-center justify-between mb-4">
                          <div className="flex items-center gap-3">
                            <Phone className={`w-5 h-5 ${paymentMethod === "orange_money" ? "text-[#FF6600]" : "text-[#FFCC00]"}`} />
                            <span className="text-xl font-bold text-stone-900 font-mono">
                              {paymentInfo.owner_phone || "Non disponible"}
                            </span>
                          </div>
                          {paymentInfo.owner_phone && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => copyToClipboard(paymentInfo.owner_phone)}
                              className="rounded-full"
                            >
                              <Copy className="w-4 h-4 mr-1" />
                              Copier
                            </Button>
                          )}
                        </div>

                        {/* Amount */}
                        <div className="bg-white rounded-xl p-4 flex items-center justify-between mb-4">
                          <span className="text-stone-600">Montant exact :</span>
                          <span className="text-xl font-bold text-stone-900">
                            {formatPrice(paymentInfo.amount)} XAF
                          </span>
                        </div>

                        {/* Steps */}
                        <h4 className="font-medium text-stone-800 mb-3">Comment faire :</h4>
                        <ol className="space-y-2 text-stone-700">
                          {paymentMethod === "orange_money" ? (
                            <>
                              <li className="flex gap-3">
                                <span className="w-6 h-6 rounded-full bg-[#FF6600] text-white flex items-center justify-center text-sm flex-shrink-0">1</span>
                                <span>Composez <strong>*126#</strong> sur votre téléphone Orange</span>
                              </li>
                              <li className="flex gap-3">
                                <span className="w-6 h-6 rounded-full bg-[#FF6600] text-white flex items-center justify-center text-sm flex-shrink-0">2</span>
                                <span>Choisissez <strong>"Transfert d'argent"</strong></span>
                              </li>
                              <li className="flex gap-3">
                                <span className="w-6 h-6 rounded-full bg-[#FF6600] text-white flex items-center justify-center text-sm flex-shrink-0">3</span>
                                <span>Entrez le numéro : <strong>{paymentInfo.owner_phone}</strong></span>
                              </li>
                              <li className="flex gap-3">
                                <span className="w-6 h-6 rounded-full bg-[#FF6600] text-white flex items-center justify-center text-sm flex-shrink-0">4</span>
                                <span>Montant : <strong>{formatPrice(paymentInfo.amount)} XAF</strong></span>
                              </li>
                              <li className="flex gap-3">
                                <span className="w-6 h-6 rounded-full bg-[#FF6600] text-white flex items-center justify-center text-sm flex-shrink-0">5</span>
                                <span>Confirmez avec votre <strong>code PIN</strong></span>
                              </li>
                            </>
                          ) : (
                            <>
                              <li className="flex gap-3">
                                <span className="w-6 h-6 rounded-full bg-[#FFCC00] text-stone-900 flex items-center justify-center text-sm flex-shrink-0 font-bold">1</span>
                                <span>Composez <strong>*126#</strong> sur votre téléphone MTN</span>
                              </li>
                              <li className="flex gap-3">
                                <span className="w-6 h-6 rounded-full bg-[#FFCC00] text-stone-900 flex items-center justify-center text-sm flex-shrink-0 font-bold">2</span>
                                <span>Choisissez <strong>"Transfert d'argent"</strong> (option 1)</span>
                              </li>
                              <li className="flex gap-3">
                                <span className="w-6 h-6 rounded-full bg-[#FFCC00] text-stone-900 flex items-center justify-center text-sm flex-shrink-0 font-bold">3</span>
                                <span>Entrez le numéro : <strong>{paymentInfo.owner_phone}</strong></span>
                              </li>
                              <li className="flex gap-3">
                                <span className="w-6 h-6 rounded-full bg-[#FFCC00] text-stone-900 flex items-center justify-center text-sm flex-shrink-0 font-bold">4</span>
                                <span>Montant : <strong>{formatPrice(paymentInfo.amount)} XAF</strong></span>
                              </li>
                              <li className="flex gap-3">
                                <span className="w-6 h-6 rounded-full bg-[#FFCC00] text-stone-900 flex items-center justify-center text-sm flex-shrink-0 font-bold">5</span>
                                <span>Confirmez avec votre <strong>code PIN</strong></span>
                              </li>
                            </>
                          )}
                        </ol>
                      </div>

                      {/* Reference */}
                      <div className="bg-stone-100 rounded-xl p-4 text-center">
                        <p className="text-sm text-stone-500 mb-1">Référence de la réservation</p>
                        <p className="text-lg font-mono font-bold text-stone-900">{paymentInfo.reference}</p>
                      </div>

                      {/* Upload proof section */}
                      <div className="border-t border-stone-200 pt-6">
                        <h3 className="font-semibold text-stone-900 mb-2">
                          Envoyez la preuve de paiement
                        </h3>
                        <p className="text-sm text-stone-500 mb-4">
                          Après le transfert, faites une capture d'écran du SMS de confirmation et uploadez-la ici.
                        </p>

                        {/* Screenshot upload */}
                        <input
                          type="file"
                          ref={fileInputRef}
                          onChange={handleFileSelect}
                          accept="image/*"
                          className="hidden"
                        />

                        {proofPreview ? (
                          <div className="space-y-4">
                            <div className="relative rounded-xl overflow-hidden border border-stone-200">
                              <img src={proofPreview} alt="Preuve de paiement" className="w-full max-h-64 object-contain bg-stone-50" />
                              <button
                                onClick={() => { setProofScreenshot(null); setProofPreview(null); }}
                                className="absolute top-2 right-2 w-8 h-8 rounded-full bg-red-500 text-white flex items-center justify-center hover:bg-red-600"
                              >
                                &times;
                              </button>
                            </div>

                            {/* Optional transaction ID */}
                            <div>
                              <Label htmlFor="txn_id" className="text-sm">ID de transaction (optionnel)</Label>
                              <Input
                                id="txn_id"
                                type="text"
                                placeholder="Ex: TXN123456789"
                                value={transactionId}
                                onChange={(e) => setTransactionId(e.target.value)}
                                className="h-10 rounded-xl mt-1"
                              />
                            </div>

                            <Button
                              onClick={handleUploadProof}
                              className={`w-full h-12 rounded-full btn-press ${
                                paymentMethod === "orange_money"
                                  ? "bg-[#FF6600] hover:bg-[#FF6600]/90"
                                  : "bg-[#FFCC00] hover:bg-[#FFCC00]/90 text-stone-900"
                              }`}
                              disabled={uploading}
                            >
                              {uploading ? (
                                <>
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                  Envoi en cours...
                                </>
                              ) : (
                                <>
                                  <Upload className="mr-2 h-4 w-4" />
                                  Envoyer la preuve de paiement
                                </>
                              )}
                            </Button>
                          </div>
                        ) : (
                          <button
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full border-2 border-dashed border-stone-300 rounded-xl p-8 text-center hover:border-[#1A4D2E] hover:bg-stone-50 transition-all"
                          >
                            <ImageIcon className="w-10 h-10 text-stone-400 mx-auto mb-3" />
                            <p className="font-medium text-stone-700">Cliquez pour ajouter la capture d'écran</p>
                            <p className="text-sm text-stone-500 mt-1">PNG, JPG ou JPEG (max 5 Mo)</p>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* PayPal flow (unchanged) */
                    <div className="space-y-4">
                      <p className="text-stone-600 mb-4">
                        Montant: <strong>{formatPrice(paymentInfo.amount_usd)} USD</strong> ({formatPrice(paymentInfo.amount_xaf)} XAF)
                      </p>

                      <PayPalScriptProvider options={{ clientId: PAYPAL_CLIENT_ID, currency: "USD" }}>
                        <PayPalButtons
                          style={{ layout: "vertical" }}
                          createOrder={(data, actions) => {
                            return actions.order.create({
                              purchase_units: [{
                                amount: { value: paymentInfo.amount_usd.toString() },
                                description: `Réservation ApartCam - ${itemTitle}`
                              }]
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

            {/* Step 3: Waiting for owner confirmation (Mobile Money only) */}
            {step === 3 && (
              <Card className="rounded-2xl border-stone-200">
                <CardContent className="py-12 text-center">
                  <div className="w-20 h-20 rounded-full bg-amber-100 flex items-center justify-center mx-auto mb-6">
                    <Clock className="w-10 h-10 text-amber-600" />
                  </div>
                  <h2 className="text-2xl font-bold text-stone-900 mb-2 font-['Outfit']">
                    En attente de confirmation
                  </h2>
                  <p className="text-stone-600 mb-4 max-w-md mx-auto">
                    Votre preuve de paiement a été envoyée au propriétaire.
                    Il va vérifier la réception du transfert et confirmer votre réservation.
                  </p>
                  <div className="bg-stone-100 rounded-xl p-4 max-w-sm mx-auto mb-8">
                    <p className="text-sm text-stone-500 mb-1">Référence</p>
                    <p className="font-mono font-bold text-stone-900">{paymentInfo?.reference}</p>
                  </div>
                  <p className="text-sm text-stone-500 mb-6">
                    Vous serez notifié dès que le propriétaire confirme.
                    Vous pouvez aussi le contacter sur WhatsApp.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-4 justify-center">
                    {item.whatsapp_number && (
                      <Button
                        onClick={() => window.open(`https://wa.me/${item.whatsapp_number.replace('+', '')}?text=Bonjour, j'ai effectué le paiement pour ma réservation ${paymentInfo?.reference}. Pouvez-vous confirmer la réception?`, '_blank')}
                        className="rounded-full px-8 bg-green-600 hover:bg-green-700"
                      >
                        <Phone className="w-4 h-4 mr-2" />
                        Contacter sur WhatsApp
                      </Button>
                    )}
                    <Button onClick={() => navigate("/")} variant="outline" className="rounded-full px-8">
                      Retour à l'accueil
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Step 4: Confirmed */}
            {step === 4 && (
              <Card className="rounded-2xl border-stone-200">
                <CardContent className="py-12 text-center">
                  <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-6">
                    <CheckCircle className="w-10 h-10 text-green-600" />
                  </div>
                  <h2 className="text-2xl font-bold text-stone-900 mb-2 font-['Outfit']">
                    Réservation confirmée!
                  </h2>
                  <p className="text-stone-600 mb-8">
                    Votre réservation a été confirmée. Vous pouvez contacter le propriétaire via WhatsApp.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-4 justify-center">
                    <Button onClick={() => navigate("/profile")} variant="outline" className="rounded-full px-8">
                      Voir mes réservations
                    </Button>
                    <Button onClick={() => navigate("/")} className="rounded-full px-8 bg-[#1A4D2E] hover:bg-[#1A4D2E]/90">
                      Retour à l'accueil
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Booking Summary */}
          <div className="lg:col-span-1">
            <Card className="sticky top-24 rounded-2xl border-stone-200">
              <CardContent className="p-6">
                <h3 className="font-semibold text-lg mb-4">Récapitulatif</h3>

                <div className="flex gap-4 mb-6">
                  <img
                    src={itemImage}
                    alt={itemTitle}
                    className="w-20 h-20 rounded-xl object-cover"
                  />
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      {itemType === "car" ? (
                        <Car className="w-4 h-4 text-[#1A4D2E]" />
                      ) : (
                        <Building className="w-4 h-4 text-[#1A4D2E]" />
                      )}
                      <span className="text-xs text-stone-500 uppercase">{itemType === "car" ? "Voiture" : "Appartement"}</span>
                    </div>
                    <h4 className="font-medium text-stone-900">{itemTitle}</h4>
                    <p className="text-sm text-stone-500 flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {item.city}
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
                  {itemType === "apartment" && (
                    <div className="flex items-center gap-3 text-stone-600">
                      <Users className="w-4 h-4" />
                      <span>{guests} voyageur{guests > 1 ? 's' : ''}</span>
                    </div>
                  )}
                  {itemType === "car" && withDriver && (
                    <div className="flex items-center gap-3 text-stone-600">
                      <User className="w-4 h-4" />
                      <span>Avec chauffeur</span>
                    </div>
                  )}
                </div>

                <div className="border-t border-stone-200 pt-4 mt-4">
                  <div className="flex justify-between text-lg font-semibold text-stone-900">
                    <span>Total</span>
                    <span>{formatPrice(totalPrice)} XAF</span>
                  </div>
                  <p className="text-xs text-stone-500 mt-1">Commission 10% incluse</p>
                </div>

                {/* Payment method indicator */}
                {step >= 2 && (
                  <div className="border-t border-stone-200 pt-4 mt-4">
                    <div className="flex items-center gap-2">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                        paymentMethod === "orange_money" ? "bg-[#FF6600]" :
                        paymentMethod === "mtn_momo" ? "bg-[#FFCC00]" : "bg-[#003087]"
                      }`}>
                        {paymentMethod === "paypal" ? (
                          <CreditCard className="w-4 h-4 text-white" />
                        ) : (
                          <Smartphone className={`w-4 h-4 ${paymentMethod === "mtn_momo" ? "text-stone-900" : "text-white"}`} />
                        )}
                      </div>
                      <span className="text-sm text-stone-600">
                        {paymentMethod === "orange_money" ? "Orange Money" :
                         paymentMethod === "mtn_momo" ? "MTN Mobile Money" : "PayPal"}
                      </span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};
