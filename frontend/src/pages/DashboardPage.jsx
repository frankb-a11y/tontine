import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "../App";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Badge } from "../components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { toast } from "sonner";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  Plus,
  Building,
  Calendar,
  CreditCard,
  MapPin,
  Bed,
  Bath,
  Trash2,
  Edit,
  Eye,
  Loader2,
  Upload,
  X,
  CheckCircle,
  XCircle,
  Image as ImageIcon,
  Smartphone,
  Clock,
  AlertTriangle
} from "lucide-react";

export const DashboardPage = () => {
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const [apartments, setApartments] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [pendingPayments, setPendingPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [editingApartment, setEditingApartment] = useState(null);
  const [proofDialog, setProofDialog] = useState(null); // payment object to view proof
  const [proofImage, setProofImage] = useState(null);
  const [proofLoading, setProofLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(null); // payment_id being acted on

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    location: "",
    city: "Douala",
    price_per_night: "",
    bedrooms: "1",
    bathrooms: "1",
    amenities: [],
    images: [],
    whatsapp_number: ""
  });

  const amenitiesList = [
    "WiFi", "Climatisation", "Parking", "TV", "Cuisine équipée",
    "Piscine", "Sécurité 24h", "Eau chaude", "Lave-linge", "Jardin", "Terrasse", "Vue mer"
  ];

  const cities = ["Douala", "Yaoundé", "Kribi", "Limbe", "Bafoussam", "Bamenda", "Garoua", "Maroua"];

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [apartmentsRes, bookingsRes, paymentsRes] = await Promise.all([
        axios.get(`${API}/my-apartments`, {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true
        }),
        axios.get(`${API}/owner/bookings`, {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true
        }).catch(() => ({ data: [] })),
        axios.get(`${API}/owner/pending-payments`, {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true
        }).catch(() => ({ data: [] }))
      ]);
      setApartments(apartmentsRes.data);
      setBookings(bookingsRes.data);
      setPendingPayments(paymentsRes.data);
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const toggleAmenity = (amenity) => {
    setFormData(prev => ({
      ...prev,
      amenities: prev.amenities.includes(amenity)
        ? prev.amenities.filter(a => a !== amenity)
        : [...prev.amenities, amenity]
    }));
  };

  const addImageUrl = () => {
    const url = prompt("Entrez l'URL de l'image:");
    if (url) {
      setFormData(prev => ({
        ...prev,
        images: [...prev.images, url]
      }));
    }
  };

  const removeImage = (index) => {
    setFormData(prev => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index)
    }));
  };

  const resetForm = () => {
    setFormData({
      title: "",
      description: "",
      location: "",
      city: "Douala",
      price_per_night: "",
      bedrooms: "1",
      bathrooms: "1",
      amenities: [],
      images: [],
      whatsapp_number: user?.phone || ""
    });
    setEditingApartment(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.title || !formData.description || !formData.location || !formData.price_per_night || !formData.whatsapp_number) {
      toast.error("Veuillez remplir tous les champs obligatoires");
      return;
    }

    try {
      const payload = {
        ...formData,
        price_per_night: parseFloat(formData.price_per_night),
        bedrooms: parseInt(formData.bedrooms),
        bathrooms: parseInt(formData.bathrooms)
      };

      if (editingApartment) {
        await axios.put(
          `${API}/apartments/${editingApartment.apartment_id}`,
          payload,
          { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }
        );
        toast.success("Appartement mis à jour!");
      } else {
        await axios.post(
          `${API}/apartments`,
          payload,
          { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }
        );
        toast.success("Appartement ajouté!");
      }

      setShowAddDialog(false);
      resetForm();
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erreur lors de l'enregistrement");
    }
  };

  const handleEdit = (apartment) => {
    setEditingApartment(apartment);
    setFormData({
      title: apartment.title,
      description: apartment.description,
      location: apartment.location,
      city: apartment.city,
      price_per_night: apartment.price_per_night.toString(),
      bedrooms: apartment.bedrooms.toString(),
      bathrooms: apartment.bathrooms.toString(),
      amenities: apartment.amenities,
      images: apartment.images,
      whatsapp_number: apartment.whatsapp_number
    });
    setShowAddDialog(true);
  };

  const handleDelete = async (apartmentId) => {
    if (!confirm("Êtes-vous sûr de vouloir supprimer cet appartement?")) return;

    try {
      await axios.delete(
        `${API}/apartments/${apartmentId}`,
        { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }
      );
      toast.success("Appartement supprimé");
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erreur lors de la suppression");
    }
  };

  const formatPrice = (price) => {
    return new Intl.NumberFormat('fr-CM', { style: 'decimal' }).format(price);
  };

  const updateBookingStatus = async (bookingId, status) => {
    try {
      await axios.put(
        `${API}/bookings/${bookingId}/status?status=${status}`,
        {},
        { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }
      );
      toast.success("Statut mis à jour");
      fetchData();
    } catch (error) {
      toast.error("Erreur lors de la mise à jour");
    }
  };

  const viewPaymentProof = async (payment) => {
    setProofDialog(payment);
    setProofLoading(true);
    setProofImage(null);
    try {
      const res = await axios.get(
        `${API}/payments/${payment.payment_id}/proof`,
        { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }
      );
      setProofImage(res.data.proof_screenshot);
    } catch (error) {
      toast.error("Erreur lors du chargement de la preuve");
    } finally {
      setProofLoading(false);
    }
  };

  const handleConfirmPayment = async (paymentId) => {
    setActionLoading(paymentId);
    try {
      await axios.post(
        `${API}/payments/${paymentId}/owner-confirm`,
        {},
        { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }
      );
      toast.success("Paiement confirmé! Réservation validée.");
      setProofDialog(null);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erreur lors de la confirmation");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectPayment = async (paymentId) => {
    const reason = prompt("Raison du rejet (optionnel):", "Paiement non reçu");
    if (reason === null) return; // User cancelled

    setActionLoading(paymentId);
    try {
      await axios.post(
        `${API}/payments/${paymentId}/owner-reject`,
        { reason: reason || "Paiement non reçu" },
        { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }
      );
      toast.success("Paiement rejeté");
      setProofDialog(null);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erreur lors du rejet");
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F9F8F6]">
        <Loader2 className="w-8 h-8 animate-spin text-[#1A4D2E]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F9F8F6] py-8" data-testid="dashboard-page">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-stone-900 font-['Outfit']">Dashboard</h1>
            <p className="text-stone-500">Gérez vos appartements et réservations</p>
          </div>
          <Dialog open={showAddDialog} onOpenChange={(open) => { setShowAddDialog(open); if (!open) resetForm(); }}>
            <DialogTrigger asChild>
              <Button className="rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90" data-testid="add-apartment-btn">
                <Plus className="w-5 h-5 mr-2" />
                Ajouter un appartement
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-['Outfit']">
                  {editingApartment ? "Modifier l'appartement" : "Ajouter un appartement"}
                </DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 mt-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <Label htmlFor="title">Titre *</Label>
                    <Input
                      id="title"
                      name="title"
                      value={formData.title}
                      onChange={handleChange}
                      placeholder="Appartement Moderne à Bonapriso"
                      className="mt-1"
                      data-testid="apartment-title-input"
                    />
                  </div>
                  <div className="col-span-2">
                    <Label htmlFor="description">Description *</Label>
                    <Textarea
                      id="description"
                      name="description"
                      value={formData.description}
                      onChange={handleChange}
                      placeholder="Décrivez votre appartement..."
                      className="mt-1"
                      rows={4}
                      data-testid="apartment-description-input"
                    />
                  </div>
                  <div>
                    <Label htmlFor="city">Ville *</Label>
                    <Select value={formData.city} onValueChange={(v) => setFormData(prev => ({ ...prev, city: v }))}>
                      <SelectTrigger className="mt-1" data-testid="apartment-city-select">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {cities.map(city => (
                          <SelectItem key={city} value={city}>{city}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="location">Adresse / Quartier *</Label>
                    <Input
                      id="location"
                      name="location"
                      value={formData.location}
                      onChange={handleChange}
                      placeholder="Bonapriso, près du..."
                      className="mt-1"
                      data-testid="apartment-location-input"
                    />
                  </div>
                  <div>
                    <Label htmlFor="price_per_night">Prix par nuit (XAF) *</Label>
                    <Input
                      id="price_per_night"
                      name="price_per_night"
                      type="number"
                      value={formData.price_per_night}
                      onChange={handleChange}
                      placeholder="35000"
                      className="mt-1"
                      data-testid="apartment-price-input"
                    />
                  </div>
                  <div>
                    <Label htmlFor="whatsapp_number">Numéro WhatsApp *</Label>
                    <Input
                      id="whatsapp_number"
                      name="whatsapp_number"
                      value={formData.whatsapp_number}
                      onChange={handleChange}
                      placeholder="+237 6XX XXX XXX"
                      className="mt-1"
                      data-testid="apartment-whatsapp-input"
                    />
                  </div>
                  <div>
                    <Label>Chambres</Label>
                    <Select value={formData.bedrooms} onValueChange={(v) => setFormData(prev => ({ ...prev, bedrooms: v }))}>
                      <SelectTrigger className="mt-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 4, 5, 6].map(num => (
                          <SelectItem key={num} value={num.toString()}>{num}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Salles de bain</Label>
                    <Select value={formData.bathrooms} onValueChange={(v) => setFormData(prev => ({ ...prev, bathrooms: v }))}>
                      <SelectTrigger className="mt-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 4].map(num => (
                          <SelectItem key={num} value={num.toString()}>{num}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Amenities */}
                <div>
                  <Label>Équipements</Label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {amenitiesList.map(amenity => (
                      <button
                        key={amenity}
                        type="button"
                        onClick={() => toggleAmenity(amenity)}
                        className={`px-3 py-1 rounded-full text-sm border transition-colors ${
                          formData.amenities.includes(amenity)
                            ? "bg-[#1A4D2E] text-white border-[#1A4D2E]"
                            : "bg-white text-stone-700 border-stone-200 hover:border-[#1A4D2E]"
                        }`}
                      >
                        {amenity}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Images */}
                <div>
                  <Label>Images</Label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {formData.images.map((img, i) => (
                      <div key={i} className="relative w-20 h-20 rounded-lg overflow-hidden group">
                        <img src={img} alt="" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removeImage(i)}
                          className="absolute top-1 right-1 w-5 h-5 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={addImageUrl}
                      className="w-20 h-20 rounded-lg border-2 border-dashed border-stone-300 flex items-center justify-center text-stone-400 hover:border-[#1A4D2E] hover:text-[#1A4D2E] transition-colors"
                    >
                      <Upload className="w-6 h-6" />
                    </button>
                  </div>
                  <p className="text-xs text-stone-500 mt-1">Ajoutez des URLs d'images</p>
                </div>

                <div className="flex gap-3 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => { setShowAddDialog(false); resetForm(); }}
                    className="flex-1 rounded-full"
                  >
                    Annuler
                  </Button>
                  <Button
                    type="submit"
                    className="flex-1 rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90"
                    data-testid="save-apartment-btn"
                  >
                    {editingApartment ? "Enregistrer" : "Ajouter"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Card className="rounded-2xl border-stone-200">
            <CardContent className="p-6 flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#1A4D2E]/10 flex items-center justify-center">
                <Building className="w-6 h-6 text-[#1A4D2E]" />
              </div>
              <div>
                <p className="text-2xl font-bold text-stone-900">{apartments.length}</p>
                <p className="text-stone-500">Appartements</p>
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-stone-200">
            <CardContent className="p-6 flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#D97757]/10 flex items-center justify-center">
                <Calendar className="w-6 h-6 text-[#D97757]" />
              </div>
              <div>
                <p className="text-2xl font-bold text-stone-900">{bookings.length}</p>
                <p className="text-stone-500">Réservations</p>
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-stone-200">
            <CardContent className="p-6 flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 flex items-center justify-center">
                <Clock className="w-6 h-6 text-amber-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-amber-600">{pendingPayments.length}</p>
                <p className="text-stone-500">Paiements en attente</p>
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-stone-200">
            <CardContent className="p-6 flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-green-100 flex items-center justify-center">
                <CreditCard className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-stone-900">
                  {formatPrice(bookings.filter(b => b.payment_status === 'paid').reduce((sum, b) => sum + b.total_price, 0))}
                </p>
                <p className="text-stone-500">XAF Revenus</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Tabs */}
        <Tabs defaultValue={pendingPayments.length > 0 ? "payments" : "apartments"} className="space-y-6">
          <TabsList className="bg-white rounded-full p-1 border border-stone-200">
            <TabsTrigger value="apartments" className="rounded-full" data-testid="tab-apartments">
              Mes Appartements
            </TabsTrigger>
            <TabsTrigger value="bookings" className="rounded-full" data-testid="tab-bookings">
              Réservations
            </TabsTrigger>
            <TabsTrigger value="payments" className="rounded-full relative" data-testid="tab-payments">
              Paiements
              {pendingPayments.length > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-amber-500 text-white text-xs rounded-full flex items-center justify-center">
                  {pendingPayments.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          {/* Apartments Tab */}
          <TabsContent value="apartments">
            {apartments.length === 0 ? (
              <Card className="rounded-2xl border-stone-200">
                <CardContent className="py-12 text-center">
                  <Building className="w-12 h-12 text-stone-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-stone-900 mb-2">Aucun appartement</h3>
                  <p className="text-stone-500 mb-4">Ajoutez votre premier appartement pour commencer</p>
                  <Button onClick={() => setShowAddDialog(true)} className="rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90">
                    <Plus className="w-5 h-5 mr-2" />
                    Ajouter un appartement
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" data-testid="apartments-list">
                {apartments.map(apartment => (
                  <Card key={apartment.apartment_id} className="rounded-2xl border-stone-200 overflow-hidden">
                    <div className="aspect-video relative">
                      <img
                        src={apartment.images?.[0] || "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=400"}
                        alt={apartment.title}
                        className="w-full h-full object-cover"
                      />
                      <Badge className={`absolute top-3 right-3 ${apartment.is_available ? "bg-green-500" : "bg-red-500"}`}>
                        {apartment.is_available ? "Disponible" : "Indisponible"}
                      </Badge>
                    </div>
                    <CardContent className="p-4">
                      <h3 className="font-semibold text-stone-900 mb-1">{apartment.title}</h3>
                      <p className="text-sm text-stone-500 flex items-center gap-1 mb-2">
                        <MapPin className="w-3 h-3" />
                        {apartment.city}
                      </p>
                      <div className="flex items-center gap-4 text-sm text-stone-600 mb-3">
                        <span className="flex items-center gap-1"><Bed className="w-4 h-4" />{apartment.bedrooms}</span>
                        <span className="flex items-center gap-1"><Bath className="w-4 h-4" />{apartment.bathrooms}</span>
                      </div>
                      <p className="text-lg font-bold text-[#1A4D2E]">{formatPrice(apartment.price_per_night)} XAF/nuit</p>
                      <div className="flex gap-2 mt-4">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate(`/apartments/${apartment.apartment_id}`)}
                          className="flex-1 rounded-full"
                        >
                          <Eye className="w-4 h-4 mr-1" />
                          Voir
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleEdit(apartment)}
                          className="flex-1 rounded-full"
                          data-testid={`edit-apartment-${apartment.apartment_id}`}
                        >
                          <Edit className="w-4 h-4 mr-1" />
                          Modifier
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDelete(apartment.apartment_id)}
                          className="rounded-full text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Bookings Tab */}
          <TabsContent value="bookings">
            {bookings.length === 0 ? (
              <Card className="rounded-2xl border-stone-200">
                <CardContent className="py-12 text-center">
                  <Calendar className="w-12 h-12 text-stone-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-stone-900 mb-2">Aucune réservation</h3>
                  <p className="text-stone-500">Vos réservations apparaîtront ici</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4" data-testid="bookings-list">
                {bookings.map(booking => (
                  <Card key={booking.booking_id} className="rounded-2xl border-stone-200">
                    <CardContent className="p-6">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                          <p className="text-sm text-stone-500 mb-1">Réservation #{booking.booking_id.slice(-8)}</p>
                          <p className="font-semibold text-stone-900">
                            {format(new Date(booking.check_in), "d MMM", { locale: fr })} - {format(new Date(booking.check_out), "d MMM yyyy", { locale: fr })}
                          </p>
                          <p className="text-sm text-stone-600">{booking.guests} voyageur(s)</p>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="text-right">
                            <p className="text-lg font-bold text-[#1A4D2E]">{formatPrice(booking.total_price)} XAF</p>
                            <div className="flex gap-2">
                              <Badge variant={booking.payment_status === 'paid' ? 'default' : booking.payment_status === 'proof_submitted' ? 'outline' : 'secondary'}
                                className={
                                  booking.payment_status === 'paid' ? '' :
                                  booking.payment_status === 'proof_submitted' ? 'border-amber-500 text-amber-600' :
                                  booking.payment_status === 'rejected' ? 'bg-red-100 text-red-600' : ''
                                }
                              >
                                {booking.payment_status === 'paid' ? 'Payé' :
                                 booking.payment_status === 'proof_submitted' ? 'Preuve envoyée' :
                                 booking.payment_status === 'rejected' ? 'Rejeté' :
                                 'En attente'}
                              </Badge>
                              <Badge variant={booking.status === 'confirmed' ? 'default' : 'secondary'}>
                                {booking.status === 'confirmed' ? 'Confirmé' : booking.status === 'cancelled' ? 'Annulé' : 'En attente'}
                              </Badge>
                            </div>
                          </div>
                          {booking.status === 'pending' && booking.payment_status !== 'proof_submitted' && (
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                onClick={() => updateBookingStatus(booking.booking_id, 'confirmed')}
                                className="rounded-full bg-green-600 hover:bg-green-700"
                              >
                                Confirmer
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => updateBookingStatus(booking.booking_id, 'cancelled')}
                                className="rounded-full text-red-600"
                              >
                                Annuler
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Payments Tab (NEW) */}
          <TabsContent value="payments">
            {pendingPayments.length === 0 ? (
              <Card className="rounded-2xl border-stone-200">
                <CardContent className="py-12 text-center">
                  <CheckCircle className="w-12 h-12 text-green-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-stone-900 mb-2">Aucun paiement en attente</h3>
                  <p className="text-stone-500">Tous les paiements ont été traités</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4" data-testid="payments-list">
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium text-amber-800">Paiements en attente de votre confirmation</p>
                    <p className="text-sm text-amber-700">
                      Vérifiez que vous avez bien reçu le transfert Mobile Money avant de confirmer.
                    </p>
                  </div>
                </div>

                {pendingPayments.map(payment => (
                  <Card key={payment.payment_id} className="rounded-2xl border-amber-200 border-2">
                    <CardContent className="p-6">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                              payment.method === "orange_money" ? "bg-[#FF6600]" : "bg-[#FFCC00]"
                            }`}>
                              <Smartphone className={`w-4 h-4 ${payment.method === "mtn_momo" ? "text-stone-900" : "text-white"}`} />
                            </div>
                            <span className="font-medium text-stone-900">
                              {payment.method === "orange_money" ? "Orange Money" : "MTN Mobile Money"}
                            </span>
                            <Badge variant="outline" className="border-amber-500 text-amber-600">
                              En attente
                            </Badge>
                          </div>
                          <p className="text-sm text-stone-500 mb-1">
                            Réf: <span className="font-mono">{payment.reference}</span>
                          </p>
                          <p className="text-sm text-stone-500">
                            Reçu le {payment.proof_submitted_at ?
                              format(new Date(payment.proof_submitted_at), "d MMM yyyy 'à' HH:mm", { locale: fr }) :
                              "date inconnue"
                            }
                          </p>
                          {payment.transaction_id && (
                            <p className="text-sm text-stone-500">
                              ID Transaction: <span className="font-mono">{payment.transaction_id}</span>
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-4">
                          <p className="text-xl font-bold text-stone-900">{formatPrice(payment.amount)} XAF</p>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => viewPaymentProof(payment)}
                              className="rounded-full"
                            >
                              <ImageIcon className="w-4 h-4 mr-1" />
                              Voir preuve
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => handleConfirmPayment(payment.payment_id)}
                              className="rounded-full bg-green-600 hover:bg-green-700"
                              disabled={actionLoading === payment.payment_id}
                            >
                              {actionLoading === payment.payment_id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <>
                                  <CheckCircle className="w-4 h-4 mr-1" />
                                  Confirmer
                                </>
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleRejectPayment(payment.payment_id)}
                              className="rounded-full text-red-600 hover:bg-red-50"
                              disabled={actionLoading === payment.payment_id}
                            >
                              <XCircle className="w-4 h-4 mr-1" />
                              Rejeter
                            </Button>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Payment Proof Dialog */}
      <Dialog open={!!proofDialog} onOpenChange={(open) => { if (!open) { setProofDialog(null); setProofImage(null); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-['Outfit']">Preuve de paiement</DialogTitle>
          </DialogHeader>
          {proofDialog && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-stone-500">Méthode</p>
                  <p className="font-medium">{proofDialog.method === "orange_money" ? "Orange Money" : "MTN MoMo"}</p>
                </div>
                <div>
                  <p className="text-stone-500">Montant</p>
                  <p className="font-medium">{formatPrice(proofDialog.amount)} XAF</p>
                </div>
                <div>
                  <p className="text-stone-500">Référence</p>
                  <p className="font-mono font-medium">{proofDialog.reference}</p>
                </div>
                {proofDialog.transaction_id && (
                  <div>
                    <p className="text-stone-500">ID Transaction</p>
                    <p className="font-mono font-medium">{proofDialog.transaction_id}</p>
                  </div>
                )}
              </div>

              {/* Screenshot */}
              <div className="border rounded-xl overflow-hidden">
                {proofLoading ? (
                  <div className="h-64 flex items-center justify-center bg-stone-50">
                    <Loader2 className="w-8 h-8 animate-spin text-stone-400" />
                  </div>
                ) : proofImage ? (
                  <img src={proofImage} alt="Preuve de paiement" className="w-full max-h-96 object-contain bg-stone-50" />
                ) : (
                  <div className="h-64 flex items-center justify-center bg-stone-50 text-stone-400">
                    <p>Aucune image disponible</p>
                  </div>
                )}
              </div>

              <div className="flex gap-3">
                <Button
                  onClick={() => handleConfirmPayment(proofDialog.payment_id)}
                  className="flex-1 rounded-full bg-green-600 hover:bg-green-700"
                  disabled={actionLoading === proofDialog.payment_id}
                >
                  {actionLoading === proofDialog.payment_id ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  ) : (
                    <CheckCircle className="w-4 h-4 mr-2" />
                  )}
                  Confirmer le paiement
                </Button>
                <Button
                  onClick={() => handleRejectPayment(proofDialog.payment_id)}
                  variant="outline"
                  className="flex-1 rounded-full text-red-600 hover:bg-red-50"
                  disabled={actionLoading === proofDialog.payment_id}
                >
                  <XCircle className="w-4 h-4 mr-2" />
                  Rejeter
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
