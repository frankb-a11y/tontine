import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "../App";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { toast } from "sonner";
import {
  User,
  Mail,
  Phone,
  Users,
  Loader2,
  TrendingUp,
  ShieldCheck
} from "lucide-react";

export const ProfilePage = () => {
  const { user, logout, token } = useAuth();
  const navigate = useNavigate();
  const [tontines, setTontines] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTontines = async () => {
      try {
        const response = await axios.get(`${API}/tontines`, {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true
        });
        setTontines(response.data);
      } catch (error) {
        console.error("Error fetching tontines:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchTontines();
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
                <div className="flex items-center gap-2 mt-3">
                  {user?.kyc_status === "verified" && (
                    <Badge className="bg-green-600">
                      <ShieldCheck className="w-3 h-3 mr-1" />
                      KYC Vérifié
                    </Badge>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                {user?.kyc_status !== "verified" && (
                  <Button
                    onClick={() => navigate("/kyc")}
                    className="rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90"
                  >
                    <ShieldCheck className="w-4 h-4 mr-2" />
                    Vérifier KYC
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

        {/* Tontine Memberships */}
        <Card className="rounded-2xl border-stone-200">
          <CardHeader>
            <CardTitle className="font-['Outfit']">Mes Tontines</CardTitle>
          </CardHeader>
          <CardContent>
            {tontines.length === 0 ? (
              <div className="text-center py-12">
                <Users className="w-12 h-12 text-stone-400 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-stone-900 mb-2">Aucune tontine</h3>
                <p className="text-stone-500 mb-4">Vous n'avez pas encore rejoint de tontine</p>
                <Button
                  onClick={() => navigate("/tontine")}
                  className="rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90"
                >
                  Explorer les tontines
                </Button>
              </div>
            ) : (
              <div className="space-y-4" data-testid="user-tontines-list">
                {tontines.map(tontine => (
                  <div
                    key={tontine.tontine_id}
                    className="flex flex-col md:flex-row md:items-center justify-between p-4 bg-stone-50 rounded-xl gap-4"
                  >
                    <div>
                      <p className="font-semibold text-stone-900 flex items-center gap-2">
                        <Users className="w-4 h-4 text-[#1A4D2E]" />
                        {tontine.name}
                      </p>
                      <p className="text-sm text-stone-600 mt-1">
                        {tontine.members?.length || 0} membre(s) · Cycle: {tontine.cycle || "mensuel"}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-lg font-bold text-[#1A4D2E]">
                          {formatPrice(tontine.contribution_amount || 0)} XAF
                        </p>
                        <Badge variant={tontine.status === 'active' ? 'default' : 'secondary'}>
                          {tontine.status === 'active' ? 'Actif' : 'En attente'}
                        </Badge>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/tontine/${tontine.tontine_id}`)}
                        className="rounded-full"
                      >
                        Voir détails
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
