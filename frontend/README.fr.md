# Plateforme d'Approvisionnement Pharmaceutique - Frontend

> Frontend Next.js 16 pour la Plateforme Intelligente d'Optimisation d'Approvisionnement Pharmaceutique. Permet aux pharmacies de gérer les demandes d'approvisionnement, comparer les soumissions des fournisseurs et agir sur les recommandations d'optimisation. Les fournisseurs utilisent la même plateforme pour répondre aux appels d'offres et suivre leurs performances.

**Version:** Phase 1 MVP  
**Statut:** ✅ Fondation de Base Complète  
**Dernière Mise à Jour:** 31 mai 2026

---

## 📋 Table des Matières

- [Aperçu](#aperçu)
- [Stack Technologique](#stack-technologique)
- [Statut d'Implémentation Phase 1](#statut-dimplémentation-phase-1)
- [Démarrage Rapide](#démarrage-rapide)
- [Structure du Projet](#structure-du-projet)
- [Fonctionnalités](#fonctionnalités)
- [Variables d'Environnement](#variables-denvironnement)
- [Développement](#développement)
- [Build pour Production](#build-pour-production)
- [Liens](#liens)

---

## 🎯 Aperçu

Le frontend de la Plateforme d'Approvisionnement Pharmaceutique est une **application web moderne et responsive** construite avec Next.js 16 App Router et TypeScript. Elle fournit :

- Aux **pharmacies** des outils pour créer des demandes d'approvisionnement, examiner les soumissions et optimiser les décisions d'achat
- Aux **fournisseurs** des interfaces pour répondre aux appels d'offres, soumettre des soumissions et suivre les métriques de performance
- Aux **administrateurs de plateforme** des tableaux de bord pour gérer les organisations, les utilisateurs et surveiller la santé de la plateforme

### Fonctionnalités Clés

✅ **UI/UX Moderne** - Design propre et responsive avec Tailwind CSS  
✅ **Internationalisation** - Support bilingue complet (Anglais/Français)  
✅ **Authentification** - Auth sécurisée basée JWT avec vérification d'email  
✅ **Gestion des Organisations** - Profil d'organisation complet et gestion des membres  
✅ **Gestion des Utilisateurs** - Flux d'invitation, attribution de rôles et administration des membres  
✅ **Mode Sombre** - Changement de thème adapté au système  
🚧 **Tableau de Bord Approvisionnement** - Créer et gérer demandes d'approvisionnement (planifié)  
🚧 **Gestion des Soumissions** - Examiner et comparer soumissions fournisseurs (planifié)  
🚧 **Vues d'Optimisation** - Recommandations d'optimisation visuelles (planifié)  
🚧 **Tableau de Bord Analytiques** - Insights approvisionnement et intelligence fournisseur (planifié)  
🚧 **Notifications** - Notifications in-app en temps réel (planifié)

---

## 🛠 Stack Technologique

| Domaine | Technologie | Version | Objectif |
|---------|------------|---------|----------|
| **Framework** | Next.js | 16.2.x | Framework React avec App Router |
| **Langage** | TypeScript | 5.x | Développement type-safe |
| **Stylisation** | Tailwind CSS | 4.x | Framework CSS utility-first |
| **Gestion d'État** | TanStack Query | 5.x | Gestion état serveur et mise en cache |
| **Formulaires** | React Hook Form | 7.x | Gestion formulaires performante |
| **Validation** | Zod | 4.x | Validation de schéma |
| **Tableaux** | TanStack Table | 8.x | Tableaux de données puissants |
| **Icônes** | Lucide React | 1.x | Bibliothèque d'icônes élégante |
| **Notifications** | Sonner | 2.x | Notifications toast |
| **Internationalisation** | next-intl | 4.x | Support i18n |
| **Thème** | next-themes | 0.4.x | Support mode sombre |
| **Graphiques** | Recharts | 3.x | Visualisation de données |
| **Gestionnaire de Paquets** | pnpm | 9.x | Gestion paquets rapide et efficace |

---

## ✅ Statut d'Implémentation Phase 1

### Fonctionnalités Complétées

#### 🔐 Système d'Authentification
**Statut:** ✅ Complet

- Inscription utilisateur avec création d'organisation
- Connexion email/mot de passe
- Flux de vérification d'email
- Fonctionnalité de réinitialisation de mot de passe
- Gestion sécurisée des jetons JWT (cookies httpOnly)
- Routes protégées avec middleware
- Persistance de session

**Pages:**
- `/login` - Connexion utilisateur
- `/register` - Inscription nouvel utilisateur
- `/verify-email` - Vérification d'email
- `/reset-password` - Réinitialisation mot de passe
- `/accept-invite` - Accepter invitation organisation

#### 🏢 Gestion des Organisations
**Statut:** ✅ Complet

- Voir profil organisation
- Mettre à jour détails organisation (nom, coordonnées, adresse)
- Affichage type organisation (Pharmacie/Fournisseur)
- Surveillance statut organisation
- Système d'invitation de membres
- Gestion invitations en attente
- Fonctionnalité renvoyer/annuler invitation

**Pages:**
- `/app/organization` - Profil et paramètres organisation
- `/app/organization/users` - Gestion des membres
- `/app/organization/invitations` - Gestion des invitations

#### 👥 Gestion des Utilisateurs
**Statut:** ✅ Complet

- Lister membres organisation avec pagination
- Voir détails membres (nom, email, rôle, statut)
- Inviter nouveaux membres avec attribution de rôle
- Mettre à jour rôles membres
- Désactiver/réactiver membres
- Rechercher et filtrer membres
- Affichage contrôle d'accès basé sur rôles

**Fonctionnalités:**
- Tableaux de données avec tri et filtrage
- Contrôles de pagination
- Badges de rôles et indicateurs de statut
- Menus d'actions pour gestion membres

#### 🎨 Composants UI
**Statut:** ✅ Complet

- Navigation responsive avec barre latérale
- Menu déroulant profil utilisateur
- Sélecteur d'organisation (pour support multi-org)
- Composants formulaire (input, select, textarea, checkbox)
- Variantes de boutons et états de chargement
- Dialogues modaux
- Notifications toast
- Tableaux de données avec tri/filtrage
- Squelettes de chargement
- Limites d'erreur

#### 🌐 Internationalisation
**Statut:** ✅ Complet

- Support langues anglais et français
- Sélecteur de langue dans navigation
- Étiquettes et messages UI traduits
- Routage adapté à la locale (`/en/*`, `/fr/*`)
- Formatage date/heure par locale

#### 🎨 Thématisation
**Statut:** ✅ Complet

- Support modes clair et sombre
- Détection préférence système
- Basculement thème dans navigation
- Sélection thème persistante
- Configuration thème personnalisé Tailwind CSS

### Fonctionnalités Planifiées (Phase 2+)

#### 🛒 Module d'Approvisionnement
**Statut:** 🚧 Planifié

- Créer demandes d'approvisionnement
- Ajouter articles produits
- Sélectionner fournisseurs cibles
- Suivi statut demande
- Historique et filtrage demandes
- Flux brouillon/soumettre/annuler

#### 💰 Module de Soumissions
**Statut:** 🚧 Planifié

- Voir soumissions reçues
- Comparer soumissions côte à côte
- Vues détails soumission
- Accepter/rejeter soumissions
- Communication fournisseur

#### 🎯 Module d'Optimisation
**Statut:** 🚧 Planifié

- Voir recommandations d'optimisation
- Comparer scénarios d'optimisation
- Visualisation analyse économies
- Affichage meilleur fournisseur par produit
- Sélection et finalisation scénario

#### 📊 Module Analytiques
**Statut:** 🚧 Planifié

- Tableau de bord historique approvisionnement
- Graphiques suivi économies
- Métriques performance fournisseurs
- Analyse tendances coûts
- Exporter rapports

#### 🔔 Module Notifications
**Statut:** 🚧 Planifié

- Centre de notifications en temps réel
- Préférences de notification
- Paramètres notifications email
- Historique notifications
- Marquer comme lu/non lu

#### 💳 Module Abonnements
**Statut:** 🚧 Planifié

- Voir plan d'abonnement actuel
- Améliorer/rétrograder plans
- Historique facturation
- Gestion méthode paiement
- Métriques d'utilisation

---

## 🚀 Démarrage Rapide

### Prérequis

- Node.js 20+ et pnpm 9+
- API backend en cours d'exécution (voir README backend)

### Installation

```bash
# Cloner le dépôt
git clone https://github.com/Zaid-deve/pharma-platform-frontend
cd pharma-platform-frontend

# Installer les dépendances
pnpm install

# Copier les variables d'environnement
cp .env.example .env.local

# Configurer votre fichier .env.local avec :
# - NEXT_PUBLIC_API_URL (URL API backend)
# - NEXT_PUBLIC_APP_URL (URL frontend)

# Démarrer serveur de développement
pnpm dev
```

L'application sera disponible à `http://localhost:3000`

---

## 📁 Structure du Projet

```
pharma-platform-frontend/
├── public/                     # Ressources statiques
├── src/
│   ├── app/
│   │   ├── [locale]/           # Routes internationalisées
│   │   │   ├── (auth)/         # Pages d'authentification
│   │   │   │   ├── login/
│   │   │   │   ├── register/
│   │   │   │   ├── verify-email/
│   │   │   │   ├── reset-password/
│   │   │   │   └── accept-invite/
│   │   │   └── (dashboard)/    # Pages tableau de bord protégées
│   │   │       └── app/
│   │   │           ├── dashboard/      # Tableau de bord principal
│   │   │           ├── organization/   # Gestion organisation
│   │   │           ├── procurement/    # Approvisionnement (planifié)
│   │   │           ├── quotations/     # Soumissions (planifié)
│   │   │           ├── optimization/   # Optimisation (planifié)
│   │   │           ├── analytics/      # Analytiques (planifié)
│   │   │           └── notifications/  # Notifications (planifié)
│   │   └── api/                # Routes API (si nécessaire)
│   ├── components/
│   │   ├── ui/                 # Composants UI réutilisables
│   │   ├── forms/              # Composants formulaire
│   │   ├── layout/             # Composants layout (nav, sidebar)
│   │   └── shared/             # Composants partagés
│   ├── lib/
│   │   ├── api/                # Client API et points de terminaison
│   │   ├── hooks/              # Hooks React personnalisés
│   │   ├── utils/              # Fonctions utilitaires
│   │   └── validations/        # Schémas Zod
│   ├── constants/              # Constantes app et routes
│   ├── types/                  # Définitions types TypeScript
│   ├── messages/               # Fichiers messages i18n
│   │   ├── en.json             # Traductions anglais
│   │   └── fr.json             # Traductions français
│   ├── middleware.ts           # Middleware Next.js (auth, i18n)
│   └── i18n.ts                 # Configuration i18n
├── .env.example                # Modèle variables d'environnement
├── next.config.js              # Configuration Next.js
├── tailwind.config.ts          # Configuration Tailwind CSS
├── tsconfig.json               # Configuration TypeScript
└── package.json                # Dépendances et scripts
```

---

## 🎨 Fonctionnalités

### Flux d'Authentification

1. **Inscription**
   - Utilisateur fournit email, mot de passe, nom et détails organisation
   - Sélection type organisation (Pharmacie/Fournisseur)
   - Vérification email envoyée
   - Redirection vers page de vérification

2. **Connexion**
   - Authentification email/mot de passe
   - Jetons JWT stockés dans cookies httpOnly
   - Redirection automatique vers tableau de bord
   - Fonctionnalité se souvenir de moi

3. **Vérification Email**
   - Vérification basée sur jeton
   - Option renvoyer email de vérification
   - Connexion automatique après vérification

4. **Réinitialisation Mot de Passe**
   - Demander réinitialisation par email
   - Validation jeton sécurisé
   - Définir nouveau mot de passe
   - Connexion automatique après réinitialisation

5. **Flux d'Invitation**
   - Recevoir email d'invitation
   - Valider jeton d'invitation
   - Compléter inscription
   - Rejoindre automatiquement organisation

### Gestion des Organisations

- **Gestion de Profil**
  - Mettre à jour nom organisation
  - Mettre à jour coordonnées (téléphone, email)
  - Mettre à jour détails adresse
  - Voir type et statut organisation

- **Gestion des Membres**
  - Voir tous les membres organisation
  - Inviter nouveaux membres avec sélection rôle
  - Mettre à jour rôles membres
  - Désactiver/réactiver membres
  - Rechercher et filtrer membres

- **Gestion des Invitations**
  - Voir invitations en attente
  - Renvoyer emails d'invitation
  - Annuler invitations en attente
  - Suivre statut invitation

### Fonctionnalités UI/UX

- **Design Responsive**
  - Approche mobile-first
  - Optimisé tablette et desktop
  - Barre latérale repliable sur mobile

- **Mode Sombre**
  - Détection préférence système
  - Basculement thème manuel
  - Sélection thème persistante

- **Internationalisation**
  - Sélecteur langue dans navigation
  - Routage basé locale URL
  - Contenu et UI traduits

- **Tableaux de Données**
  - Tri par colonnes
  - Filtrage et recherche
  - Contrôles pagination
  - Actions lignes

- **Gestion Formulaires**
  - Validation côté client
  - Affichage erreurs côté serveur
  - États de chargement
  - Notifications succès

---

## 🔐 Variables d'Environnement

### Variables Requises

| Variable | Description | Exemple |
|----------|-------------|---------|
| `NEXT_PUBLIC_API_URL` | URL base API backend | `http://localhost:3001` |
| `NEXT_PUBLIC_APP_URL` | URL application frontend | `http://localhost:3000` |

---

## 💻 Développement

### Scripts Disponibles

```bash
# Démarrer serveur développement
pnpm dev

# Build pour production
pnpm build

# Démarrer serveur production
pnpm start

# Exécuter linter
pnpm lint

# Exécuter vérification types
pnpm typecheck

# Exécuter tests (quand configuré)
pnpm test
```

### Style de Code

- **ESLint** - Linting code avec règles recommandées Next.js
- **Prettier** - Formatage code (configuré via ESLint)
- **TypeScript** - Vérification types stricte activée
- **Husky** - Hooks pre-commit pour linting et formatage

### Directives de Développement

1. **Structure Composants**
   - Utiliser composants fonctionnels avec hooks
   - Garder composants petits et focalisés
   - Extraire logique réutilisable dans hooks personnalisés
   - Utiliser TypeScript pour tous composants

2. **Gestion d'État**
   - Utiliser TanStack Query pour état serveur
   - Utiliser hooks React pour état local
   - Éviter prop drilling avec contexte si nécessaire

3. **Stylisation**
   - Utiliser classes utilitaires Tailwind CSS
   - Suivre design responsive mobile-first
   - Utiliser variables CSS pour thématisation
   - Garder CSS personnalisé minimal

4. **Intégration API**
   - Utiliser TanStack Query pour récupération données
   - Gérer états chargement et erreur
   - Implémenter mises à jour optimistes si approprié
   - Mettre en cache réponses de manière appropriée

5. **Internationalisation**
   - Ajouter tout texte utilisateur aux fichiers messages
   - Utiliser hook `useTranslations` pour traductions
   - Tester versions anglais et français

---

## 🏗 Build pour Production

```bash
# Build l'application
pnpm build

# Démarrer serveur production
pnpm start
```

### Liste de Vérification Production

- [ ] Définir `NEXT_PUBLIC_API_URL` vers URL backend production
- [ ] Définir `NEXT_PUBLIC_APP_URL` vers URL frontend production
- [ ] Activer HTTPS/TLS
- [ ] Configurer CORS approprié sur backend
- [ ] Configurer CDN pour ressources statiques
- [ ] Activer suivi erreurs (Sentry, etc.)
- [ ] Configurer analytiques (si nécessaire)
- [ ] Tester versions anglais et français
- [ ] Tester sur multiples appareils et navigateurs
- [ ] Vérifier tous flux d'authentification
- [ ] Vérifier performance avec Lighthouse

---

## 🔗 Liens

| Ressource | URL |
|-----------|-----|
| **Dépôt Backend** | https://github.com/xupytersolutions/pharma-platform-backend |
| **Tableau Jira** | https://xupyter-solutions.atlassian.net/jira/software/projects/PPP/boards |
| **PRD Notion** | https://notion.so/36ce103c1ae581458d62c165cb3665b5 |
| **Démo Live** | (Bientôt disponible) |

---

## 📝 Référence Commandes Clés

| Commande | Objectif |
|----------|----------|
| `pnpm install` | Installer dépendances |
| `pnpm dev` | Démarrer serveur développement |
| `pnpm build` | Build pour production |
| `pnpm start` | Exécuter build production |
| `pnpm lint` | Linter code |
| `pnpm typecheck` | Vérifier types TypeScript |

---

## 🤝 Contribution

1. Suivre style et modèles de code existants
2. Écrire TypeScript pour tout nouveau code
3. Ajouter traductions pour anglais et français
4. Tester sur multiples tailles d'écran
5. Assurer conformité accessibilité
6. Mettre à jour documentation si nécessaire

---

## 📄 Licence

NON LICENCIÉ - Projet privé

---

## 👥 Équipe

**Projet:** Plateforme d'Approvisionnement Pharmaceutique  
**Organisation:** Xupyter Solutions  
**Phase:** 1 - Fondation de Base (Complète)  
**Prochaine Phase:** Modules Approvisionnement & Soumissions

---

**Construit avec ❤️ en utilisant Next.js, React et Tailwind CSS**
