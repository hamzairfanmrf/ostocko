# Plateforme d'Approvisionnement Pharmaceutique - Backend

> API NestJS multi-tenant alimentant une plateforme intelligente d'approvisionnement pharmaceutique. Gère le cycle de vie complet des appels d'offres (RFQ) depuis les demandes d'approvisionnement des pharmacies jusqu'aux soumissions des fournisseurs, l'optimisation des achats basée sur des règles, et l'exécution des commandes — avec gestion des abonnements, notifications multicanaux et administration complète de la plateforme.

**Version:** Phase 1 MVP  
**Statut:** ✅ Fondation de Base Complète  
**Dernière Mise à Jour:** 31 mai 2026

---

## 📋 Table des Matières

- [Aperçu](#aperçu)
- [Stack Technologique](#stack-technologique)
- [Architecture](#architecture)
- [Statut d'Implémentation Phase 1](#statut-dimplémentation-phase-1)
- [Démarrage Rapide](#démarrage-rapide)
- [Structure du Projet](#structure-du-projet)
- [Documentation API](#documentation-api)
- [Variables d'Environnement](#variables-denvironnement)
- [Base de Données](#base-de-données)
- [Tests](#tests)
- [Déploiement](#déploiement)
- [Liens](#liens)

---

## 🎯 Aperçu

Le backend de la Plateforme d'Approvisionnement Pharmaceutique est une **API SaaS B2B multi-tenant** construite avec NestJS 11 et Prisma v6 sur PostgreSQL. Elle permet :

- Aux **pharmacies** de créer des demandes d'approvisionnement, collecter des soumissions de fournisseurs et optimiser les décisions d'achat
- Aux **fournisseurs** de recevoir des appels d'offres, soumettre des soumissions compétitives et suivre leurs performances
- Aux **administrateurs de plateforme** de gérer les organisations, les abonnements et surveiller la santé de la plateforme

### Fonctionnalités Clés

✅ **Architecture Multi-tenant** - Isolation complète des organisations avec contrôle d'accès basé sur les rôles  
✅ **Authentification JWT** - Flux sécurisé de jetons d'accès/rafraîchissement avec vérification d'email  
✅ **Gestion des Organisations** - Cycle de vie des organisations pharmacies et fournisseurs  
✅ **Gestion des Utilisateurs** - Flux d'invitation, attribution de rôles et administration des membres  
✅ **Système d'Email** - Support multi-fournisseur (Console/Mailpit/Resend) avec modèles  
🚧 **Module d'Approvisionnement** - Gestion du cycle de vie des appels d'offres (planifié)  
🚧 **Système de Soumissions** - Soumission et versionnage des soumissions fournisseurs (planifié)  
🚧 **Moteur d'Optimisation** - Optimisation des achats basée sur des règles (planifié)  
🚧 **Notifications** - Notifications in-app et par email (planifié)  
🚧 **Analytiques** - Insights d'approvisionnement et intelligence fournisseur (planifié)

---

## 🛠 Stack Technologique

| Domaine | Technologie | Version | Objectif |
|---------|------------|---------|----------|
| **Framework** | NestJS | 11.x | Architecture modulaire avec injection de dépendances |
| **Langage** | TypeScript | 5.7.x | Développement type-safe |
| **ORM** | Prisma | 6.x | Accès base de données type-safe avec migrations |
| **Base de Données** | PostgreSQL | 14+ | Stockage de données principal |
| **Authentification** | JWT | - | Flux personnalisé de jetons d'accès/rafraîchissement |
| **Validation** | class-validator | 0.15.x | Validation des DTO |
| **Documentation API** | Swagger/OpenAPI | - | Documentation API interactive |
| **Email** | Nodemailer/Resend | - | Livraison d'emails multi-fournisseur |
| **Tests** | Jest | 30.x | Tests unitaires et d'intégration |
| **Gestionnaire de Paquets** | pnpm | 9.x | Gestion de paquets rapide et efficace |

---

## 🏗 Architecture

### Flux de Requête

```
Requête Client
  ↓
  ThrottlerGuard          → Limitation de débit globale (60 req/min)
  ↓
  JwtAccessGuard          → Vérifier JWT, résoudre l'utilisateur depuis la base de données
  ↓
  PermissionGuard         → Vérifier @RequirePermission() contre les permissions de rôle
  ↓
  TenantGuard             → Bloquer les organisations SUSPENDUES/INACTIVES
  ↓
  Controller              → Gestionnaire de route avec validation DTO
  ↓
  Service                 → Logique métier et application de la machine d'états
  ↓
  Prisma Client           → Requêtes base de données (toujours filtrées par orgId)
  ↓
  ResponseInterceptor     → Enveloppe de réponse JSON standardisée
  ↓
  Réponse
```

### Modèle Multi-tenant

- **Isolation des Tenants** : Chaque entité a une colonne `organizationId`
- **Application** : TenantGuard bloque l'accès inter-tenant au niveau de la requête
- **Portée** : Toutes les requêtes automatiquement filtrées par l'`organizationId` de l'utilisateur
- **Piste d'Audit** : Toutes les opérations enregistrées avec le contexte organisationnel

### Décisions Architecturales Clés

| Décision | Choix | Justification |
|----------|-------|---------------|
| **Fournisseur d'Auth** | JWT personnalisé | Contrôle total, pas de dépendance tierce, rotation de jetons |
| **Multi-tenancy** | Basé sur colonne (orgId) | Simple, auditable, évite la complexité schéma-par-tenant |
| **Modèle d'Approvisionnement** | Piloté par appels d'offres | Reflète les flux réels d'approvisionnement pharmaceutique |
| **Suppressions Douces** | Horodatages deletedAt | Intégrité des données et conformité d'audit |
| **RBAC** | Rôles basés sur permissions | Granulaire, extensible, mis en cache au niveau du garde |

---

## ✅ Statut d'Implémentation Phase 1

### Modules Complétés

#### 🔐 Module d'Authentification
**Statut:** ✅ Complet  
**Chemin:** `src/modules/auth/`

- Authentification basée JWT avec jetons d'accès/rafraîchissement
- Inscription utilisateur avec vérification d'email
- Connexion avec limitation de débit (5 tentatives/min)
- Flux de réinitialisation de mot de passe avec jetons sécurisés
- Rotation et révocation de jetons
- Gardes : `JwtAccessGuard`, `PermissionGuard`, `RolesGuard`
- Décorateurs : `@CurrentUser()`, `@Public()`, `@RequirePermission()`, `@Roles()`

**Points de Terminaison:**
- `POST /api/auth/signup` - Enregistrer nouvel utilisateur avec organisation
- `POST /api/auth/login` - Authentifier utilisateur
- `POST /api/auth/logout` - Révoquer jetons de rafraîchissement
- `POST /api/auth/refresh` - Rafraîchir jeton d'accès
- `POST /api/auth/verify-email` - Vérifier adresse email
- `POST /api/auth/forgot-password` - Demander réinitialisation mot de passe
- `POST /api/auth/reset-password` - Réinitialiser mot de passe avec jeton
- `GET /api/auth/me` - Obtenir profil utilisateur actuel

#### 🏢 Module des Organisations
**Statut:** ✅ Complet  
**Chemin:** `src/modules/organizations/`

- Gestion des organisations multi-tenant
- Types d'organisation : Pharmacie, Fournisseur
- Cycle de vie organisation : Actif, Suspendu, Inactif
- Flux d'invitation de membres avec jetons sécurisés
- Gestion des membres (lister, mettre à jour, supprimer)
- Application de l'isolation tenant via `TenantGuard`

**Points de Terminaison:**
- `GET /api/organizations/current` - Obtenir organisation actuelle
- `PATCH /api/organizations/current` - Mettre à jour profil organisation
- `POST /api/organizations/invite` - Inviter utilisateur à l'organisation
- `GET /api/organizations/validate-invite` - Valider jeton d'invitation
- `POST /api/organizations/accept-invite` - Accepter invitation
- `GET /api/organizations/invites` - Lister invitations en attente
- `DELETE /api/organizations/invites/:id` - Annuler invitation
- `POST /api/organizations/invites/:id/resend` - Renvoyer invitation
- `GET /api/organizations/members` - Lister membres organisation
- `PATCH /api/organizations/members/:id` - Mettre à jour membre
- `DELETE /api/organizations/members/:id` - Supprimer membre

#### 👥 Module des Utilisateurs
**Statut:** ✅ Complet  
**Chemin:** `src/modules/users/`

- Opérations CRUD utilisateur (limité à l'organisation)
- Attribution et gestion des rôles
- Désactivation utilisateur (suppression douce)
- Réinitialisation mot de passe par admin
- Support de pagination

**Points de Terminaison:**
- `GET /api/users` - Lister utilisateurs (paginé)
- `GET /api/users/:id` - Obtenir détails utilisateur
- `POST /api/users` - Créer utilisateur directement
- `PATCH /api/users/:id` - Mettre à jour utilisateur
- `POST /api/users/:id/reset-password` - Réinitialisation mot de passe admin

#### 📧 Module Email
**Statut:** ✅ Complet  
**Chemin:** `src/modules/email/`

- Architecture multi-fournisseur (Console, Mailpit, Resend)
- Système de modèles d'email
- Support bilingue (EN/FR)
- Modèles : Bienvenue, Vérification Email, Réinitialisation Mot de Passe, Invitation

#### 🛡 Module Admin
**Statut:** ✅ Partiel  
**Chemin:** `src/modules/admin/`

- Points de terminaison d'administration plateforme
- Approbation/suspension d'organisation
- Gestion utilisateurs inter-organisations
- Accès journal d'audit

### Modules Planifiés (Phase 2+)

#### 🛒 Module d'Approvisionnement
**Statut:** 🚧 Planifié  
**Fonctionnalités:**
- Créer/modifier demandes d'approvisionnement
- Cycle de vie demande : Brouillon → En Attente → Finalisé → Annulé
- Articles produits avec quantités
- Ciblage fournisseurs
- Historique et suivi des demandes

#### 💰 Module de Soumissions
**Statut:** 🚧 Planifié  
**Fonctionnalités:**
- Soumission de soumissions fournisseur
- Prix par article avec remises
- Support d'exécution partielle
- Versionnage des soumissions
- Modifier/retirer soumissions

#### 🎯 Module d'Optimisation
**Statut:** 🚧 Planifié  
**Fonctionnalités:**
- Analyse Meilleur Fournisseur Par Produit
- 3 scénarios d'optimisation (Coût Minimum, Équilibré, Fournisseur Unique)
- Calcul des économies
- Classement fournisseurs

#### 📊 Module Intelligence Fournisseur
**Statut:** 🚧 Planifié  
**Fonctionnalités:**
- Suivi taux de réponse
- Analyse compétitivité prix
- Métriques qualité d'exécution
- Données de performance historiques

#### 🔔 Module Notifications
**Statut:** 🚧 Planifié  
**Fonctionnalités:**
- Notifications in-app (SSE)
- Notifications email
- Préférences de notification
- Modèles bilingues (EN/FR)

#### 📈 Module Analytiques
**Statut:** 🚧 Planifié  
**Fonctionnalités:**
- Rapports historique d'approvisionnement
- Analyse des économies
- Statistiques fournisseurs
- Métriques plateforme (admin)

#### 💳 Module Abonnements
**Statut:** 🚧 Planifié  
**Fonctionnalités:**
- Plans mensuels/annuels
- Suivi expiration abonnement
- Gestion période de grâce
- Gel/réactivation organisation

---

## 🚀 Démarrage Rapide

### Prérequis

- Node.js 20+ et pnpm 9+
- PostgreSQL 14+
- Git

### Installation

```bash
# Cloner le dépôt
git clone https://github.com/xupytersolutions/pharma-platform-backend
cd pharma-platform-backend

# Installer les dépendances
pnpm install

# Copier les variables d'environnement
cp .env.example .env

# Configurer votre fichier .env avec :
# - DATABASE_URL (chaîne de connexion PostgreSQL)
# - JWT_SECRET et JWT_REFRESH_SECRET (min 32 caractères chacun)
# - EMAIL_PROVIDER (console, mailpit, ou resend)
# - APP_URL (URL de votre backend)
# - FRONTEND_URL (pour CORS)

# Exécuter les migrations de base de données
pnpm db:migrate

# (Optionnel) Alimenter avec des données de développement
pnpm db:seed

# Démarrer le serveur de développement
pnpm start:dev
```

L'API sera disponible à `http://localhost:3001`  
Documentation Swagger à `http://localhost:3001/api/docs`

---

## 📁 Structure du Projet

```
pharma-platform-backend/
├── prisma/
│   ├── schema.prisma           # Schéma de base de données
│   ├── migrations/             # Migrations de base de données
│   ├── generated/              # Client Prisma généré
│   └── seed.ts                 # Données de développement
├── src/
│   ├── common/
│   │   ├── decorators/         # Décorateurs personnalisés (@CurrentUser, @Public, etc.)
│   │   ├── filters/            # Filtres d'exception
│   │   ├── guards/             # Gardes d'auth (JWT, Permission, Tenant, Roles)
│   │   ├── interceptors/       # Intercepteurs de réponse
│   │   └── pipes/              # Pipes de validation
│   ├── config/                 # Modules de configuration
│   ├── modules/
│   │   ├── auth/               # Module d'authentification
│   │   ├── organizations/      # Gestion des organisations
│   │   ├── users/              # Gestion des utilisateurs
│   │   ├── email/              # Service email
│   │   └── admin/              # Administration plateforme
│   ├── app.module.ts           # Module d'application racine
│   └── main.ts                 # Point d'entrée application
├── bruno-collection/           # Collection de tests API Bruno
├── docs/
│   ├── api/                    # Documentation points de terminaison API
│   ├── modules/                # Documentation spécifique aux modules
│   ├── prd/                    # Exigences produit
│   └── project.md              # Aperçu du projet
├── test/                       # Fichiers de test
├── .env.example                # Modèle variables d'environnement
├── package.json                # Dépendances et scripts
├── tsconfig.json               # Configuration TypeScript
└── README.md                   # Ce fichier
```

---

## 📚 Documentation API

### Documentation Interactive

Visitez `http://localhost:3001/api/docs` pour la documentation complète Swagger/OpenAPI avec :
- Tous les points de terminaison avec schémas requête/réponse
- Exigences d'authentification
- Fonctionnalité d'essai
- Définitions de modèles

### Tests API avec Bruno

Une collection complète Bruno API est disponible dans `bruno-collection/` pour tester tous les points de terminaison.

**Configuration:**
1. Installer [Bruno](https://www.usebruno.com/)
2. Ouvrir le dossier `bruno-collection` dans Bruno
3. Configurer les variables d'environnement dans `environments/Local.bru`
4. Commencer les tests !

Voir [bruno-collection/README.md](bruno-collection/README.md) pour instructions détaillées.

### Documentation des Modules

Documentation détaillée pour chaque module disponible dans `docs/modules/` :

- [Authentification](docs/modules/auth.md) - Auth JWT, gardes, décorateurs
- [Organisations](docs/modules/organizations.md) - Gestion multi-tenant
- [Utilisateurs](docs/modules/users.md) - Cycle de vie et rôles utilisateur
- [Email](docs/modules/email.md) - Service email et modèles
- [Admin](docs/modules/admin.md) - Administration plateforme

### Documentation Points de Terminaison API

Contexte métier et notes de sécurité pour les points de terminaison :

- [API Organisations](docs/api/organizations.md)
- [API Utilisateurs](docs/api/users.md)

---

## 🔐 Variables d'Environnement

### Variables Requises

| Variable | Description | Exemple |
|----------|-------------|---------|
| `DATABASE_URL` | Chaîne de connexion PostgreSQL | `postgresql://user:pass@localhost:5432/pharma` |
| `JWT_SECRET` | Secret signature jeton d'accès (min 32 car) | `votre-super-secret-jwt-key-min-32-chars` |
| `JWT_REFRESH_SECRET` | Secret signature jeton rafraîchissement (min 32 car) | `votre-super-secret-refresh-key-min-32-chars` |
| `APP_URL` | URL publique backend | `http://localhost:3001` |

### Variables Optionnelles

| Variable | Description | Défaut |
|----------|-------------|--------|
| `APP_PORT` | Port HTTP à lier | `3001` |
| `NODE_ENV` | Mode environnement | `development` |
| `FRONTEND_URL` | URL frontend pour CORS | `http://localhost:3000` |
| `EMAIL_PROVIDER` | Pilote email (console/mailpit/resend) | `console` |
| `RESEND_API_KEY` | Clé API Resend (si utilisation Resend) | - |
| `MAILPIT_HOST` | Hôte Mailpit (si utilisation Mailpit) | `localhost` |
| `MAILPIT_PORT` | Port SMTP Mailpit | `1025` |

---

## 🗄 Base de Données

### Gestion du Schéma

Le schéma de base de données est géré avec Prisma :

```bash
# Générer client Prisma après modifications schéma
pnpm db:generate

# Créer une nouvelle migration
pnpm db:migrate

# Appliquer migrations en production
pnpm db:migrate:prod

# Réinitialiser base de données (⚠️ supprime toutes les données)
pnpm db:reset

# Ouvrir Prisma Studio (GUI base de données)
pnpm db:studio

# Alimenter données de développement
pnpm db:seed
```

### Entités Clés

- **User** - Utilisateurs plateforme avec appartenance organisation
- **Organization** - Racine tenant (Pharmacie ou Fournisseur)
- **Role** - Rôles RBAC (Admin Plateforme, Propriétaire Pharmacie, Propriétaire Fournisseur, etc.)
- **Permission** - Permissions granulaires (users.create, procurement.finalize, etc.)
- **RolePermission** - Mappage rôle-vers-permission
- **UserInvite** - Invitations organisation en attente
- **RefreshToken** - Jetons de rafraîchissement actifs
- **PasswordResetToken** - Jetons réinitialisation mot de passe
- **AuditLog** - Piste d'audit pour opérations critiques

---

## 🧪 Tests

```bash
# Exécuter tous les tests
pnpm test

# Exécuter tests en mode watch
pnpm test:watch

# Exécuter tests avec couverture
pnpm test:cov

# Exécuter tests e2e
pnpm test:e2e

# Exécuter fichier de test spécifique
pnpm test users.service.spec.ts
```

### Structure des Tests

- **Tests Unitaires** : Fichiers `*.spec.ts` à côté du code source
- **Tests E2E** : Répertoire `test/`
- **Couverture Actuelle** : 258 tests, 31 suites — ~95% instructions/lignes, ~97% fonctions

| Module | Instructions | Fonctions |
|---|---|---|
| Auth | 100% | 100% |
| Users | 100% | 100% |
| Organizations | 100% | 100% |
| Admin | 100% | 100% |
| Email + providers | 100% | 100% |
| Guards | 100% | 100% |
| Interceptors / décorateurs | 100% | 100% |

Le gap de branches restant (~11%) provient des branches générées par les décorateurs NestJS.

---

## 🚢 Déploiement

### Build de Production

```bash
# Build pour production
pnpm build

# Exécuter serveur production
pnpm start:prod
```

### Configuration Environnement

1. Définir `NODE_ENV=production`
2. Utiliser secrets forts pour `JWT_SECRET` et `JWT_REFRESH_SECRET`
3. Configurer URL base de données production
4. Configurer fournisseur email (Resend recommandé)
5. Activer HTTPS/TLS
6. Configurer CORS pour URL frontend production

### Migrations Base de Données

```bash
# Appliquer migrations en attente en production
pnpm db:migrate:prod
```

### Vérification Santé

```bash
# Vérifier santé API
curl http://localhost:3001/health
```

---

## 🔗 Liens

| Ressource | URL |
|-----------|-----|
| **Dépôt Frontend** | https://github.com/Zaid-deve/pharma-platform-frontend |
| **Tableau Jira** | https://xupyter-solutions.atlassian.net/jira/software/projects/PPP/boards |
| **PRD Notion** | https://notion.so/36ce103c1ae581458d62c165cb3665b5 |
| **Documentation API** | http://localhost:3001/api/docs (en cours d'exécution) |

---

## 📝 Référence Commandes Clés

| Commande | Objectif |
|----------|----------|
| `pnpm install` | Installer dépendances |
| `pnpm start:dev` | Démarrer serveur développement avec rechargement à chaud |
| `pnpm build` | Build pour production |
| `pnpm start:prod` | Exécuter serveur production |
| `pnpm lint` | Linter code avec ESLint |
| `pnpm format` | Formater code avec Prettier |
| `pnpm test` | Exécuter tests |
| `pnpm test:cov` | Exécuter tests avec couverture |
| `pnpm db:migrate` | Exécuter migrations base de données (dev) |
| `pnpm db:migrate:prod` | Exécuter migrations (production) |
| `pnpm db:generate` | Régénérer client Prisma |
| `pnpm db:seed` | Alimenter données développement |
| `pnpm db:studio` | Ouvrir Prisma Studio |
| `pnpm db:reset` | Réinitialiser base de données (⚠️ destructif) |

---

## 🤝 Contribution

1. Lire l'[Aperçu du Projet](docs/project.md)
2. Consulter documentation modules dans `docs/modules/`
3. Vérifier le guide [AGENTS.md](AGENTS.md) pour directives développement
4. Suivre le style et les modèles de code existants
5. Écrire tests pour nouvelles fonctionnalités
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

**Construit avec ❤️ en utilisant NestJS, Prisma et PostgreSQL**
