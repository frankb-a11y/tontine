import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../App";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { RadioGroup, RadioGroupItem } from "../components/ui/radio-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { toast } from "sonner";
import { Loader2, Mail, Lock, User, Phone, Building, UserCheck, MessageCircle } from "lucide-react";

export const RegisterPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { register, loginWithGoogle } = useAuth();
  
  const [authMethod, setAuthMethod] = useState("whatsapp"); // 'email' or 'whatsapp'
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    whatsapp: "",
    password: "",
    confirmPassword: "",
    role: searchParams.get("owner") === "true" ? "owner" : "client"
  });
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (formData.password !== formData.confirmPassword) {
      toast.error("Les mots de passe ne correspondent pas");
      return;
    }

    if (formData.password.length < 6) {
      toast.error("Le mot de passe doit contenir au moins 6 caractères");
      return;
    }

    if (authMethod === "email" && !formData.email) {
      toast.error("Veuillez entrer votre email");
      return;
    }

    if (authMethod === "whatsapp" && !formData.whatsapp) {
      toast.error("Veuillez entrer votre numéro WhatsApp");
      return;
    }

    setLoading(true);

    try {
      await register({
        name: formData.name,
        email: authMethod === "email" ? formData.email : null,
        whatsapp: authMethod === "whatsapp" ? formData.whatsapp : null,
        phone: authMethod === "whatsapp" ? formData.whatsapp : null,
        password: formData.password,
        role: formData.role
      });
      toast.success("Compte créé avec succès!");
      navigate("/dashboard");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erreur lors de l'inscription");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-80px)] flex items-center justify-center px-4 py-12 bg-[#F9F8F6]" data-testid="register-page">
      <div className="w-full max-w-md">
        <Card className="rounded-3xl border-stone-200 shadow-xl">
          <CardHeader className="text-center pb-2">
            <div className="w-14 h-14 rounded-2xl bg-[#1A4D2E] flex items-center justify-center mx-auto mb-4">
              <Building className="w-7 h-7 text-white" />
            </div>
            <CardTitle className="text-2xl font-bold font-['Outfit']">Créer un compte</CardTitle>
            <CardDescription>
              Rejoignez ApartCam pour réserver ou publier
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {/* Google Login */}
            <Button
              type="button"
              variant="outline"
              className="w-full h-12 rounded-full mb-4"
              onClick={loginWithGoogle}
              data-testid="google-register-btn"
            >
              <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
                <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              Continuer avec Google
            </Button>

            <div className="relative mb-4">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-stone-200" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-2 text-stone-500">ou</span>
              </div>
            </div>

            {/* Auth Method Tabs */}
            <Tabs value={authMethod} onValueChange={setAuthMethod} className="mb-6">
              <TabsList className="grid grid-cols-2 w-full">
                <TabsTrigger value="whatsapp" className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4" />
                  WhatsApp
                </TabsTrigger>
                <TabsTrigger value="email" className="flex items-center gap-2">
                  <Mail className="w-4 h-4" />
                  Email
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {/* Role Selection */}
            <div className="mb-6">
              <Label className="mb-3 block">Je suis :</Label>
              <RadioGroup 
                value={formData.role} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, role: value }))}
                className="grid grid-cols-2 gap-4"
              >
                <div>
                  <RadioGroupItem value="client" id="client" className="peer sr-only" />
                  <Label
                    htmlFor="client"
                    className="flex flex-col items-center gap-2 p-3 rounded-xl border-2 border-stone-200 cursor-pointer peer-data-[state=checked]:border-[#1A4D2E] peer-data-[state=checked]:bg-[#1A4D2E]/5 transition-all"
                  >
                    <UserCheck className="w-5 h-5 text-[#1A4D2E]" />
                    <span className="font-medium text-sm">Client</span>
                  </Label>
                </div>
                <div>
                  <RadioGroupItem value="owner" id="owner" className="peer sr-only" />
                  <Label
                    htmlFor="owner"
                    className="flex flex-col items-center gap-2 p-3 rounded-xl border-2 border-stone-200 cursor-pointer peer-data-[state=checked]:border-[#D97757] peer-data-[state=checked]:bg-[#D97757]/5 transition-all"
                  >
                    <Building className="w-5 h-5 text-[#D97757]" />
                    <span className="font-medium text-sm">Propriétaire</span>
                  </Label>
                </div>
              </RadioGroup>
            </div>

            {/* Registration Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nom complet</Label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
                  <Input
                    id="name"
                    name="name"
                    type="text"
                    placeholder="Jean Dupont"
                    value={formData.name}
                    onChange={handleChange}
                    className="pl-12 h-12 rounded-xl"
                    required
                    data-testid="register-name-input"
                  />
                </div>
              </div>

              {authMethod === "whatsapp" ? (
                <div className="space-y-2">
                  <Label htmlFor="whatsapp">Numéro WhatsApp</Label>
                  <div className="relative">
                    <MessageCircle className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#25D366]" />
                    <Input
                      id="whatsapp"
                      name="whatsapp"
                      type="tel"
                      placeholder="+237 6XX XXX XXX"
                      value={formData.whatsapp}
                      onChange={handleChange}
                      className="pl-12 h-12 rounded-xl border-[#25D366]/30 focus:border-[#25D366]"
                      required
                      data-testid="register-whatsapp-input"
                    />
                  </div>
                  <p className="text-xs text-stone-500">Vous pourrez vous connecter avec ce numéro</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      placeholder="votre@email.com"
                      value={formData.email}
                      onChange={handleChange}
                      className="pl-12 h-12 rounded-xl"
                      required
                      data-testid="register-email-input"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="password">Mot de passe</Label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    placeholder="••••••••"
                    value={formData.password}
                    onChange={handleChange}
                    className="pl-12 h-12 rounded-xl"
                    required
                    data-testid="register-password-input"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirmer le mot de passe</Label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
                  <Input
                    id="confirmPassword"
                    name="confirmPassword"
                    type="password"
                    placeholder="••••••••"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    className="pl-12 h-12 rounded-xl"
                    required
                    data-testid="register-confirm-password-input"
                  />
                </div>
              </div>

              <Button
                type="submit"
                className={`w-full h-12 rounded-full btn-press ${
                  authMethod === "whatsapp" 
                    ? "bg-[#25D366] hover:bg-[#25D366]/90" 
                    : "bg-[#1A4D2E] hover:bg-[#1A4D2E]/90"
                }`}
                disabled={loading}
                data-testid="register-submit-btn"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Création...
                  </>
                ) : (
                  <>
                    {authMethod === "whatsapp" && <MessageCircle className="mr-2 h-4 w-4" />}
                    Créer mon compte
                  </>
                )}
              </Button>
            </form>

            <p className="text-center text-sm text-stone-600 mt-6">
              Déjà un compte?{" "}
              <Link to="/login" className="text-[#1A4D2E] font-medium hover:underline" data-testid="login-link">
                Se connecter
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
