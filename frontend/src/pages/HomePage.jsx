import { Link } from "react-router-dom";
import { useAuth } from "../App";
import { Button } from "../components/ui/button";
import {
  ArrowRight,
  Shield,
  CreditCard,
  Users,
  TrendingUp,
  Vote,
  Banknote,
  MessageCircle,
  CheckCircle,
  Star
} from "lucide-react";

export const HomePage = () => {
  const { user } = useAuth();

  const features = [
    {
      icon: Shield,
      title: "Épargne Sécurisée",
      description: "Système de scoring SCHUFA (0-1000) pour garantir la fiabilité des membres"
    },
    {
      icon: CreditCard,
      title: "Paiement Flexible",
      description: "Payez par Orange Money, MTN MoMo ou PayPal (diaspora)"
    },
    {
      icon: Vote,
      title: "Gouvernance Démocratique",
      description: "Votez pour les décisions importantes et élisez vos responsables"
    },
    {
      icon: Banknote,
      title: "Micro-Prêts",
      description: "Accédez à des prêts internes basés sur votre score de confiance"
    }
  ];

  const steps = [
    {
      num: "01",
      title: "Créez ou Rejoignez",
      description: "Créez un groupe de tontine ou rejoignez-en un via un code d'invitation"
    },
    {
      num: "02",
      title: "Contribuez Régulièrement",
      description: "Versez vos cotisations via Orange Money, MTN MoMo ou PayPal"
    },
    {
      num: "03",
      title: "Recevez Votre Tour",
      description: "Tirage automatique et équitable pour déterminer l'ordre des bénéficiaires"
    },
    {
      num: "04",
      title: "Développez Votre Score",
      description: "Votre fiabilité est récompensée avec un score de confiance croissant"
    }
  ];

  return (
    <div className="min-h-screen" data-testid="home-page">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#1A4D2E]/5 to-transparent pt-8 pb-20 md:pt-16 md:pb-32">
        <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-[0.03]" />

        <div className="max-w-7xl mx-auto px-4 md:px-8 relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-7 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 bg-[#1A4D2E]/10 px-4 py-2 rounded-full mb-6 animate-fade-in-up">
                <Users className="w-4 h-4 text-[#1A4D2E]" />
                <span className="text-sm font-medium text-[#1A4D2E]">Tontine digitale au Cameroun</span>
              </div>

              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.1] text-stone-900 mb-6 animate-fade-in-up animation-delay-100 font-['Outfit']">
                Gérez vos{" "}
                <span className="text-[#1A4D2E]">tontines</span>{" "}
                en toute confiance
              </h1>

              <p className="text-lg md:text-xl text-stone-600 mb-8 max-w-xl mx-auto lg:mx-0 animate-fade-in-up animation-delay-200">
                Créez, gérez et participez à des tontines numériques. Cotisations sécurisées, scoring de confiance, gouvernance transparente.
              </p>

              <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start animate-fade-in-up animation-delay-300">
                {user ? (
                  <Link to="/tontine">
                    <Button size="lg" className="rounded-full px-8 bg-[#1A4D2E] hover:bg-[#1A4D2E]/90 btn-press w-full sm:w-auto">
                      <Users className="w-5 h-5 mr-2" />
                      Mes Tontines
                    </Button>
                  </Link>
                ) : (
                  <>
                    <Link to="/register">
                      <Button size="lg" className="rounded-full px-8 bg-[#1A4D2E] hover:bg-[#1A4D2E]/90 btn-press w-full sm:w-auto">
                        Commencer gratuitement
                        <ArrowRight className="w-5 h-5 ml-2" />
                      </Button>
                    </Link>
                    <Link to="/login">
                      <Button size="lg" variant="outline" className="rounded-full px-8 border-2 btn-press w-full sm:w-auto">
                        Se connecter
                      </Button>
                    </Link>
                  </>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 relative animate-fade-in-up animation-delay-400">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl bg-gradient-to-br from-[#1A4D2E] to-[#2D7A4A] p-8 text-white">
                <div className="space-y-6">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center">
                      <TrendingUp className="w-7 h-7" />
                    </div>
                    <div>
                      <p className="text-white/70 text-sm">Score moyen</p>
                      <p className="text-3xl font-bold">750/1000</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-white/10 rounded-2xl p-4">
                      <p className="text-white/70 text-sm mb-1">Groupes actifs</p>
                      <p className="text-2xl font-bold">2,500+</p>
                    </div>
                    <div className="bg-white/10 rounded-2xl p-4">
                      <p className="text-white/70 text-sm mb-1">Membres</p>
                      <p className="text-2xl font-bold">15,000+</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 bg-white/10 rounded-2xl p-4">
                    <CheckCircle className="w-6 h-6 text-green-300" />
                    <div>
                      <p className="font-medium">Cotisations sécurisées</p>
                      <p className="text-white/70 text-sm">Orange Money, MTN MoMo, PayPal</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-16 md:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-stone-900 mb-4 font-['Outfit']">
              Pourquoi choisir TontineCam?
            </h2>
            <p className="text-lg text-stone-500 max-w-2xl mx-auto">
              Une plateforme pensée pour digitaliser les tontines camerounaises en toute sécurité
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => (
              <div
                key={index}
                className="p-6 rounded-3xl bg-stone-50 border border-stone-100 hover:bg-white hover:shadow-md transition-all duration-300"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#1A4D2E]/10 flex items-center justify-center mb-4">
                  <feature.icon className="w-6 h-6 text-[#1A4D2E]" />
                </div>
                <h3 className="text-lg font-semibold text-stone-900 mb-2">{feature.title}</h3>
                <p className="text-stone-600 text-sm">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-16 md:py-24">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-stone-900 mb-4 font-['Outfit']">
              Comment ça marche?
            </h2>
            <p className="text-lg text-stone-500 max-w-2xl mx-auto">
              Rejoignez une tontine en quelques étapes simples
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {steps.map((step, index) => (
              <div key={index} className="relative">
                <div className="text-5xl font-bold text-[#1A4D2E]/10 mb-4 font-['Outfit']">{step.num}</div>
                <h3 className="text-lg font-semibold text-stone-900 mb-2">{step.title}</h3>
                <p className="text-stone-600 text-sm">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Modules Section */}
      <section className="py-16 md:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-stone-900 mb-4 font-['Outfit']">
              Fonctionnalités complètes
            </h2>
            <p className="text-lg text-stone-500 max-w-2xl mx-auto">
              Tout ce dont vous avez besoin pour gérer vos tontines
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { icon: Users, title: "Gestion de Groupes", desc: "Créez des groupes, invitez des membres, définissez les règles" },
              { icon: CreditCard, title: "Cotisations", desc: "Orange Money, MTN MoMo, PayPal avec suivi en temps réel" },
              { icon: TrendingUp, title: "Score de Confiance", desc: "Système SCHUFA 0-1000 pour mesurer la fiabilité" },
              { icon: Star, title: "Tirage Automatique", desc: "Algorithme équitable pour l'ordre des bénéficiaires" },
              { icon: MessageCircle, title: "Chat en Temps Réel", desc: "Communiquez avec les membres de votre groupe" },
              { icon: Vote, title: "Votes & Élections", desc: "Prenez les décisions importantes démocratiquement" },
              { icon: Banknote, title: "Micro-Prêts", desc: "Prêts internes basés sur votre score de confiance" },
              { icon: Shield, title: "KYC & Sécurité", desc: "Vérification d'identité pour la confiance mutuelle" },
              { icon: CheckCircle, title: "Rapports & Réunions", desc: "Procès-verbaux et suivi de toutes les réunions" }
            ].map((mod, index) => (
              <div key={index} className="flex gap-4 p-4 rounded-2xl hover:bg-stone-50 transition-colors">
                <div className="w-10 h-10 rounded-xl bg-[#1A4D2E]/10 flex items-center justify-center flex-shrink-0">
                  <mod.icon className="w-5 h-5 text-[#1A4D2E]" />
                </div>
                <div>
                  <h3 className="font-semibold text-stone-900 mb-1">{mod.title}</h3>
                  <p className="text-stone-600 text-sm">{mod.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 md:py-24">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="relative rounded-3xl overflow-hidden bg-[#1A4D2E] p-8 md:p-16">
            <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10" />
            <div className="relative text-center">
              <h2 className="text-3xl md:text-4xl font-semibold text-white mb-4 font-['Outfit']">
                Prêt à digitaliser votre tontine?
              </h2>
              <p className="text-lg text-white/80 mb-8 max-w-2xl mx-auto">
                Rejoignez des milliers de Camerounais qui font confiance à TontineCam pour gérer leurs épargnes collectives.
              </p>
              <Link to="/register">
                <Button size="lg" className="rounded-full px-8 bg-[#D97757] hover:bg-[#D97757]/90 btn-press">
                  Créer mon compte gratuit
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-stone-900 text-white py-12">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
                  <Users className="w-5 h-5 text-white" />
                </div>
                <span className="font-bold text-xl font-['Outfit']">TontineCam</span>
              </div>
              <p className="text-stone-400 text-sm">
                Plateforme de tontines digitales sécurisées au Cameroun.
              </p>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Plateforme</h4>
              <ul className="space-y-2 text-stone-400 text-sm">
                <li><Link to="/register" className="hover:text-white transition-colors">Créer un compte</Link></li>
                <li><Link to="/login" className="hover:text-white transition-colors">Se connecter</Link></li>
                <li><Link to="/tontine" className="hover:text-white transition-colors">Mes Tontines</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Légal</h4>
              <ul className="space-y-2 text-stone-400 text-sm">
                <li><a href="#" className="hover:text-white transition-colors">Conditions d'utilisation</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Politique de confidentialité</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Contact</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-stone-800 mt-12 pt-8 text-center text-stone-400 text-sm">
            © 2025 TontineCam. Tous droits réservés.
          </div>
        </div>
      </footer>
    </div>
  );
};
