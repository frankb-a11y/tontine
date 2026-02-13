import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../App";
import { Button } from "./ui/button";
import { Users, Menu, X, LogOut, User, Shield } from "lucide-react";

export const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-lg border-b border-stone-200">
      <div className="max-w-6xl mx-auto px-4 md:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-[#1A4D2E] flex items-center justify-center">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-xl font-['Outfit'] text-stone-900">
              Tontine<span className="text-[#D97757]">Cam</span>
            </span>
          </Link>

          {/* Desktop */}
          <div className="hidden md:flex items-center gap-4">
            {user ? (
              <>
                <Link to="/tontine">
                  <Button variant="ghost" className="rounded-full">
                    <Users className="w-4 h-4 mr-2" />Mes Tontines
                  </Button>
                </Link>
                <div className="flex items-center gap-3 ml-4">
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-stone-100 rounded-full">
                    <User className="w-4 h-4 text-stone-500" />
                    <span className="text-sm font-medium text-stone-700">{user.name}</span>
                  </div>
                  <Button variant="ghost" size="sm" onClick={handleLogout} className="rounded-full text-stone-500">
                    <LogOut className="w-4 h-4" />
                  </Button>
                </div>
              </>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" className="rounded-full">Se connecter</Button>
                </Link>
                <Link to="/register">
                  <Button className="rounded-full bg-[#1A4D2E] hover:bg-[#1A4D2E]/90">S'inscrire</Button>
                </Link>
              </>
            )}
          </div>

          {/* Mobile toggle */}
          <button className="md:hidden" onClick={() => setMobileOpen(!mobileOpen)}>
            {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          <div className="md:hidden py-4 space-y-3 border-t border-stone-200">
            {user ? (
              <>
                <div className="flex items-center gap-2 px-2 py-2">
                  <User className="w-4 h-4 text-stone-500" />
                  <span className="font-medium text-stone-700">{user.name}</span>
                </div>
                <Link to="/tontine" onClick={() => setMobileOpen(false)}>
                  <Button variant="ghost" className="w-full justify-start rounded-xl">
                    <Users className="w-4 h-4 mr-2" />Mes Tontines
                  </Button>
                </Link>
                <Button variant="ghost" onClick={() => { handleLogout(); setMobileOpen(false); }} className="w-full justify-start rounded-xl text-red-600">
                  <LogOut className="w-4 h-4 mr-2" />Se deconnecter
                </Button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="ghost" className="w-full rounded-xl">Se connecter</Button>
                </Link>
                <Link to="/register" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full rounded-xl bg-[#1A4D2E] hover:bg-[#1A4D2E]/90">S'inscrire</Button>
                </Link>
              </>
            )}
          </div>
        )}
      </div>
    </nav>
  );
};
