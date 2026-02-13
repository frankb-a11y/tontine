import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "../App";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Badge } from "../components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { toast } from "sonner";
import {
  Plus, Users, Calendar, CreditCard, Loader2, ArrowRight, Shield, Star,
  TrendingUp, Copy, UserPlus
} from "lucide-react";

export const TontinePage = () => {
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const [tontines, setTontines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [myScore, setMyScore] = useState(null);
  const [form, setForm] = useState({
    name: "", description: "", contribution_amount: "",
    frequency: "monthly", max_members: "10", start_date: "",
    rules: "", draw_method: "sequential"
  });

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      const [tRes, sRes] = await Promise.all([
        axios.get(`${API}/tontine/my-tontines`, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }),
        axios.get(`${API}/tontine/score/me`, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }).catch(() => ({ data: null }))
      ]);
      setTontines(tRes.data);
      setMyScore(sRes.data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.name || !form.contribution_amount || !form.start_date) {
      toast.error("Remplissez les champs obligatoires"); return;
    }
    try {
      const res = await axios.post(`${API}/tontine/create`, {
        ...form,
        contribution_amount: parseFloat(form.contribution_amount),
        max_members: parseInt(form.max_members)
      }, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true });
      toast.success("Tontine créée!");
      setShowCreate(false);
      setForm({ name: "", description: "", contribution_amount: "", frequency: "monthly", max_members: "10", start_date: "", rules: "", draw_method: "sequential" });
      fetchData();
      navigate(`/tontine/${res.data.tontine_id}`);
    } catch (err) { toast.error(err.response?.data?.detail || "Erreur"); }
  };

  const handleJoin = async () => {
    if (!inviteCode.trim()) { toast.error("Entrez un code d'invitation"); return; }
    setJoining(true);
    try {
      const res = await axios.post(`${API}/tontine/join/${inviteCode.trim()}`, {}, {
        headers: { Authorization: `Bearer ${token}` }, withCredentials: true
      });
      toast.success(res.data.message);
      setShowJoin(false);
      setInviteCode("");
      fetchData();
      navigate(`/tontine/${res.data.tontine_id}`);
    } catch (err) { toast.error(err.response?.data?.detail || "Code invalide"); }
    finally { setJoining(false); }
  };

  const formatPrice = (p) => new Intl.NumberFormat('fr-CM').format(p);
  const freqLabel = { weekly: "Hebdomadaire", biweekly: "Bi-mensuelle", monthly: "Mensuelle" };
  const statusColor = { recruiting: "bg-blue-500", active: "bg-green-500", completed: "bg-stone-500", cancelled: "bg-red-500" };
  const statusLabel = { recruiting: "Recrutement", active: "Active", completed: "Terminée", cancelled: "Annulée" };

  const getScoreColor = (score) => {
    if (score >= 750) return "text-green-600";
    if (score >= 500) return "text-amber-600";
    return "text-red-600";
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-[#F9F8F6]"><Loader2 className="w-8 h-8 animate-spin text-[#1A4D2E]" /></div>;

  return (
    <div className="min-h-screen bg-[#F9F8F6] py-8">
      <div className="max-w-6xl mx-auto px-4 md:px-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-stone-900 font-['Outfit']">Mes Tontines</h1>
            <p className="text-stone-500">Gérez vos tontines et cotisations</p>
          </div>
          <div className="flex gap-3">
            <Dialog open={showJoin} onOpenChange={setShowJoin}>
              <DialogTrigger asChild>
                <Button variant="outline" className="rounded-full"><UserPlus className="w-4 h-4 mr-2" />Rejoindre</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle className="font-['Outfit']">Rejoindre une tontine</DialogTitle></DialogHeader>
                <div className="space-y-4 mt-4">
                  <div>
                    <Label>Code d'invitation</Label>
                    <Input value={inviteCode} onChange={e => setInviteCode(e.target.value)} placeholder="Ex: A1B2C3D4" className="mt-1 font-mono uppercase" />
                  </div>
                  <Button onClick={handleJoin} disabled={joining} className="w-full rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90">
                    {joining ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <UserPlus className="w-4 h-4 mr-2" />}
                    Rejoindre
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
            <Dialog open={showCreate} onOpenChange={setShowCreate}>
              <DialogTrigger asChild>
                <Button className="rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90"><Plus className="w-4 h-4 mr-2" />Créer une tontine</Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader><DialogTitle className="font-['Outfit']">Nouvelle tontine</DialogTitle></DialogHeader>
                <form onSubmit={handleCreate} className="space-y-4 mt-4">
                  <div><Label>Nom *</Label><Input value={form.name} onChange={e => setForm(f => ({...f, name: e.target.value}))} placeholder="Ex: Tontine des amis" className="mt-1" /></div>
                  <div><Label>Description</Label><Textarea value={form.description} onChange={e => setForm(f => ({...f, description: e.target.value}))} placeholder="Objectif de la tontine..." className="mt-1" rows={2} /></div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Cotisation (XAF) *</Label><Input type="number" value={form.contribution_amount} onChange={e => setForm(f => ({...f, contribution_amount: e.target.value}))} placeholder="10000" className="mt-1" /></div>
                    <div><Label>Membres max</Label><Input type="number" value={form.max_members} onChange={e => setForm(f => ({...f, max_members: e.target.value}))} className="mt-1" /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Fréquence</Label>
                      <Select value={form.frequency} onValueChange={v => setForm(f => ({...f, frequency: v}))}>
                        <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="weekly">Hebdomadaire</SelectItem>
                          <SelectItem value="biweekly">Bi-mensuelle</SelectItem>
                          <SelectItem value="monthly">Mensuelle</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>Tirage</Label>
                      <Select value={form.draw_method} onValueChange={v => setForm(f => ({...f, draw_method: v}))}>
                        <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="sequential">Séquentiel</SelectItem>
                          <SelectItem value="random">Aléatoire</SelectItem>
                          <SelectItem value="auction">Par score</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div><Label>Date de début *</Label><Input type="date" value={form.start_date} onChange={e => setForm(f => ({...f, start_date: e.target.value}))} className="mt-1" /></div>
                  <div><Label>Règles</Label><Textarea value={form.rules} onChange={e => setForm(f => ({...f, rules: e.target.value}))} placeholder="Règles internes..." className="mt-1" rows={2} /></div>
                  <Button type="submit" className="w-full rounded-full bg-[#D97757] hover:bg-[#D97757]/90">Créer la tontine</Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* TontineScore Card */}
        {myScore && (
          <Card className="rounded-2xl border-stone-200 mb-8">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#1A4D2E] to-[#D97757] flex items-center justify-center">
                    <Shield className="w-7 h-7 text-white" />
                  </div>
                  <div>
                    <p className="text-sm text-stone-500">Votre TontineScore</p>
                    <p className={`text-3xl font-bold ${getScoreColor(myScore.score)}`}>{myScore.score}<span className="text-sm text-stone-400 ml-1">/ 1000</span></p>
                  </div>
                </div>
                <div className="text-right">
                  <Badge className={`${myScore.score >= 750 ? "bg-green-500" : myScore.score >= 500 ? "bg-amber-500" : "bg-red-500"}`}>{myScore.level}</Badge>
                  <p className="text-xs text-stone-500 mt-1">{myScore.total_tontines} tontine(s) | {myScore.total_contributions} cotisation(s)</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Tontine list */}
        {tontines.length === 0 ? (
          <Card className="rounded-2xl border-stone-200">
            <CardContent className="py-16 text-center">
              <Users className="w-16 h-16 text-stone-300 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-stone-900 mb-2 font-['Outfit']">Aucune tontine</h3>
              <p className="text-stone-500 mb-6 max-w-md mx-auto">
                Créez votre première tontine ou rejoignez-en une avec un code d'invitation.
              </p>
              <div className="flex gap-3 justify-center">
                <Button variant="outline" onClick={() => setShowJoin(true)} className="rounded-full"><UserPlus className="w-4 h-4 mr-2" />Rejoindre</Button>
                <Button onClick={() => setShowCreate(true)} className="rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90"><Plus className="w-4 h-4 mr-2" />Créer</Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {tontines.map(t => (
              <Card key={t.tontine_id} className="rounded-2xl border-stone-200 hover:shadow-lg transition-shadow cursor-pointer" onClick={() => navigate(`/tontine/${t.tontine_id}`)}>
                <CardContent className="p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h3 className="font-semibold text-lg text-stone-900">{t.name}</h3>
                      <p className="text-sm text-stone-500">{freqLabel[t.frequency]}</p>
                    </div>
                    <Badge className={statusColor[t.status]}>{statusLabel[t.status]}</Badge>
                  </div>
                  {t.my_role === "organizer" && <Badge variant="outline" className="mb-3 border-[#D97757] text-[#D97757]">Organisateur</Badge>}
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between text-stone-600">
                      <span className="flex items-center gap-2"><CreditCard className="w-4 h-4" />Cotisation</span>
                      <span className="font-semibold text-stone-900">{formatPrice(t.contribution_amount)} XAF</span>
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span className="flex items-center gap-2"><Users className="w-4 h-4" />Membres</span>
                      <span className="font-semibold text-stone-900">{t.current_members}/{t.max_members}</span>
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span className="flex items-center gap-2"><TrendingUp className="w-4 h-4" />Cycle</span>
                      <span className="font-semibold text-stone-900">{t.current_cycle}/{t.total_cycles}</span>
                    </div>
                  </div>
                  <div className="mt-4 pt-4 border-t border-stone-200">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-stone-500">Pot par tour</span>
                      <span className="font-bold text-[#1A4D2E]">{formatPrice(t.contribution_amount * (t.current_members - 1))} XAF</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
