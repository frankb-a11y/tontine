import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "../App";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Badge } from "../components/ui/badge";
import { RadioGroup, RadioGroupItem } from "../components/ui/radio-group";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { toast } from "sonner";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  Users, Calendar, CreditCard, Loader2, ArrowLeft, Shield, Copy, Phone, Smartphone,
  CheckCircle, XCircle, Clock, Send, MessageCircle, Trophy, AlertTriangle,
  Shuffle, Upload, Image as ImageIcon, User
} from "lucide-react";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

export const TontineDetailPage = () => {
  const { tontineId } = useParams();
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const chatEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const wsRef = useRef(null);

  const [tontine, setTontine] = useState(null);
  const [contributions, setContributions] = useState([]);
  const [schedule, setSchedule] = useState(null);
  const [messages, setMessages] = useState([]);
  const [chatMsg, setChatMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");

  // Contribution flow
  const [showContribute, setShowContribute] = useState(false);
  const [payMethod, setPayMethod] = useState("orange_money");
  const [contribInfo, setContribInfo] = useState(null);
  const [contribStep, setContribStep] = useState(1); // 1=choose, 2=instructions, 3=proof
  const [proofImg, setProofImg] = useState(null);
  const [txnId, setTxnId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Proof viewing
  const [viewProof, setViewProof] = useState(null);
  const [proofData, setProofData] = useState(null);

  const formatPrice = (p) => new Intl.NumberFormat('fr-CM').format(p);
  const copy = (t) => navigator.clipboard.writeText(t).then(() => toast.success("Copié!"));

  useEffect(() => { fetchAll(); }, [tontineId]);

  useEffect(() => {
    if (tontine?.is_member && token) {
      const wsUrl = `${BACKEND_URL.replace('http', 'ws')}/ws/chat/${tontineId}?token=${token}`;
      const ws = new WebSocket(wsUrl);
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data);
        if (msg.type === "group") setMessages(prev => [...prev, msg]);
      };
      ws.onerror = () => {};
      wsRef.current = ws;
      return () => ws.close();
    }
  }, [tontine?.is_member, token, tontineId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const fetchAll = async () => {
    try {
      const [tRes, cRes, sRes, mRes] = await Promise.all([
        axios.get(`${API}/tontine/${tontineId}`, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }),
        axios.get(`${API}/tontine/${tontineId}/contributions`, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }).catch(() => ({ data: [] })),
        axios.get(`${API}/tontine/${tontineId}/schedule`, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }).catch(() => ({ data: null })),
        axios.get(`${API}/tontine/${tontineId}/messages?limit=100`, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true }).catch(() => ({ data: [] }))
      ]);
      setTontine(tRes.data);
      setContributions(cRes.data);
      setSchedule(sRes.data);
      setMessages(mRes.data);
    } catch (e) { toast.error("Erreur de chargement"); }
    finally { setLoading(false); }
  };

  const sendChat = () => {
    if (!chatMsg.trim()) return;
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ content: chatMsg }));
      setChatMsg("");
    } else {
      axios.post(`${API}/tontine/${tontineId}/messages`, { content: chatMsg }, {
        headers: { Authorization: `Bearer ${token}` }, withCredentials: true
      }).then(res => { setMessages(prev => [...prev, res.data]); setChatMsg(""); })
      .catch(() => toast.error("Erreur envoi"));
    }
  };

  const handleDraw = async () => {
    try {
      const res = await axios.post(`${API}/tontine/${tontineId}/draw`, {}, {
        headers: { Authorization: `Bearer ${token}` }, withCredentials: true
      });
      toast.success(res.data.message);
      fetchAll();
    } catch (err) { toast.error(err.response?.data?.detail || "Erreur tirage"); }
  };

  const handlePenalties = async () => {
    try {
      const res = await axios.post(`${API}/tontine/${tontineId}/penalties/check`, {}, {
        headers: { Authorization: `Bearer ${token}` }, withCredentials: true
      });
      if (res.data.penalties.length === 0) toast.success("Tous les membres sont à jour!");
      else toast.warning(`${res.data.penalties.length} membre(s) pénalisé(s)`);
      fetchAll();
    } catch (err) { toast.error(err.response?.data?.detail || "Erreur"); }
  };

  const startContribute = async () => {
    setSubmitting(true);
    try {
      const res = await axios.post(`${API}/tontine/${tontineId}/contribute`, {
        payment_method: payMethod
      }, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true });
      setContribInfo(res.data);
      setContribStep(2);
    } catch (err) { toast.error(err.response?.data?.detail || "Erreur"); }
    finally { setSubmitting(false); }
  };

  const handleProofFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast.error("Max 5 Mo"); return; }
    const reader = new FileReader();
    reader.onload = (ev) => setProofImg(ev.target.result);
    reader.readAsDataURL(file);
  };

  const submitProof = async () => {
    if (!proofImg) { toast.error("Ajoutez une capture d'écran"); return; }
    setSubmitting(true);
    try {
      await axios.post(`${API}/tontine/${tontineId}/contribute/${contribInfo.contribution_id}/proof`, {
        proof_screenshot: proofImg, transaction_id: txnId || null
      }, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true });
      toast.success("Preuve envoyée!");
      setShowContribute(false);
      setContribStep(1); setProofImg(null); setTxnId(""); setContribInfo(null);
      fetchAll();
    } catch (err) { toast.error(err.response?.data?.detail || "Erreur"); }
    finally { setSubmitting(false); }
  };

  const confirmContrib = async (cid) => {
    try {
      await axios.post(`${API}/tontine/${tontineId}/contribute/${cid}/confirm`, {}, {
        headers: { Authorization: `Bearer ${token}` }, withCredentials: true
      });
      toast.success("Cotisation confirmée!");
      fetchAll();
    } catch (err) { toast.error(err.response?.data?.detail || "Erreur"); }
  };

  const rejectContrib = async (cid) => {
    const reason = prompt("Raison du rejet:", "Paiement non reçu");
    if (reason === null) return;
    try {
      await axios.post(`${API}/tontine/${tontineId}/contribute/${cid}/reject`, { reason }, {
        headers: { Authorization: `Bearer ${token}` }, withCredentials: true
      });
      toast.success("Rejeté"); fetchAll();
    } catch (err) { toast.error(err.response?.data?.detail || "Erreur"); }
  };

  const loadProof = async (cid) => {
    setViewProof(cid); setProofData(null);
    try {
      const res = await axios.get(`${API}/tontine/${tontineId}/contributions/${cid}/proof`, {
        headers: { Authorization: `Bearer ${token}` }, withCredentials: true
      });
      setProofData(res.data);
    } catch { toast.error("Erreur chargement preuve"); }
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-[#F9F8F6]"><Loader2 className="w-8 h-8 animate-spin text-[#1A4D2E]" /></div>;
  if (!tontine) return null;

  const isOrganizer = tontine.my_role === "organizer";
  const isBeneficiary = tontine.current_beneficiary_id === user?.user_id;
  const beneficiaryMember = tontine.members?.find(m => m.user_id === tontine.current_beneficiary_id);

  return (
    <div className="min-h-screen bg-[#F9F8F6] py-8">
      <div className="max-w-6xl mx-auto px-4 md:px-8">
        <button onClick={() => navigate("/tontine")} className="flex items-center gap-2 text-stone-600 hover:text-stone-900 mb-6">
          <ArrowLeft className="w-5 h-5" />Retour
        </button>

        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-3xl font-bold text-stone-900 font-['Outfit']">{tontine.name}</h1>
              <Badge className={tontine.status === "active" ? "bg-green-500" : tontine.status === "recruiting" ? "bg-blue-500" : "bg-stone-500"}>
                {tontine.status === "active" ? "Active" : tontine.status === "recruiting" ? "Recrutement" : tontine.status}
              </Badge>
            </div>
            {tontine.description && <p className="text-stone-500">{tontine.description}</p>}
            <div className="flex items-center gap-2 mt-2">
              <span className="text-sm text-stone-500">Code:</span>
              <span className="font-mono font-bold text-[#1A4D2E]">{tontine.invite_code}</span>
              <button onClick={() => copy(tontine.invite_code)}><Copy className="w-4 h-4 text-stone-400 hover:text-stone-700" /></button>
            </div>
          </div>
          <div className="flex gap-3">
            {!isBeneficiary && tontine.status === "active" && tontine.current_cycle > 0 && (
              <Button onClick={() => { setShowContribute(true); setContribStep(1); }} className="rounded-full bg-[#D97757] hover:bg-[#D97757]/90">
                <CreditCard className="w-4 h-4 mr-2" />Cotiser
              </Button>
            )}
            {isOrganizer && (
              <>
                <Button onClick={handleDraw} variant="outline" className="rounded-full">
                  <Shuffle className="w-4 h-4 mr-2" />Tirage
                </Button>
                <Button onClick={handlePenalties} variant="outline" className="rounded-full text-amber-600">
                  <AlertTriangle className="w-4 h-4 mr-2" />Pénalités
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Current beneficiary banner */}
        {tontine.current_cycle > 0 && beneficiaryMember && (
          <Card className="rounded-2xl border-2 border-[#D97757] mb-6">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-[#D97757]/10 flex items-center justify-center">
                <Trophy className="w-6 h-6 text-[#D97757]" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-stone-500">Cycle {tontine.current_cycle} — Bénéficiaire</p>
                <p className="font-bold text-lg text-stone-900">{beneficiaryMember.name} {isBeneficiary && "(Vous)"}</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-stone-500">Pot</p>
                <p className="font-bold text-lg text-[#1A4D2E]">{formatPrice(tontine.contribution_amount * (tontine.current_members - 1))} XAF</p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Stats row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <Card className="rounded-xl border-stone-200"><CardContent className="p-4 text-center">
            <p className="text-2xl font-bold text-stone-900">{tontine.current_members}</p><p className="text-xs text-stone-500">Membres</p>
          </CardContent></Card>
          <Card className="rounded-xl border-stone-200"><CardContent className="p-4 text-center">
            <p className="text-2xl font-bold text-stone-900">{formatPrice(tontine.contribution_amount)}</p><p className="text-xs text-stone-500">XAF / cotisation</p>
          </CardContent></Card>
          <Card className="rounded-xl border-stone-200"><CardContent className="p-4 text-center">
            <p className="text-2xl font-bold text-[#1A4D2E]">{tontine.current_cycle}/{tontine.total_cycles}</p><p className="text-xs text-stone-500">Cycles</p>
          </CardContent></Card>
          <Card className="rounded-xl border-stone-200"><CardContent className="p-4 text-center">
            <p className="text-2xl font-bold text-[#D97757]">{formatPrice(tontine.contribution_amount * (tontine.current_members - 1))}</p><p className="text-xs text-stone-500">XAF / pot</p>
          </CardContent></Card>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="bg-white rounded-full p-1 border border-stone-200 flex-wrap">
            <TabsTrigger value="overview" className="rounded-full">Cotisations</TabsTrigger>
            <TabsTrigger value="members" className="rounded-full">Membres</TabsTrigger>
            <TabsTrigger value="schedule" className="rounded-full">Calendrier</TabsTrigger>
            <TabsTrigger value="chat" className="rounded-full relative">
              Chat
            </TabsTrigger>
          </TabsList>

          {/* Contributions tab */}
          <TabsContent value="overview">
            {contributions.length === 0 ? (
              <Card className="rounded-2xl"><CardContent className="py-12 text-center">
                <CreditCard className="w-12 h-12 text-stone-300 mx-auto mb-4" />
                <p className="text-stone-500">Aucune cotisation pour le moment</p>
              </CardContent></Card>
            ) : (
              <div className="space-y-3">
                {contributions.map(c => (
                  <Card key={c.contribution_id} className="rounded-xl border-stone-200">
                    <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                          c.payment_method === "orange_money" ? "bg-[#FF6600]" : c.payment_method === "mtn_momo" ? "bg-[#FFCC00]" : "bg-[#003087]"
                        }`}>
                          {c.payment_method === "paypal" ? <CreditCard className="w-5 h-5 text-white" /> : <Smartphone className={`w-5 h-5 ${c.payment_method === "mtn_momo" ? "text-stone-900" : "text-white"}`} />}
                        </div>
                        <div>
                          <p className="font-medium text-stone-900">{c.user_name}</p>
                          <p className="text-xs text-stone-500">Cycle {c.cycle + 1} • {c.created_at ? format(new Date(c.created_at), "d MMM HH:mm", { locale: fr }) : ""}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <p className="font-bold text-stone-900">{formatPrice(c.amount)} XAF</p>
                        <Badge className={
                          c.status === "confirmed" ? "bg-green-500" :
                          c.status === "proof_submitted" ? "bg-amber-500" :
                          c.status === "rejected" ? "bg-red-500" : "bg-stone-400"
                        }>
                          {c.status === "confirmed" ? "Confirmé" : c.status === "proof_submitted" ? "Preuve envoyée" : c.status === "rejected" ? "Rejeté" : "En attente"}
                        </Badge>
                        {c.status === "proof_submitted" && (isBeneficiary || isOrganizer) && (
                          <div className="flex gap-1">
                            <Button size="sm" variant="ghost" onClick={() => loadProof(c.contribution_id)} className="h-8 px-2"><ImageIcon className="w-4 h-4" /></Button>
                            <Button size="sm" onClick={() => confirmContrib(c.contribution_id)} className="h-8 px-2 bg-green-600 hover:bg-green-700 rounded-lg"><CheckCircle className="w-4 h-4" /></Button>
                            <Button size="sm" variant="outline" onClick={() => rejectContrib(c.contribution_id)} className="h-8 px-2 text-red-600 rounded-lg"><XCircle className="w-4 h-4" /></Button>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Members tab */}
          <TabsContent value="members">
            <div className="space-y-3">
              {(tontine.members || []).map(m => (
                <Card key={m.member_id} className="rounded-xl border-stone-200">
                  <CardContent className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#1A4D2E]/10 flex items-center justify-center">
                        <User className="w-5 h-5 text-[#1A4D2E]" />
                      </div>
                      <div>
                        <p className="font-medium text-stone-900">{m.name}</p>
                        <div className="flex gap-2">
                          {m.role === "organizer" && <Badge variant="outline" className="text-xs border-[#D97757] text-[#D97757]">Organisateur</Badge>}
                          {m.user_id === tontine.current_beneficiary_id && <Badge className="text-xs bg-[#D97757]">Bénéficiaire</Badge>}
                        </div>
                      </div>
                    </div>
                    <div className="text-right text-sm">
                      <p className="text-stone-600">Cotisé: <span className="font-semibold">{formatPrice(m.total_contributed)} XAF</span></p>
                      <p className="text-xs text-stone-400">{m.on_time_count} à l'heure • {m.late_count} retard • {m.missed_count} absence</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* Schedule tab */}
          <TabsContent value="schedule">
            {schedule ? (
              <div className="space-y-3">
                <Card className="rounded-xl border-stone-200 mb-4">
                  <CardContent className="p-4 text-center">
                    <p className="text-sm text-stone-500">Pot par cycle</p>
                    <p className="text-2xl font-bold text-[#1A4D2E]">{formatPrice(schedule.pot_per_cycle)} XAF</p>
                  </CardContent>
                </Card>
                {(schedule.schedule || []).map((s, i) => (
                  <Card key={i} className={`rounded-xl ${s.status === "current" ? "border-2 border-[#D97757]" : "border-stone-200"}`}>
                    <CardContent className="p-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                          s.status === "completed" ? "bg-green-500 text-white" :
                          s.status === "current" ? "bg-[#D97757] text-white" : "bg-stone-200 text-stone-500"
                        }`}>{s.cycle}</div>
                        <div>
                          <p className="font-medium text-stone-900">{s.name}</p>
                          <Badge variant="outline" className={`text-xs ${
                            s.status === "completed" ? "border-green-500 text-green-600" :
                            s.status === "current" ? "border-[#D97757] text-[#D97757]" : "border-stone-300 text-stone-400"
                          }`}>
                            {s.status === "completed" ? "Reçu" : s.status === "current" ? "En cours" : s.status === "not_drawn" ? "À venir" : "Prévu"}
                          </Badge>
                        </div>
                      </div>
                      <p className="font-semibold text-stone-900">{formatPrice(s.amount_received)} XAF</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card className="rounded-2xl"><CardContent className="py-12 text-center">
                <Calendar className="w-12 h-12 text-stone-300 mx-auto mb-4" />
                <p className="text-stone-500">Le calendrier sera disponible après le premier tirage</p>
              </CardContent></Card>
            )}
          </TabsContent>

          {/* Chat tab */}
          <TabsContent value="chat">
            <Card className="rounded-2xl border-stone-200">
              <CardContent className="p-0">
                <div className="h-96 overflow-y-auto p-4 space-y-3">
                  {messages.length === 0 && (
                    <div className="text-center py-12">
                      <MessageCircle className="w-12 h-12 text-stone-300 mx-auto mb-3" />
                      <p className="text-stone-500">Commencez la discussion!</p>
                    </div>
                  )}
                  {messages.map((m, i) => {
                    const isMe = m.sender_id === user?.user_id;
                    return (
                      <div key={m.message_id || i} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                        <div className={`max-w-[75%] rounded-2xl px-4 py-2 ${isMe ? "bg-[#1A4D2E] text-white" : "bg-stone-100 text-stone-900"}`}>
                          {!isMe && <p className="text-xs font-semibold mb-1 opacity-70">{m.sender_name}</p>}
                          <p className="text-sm">{m.content}</p>
                          <p className={`text-xs mt-1 ${isMe ? "text-white/50" : "text-stone-400"}`}>
                            {m.created_at ? format(new Date(m.created_at), "HH:mm") : ""}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatEndRef} />
                </div>
                <div className="border-t border-stone-200 p-3 flex gap-2">
                  <Input
                    value={chatMsg}
                    onChange={e => setChatMsg(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && sendChat()}
                    placeholder="Écrivez un message..."
                    className="flex-1 rounded-full"
                  />
                  <Button onClick={sendChat} className="rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90 w-10 h-10 p-0">
                    <Send className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Contribute Dialog */}
      <Dialog open={showContribute} onOpenChange={(o) => { if (!o) { setShowContribute(false); setContribStep(1); setContribInfo(null); setProofImg(null); } }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="font-['Outfit']">Cotiser — Cycle {tontine.current_cycle}</DialogTitle></DialogHeader>

          {contribStep === 1 && (
            <div className="space-y-4 mt-4">
              <div className="bg-stone-100 rounded-xl p-4 text-center">
                <p className="text-sm text-stone-500">Montant</p>
                <p className="text-2xl font-bold text-stone-900">{formatPrice(tontine.contribution_amount)} XAF</p>
                {beneficiaryMember && <p className="text-sm text-stone-500 mt-1">Pour: {beneficiaryMember.name}</p>}
              </div>
              <RadioGroup value={payMethod} onValueChange={setPayMethod}>
                <div className="relative"><RadioGroupItem value="orange_money" id="om" className="peer sr-only" />
                  <Label htmlFor="om" className="flex items-center gap-3 p-3 rounded-xl border-2 border-stone-200 cursor-pointer peer-data-[state=checked]:border-[#FF6600] peer-data-[state=checked]:bg-[#FF6600]/5">
                    <div className="w-10 h-10 rounded-lg bg-[#FF6600] flex items-center justify-center"><Smartphone className="w-5 h-5 text-white" /></div>
                    <div><p className="font-semibold">Orange Money</p><p className="text-xs text-stone-500">Transfert direct</p></div>
                  </Label>
                </div>
                <div className="relative"><RadioGroupItem value="mtn_momo" id="mtn" className="peer sr-only" />
                  <Label htmlFor="mtn" className="flex items-center gap-3 p-3 rounded-xl border-2 border-stone-200 cursor-pointer peer-data-[state=checked]:border-[#FFCC00] peer-data-[state=checked]:bg-[#FFCC00]/5">
                    <div className="w-10 h-10 rounded-lg bg-[#FFCC00] flex items-center justify-center"><Smartphone className="w-5 h-5 text-stone-900" /></div>
                    <div><p className="font-semibold">MTN Mobile Money</p><p className="text-xs text-stone-500">Transfert direct</p></div>
                  </Label>
                </div>
                <div className="relative"><RadioGroupItem value="paypal" id="pp" className="peer sr-only" />
                  <Label htmlFor="pp" className="flex items-center gap-3 p-3 rounded-xl border-2 border-stone-200 cursor-pointer peer-data-[state=checked]:border-[#003087] peer-data-[state=checked]:bg-[#003087]/5">
                    <div className="w-10 h-10 rounded-lg bg-[#003087] flex items-center justify-center"><CreditCard className="w-5 h-5 text-white" /></div>
                    <div><p className="font-semibold">PayPal</p><p className="text-xs text-stone-500">Diaspora</p></div>
                  </Label>
                </div>
              </RadioGroup>
              <Button onClick={startContribute} disabled={submitting} className="w-full rounded-full bg-[#D97757] hover:bg-[#D97757]/90">
                {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}Continuer
              </Button>
            </div>
          )}

          {contribStep === 2 && contribInfo && (
            <div className="space-y-4 mt-4">
              {contribInfo.method !== "paypal" ? (
                <>
                  <div className={`p-4 rounded-xl ${contribInfo.method === "orange_money" ? "bg-[#FF6600]/10" : "bg-[#FFCC00]/10"}`}>
                    <p className="font-semibold mb-2">Envoyez à {contribInfo.beneficiary_name}</p>
                    <div className="bg-white rounded-lg p-3 flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Phone className="w-4 h-4" />
                        <span className="font-mono font-bold">{contribInfo.beneficiary_phone || "N/A"}</span>
                      </div>
                      {contribInfo.beneficiary_phone && <button onClick={() => copy(contribInfo.beneficiary_phone)}><Copy className="w-4 h-4 text-stone-400" /></button>}
                    </div>
                    <div className="bg-white rounded-lg p-3 flex items-center justify-between mb-3">
                      <span className="text-stone-600">Montant:</span>
                      <span className="font-bold text-lg">{formatPrice(contribInfo.amount)} XAF</span>
                    </div>
                    {contribInfo.ussd_link && (
                      <a href={contribInfo.ussd_link} className="block w-full text-center py-3 rounded-full bg-white font-semibold text-stone-900 border hover:bg-stone-50">
                        Ouvrir USSD directement
                      </a>
                    )}
                  </div>
                  <Button onClick={() => setContribStep(3)} className="w-full rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90">
                    J'ai fait le transfert — Envoyer la preuve
                  </Button>
                </>
              ) : (
                <div className="text-center py-4">
                  <p className="text-stone-600 mb-2">Montant: <strong>{contribInfo.amount_usd} USD</strong> ({formatPrice(contribInfo.amount_xaf)} XAF)</p>
                  <p className="text-sm text-stone-500">{contribInfo.note}</p>
                  {/* PayPal button would go here */}
                  <Button onClick={() => { setShowContribute(false); toast.success("Intégration PayPal en cours"); }} className="mt-4 rounded-full bg-[#003087] hover:bg-[#003087]/90">
                    Payer via PayPal
                  </Button>
                </div>
              )}
            </div>
          )}

          {contribStep === 3 && (
            <div className="space-y-4 mt-4">
              <p className="text-sm text-stone-600">Uploadez la capture d'écran du SMS de confirmation.</p>
              <input type="file" ref={fileInputRef} onChange={handleProofFile} accept="image/*" className="hidden" />
              {proofImg ? (
                <div className="relative rounded-xl overflow-hidden border">
                  <img src={proofImg} alt="Preuve" className="w-full max-h-48 object-contain bg-stone-50" />
                  <button onClick={() => setProofImg(null)} className="absolute top-2 right-2 w-7 h-7 rounded-full bg-red-500 text-white flex items-center justify-center">&times;</button>
                </div>
              ) : (
                <button onClick={() => fileInputRef.current?.click()} className="w-full border-2 border-dashed border-stone-300 rounded-xl p-6 text-center hover:border-[#1A4D2E]">
                  <ImageIcon className="w-8 h-8 text-stone-400 mx-auto mb-2" />
                  <p className="text-sm text-stone-600">Cliquez pour ajouter</p>
                </button>
              )}
              <div><Label className="text-xs">ID Transaction (optionnel)</Label><Input value={txnId} onChange={e => setTxnId(e.target.value)} placeholder="TXN123..." className="mt-1" /></div>
              <Button onClick={submitProof} disabled={submitting || !proofImg} className="w-full rounded-full bg-[#D97757] hover:bg-[#D97757]/90">
                {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Upload className="w-4 h-4 mr-2" />}
                Envoyer la preuve
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Proof Viewer Dialog */}
      <Dialog open={!!viewProof} onOpenChange={(o) => { if (!o) { setViewProof(null); setProofData(null); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Preuve de paiement</DialogTitle></DialogHeader>
          {proofData ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><p className="text-stone-500">Membre</p><p className="font-medium">{proofData.user_name}</p></div>
                <div><p className="text-stone-500">Montant</p><p className="font-medium">{formatPrice(proofData.amount)} XAF</p></div>
              </div>
              {proofData.proof_screenshot && (
                <div className="border rounded-xl overflow-hidden">
                  <img src={proofData.proof_screenshot} alt="Preuve" className="w-full max-h-72 object-contain bg-stone-50" />
                </div>
              )}
              <div className="flex gap-2">
                <Button onClick={() => { confirmContrib(proofData.contribution_id); setViewProof(null); }} className="flex-1 rounded-full bg-green-600 hover:bg-green-700">
                  <CheckCircle className="w-4 h-4 mr-2" />Confirmer
                </Button>
                <Button onClick={() => { rejectContrib(proofData.contribution_id); setViewProof(null); }} variant="outline" className="flex-1 rounded-full text-red-600">
                  <XCircle className="w-4 h-4 mr-2" />Rejeter
                </Button>
              </div>
            </div>
          ) : <div className="py-8 text-center"><Loader2 className="w-8 h-8 animate-spin text-stone-400 mx-auto" /></div>}
        </DialogContent>
      </Dialog>
    </div>
  );
};
