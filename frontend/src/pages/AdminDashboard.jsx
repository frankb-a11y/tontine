import { useState, useEffect } from "react";
import axios from "axios";
import { API, useAuth } from "../App";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Badge } from "../components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { toast } from "sonner";
import {
  Users,
  Building,
  Car,
  Calendar,
  CreditCard,
  ShieldCheck,
  Loader2,
  CheckCircle,
  XCircle,
  Eye
} from "lucide-react";

export const AdminDashboard = () => {
  const { token } = useAuth();
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [pendingKYC, setPendingKYC] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedKYC, setSelectedKYC] = useState(null);
  const [kycDetail, setKycDetail] = useState(null);
  const [showKYCDialog, setShowKYCDialog] = useState(false);

  const fetchData = async () => {
    try {
      const [statsRes, usersRes, kycRes] = await Promise.all([
        axios.get(`${API}/admin/stats`, {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true
        }),
        axios.get(`${API}/admin/users?limit=100`, {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true
        }),
        axios.get(`${API}/admin/kyc/pending`, {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true
        })
      ]);
      setStats(statsRes.data);
      setUsers(usersRes.data.users);
      setPendingKYC(kycRes.data);
    } catch (error) {
      console.error("Error fetching admin data:", error);
      toast.error("Erreur de chargement des données");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const formatPrice = (price) => {
    return new Intl.NumberFormat('fr-CM', { style: 'decimal' }).format(price);
  };

  const viewKYCDetail = async (kycId) => {
    try {
      const response = await axios.get(`${API}/admin/kyc/${kycId}`, {
        headers: { Authorization: `Bearer ${token}` },
        withCredentials: true
      });
      setKycDetail(response.data);
      setSelectedKYC(kycId);
      setShowKYCDialog(true);
    } catch (error) {
      toast.error("Erreur lors du chargement des détails KYC");
    }
  };

  const handleKYCAction = async (kycId, action, reason = "") => {
    try {
      if (action === "approve") {
        await axios.post(
          `${API}/admin/kyc/${kycId}/approve`,
          {},
          { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }
        );
        toast.success("KYC approuvé");
      } else {
        await axios.post(
          `${API}/admin/kyc/${kycId}/reject`,
          { reason },
          { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }
        );
        toast.success("KYC rejeté");
      }
      setShowKYCDialog(false);
      fetchData();
    } catch (error) {
      toast.error("Erreur lors de l'action KYC");
    }
  };

  const updateUserRole = async (userId, newRole) => {
    try {
      await axios.put(
        `${API}/admin/users/${userId}/role`,
        { role: newRole },
        { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }
      );
      toast.success("Rôle mis à jour");
      fetchData();
    } catch (error) {
      toast.error("Erreur lors de la mise à jour du rôle");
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
    <div className="min-h-screen bg-[#F9F8F6] py-8" data-testid="admin-dashboard">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-stone-900 font-['Outfit'] flex items-center gap-3">
            <ShieldCheck className="w-8 h-8 text-[#D97757]" />
            Administration
          </h1>
          <p className="text-stone-500">Gérez les utilisateurs, vérifications KYC et statistiques</p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 mb-8">
          <Card className="rounded-xl border-stone-200">
            <CardContent className="p-4 text-center">
              <Users className="w-6 h-6 mx-auto text-[#1A4D2E] mb-2" />
              <p className="text-2xl font-bold text-stone-900">{stats?.total_users || 0}</p>
              <p className="text-xs text-stone-500">Utilisateurs</p>
            </CardContent>
          </Card>
          <Card className="rounded-xl border-stone-200">
            <CardContent className="p-4 text-center">
              <Users className="w-6 h-6 mx-auto text-[#D97757] mb-2" />
              <p className="text-2xl font-bold text-stone-900">{stats?.total_owners || 0}</p>
              <p className="text-xs text-stone-500">Propriétaires</p>
            </CardContent>
          </Card>
          <Card className="rounded-xl border-stone-200">
            <CardContent className="p-4 text-center">
              <Building className="w-6 h-6 mx-auto text-blue-600 mb-2" />
              <p className="text-2xl font-bold text-stone-900">{stats?.total_apartments || 0}</p>
              <p className="text-xs text-stone-500">Appartements</p>
            </CardContent>
          </Card>
          <Card className="rounded-xl border-stone-200">
            <CardContent className="p-4 text-center">
              <Car className="w-6 h-6 mx-auto text-purple-600 mb-2" />
              <p className="text-2xl font-bold text-stone-900">{stats?.total_cars || 0}</p>
              <p className="text-xs text-stone-500">Voitures</p>
            </CardContent>
          </Card>
          <Card className="rounded-xl border-stone-200">
            <CardContent className="p-4 text-center">
              <Calendar className="w-6 h-6 mx-auto text-green-600 mb-2" />
              <p className="text-2xl font-bold text-stone-900">{stats?.total_bookings || 0}</p>
              <p className="text-xs text-stone-500">Réservations</p>
            </CardContent>
          </Card>
          <Card className="rounded-xl border-stone-200">
            <CardContent className="p-4 text-center">
              <CreditCard className="w-6 h-6 mx-auto text-yellow-600 mb-2" />
              <p className="text-2xl font-bold text-stone-900">{formatPrice(stats?.total_commissions || 0)}</p>
              <p className="text-xs text-stone-500">Commissions XAF</p>
            </CardContent>
          </Card>
          <Card className="rounded-xl border-stone-200 bg-yellow-50">
            <CardContent className="p-4 text-center">
              <ShieldCheck className="w-6 h-6 mx-auto text-yellow-600 mb-2" />
              <p className="text-2xl font-bold text-yellow-700">{stats?.pending_kyc || 0}</p>
              <p className="text-xs text-yellow-600">KYC en attente</p>
            </CardContent>
          </Card>
        </div>

        {/* Tabs */}
        <Tabs defaultValue="kyc" className="space-y-6">
          <TabsList className="bg-white rounded-full p-1 border border-stone-200">
            <TabsTrigger value="kyc" className="rounded-full">
              Vérifications KYC
              {pendingKYC.length > 0 && (
                <Badge className="ml-2 bg-yellow-500">{pendingKYC.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="users" className="rounded-full">Utilisateurs</TabsTrigger>
          </TabsList>

          <TabsContent value="kyc">
            {pendingKYC.length === 0 ? (
              <Card className="rounded-2xl border-stone-200">
                <CardContent className="py-12 text-center">
                  <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-stone-900 mb-2">Aucune vérification en attente</h3>
                  <p className="text-stone-500">Toutes les demandes KYC ont été traitées</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {pendingKYC.map((kyc) => (
                  <Card key={kyc.kyc_id} className="rounded-xl border-stone-200">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-stone-900">KYC #{kyc.kyc_id.slice(-8)}</p>
                          <p className="text-sm text-stone-500">User: {kyc.user_id}</p>
                          <p className="text-xs text-stone-400">Soumis le {new Date(kyc.submitted_at).toLocaleDateString('fr-FR')}</p>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => viewKYCDetail(kyc.kyc_id)}
                            className="rounded-full"
                          >
                            <Eye className="w-4 h-4 mr-1" />
                            Voir
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="users">
            <Card className="rounded-2xl border-stone-200">
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-stone-50 border-b border-stone-200">
                      <tr>
                        <th className="px-4 py-3 text-left text-sm font-medium text-stone-600">Utilisateur</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-stone-600">Email</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-stone-600">Rôle</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-stone-600">KYC</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-stone-600">Inscrit le</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {users.map((user) => (
                        <tr key={user.user_id} className="hover:bg-stone-50">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-[#1A4D2E] flex items-center justify-center text-white text-sm">
                                {user.name?.charAt(0).toUpperCase()}
                              </div>
                              <span className="font-medium text-stone-900">{user.name}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-stone-600">{user.email}</td>
                          <td className="px-4 py-3">
                            <Select
                              value={user.role}
                              onValueChange={(value) => updateUserRole(user.user_id, value)}
                            >
                              <SelectTrigger className="w-28 h-8">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="client">Client</SelectItem>
                                <SelectItem value="owner">Owner</SelectItem>
                                <SelectItem value="admin">Admin</SelectItem>
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={
                              user.kyc_status === "verified" ? "default" :
                              user.kyc_status === "pending" ? "secondary" :
                              "outline"
                            }>
                              {user.kyc_status === "verified" ? "Vérifié" :
                               user.kyc_status === "pending" ? "En cours" :
                               user.kyc_status === "rejected" ? "Rejeté" : "Non soumis"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-stone-500 text-sm">
                            {new Date(user.created_at).toLocaleDateString('fr-FR')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* KYC Detail Dialog */}
        <Dialog open={showKYCDialog} onOpenChange={setShowKYCDialog}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Vérification KYC - {kycDetail?.user?.name}</DialogTitle>
            </DialogHeader>
            {kycDetail && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm font-medium text-stone-600 mb-2">Carte d'identité (Recto)</p>
                    <img
                      src={kycDetail.kyc.id_card_front}
                      alt="ID Front"
                      className="w-full rounded-lg border"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-stone-600 mb-2">Carte d'identité (Verso)</p>
                    <img
                      src={kycDetail.kyc.id_card_back}
                      alt="ID Back"
                      className="w-full rounded-lg border"
                    />
                  </div>
                </div>
                <div>
                  <p className="text-sm font-medium text-stone-600 mb-2">Selfie</p>
                  <img
                    src={kycDetail.kyc.selfie}
                    alt="Selfie"
                    className="max-w-xs mx-auto rounded-lg border"
                  />
                </div>
                <div className="bg-stone-50 rounded-xl p-4">
                  <p className="text-sm font-medium text-stone-700 mb-2">Informations utilisateur</p>
                  <p><strong>Nom:</strong> {kycDetail.user?.name}</p>
                  <p><strong>Email:</strong> {kycDetail.user?.email}</p>
                  <p><strong>Téléphone:</strong> {kycDetail.user?.phone || "Non renseigné"}</p>
                </div>
                <div className="flex gap-3">
                  <Button
                    onClick={() => handleKYCAction(selectedKYC, "approve")}
                    className="flex-1 rounded-full bg-green-600 hover:bg-green-700"
                  >
                    <CheckCircle className="w-4 h-4 mr-2" />
                    Approuver
                  </Button>
                  <Button
                    onClick={() => handleKYCAction(selectedKYC, "reject", "Documents non conformes")}
                    variant="outline"
                    className="flex-1 rounded-full text-red-600 border-red-300 hover:bg-red-50"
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
    </div>
  );
};
