import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../App";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { toast } from "sonner";
import { Loader2, Mail, Lock, Shield, MessageCircle } from "lucide-react";
import axios from "axios";
import { API } from "../App";

export const LoginPage = () => {
  const navigate = useNavigate();
  const { setUser, setToken } = useAuth();
  const [authMethod, setAuthMethod] = useState("whatsapp");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!identifier || !password) {
      toast.error("Veuillez remplir tous les champs");
      return;
    }
    setLoading(true);
    try {
      const response = await axios.post(`${API}/auth/login`, {
        identifier, password
      }, { withCredentials: true });
      setToken(response.data.token);
      localStorage.setItem("token", response.data.token);
      setUser(response.data.user);
      toast.success("Connexion reussie!");
      navigate("/tontine");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erreur de connexion");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-80px)] flex items-center justify-center px-4 py-12 bg-[#F9F8F6]">
      <div className="w-full max-w-md">
        <Card className="rounded-3xl border-stone-200 shadow-xl">
          <CardHeader className="text-center pb-2">
            <div className="w-14 h-14 rounded-2xl bg-[#1A4D2E] flex items-center justify-center mx-auto mb-4">
              <Shield className="w-7 h-7 text-white" />
            </div>
            <CardTitle className="text-2xl font-bold font-['Outfit']">Bon retour!</CardTitle>
            <CardDescription>Connectez-vous pour gerer vos tontines</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <Tabs value={authMethod} onValueChange={setAuthMethod} className="mb-6">
              <TabsList className="grid grid-cols-2 w-full">
                <TabsTrigger value="whatsapp" className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4" />WhatsApp
                </TabsTrigger>
                <TabsTrigger value="email" className="flex items-center gap-2">
                  <Mail className="w-4 h-4" />Email
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label>{authMethod === "whatsapp" ? "Numero WhatsApp" : "Email"}</Label>
                <div className="relative">
                  {authMethod === "whatsapp"
                    ? <MessageCircle className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#25D366]" />
                    : <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />}
                  <Input
                    type={authMethod === "email" ? "email" : "tel"}
                    placeholder={authMethod === "whatsapp" ? "+237 6XX XXX XXX" : "votre@email.com"}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className={`pl-12 h-12 rounded-xl ${authMethod === "whatsapp" ? "border-[#25D366]/30 focus:border-[#25D366]" : ""}`}
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Mot de passe</Label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
                  <Input type="password" placeholder="........" value={password}
                    onChange={(e) => setPassword(e.target.value)} className="pl-12 h-12 rounded-xl" required />
                </div>
              </div>
              <Button type="submit"
                className={`w-full h-12 rounded-full btn-press ${authMethod === "whatsapp" ? "bg-[#25D366] hover:bg-[#25D366]/90" : "bg-[#1A4D2E] hover:bg-[#1A4D2E]/90"}`}
                disabled={loading}>
                {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Connexion...</> : "Se connecter"}
              </Button>
            </form>
            <p className="text-center text-sm text-stone-600 mt-6">
              Pas encore de compte?{" "}
              <Link to="/register" className="text-[#1A4D2E] font-medium hover:underline">S'inscrire</Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
