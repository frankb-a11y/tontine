import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "../App";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { toast } from "sonner";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  User,
  Mail,
  Phone,
  Calendar,
  MapPin,
  Loader2,
  Building
} from "lucide-react";

export const ProfilePage = () => {
  const { user, logout, token } = useAuth();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchBookings = async () => {
      try {
        const response = await axios.get(`${API}/bookings`, {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true
        });
        setBookings(response.data);
      } catch (error) {
        console.error("Error fetching bookings:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchBookings();
  }, [token]);

  const formatPrice = (price) => {
    return new Intl.NumberFormat('fr-CM', { style: 'decimal' }).format(price);
  };

  const handleLogout = async () => {
    await logout();
    navigate("/");
    toast.success("Déconnexion réussie");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F9F8F6]">
        <Loader2 className="w-8 h-8 animate-spin text-[#1A4D2E]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F9F8F6] py-8" data-testid="profile-page">
      <div className="max-w-4xl mx-auto px-4 md:px-8">
        {/* Profile Header */}
        <Card className="rounded-2xl border-stone-200 mb-8">
          <CardContent className="p-8">
            <div className="flex flex-col md:flex-row items-center gap-6">
              {/* Avatar */}
              <div className="relative">
                {user?.picture ? (
                  <img
                    src={user.picture}
                    alt={user.name}
                    className="w-24 h-24 rounded-full object-cover border-4 border-white shadow-lg"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full bg-[#1A4D2E] flex items-center justify-center text-white text-3xl font-semibold border-4 border-white shadow-lg">
                    {user?.name?.charAt(0).toUpperCase()}
                  </div>
                )}
                {user?.is_owner && (
                  <div className="absolute -bottom-1 -right-1 w-8 h-8 bg-[#D97757] rounded-full flex items-center justify-center">
                    <Building className="w-4 h-4 text-white" />
                  </div>
                )}
              </div>

              {/* Info */}
              <div className="flex-1 text-center md:text-left">
                <h1 className="text-2xl font-bold text-stone-900 font-['Outfit']" data-testid="profile-name">
                  {user?.name}
                </h1>
                <div className="flex flex-col md:flex-row items-center gap-4 mt-2 text-stone-600">
                  <span className="flex items-center gap-1">
                    <Mail className="w-4 h-4" />
                    {user?.email}
                  </span>
                  {user?.phone && (
                    <span className="flex items-center gap-1">
                      <Phone className="w-4 h-4" />
                      {user.phone}
                    </span>
                  )}
                </div>
                {user?.is_owner && (
                  <Badge className="mt-3 bg-[#1A4D2E]">Propriétaire</Badge>
                )}
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                {user?.is_owner && (
                  <Button
                    onClick={() => navigate("/dashboard")}
                    className="rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90"
                  >
                    Dashboard
                  </Button>
                )}
                <Button
                  onClick={handleLogout}
                  variant="outline"
                  className="rounded-full"
                  data-testid="logout-btn"
                >
                  Déconnexion
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Bookings */}
        <Card className="rounded-2xl border-stone-200">
          <CardHeader>
            <CardTitle className="font-['Outfit']">Mes Réservations</CardTitle>
          </CardHeader>
          <CardContent>
            {bookings.length === 0 ? (
              <div className="text-center py-12">
                <Calendar className="w-12 h-12 text-stone-400 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-stone-900 mb-2">Aucune réservation</h3>
                <p className="text-stone-500 mb-4">Vous n'avez pas encore effectué de réservation</p>
                <Button
                  onClick={() => navigate("/apartments")}
                  className="rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90"
                >
                  Explorer les appartements
                </Button>
              </div>
            ) : (
              <div className="space-y-4" data-testid="user-bookings-list">
                {bookings.map(booking => (
                  <div
                    key={booking.booking_id}
                    className="flex flex-col md:flex-row md:items-center justify-between p-4 bg-stone-50 rounded-xl gap-4"
                  >
                    <div>
                      <p className="text-sm text-stone-500 mb-1">
                        Réservation #{booking.booking_id.slice(-8)}
                      </p>
                      <p className="font-semibold text-stone-900 flex items-center gap-2">
                        <Calendar className="w-4 h-4" />
                        {format(new Date(booking.check_in), "d MMM", { locale: fr })} - {format(new Date(booking.check_out), "d MMM yyyy", { locale: fr })}
                      </p>
                      <p className="text-sm text-stone-600 mt-1">
                        {booking.guests} voyageur(s)
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-lg font-bold text-[#1A4D2E]">
                          {formatPrice(booking.total_price)} XAF
                        </p>
                        <div className="flex gap-2 mt-1">
                          <Badge variant={booking.payment_status === 'paid' ? 'default' : 'secondary'}>
                            {booking.payment_status === 'paid' ? 'Payé' : 'En attente'}
                          </Badge>
                          <Badge 
                            variant={
                              booking.status === 'confirmed' ? 'default' : 
                              booking.status === 'cancelled' ? 'destructive' : 'secondary'
                            }
                          >
                            {booking.status === 'confirmed' ? 'Confirmé' : 
                             booking.status === 'cancelled' ? 'Annulé' : 'En attente'}
                          </Badge>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/apartments/${booking.apartment_id}`)}
                        className="rounded-full"
                      >
                        Voir l'appartement
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
