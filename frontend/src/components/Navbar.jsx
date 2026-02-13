import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../App";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Badge } from "./ui/badge";
import { Home, User, LogOut, Menu, X, LayoutDashboard, Car, Building, ShieldCheck, Users } from "lucide-react";
import { useState } from "react";

export const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const getKYCBadge = () => {
    if (!user) return null;
    if (user.kyc_status === "verified") {
      return <Badge className="ml-2 bg-green-500 text-xs">Vérifié</Badge>;
    }
    if (user.kyc_status === "pending") {
      return <Badge className="ml-2 bg-yellow-500 text-xs">En cours</Badge>;
    }
    return null;
  };

  return (
    <nav className="sticky top-0 z-50 glass border-b border-stone-200/50">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="flex items-center justify-between h-16 md:h-20">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2" data-testid="logo-link">
            <div className="w-10 h-10 rounded-xl bg-[#1A4D2E] flex items-center justify-center">
              <Home className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-xl text-[#1A4D2E] font-['Outfit']">ApartCam</span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-8">
            <Link 
              to="/apartments" 
              className="text-stone-600 hover:text-[#1A4D2E] font-medium transition-colors flex items-center gap-1"
              data-testid="nav-apartments"
            >
              <Building className="w-4 h-4" />
              Appartements
            </Link>
            <Link
              to="/cars"
              className="text-stone-600 hover:text-[#1A4D2E] font-medium transition-colors flex items-center gap-1"
              data-testid="nav-cars"
            >
              <Car className="w-4 h-4" />
              Voitures
            </Link>
            {user && (
              <Link
                to="/tontine"
                className="text-stone-600 hover:text-[#D97757] font-medium transition-colors flex items-center gap-1"
                data-testid="nav-tontine"
              >
                <Users className="w-4 h-4" />
                Tontines
              </Link>
            )}
            {user?.role === "owner" && (
              <Link 
                to="/dashboard" 
                className="text-stone-600 hover:text-[#1A4D2E] font-medium transition-colors"
                data-testid="nav-dashboard"
              >
                Dashboard
              </Link>
            )}
            {user?.role === "admin" && (
              <Link 
                to="/admin" 
                className="text-[#D97757] hover:text-[#D97757]/80 font-medium transition-colors flex items-center gap-1"
                data-testid="nav-admin"
              >
                <ShieldCheck className="w-4 h-4" />
                Admin
              </Link>
            )}
          </div>

          {/* Auth Buttons */}
          <div className="hidden md:flex items-center gap-3">
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button 
                    variant="ghost" 
                    className="flex items-center gap-2 h-10 px-4 rounded-full hover:bg-stone-100"
                    data-testid="user-menu-trigger"
                  >
                    {user.picture ? (
                      <img src={user.picture} alt={user.name} className="w-8 h-8 rounded-full object-cover" />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#1A4D2E] flex items-center justify-center text-white text-sm font-medium">
                        {user.name?.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <span className="font-medium text-stone-700">{user.name?.split(' ')[0]}</span>
                    {getKYCBadge()}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem onClick={() => navigate('/profile')} data-testid="menu-profile">
                    <User className="mr-2 h-4 w-4" />
                    Mon Profil
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('/tontine')} data-testid="menu-tontine">
                    <Users className="mr-2 h-4 w-4" />
                    Mes Tontines
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('/dashboard')} data-testid="menu-dashboard">
                    <LayoutDashboard className="mr-2 h-4 w-4" />
                    Dashboard
                  </DropdownMenuItem>
                  {user.kyc_status !== "verified" && (
                    <DropdownMenuItem onClick={() => navigate('/kyc')} data-testid="menu-kyc">
                      <ShieldCheck className="mr-2 h-4 w-4" />
                      Vérifier mon identité
                    </DropdownMenuItem>
                  )}
                  {user.role === "admin" && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => navigate('/admin')} className="text-[#D97757]">
                        <ShieldCheck className="mr-2 h-4 w-4" />
                        Administration
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout} className="text-red-600" data-testid="menu-logout">
                    <LogOut className="mr-2 h-4 w-4" />
                    Déconnexion
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" className="rounded-full px-6" data-testid="nav-login">
                    Connexion
                  </Button>
                </Link>
                <Link to="/register">
                  <Button className="rounded-full px-6 bg-[#1A4D2E] hover:bg-[#1A4D2E]/90" data-testid="nav-register">
                    S'inscrire
                  </Button>
                </Link>
              </>
            )}
          </div>

          {/* Mobile Menu Button */}
          <button 
            className="md:hidden p-2"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            data-testid="mobile-menu-toggle"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden py-4 border-t border-stone-200">
            <div className="flex flex-col gap-2">
              <Link 
                to="/apartments" 
                className="px-4 py-3 text-stone-600 hover:bg-stone-100 rounded-lg flex items-center gap-2"
                onClick={() => setMobileMenuOpen(false)}
              >
                <Building className="w-4 h-4" />
                Appartements
              </Link>
              <Link 
                to="/cars" 
                className="px-4 py-3 text-stone-600 hover:bg-stone-100 rounded-lg flex items-center gap-2"
                onClick={() => setMobileMenuOpen(false)}
              >
                <Car className="w-4 h-4" />
                Voitures
              </Link>
              {user ? (
                <>
                  <Link
                    to="/tontine"
                    className="px-4 py-3 text-stone-600 hover:bg-stone-100 rounded-lg flex items-center gap-2"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Users className="w-4 h-4" />
                    Tontines
                  </Link>
                  <Link
                    to="/dashboard"
                    className="px-4 py-3 text-stone-600 hover:bg-stone-100 rounded-lg"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Dashboard
                  </Link>
                  <Link 
                    to="/profile" 
                    className="px-4 py-3 text-stone-600 hover:bg-stone-100 rounded-lg"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Mon Profil
                  </Link>
                  {user.role === "admin" && (
                    <Link 
                      to="/admin" 
                      className="px-4 py-3 text-[#D97757] hover:bg-stone-100 rounded-lg"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      Administration
                    </Link>
                  )}
                  <button 
                    onClick={() => { handleLogout(); setMobileMenuOpen(false); }}
                    className="px-4 py-3 text-red-600 hover:bg-red-50 rounded-lg text-left"
                  >
                    Déconnexion
                  </button>
                </>
              ) : (
                <>
                  <Link 
                    to="/login" 
                    className="px-4 py-3 text-stone-600 hover:bg-stone-100 rounded-lg"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Connexion
                  </Link>
                  <Link 
                    to="/register" 
                    className="px-4 py-3 text-[#1A4D2E] font-medium hover:bg-stone-100 rounded-lg"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    S'inscrire
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </nav>
  );
};
