import { useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "../App";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { toast } from "sonner";
import { 
  ShieldCheck, 
  Upload, 
  CreditCard, 
  User, 
  Loader2,
  CheckCircle,
  XCircle,
  Clock
} from "lucide-react";

export const KYCPage = () => {
  const { user, token, checkAuth } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [images, setImages] = useState({
    idCardFront: null,
    idCardBack: null,
    selfie: null
  });
  const [previews, setPreviews] = useState({
    idCardFront: null,
    idCardBack: null,
    selfie: null
  });

  const handleImageChange = (field, e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error("L'image ne doit pas dépasser 5 Mo");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setImages(prev => ({ ...prev, [field]: reader.result }));
      setPreviews(prev => ({ ...prev, [field]: URL.createObjectURL(file) }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    if (!images.idCardFront || !images.idCardBack || !images.selfie) {
      toast.error("Veuillez télécharger tous les documents requis");
      return;
    }

    setLoading(true);
    try {
      await axios.post(
        `${API}/kyc/submit`,
        {
          id_card_front: images.idCardFront,
          id_card_back: images.idCardBack,
          selfie: images.selfie
        },
        {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true
        }
      );
      toast.success("Documents soumis avec succès!");
      await checkAuth();
      navigate("/profile");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erreur lors de l'envoi");
    } finally {
      setLoading(false);
    }
  };

  const getStatusDisplay = () => {
    switch (user?.kyc_status) {
      case "verified":
        return (
          <div className="text-center py-12">
            <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="w-10 h-10 text-green-600" />
            </div>
            <h2 className="text-2xl font-bold text-stone-900 mb-2">Identité Vérifiée</h2>
            <p className="text-stone-600 mb-6">Votre identité a été vérifiée avec succès.</p>
            <Button onClick={() => navigate("/profile")} className="rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90">
              Retour au profil
            </Button>
          </div>
        );
      case "pending":
        return (
          <div className="text-center py-12">
            <div className="w-20 h-20 rounded-full bg-yellow-100 flex items-center justify-center mx-auto mb-4">
              <Clock className="w-10 h-10 text-yellow-600" />
            </div>
            <h2 className="text-2xl font-bold text-stone-900 mb-2">Vérification en cours</h2>
            <p className="text-stone-600 mb-6">Vos documents sont en cours d'examen. Vous serez notifié une fois la vérification terminée.</p>
            <Button onClick={() => navigate("/profile")} variant="outline" className="rounded-full">
              Retour au profil
            </Button>
          </div>
        );
      case "rejected":
        return (
          <div className="text-center py-12">
            <div className="w-20 h-20 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
              <XCircle className="w-10 h-10 text-red-600" />
            </div>
            <h2 className="text-2xl font-bold text-stone-900 mb-2">Vérification Rejetée</h2>
            <p className="text-stone-600 mb-6">Vos documents ont été rejetés. Veuillez soumettre de nouveaux documents.</p>
          </div>
        );
      default:
        return null;
    }
  };

  if (user?.kyc_status === "verified" || user?.kyc_status === "pending") {
    return (
      <div className="min-h-screen bg-[#F9F8F6] py-8" data-testid="kyc-page">
        <div className="max-w-2xl mx-auto px-4">
          <Card className="rounded-2xl border-stone-200">
            <CardContent className="p-8">
              {getStatusDisplay()}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F9F8F6] py-8" data-testid="kyc-page">
      <div className="max-w-2xl mx-auto px-4">
        <Card className="rounded-2xl border-stone-200">
          <CardHeader className="text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#1A4D2E] flex items-center justify-center mx-auto mb-4">
              <ShieldCheck className="w-8 h-8 text-white" />
            </div>
            <CardTitle className="text-2xl font-bold font-['Outfit']">Vérification d'identité (KYC)</CardTitle>
            <CardDescription>
              Pour garantir la sécurité de notre plateforme, veuillez soumettre vos documents d'identité.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {user?.kyc_status === "rejected" && getStatusDisplay()}

            {/* ID Card Front */}
            <div>
              <label className="text-sm font-medium text-stone-700 mb-2 block flex items-center gap-2">
                <CreditCard className="w-4 h-4" />
                Carte d'identité (Recto)
              </label>
              <div 
                className="border-2 border-dashed border-stone-300 rounded-xl p-6 text-center hover:border-[#1A4D2E] transition-colors cursor-pointer"
                onClick={() => document.getElementById('idCardFront').click()}
              >
                <input
                  type="file"
                  id="idCardFront"
                  accept="image/*"
                  onChange={(e) => handleImageChange('idCardFront', e)}
                  className="hidden"
                  data-testid="id-card-front-input"
                />
                {previews.idCardFront ? (
                  <img src={previews.idCardFront} alt="ID Front" className="max-h-40 mx-auto rounded-lg" />
                ) : (
                  <>
                    <Upload className="w-8 h-8 mx-auto text-stone-400 mb-2" />
                    <p className="text-stone-500">Cliquez pour télécharger</p>
                  </>
                )}
              </div>
            </div>

            {/* ID Card Back */}
            <div>
              <label className="text-sm font-medium text-stone-700 mb-2 block flex items-center gap-2">
                <CreditCard className="w-4 h-4" />
                Carte d'identité (Verso)
              </label>
              <div 
                className="border-2 border-dashed border-stone-300 rounded-xl p-6 text-center hover:border-[#1A4D2E] transition-colors cursor-pointer"
                onClick={() => document.getElementById('idCardBack').click()}
              >
                <input
                  type="file"
                  id="idCardBack"
                  accept="image/*"
                  onChange={(e) => handleImageChange('idCardBack', e)}
                  className="hidden"
                  data-testid="id-card-back-input"
                />
                {previews.idCardBack ? (
                  <img src={previews.idCardBack} alt="ID Back" className="max-h-40 mx-auto rounded-lg" />
                ) : (
                  <>
                    <Upload className="w-8 h-8 mx-auto text-stone-400 mb-2" />
                    <p className="text-stone-500">Cliquez pour télécharger</p>
                  </>
                )}
              </div>
            </div>

            {/* Selfie */}
            <div>
              <label className="text-sm font-medium text-stone-700 mb-2 block flex items-center gap-2">
                <User className="w-4 h-4" />
                Selfie (Photo de votre visage)
              </label>
              <div 
                className="border-2 border-dashed border-stone-300 rounded-xl p-6 text-center hover:border-[#1A4D2E] transition-colors cursor-pointer"
                onClick={() => document.getElementById('selfie').click()}
              >
                <input
                  type="file"
                  id="selfie"
                  accept="image/*"
                  onChange={(e) => handleImageChange('selfie', e)}
                  className="hidden"
                  data-testid="selfie-input"
                />
                {previews.selfie ? (
                  <img src={previews.selfie} alt="Selfie" className="max-h-40 mx-auto rounded-lg" />
                ) : (
                  <>
                    <Upload className="w-8 h-8 mx-auto text-stone-400 mb-2" />
                    <p className="text-stone-500">Cliquez pour télécharger</p>
                  </>
                )}
              </div>
            </div>

            <div className="bg-stone-50 rounded-xl p-4 text-sm text-stone-600">
              <p className="font-medium mb-2">Instructions :</p>
              <ul className="list-disc list-inside space-y-1">
                <li>Assurez-vous que les photos sont claires et lisibles</li>
                <li>La carte d'identité doit être valide</li>
                <li>Le selfie doit montrer clairement votre visage</li>
                <li>Taille maximum : 5 Mo par image</li>
              </ul>
            </div>

            <Button
              onClick={handleSubmit}
              className="w-full h-12 rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90"
              disabled={loading || !images.idCardFront || !images.idCardBack || !images.selfie}
              data-testid="submit-kyc-btn"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Envoi en cours...
                </>
              ) : (
                "Soumettre mes documents"
              )}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
