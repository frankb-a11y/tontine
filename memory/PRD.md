# ApartCam - PRD (Product Requirements Document)

## Énoncé du Problème Original
Solution de réservation d'appartements meublés au Cameroun, similaire à Booking.com. Permet aux propriétaires de mettre leurs appartements sur la plateforme, facilite la communication via WhatsApp, affiche la disponibilité quotidienne. Paiements par Orange Money ou PayPal. Import d'appartements via formulaire.

## User Personas

### 1. Locataire (Client)
- Cherche un appartement meublé au Cameroun
- Veut réserver facilement et payer avec Orange Money ou PayPal
- Communique directement avec le propriétaire via WhatsApp
- Age: 25-50 ans, urbain

### 2. Propriétaire
- Possède un ou plusieurs appartements meublés
- Veut gérer ses annonces et disponibilités
- Reçoit des réservations et paiements
- Communique avec les clients via WhatsApp

## Core Requirements (Implémentés)

### Backend (FastAPI)
- [x] API RESTful avec préfixe /api
- [x] MongoDB pour stockage des données
- [x] Authentification JWT + Google OAuth (Emergent Auth)
- [x] CRUD Appartements
- [x] Système de réservation
- [x] Gestion de disponibilité (calendrier)
- [x] Paiements Orange Money (instructions) + PayPal (SDK)

### Frontend (React)
- [x] Page d'accueil avec recherche et appartements populaires
- [x] Liste des appartements avec filtres (ville, prix, chambres)
- [x] Page détail appartement avec galerie, calendrier, WhatsApp
- [x] Authentification (inscription, connexion, Google OAuth)
- [x] Dashboard propriétaire (CRUD appartements, réservations)
- [x] Flux de réservation et paiement
- [x] Profil utilisateur avec historique des réservations

## What's Been Implemented - 12 Février 2026

### Phase 1 - MVP ✅
- Backend API complet (22 endpoints, 100% fonctionnel)
- Frontend UI complet avec design "Modern African Minimalist"
- Base de données seedée avec 6 appartements exemples
- Intégrations:
  - PayPal SDK (mode test)
  - Orange Money (instructions MOCKED - nécessite compte marchand)
  - WhatsApp click-to-chat
  - Google OAuth via Emergent Auth

## Prioritized Backlog

### P0 - Critique (Next Sprint)
- [ ] Intégration réelle Orange Money API (nécessite compte marchand Orange)
- [ ] Configuration PayPal production avec clés réelles
- [ ] Upload d'images réelles (actuellement URLs)

### P1 - Important
- [ ] Système de notation et avis
- [ ] Notifications email de réservation
- [ ] Recherche avancée (amenités, dates disponibles)
- [ ] Carte interactive pour localisation

### P2 - Nice to Have
- [ ] Application mobile (React Native)
- [ ] Mode hors ligne
- [ ] Multi-langue (Français/Anglais)
- [ ] Vérification d'identité propriétaires
- [ ] Système de messagerie interne

## Technical Architecture

```
/app
├── backend/
│   ├── server.py          # FastAPI main (all routes)
│   ├── requirements.txt   # Python dependencies
│   └── .env               # MONGO_URL, DB_NAME, JWT_SECRET
├── frontend/
│   ├── src/
│   │   ├── App.js         # Main app with auth context
│   │   ├── pages/         # All page components
│   │   └── components/    # Reusable components
│   └── .env               # REACT_APP_BACKEND_URL
└── memory/
    └── PRD.md             # This file
```

## Next Action Items
1. Obtenir compte marchand Orange Money pour intégration réelle
2. Configurer clés PayPal production
3. Implémenter upload d'images vers stockage cloud
4. Ajouter système de notation après séjour
