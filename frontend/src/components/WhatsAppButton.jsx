import { Button } from "../components/ui/button";
import { MessageCircle } from "lucide-react";

export const WhatsAppButton = ({ phoneNumber, message, apartmentTitle, className = "" }) => {
  const handleClick = () => {
    const cleanNumber = phoneNumber.replace(/\D/g, '');
    const encodedMessage = encodeURIComponent(
      message || `Bonjour! Je suis intéressé(e) par l'appartement "${apartmentTitle}" sur ApartCam. Est-il toujours disponible?`
    );
    const whatsappUrl = `https://wa.me/${cleanNumber}?text=${encodedMessage}`;
    window.open(whatsappUrl, '_blank');
  };

  return (
    <Button
      onClick={handleClick}
      className={`bg-[#25D366] hover:bg-[#25D366]/90 text-white rounded-full btn-press ${className}`}
      data-testid="whatsapp-contact-btn"
    >
      <MessageCircle className="w-5 h-5 mr-2" />
      Contacter via WhatsApp
    </Button>
  );
};
