import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../App";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { toast } from "sonner";
import { Loader2, Mail, Lock, User, Shield, MessageCircle } from "lucide-react";

export const RegisterPage = () => {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [authMethod, setAuthMethod] = useState("whatsapp");
  const [formData, setFormData] = useState({
    name: "", email: "", whatsapp: "", password: "", confirmPassword: ""
  });
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formData.password !== formData.confirmPassword) {
      toast.error("Les mots de passe ne correspondent pas"); return;
    }
    if (formData.password.length < 6) {
      toast.error("Le mot de passe doit contenir au moins 6 caracteres"); return;
    }
    if (authMethod === "email" && !formData.email) {
      toast.error("Veuillez entrer votre email"); return;
    }
    if (authMethod === "whatsapp" && !formData.whatsapp) {
      toast.error("Veuillez entrer votre numero WhatsApp"); return;
    }
    setLoading(true);
    try {
      await register({
        name: formData.name,
        email: authMethod === "email" ? formData.email : null,
        whatsapp: authMethod === "whatsapp" ? formData.whatsapp : null,
        phone: authMethod === "whatsapp" ? formData.whatsapp : null,
        password: formData.password,
        role: "client"
      });
      toast.success("Compte cree avec succes!");
      navigate("/tontine");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erreur lors de l'inscription");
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
            <CardTitle className="text-2xl font-bold font-['Outfit']">Creer un compte</CardTitle>
            <CardDescription>Rejoignez TontineCam pour gerer vos cotisations</CardDescription>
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
                <Label>Nom complet</Label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
                  <Input name="name" placeholder="Jean Dupont" value={formData.name}
                    onChange={handleChange} className="pl-12 h-12 rounded-xl" required />
                </div>
              </div>

              {authMethod === "whatsapp" ? (
                <div className="space-y-2">
                  <Label>Numero WhatsApp</Label>
                  <div className="relative">
                    <MessageCircle className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#25D366]" />
                    <Input name="whatsapp" type="tel" placeholder="+237 6XX XXX XXX" value={formData.whatsapp}
                      onChange={handleChange} className="pl-12 h-12 rounded-xl border-[#25D366]/30" required />
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label>Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
                    <Input name="email" type="email" placeholder="votre@email.com" value={formData.email}
                      onChange={handleChange} className="pl-12 h-12 rounded-xl" required />
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label>Mot de passe</Label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
                  <Input name="password" type="password" placeholder="........" value={formData.password}
                    onChange={handleChange} className="pl-12 h-12 rounded-xl" required />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Confirmer le mot de passe</Label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
                  <Input name="confirmPassword" type="password" placeholder="........" value={formData.confirmPassword}
                    onChange={handleChange} className="pl-12 h-12 rounded-xl" required />
                </div>
              </div>

              <Button type="submit"
                className={`w-full h-12 rounded-full btn-press ${authMethod === "whatsapp" ? "bg-[#25D366] hover:bg-[#25D366]/90" : "bg-[#1A4D2E] hover:bg-[#1A4D2E]/90"}`}
                disabled={loading}>
                {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Creation...</> : "Creer mon compte"}
              </Button>
            </form>
            <p className="text-center text-sm text-stone-600 mt-6">
              Deja un compte?{" "}
              <Link to="/login" className="text-[#1A4D2E] font-medium hover:underline">Se connecter</Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
