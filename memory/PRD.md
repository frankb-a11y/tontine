# ApartCam v2 - PRD (Product Requirements Document)

## Énoncé du Problème Original
Solution de réservation d'appartements meublés ET voitures au Cameroun. Permet aux propriétaires de mettre leurs biens sur la plateforme avec vérification KYC. Paiements par Orange Money ou PayPal avec commission 10%.

## User Personas

### 1. Client
- Cherche appartement/voiture au Cameroun
- Réserve et paie via Orange Money/PayPal
- Communique via WhatsApp

### 2. Propriétaire (Owner)
- Possède appartements ET/OU voitures
- Gère annonces et disponibilités
- Reçoit 90% du paiement (commission 10%)
- Doit vérifier son identité (KYC)

### 3. Admin
- Valide les vérifications KYC
- Gère les utilisateurs et leurs rôles
- Consulte les statistiques et commissions

## Core Requirements (Implémentés v2)

### Backend (FastAPI) - 100% fonctionnel
- [x] API RESTful - 43 endpoints
- [x] MongoDB pour stockage
- [x] Auth JWT + Google OAuth
- [x] CRUD Appartements + Voitures
- [x] Système de réservation unifié
- [x] Commission 10% automatique
- [x] Réductions voitures multi-jours (3j:-10%, 7j:-20%, 30j:-30%)
- [x] KYC avec upload documents (carte ID + selfie)
- [x] Panel admin avec validation KYC

### Frontend (React) - 85% fonctionnel
- [x] Page d'accueil avec appartements ET voitures
- [x] Pages listing avec filtres (appartements/voitures)
- [x] Pages détail avec calendrier, WhatsApp
- [x] Option "avec chauffeur" pour voitures
- [x] Inscription avec choix Client/Propriétaire
- [x] Dashboard propriétaire (gérer biens)
- [x] Dashboard admin (KYC, stats, users)
- [x] Page KYC pour soumettre documents
- [x] Flux de paiement complet

## What's Been Implemented - 12 Février 2026

### Phase 2 - v2.0 ✅
- Location de voitures avec/sans chauffeur
- Système de rôles (Client, Owner, Admin)
- KYC vérification (carte ID + selfie, validation manuelle)
- Commission 10% sur toutes les réservations
- Réductions longue durée pour voitures
- Dashboard admin complet

### Integrations
- PayPal SDK (mode test)
- Orange Money (instructions - **MOCKED**)
- WhatsApp click-to-chat
- Google OAuth via Emergent Auth

## Prioritized Backlog

### P0 - Critique
- [ ] Intégration réelle Orange Money API
- [ ] Configuration PayPal production
- [ ] Upload images vers cloud storage

### P1 - Important
- [ ] Système de notation et avis
- [ ] Notifications email/SMS
- [ ] Intégration KYC automatisé (Onfido)
- [ ] Carte interactive

### P2 - Nice to Have
- [ ] Application mobile
- [ ] Multi-langue (FR/EN)
- [ ] Chat interne

## Technical Notes

### Admin Access
- Email: admin@apartcam.cm
- Password: admin123

### Commission Model
- 10% prélevé sur chaque réservation confirmée
- Propriétaire reçoit 90% du montant total
- Commission visible dans dashboard admin

### Car Discounts
- 3+ jours: 10% réduction
- 7+ jours: 20% réduction
- 30+ jours: 30% réduction
