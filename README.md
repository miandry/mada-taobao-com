# MadaTaobao

Plateforme e-commerce Chine → Madagascar : permettre aux utilisateurs malgaches d'acheter sur Taobao, Tmall et 1688, avec un accompagnement en français et en malagasy, un prix en Ariary (MGA) et un suivi jusqu'à Madagascar.

> **À lire d'abord.** Ce README décrit **ce qui existe réellement dans le code** à ce jour. Le cahier des charges technique (v1.0, décembre 2026) sert de cible d'architecture : tout ce qui en relève mais n'est pas encore codé est regroupé dans la section [Écart avec le cahier des charges](#écart-avec-le-cahier-des-charges) et marqué « prévu ».

---

## Sommaire

1. [Vue d'ensemble](#vue-densemble)
2. [Stack technique réelle](#stack-technique-réelle)
3. [Structure du dépôt](#structure-du-dépôt)
4. [Backend API (`apps/api`)](#backend-api-appsapi)
5. [Frontend mobile PWA (`apps/mobile`)](#frontend-mobile-pwa-appsmobile)
6. [Frontend desktop (`apps/desktop`)](#frontend-desktop-appsdesktop)
7. [Administration (`apps/admin`)](#administration-appsadmin)
8. [Installation et lancement en local](#installation-et-lancement-en-local)
9. [Configuration (variables d'environnement)](#configuration-variables-denvironnement)
10. [Tests et qualité](#tests-et-qualité)
11. [Écart avec le cahier des charges](#écart-avec-le-cahier-des-charges)
12. [Points d'attention](#points-dattention)

---

## Vue d'ensemble

Monorepo **pnpm + Turborepo** contenant quatre applications :

| Application | Rôle | Techno | Port local |
|---|---|---|---|
| `apps/api` | Backend REST unique (`/api/v1`) | NestJS 12 + Prisma 7 + PostgreSQL | `3000` |
| `apps/desktop` | Vitrine / site desktop | Nuxt 4 + Vue 3 | `3001` |
| `apps/mobile` | Application mobile installable (PWA) | Nuxt 4 + Vue 3 | `3002` |
| `apps/admin` | Back-office (taux de change CNY/MGA) | Nuxt 4 + Vue 3 | `3003` |

Les trois frontends n'appellent jamais l'API directement depuis le navigateur : chacun passe par ses propres **routes serveur Nuxt/Nitro** (`server/api/*`), qui relaient vers l'API NestJS ou vers le fournisseur de données produits **HioBuy**.

```
Navigateur ──> Nuxt (desktop / mobile / admin)
                 └─ server/api/*  ──┬──> API NestJS (/api/v1) ──> PostgreSQL
                                    └──> api.hiobuy.com (recherche / détail / recherche par image)
```

Infrastructure locale : `docker-compose.yml` lance **PostgreSQL 17** et **Redis 7** (écoute sur `127.0.0.1` uniquement). Redis est démarré mais **pas encore utilisé** par l'API.

---

## Stack technique réelle

| Domaine | Présent dans le code |
|---|---|
| Runtime | Node.js `>= 22.12.0` (déclaré dans `package.json` racine) |
| Monorepo | pnpm workspaces (`apps/*`, `packages/*`) + Turborepo 2 |
| Backend | NestJS 12 (ESM), TypeScript 6, Express |
| ORM / BDD | Prisma 7 (`prisma-client`, adaptateur `@prisma/adapter-pg`), PostgreSQL 17 |
| Auth | JWT HS256 signés avec `jose`, mots de passe hachés avec `argon2`, refresh tokens opaques avec rotation |
| Validation | `class-validator` + `ValidationPipe` global (whitelist, rejet des champs inconnus) |
| Doc API | `@nestjs/swagger` (OpenAPI) servi sur `/docs` |
| Rate limiting | `@nestjs/throttler` (en mémoire, 120 req/min par défaut) |
| Observabilité | `@nestjs/observe` (actif seulement si `OBSERVE_APP_KEY` est défini) |
| i18n | Catalogues JSON maison FR / MG côté API ; textes FR / MG intégrés aux pages côté frontends |
| Frontends | Nuxt 4, Vue 3, CSS écrit à la main (`app/assets/css/main.css`) |
| PWA | `manifest.webmanifest` + service worker écrit à la main (`public/sw.js`) |
| Tests | Vitest 4 (+ Supertest pour l'e2e), lint `oxlint` |
| Conteneurs | Docker Compose pour PostgreSQL et Redis uniquement |

---

## Structure du dépôt

```
mada-taobao-com/
├── package.json            # scripts turbo : dev, build, lint, typecheck
├── pnpm-workspace.yaml     # workspaces + dépendances autorisées à builder (prisma, argon2, esbuild…)
├── turbo.json
├── docker-compose.yml      # postgres:17-alpine + redis:7-alpine
├── .env                    # variables Postgres / Redis / DATABASE_URL (non versionné)
│
├── apps/
│   ├── api/                # Backend NestJS
│   │   ├── prisma/
│   │   │   ├── schema.prisma          # schéma complet (≈ 80 modèles, 45 enums)
│   │   │   └── migrations/20261214072906_init/
│   │   ├── generated/prisma/          # client Prisma généré
│   │   ├── src/
│   │   │   ├── main.ts                # bootstrap, préfixe /api/v1, CORS, en-têtes, Swagger
│   │   │   ├── app.module.ts
│   │   │   ├── auth/                  # inscription, connexion, refresh, vérification, reset
│   │   │   ├── users/                 # profil, adresses, sessions, statut de compte (admin)
│   │   │   ├── products/              # catalogue public + curation / traductions (admin)
│   │   │   ├── suppliers/             # fournisseurs + revue (admin)
│   │   │   ├── product-import/        # import d'un lien Taobao/Tmall/1688 via un partenaire autorisé
│   │   │   ├── exchange-rates/        # taux CNY→MGA courant + historique + mise à jour (admin)
│   │   │   ├── health/                # /health et /health/ready
│   │   │   ├── common/                # filtre d'erreurs, réponse standard, request-id, locale
│   │   │   ├── i18n/{fr,mg}/          # messages d'API bilingues
│   │   │   └── prisma/                # PrismaService
│   │   └── test/app.e2e-spec.ts
│   │
│   ├── desktop/            # Nuxt 4 – site desktop
│   │   ├── app/pages/index.vue, app/pages/admin/exchange-rate.vue
│   │   └── server/api/     # catalog, exchange-rate, auth/login, admin/exchange-rate, products/*
│   │
│   ├── mobile/             # Nuxt 4 – PWA
│   │   ├── app/pages/index.vue, app/data/demoProducts.ts, app/plugins/pwa.client.ts
│   │   ├── public/         # manifest.webmanifest, sw.js, offline.html, icons/icon.svg
│   │   └── server/api/     # catalog, exchange-rate, auth/{login,logout,refresh,register}, products/*
│   │
│   └── admin/              # Nuxt 4 – back-office
│       ├── app/pages/index.vue (redirige vers /admin/exchange-rate)
│       ├── app/pages/admin/exchange-rate.vue
│       └── server/api/     # auth/login, admin/exchange-rate (GET, PATCH)
│
├── packages/               # api-client/, config/, shared/, validation/ → dossiers VIDES pour l'instant
└── infrastructure/docker/  # dossier VIDE pour l'instant
```

---

## Backend API (`apps/api`)

### Conventions transverses

- **Préfixe** : toutes les routes sont sous `/api/v1`. Swagger : `http://localhost:3000/docs`.
- **Réponse standard** : `{ success, code?, message, data, locale }` ; les erreurs passent par `ApiExceptionFilter` avec un code stable (ex. `AUTH_INVALID_CREDENTIALS`).
- **Langue** : ordre de résolution `X-Locale` (ou `?locale=`) → préférence de l'utilisateur connecté → `Accept-Language` → français par défaut. Langues acceptées : `fr`, `mg`.
- **Request ID** : en-tête `X-Request-Id` repris s'il est valide, sinon généré, et renvoyé dans la réponse.
- **Sécurité HTTP** : `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `x-powered-by` désactivé, CORS limité à `CORS_ORIGINS` (aucune origine si vide).
- **Rôles** (`RoleType`) : `CUSTOMER`, `ADMIN`, `SUPER_ADMIN`, `SUPPORT`, `PURCHASING_AGENT`, `WAREHOUSE_OPERATOR`, `FINANCE_OPERATOR`, `LOGISTICS_OPERATOR`. Contrôle via `AccessTokenGuard` + `RolesGuard`.

### Endpoints implémentés

**Santé**

| Méthode | Route | Accès |
|---|---|---|
| GET | `/health` | public (liveness) |
| GET | `/health/ready` | public (vérifie PostgreSQL) |

**Authentification** (`/auth`, avec limites de débit spécifiques par route)

| Méthode | Route | Description |
|---|---|---|
| POST | `/auth/register` | Inscription |
| POST | `/auth/login` | Connexion → access token (15 min) + refresh token (30 j) |
| POST | `/auth/refresh` | Rotation du refresh token (détection de réutilisation → révocation de la famille et de la session) |
| POST | `/auth/logout` | Révoque la session courante (authentifié) |
| POST | `/auth/verify` | Valide un jeton de vérification de compte |
| POST | `/auth/verification/request` | Renvoie un lien de vérification |
| POST | `/auth/phone-verification/request` | Demande de vérification du téléphone (authentifié) |
| POST | `/auth/phone-verification/confirm` | Confirmation du téléphone (authentifié) |
| POST | `/auth/password-reset/request` | Demande de réinitialisation (jeton valable 30 min) |
| POST | `/auth/password-reset/complete` | Nouveau mot de passe |

Les e-mails / SMS sont envoyés par un adaptateur HTTP générique (`MESSAGE_DELIVERY_URL`), avec les modèles `account-verification`, `phone-verification` et `password-reset`. Sans cette URL, aucun message n'est délivré.

**Utilisateurs**

| Méthode | Route | Accès |
|---|---|---|
| GET / PATCH | `/users/me` | utilisateur connecté |
| GET / POST | `/users/me/addresses` | utilisateur connecté |
| PATCH / DELETE | `/users/me/addresses/:id` | utilisateur connecté |
| GET | `/users/me/sessions` | utilisateur connecté |
| DELETE | `/users/me/sessions/:id` | utilisateur connecté |
| PATCH | `/users/:id/status` | `ADMIN`, `SUPER_ADMIN` (suspension / réactivation) |

**Produits et fournisseurs**

| Méthode | Route | Accès |
|---|---|---|
| GET | `/products` | public, paginé (`page`, `pageSize`), filtres `search`, `categoryId`, `sourcePlatform`, `availability`, tri |
| GET | `/products/:id` | public |
| PATCH | `/products/:id/curation` | `ADMIN`, `SUPER_ADMIN`, `PURCHASING_AGENT` |
| PATCH | `/products/:id/translations/:locale` | `ADMIN`, `SUPER_ADMIN` (`fr` ou `mg`) |
| GET | `/suppliers`, `/suppliers/:id` | public |
| PATCH | `/suppliers/:id/review` | `ADMIN`, `SUPER_ADMIN` |

Le catalogue public ne renvoie que les produits actifs, curés, **dont les traductions FR et MG ont été relues** par un administrateur.

**Import de produits** (`/product-imports`, authentifié)

| Méthode | Route | Accès |
|---|---|---|
| POST | `/product-imports` | `ADMIN`, `SUPER_ADMIN`, `PURCHASING_AGENT` |
| GET | `/product-imports`, `/product-imports/:id` | utilisateur connecté (filtré selon le rôle) |

Fonctionnement réel :
- seuls les liens **HTTPS** des domaines `taobao.com`, `tmall.com`, `1688.com` (et sous-domaines) sont acceptés, sans identifiants, sans port ; l'identifiant produit est extrait puis l'URL est normalisée (`source-url.ts`) ;
- l'API **ne récupère jamais la page du fournisseur** : elle appelle un partenaire autorisé (`PRODUCT_IMPORT_PROVIDER_URL`) avec `{ platform, sourceUrl, externalProductId }`, délai max 12 s ;
- l'appel est **synchrone** (pas de file d'attente) ; le job passe `PENDING` → `MERGED` ou `FAILED` ;
- les traductions importées et les fournisseurs créés restent « à relire » / « non vérifiés » jusqu'à validation admin.

**Taux de change**

| Méthode | Route | Accès |
|---|---|---|
| GET | `/exchange-rates/current` | public — taux CNY→MGA en vigueur |
| GET | `/admin/exchange-rates/CNY/MGA` | `ADMIN`, `SUPER_ADMIN` — 20 derniers taux |
| PATCH | `/admin/exchange-rates/CNY/MGA` | `ADMIN`, `SUPER_ADMIN` — nouveau taux |

Un nouveau taux clôt le précédent (`effectiveTo`), est stocké en `Decimal`, et l'opération est tracée dans `AuditLog`, le tout dans une transaction.

### Base de données (Prisma)

`apps/api/prisma/schema.prisma` décrit déjà le modèle de données complet de la plateforme, bien au-delà des modules codés. Une seule migration existe (`20261214072906_init`).

| Domaine | Modèles |
|---|---|
| Identité | `User`, `UserProfile`, `UserAddress`, `UserRole`, `UserSession`, `RefreshToken`, `UserVerification`, `PasswordReset` |
| Catalogue | `Supplier`, `ProductCategory`, `Product`, `ProductTranslation`, `ProductImage`, `ProductVariant`, `ProductAttribute`, `ProductSource`, `ProductImport` |
| Commerce | `Cart`, `CartItem`, `CartItemVariant`, `Order`, `OrderItem`, `OrderStatusHistory`, `OrderNote`, `OrderDocument` |
| Finance | `Currency`, `ExchangeRate`, `FeeConfiguration`, `PriceQuote`, `Payment`, `PaymentTransaction`, `Refund`, `FinancialLedgerEntry` |
| Entrepôt / logistique | `Warehouse`, `WarehousePackage`, `WarehousePackageItem`, `WarehousePhoto`, `QualityControl`, `PackageMeasurement`, `PackageConsolidation`, `WarehouseEvent`, `ShippingCarrier`, `ShippingRate`, `DeliveryAddress`, `Shipment`, `ShipmentItem`, `ShippingTrackingEvent` |
| Notifications | `NotificationTemplate`, `NotificationPreference`, `Notification` |
| Système | `AuditLog`, `SystemSetting`, `Integration`, `WebhookEvent` |

> Les tables panier, commandes, paiements, ledger, entrepôt, expédition et notifications **existent dans le schéma** mais **aucun module NestJS ne les expose encore**.

---

## Frontend mobile PWA (`apps/mobile`)

Application d'une seule page (`app/pages/index.vue`) avec navigation par écrans internes, bilingue FR / MG (choix mémorisé dans `localStorage`, clé `mada-locale`).

Fonctionnalités présentes :
- accueil, catégories, produits populaires (données de démonstration dans `app/data/demoProducts.ts` quand le catalogue est vide) ;
- **recherche par mot-clé** sur Taobao ou 1688 via HioBuy ;
- **recherche par photo** via HioBuy ;
- **fiche produit** depuis un lien Taobao / Tmall / 1688 ou un identifiant (variantes, vendeur, stock, commande minimale…) ;
- affichage du **taux CNY→MGA** récupéré depuis l'API ;
- un **exemple de devis** en Ariary (produit, transport Chine, frais de service, transport international) **pour les produits de démonstration uniquement**, explicitement non contractuel ; le bouton « continuer » est désactivé ;
- inscription, connexion, refresh et déconnexion.

Routes serveur (`server/api/`) :

| Route Nuxt | Relais vers |
|---|---|
| `GET /api/catalog` | API `GET /products` (8 produits, délai 5 s, renvoie une liste vide si l'API est indisponible) |
| `GET /api/exchange-rate` | API `GET /exchange-rates/current` |
| `POST /api/auth/{register,login,refresh,logout}` | API `/auth/*` — le refresh token est placé dans un cookie **HttpOnly** `mada_refresh` (chemin `/api/auth`, `SameSite=Lax`, `Secure` en production) ; seul l'access token est renvoyé au navigateur |
| `POST /api/products/search` | HioBuy `/v1/products/search` (limite : 15 req/min et 4 req/10 s par IP, en mémoire) |
| `POST /api/products/search-by-image` | HioBuy `/v1/products/search-by-image` (image < 4 Mo) |
| `POST /api/products/detail` | HioBuy `/v1/products/detail` (domaines Taobao / Tmall / 1688 uniquement) |
| `GET /api/products/image?url=` | Proxy d'images limité aux hôtes `alicdn.com`, `taobaocdn.com`, `tbcdn.cn`, `hiobuy.com` (HTTPS, < 8 Mo, 10 s) |

PWA :
- `public/manifest.webmanifest` (nom, couleurs, icône SVG, affichage `standalone`, orientation portrait) ;
- `public/sw.js` enregistré par `app/plugins/pwa.client.ts` :
  - précache de `offline.html`, du manifest et de l'icône ;
  - navigation : **Network First**, repli sur le cache puis sur `offline.html` ;
  - `/_nuxt/*` et `/icons/*` : cache puis mise à jour en arrière-plan ;
  - **aucune mise en cache** des requêtes `/api/*` ni des requêtes non-GET.

---

## Frontend desktop (`apps/desktop`)

Page d'accueil unique (`app/pages/index.vue`) : hero, catalogue, « comment ça marche », pourquoi nous, sources, contact. Bilingue FR / MG.

Fonctionnalités : recherche par mot-clé, recherche par photo et fiche produit via HioBuy (mêmes routes serveur que le mobile), catalogue et taux de change depuis l'API.

Routes serveur : `catalog`, `exchange-rate`, `auth/login`, `products/{search,search-by-image,detail,image}`, ainsi que `admin/exchange-rate` (GET / PATCH) et une page `app/pages/admin/exchange-rate.vue` — **doublon** de l'application `apps/admin`.

---

## Administration (`apps/admin`)

Back-office minimal : la racine redirige vers `/admin/exchange-rate`, page qui permet à un administrateur de se connecter, de consulter l'historique et de saisir un nouveau taux CNY→MGA.

Routes serveur : `POST /api/auth/login`, `GET` et `PATCH /api/admin/exchange-rate` (exigent un en-tête `Authorization: Bearer …`, relayé à l'API).

---

## Installation et lancement en local

### Prérequis

- Node.js **22.12 ou plus**
- pnpm
- Docker + Docker Compose

### 1. Installer les dépendances

```bash
pnpm install
```

### 2. Démarrer PostgreSQL et Redis

Créer le fichier `.env` à la racine (voir [Configuration](#configuration-variables-denvironnement)), puis :

```bash
docker compose up -d
```

### 3. Préparer la base de données

```bash
cd apps/api
# créer apps/api/.env (DATABASE_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, …)
npx prisma migrate deploy     # applique la migration init
npx prisma generate           # régénère le client dans generated/prisma
```

### 4. Lancer les applications

Tout lancer avec Turborepo depuis la racine :

```bash
pnpm dev
```

> Attention : le script de l'API s'appelle `start:dev`, pas `dev`. `pnpm dev` à la racine démarre donc **uniquement les trois frontends**. Lancer l'API séparément :

```bash
pnpm --filter api start:dev           # http://localhost:3000/api/v1  (Swagger : /docs)
pnpm --filter @mada-taobao/desktop dev   # http://127.0.0.1:3001
pnpm --filter @mada-taobao/mobile dev    # http://127.0.0.1:3002
pnpm --filter @mada-taobao/admin dev     # http://127.0.0.1:3003
```

### Build

```bash
pnpm build                  # turbo run build (sorties .nuxt/, .output/, dist/)
pnpm --filter api start:prod   # node dist/src/main
```

---

## Configuration (variables d'environnement)

Aucun fichier `.env.example` n'existe encore dans le dépôt ; les `.env` sont ignorés par Git. Ne jamais versionner de secrets.

**Racine — `.env`** (lu par `docker-compose.yml`)

| Variable | Rôle |
|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Identifiants PostgreSQL |
| `REDIS_PASSWORD` | Mot de passe Redis |
| `DATABASE_URL` | Chaîne de connexion PostgreSQL |
| `REDIS_HOST`, `REDIS_PORT` | Déclarés, non utilisés par le code actuel |

**API — `apps/api/.env`**

| Variable | Obligatoire | Rôle |
|---|---|---|
| `DATABASE_URL` | oui | Connexion PostgreSQL (Prisma) |
| `JWT_ACCESS_SECRET` | oui | Clé de signature des access tokens (≥ 32 octets aléatoires) |
| `JWT_REFRESH_SECRET` | oui | Clé distincte liée aux refresh tokens (≥ 32 octets aléatoires) |
| `PORT` | non | Port HTTP (3000 par défaut) |
| `CORS_ORIGINS` | conseillé | Origines web autorisées, séparées par des virgules |
| `PUBLIC_APP_URL` | conseillé | Origine HTTPS utilisée dans les liens de vérification / réinitialisation |
| `MESSAGE_DELIVERY_URL`, `MESSAGE_DELIVERY_TOKEN` | pour l'envoi | Adaptateur e-mail / SMS |
| `PRODUCT_IMPORT_PROVIDER_URL`, `PRODUCT_IMPORT_PROVIDER_TOKEN` | pour l'import | Partenaire de données produits autorisé |
| `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET` | non | Télémétrie NestJS Observe |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | pour Google | Client OAuth « Application Web » de Google Cloud. Sans eux, « Continuer avec Google » répond 503 `AUTH_GOOGLE_NOT_CONFIGURED` |
| `GOOGLE_CALLBACK_URL` | pour Google | URI de redirection déclarée chez Google, ex. `http://localhost:3000/api/v1/auth/google/callback` |
| `GOOGLE_REDIRECT_MOBILE_URL`, `GOOGLE_REDIRECT_DESKTOP_URL` | pour Google | Page de retour de chaque app (`http://localhost:3002/auth/google`, `http://localhost:3001/auth/google`). Jamais lue depuis la requête |
| `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` | pour Facebook | App Meta for Developers avec le produit « Facebook Login ». Sans eux, « Continuer avec Facebook » répond 503 `AUTH_FACEBOOK_NOT_CONFIGURED` |
| `FACEBOOK_CALLBACK_URL` | pour Facebook | « URI de redirection OAuth valide » déclarée chez Meta, ex. `http://localhost:3000/api/v1/auth/facebook/callback` |
| `FACEBOOK_GRAPH_VERSION` | non | Version Graph API figée (défaut `v27.0`) |
| `FACEBOOK_REDIRECT_MOBILE_URL`, `FACEBOOK_REDIRECT_DESKTOP_URL` | pour Facebook | Page de retour de chaque app (`http://localhost:3002/auth/facebook`, `http://localhost:3001/auth/facebook`). URL de suppression des données à déclarer chez Meta : `<API>/api/v1/auth/facebook/data-deletion` |
| `NUXT_PUBLIC_FACEBOOK_LOGIN` (apps mobile et desktop) | non | `true` pour afficher « Continuer avec Facebook ». Masqué par défaut tant que l'app Meta n'est pas en ligne |

**Frontends — `apps/{desktop,mobile}/.env`**

| Variable | Rôle |
|---|---|
| `HIOBUY_API_KEY` | Clé serveur HioBuy (recherche, détail, recherche par image). **Uniquement côté serveur** |
| `NUXT_API_BASE_URL` | URL de l'API (défaut `http://localhost:3000/api/v1`) |

**Admin — `apps/admin`**

| Variable | Rôle |
|---|---|
| `NUXT_API_BASE_URL` | URL de l'API |
| `NUXT_PUBLIC_STOREFRONT_URL` | URL de la vitrine (défaut `http://127.0.0.1:3001`) |

---

## Tests et qualité

Côté API uniquement :

```bash
cd apps/api
pnpm test          # tests unitaires Vitest (*.spec.ts à côté du code)
pnpm test:e2e      # test/app.e2e-spec.ts
pnpm test:cov      # couverture
pnpm lint          # oxlint --type-aware
```

Tests existants : `auth.service`, `prisma.service`, intégrité du schéma Prisma (`schema-integrity.spec.ts`), `products.service`, `product-import.service`, `source-url` (validation des liens fournisseurs), i18n, `app.controller`, plus un test e2e.

Les frontends n'ont **ni tests, ni scripts `lint` / `typecheck`**.

---

## Écart avec le cahier des charges

Légende : ✅ en place · 🟡 partiel · ⏳ prévu (absent du code)

### Architecture et monorepo

| Élément du cahier des charges | État | Remarque |
|---|---|---|
| Monorepo pnpm + Turborepo | ✅ | |
| `apps/mobile`, `apps/desktop`, `apps/admin` | ✅ | Le backend s'appelle `apps/api` (et non `apps/backend`) |
| Packages partagés (`api-client`, `shared-types`, `validation`, `i18n`, `business-rules`, `design-tokens`) | ⏳ | `packages/api-client`, `config`, `shared`, `validation` existent mais sont **vides** |
| `infrastructure/` (docker, nginx, monitoring, deployment) | ⏳ | Seul `infrastructure/docker/` existe, vide |
| `tests/` (integration, e2e, performance) et `docs/` | ⏳ | |
| Domaines `www`, `mobile`, `api`, `auth`, `admin` + HTTPS, CDN/WAF, Nginx | ⏳ | Aucune configuration de déploiement |

### Backend (modules)

| Module | État | Remarque |
|---|---|---|
| A. Identity | ✅ | Inscription, connexion, refresh avec rotation, déconnexion, vérification e-mail/téléphone, reset, sessions, rôles. Pas d'Authorization Code + PKCE ni de service `auth.` dédié |
| B. User | 🟡 | Profil, adresses, sessions, statut de compte. Préférences/historique à compléter |
| C. Product | 🟡 | Catalogue, curation, traductions relues. Favoris non exposés |
| D. Supplier | 🟡 | Lecture + revue admin ; import via partenaire autorisé. Pas de synchronisation ni d'architecture `SupplierConnector` multiple |
| E. AI | ⏳ | La recherche par image et la traduction passent aujourd'hui par HioBuy côté frontends |
| F. Pricing | 🟡 | Taux CNY→MGA versionné + audit. Pas d'endpoint `pricing/estimate` ni `pricing/quote` ; frais non calculés côté serveur |
| G. Cart | ⏳ | Schéma présent |
| H. Order | ⏳ | Schéma présent |
| I. Payment (MVola, Orange Money, Airtel Money) | ⏳ | Schéma présent (`Payment`, `PaymentTransaction`, `Refund`, `WebhookEvent`) |
| J. Logistics | ⏳ | Schéma présent (entrepôt, QC, photos, consolidation, expéditions) |
| K. Notification | 🟡 | Envoi des messages d'authentification uniquement |
| L. Loyalty | ⏳ | Pas de modèle ni de module |
| M. Admin | 🟡 | Taux de change, statut des comptes, curation produits, revue fournisseurs |

### API et transverse

| Élément | État | Remarque |
|---|---|---|
| REST versionnée `/api/v1` + OpenAPI | ✅ | Swagger sur `/docs` |
| Validation stricte des DTO | ✅ | |
| Pagination | ✅ | Par page/offset (pas encore cursor-based) |
| Rate limiting | 🟡 | En mémoire ; non partagé entre plusieurs instances |
| Request ID, format d'erreur uniforme | ✅ | |
| Idempotency-Key | ⏳ | |
| Helmet | 🟡 | En-têtes de sécurité posés à la main, pas de Helmet |
| Protection SSRF à l'import | 🟡 | Liste blanche de domaines + HTTPS + pas de port/identifiants ; l'API ne télécharge pas l'URL fournie. Le proxy d'images des frontends a sa propre liste blanche |
| Redis | 🟡 | Conteneur lancé, non branché |
| BullMQ / jobs asynchrones | ⏳ | L'import produit est synchrone |
| Logs Pino, Sentry, Prometheus, Grafana, OpenTelemetry | ⏳ | Seul NestJS Observe est intégré (optionnel) |
| Meilisearch, stockage S3, CDN images | ⏳ | |

### Frontends

| Élément | État | Remarque |
|---|---|---|
| Nuxt 4 + Vue 3 + TypeScript | ✅ | |
| Tailwind CSS, Pinia, VueUse, Nuxt i18n, Nuxt Image | ⏳ | CSS écrit à la main, état local, traductions intégrées aux pages |
| Bilingue FR / MG | ✅ | |
| PWA : manifest, service worker, page hors ligne | ✅ | Icône SVG unique, pas de splash dédié ni de notifications push |
| Politique de cache (pas de cache API / paiement) | ✅ | `/api/*` jamais mis en cache |
| Refresh token en cookie HttpOnly | 🟡 | Mobile uniquement ; l'access token reste côté JavaScript |
| Panier, checkout, paiement, suivi de commande, favoris | ⏳ | |
| SEO (sitemap, canonical, données structurées, Open Graph) | ⏳ | Titre et meta description seulement |
| Dashboard client, comparaison, achat groupé (desktop) | ⏳ | |

### Qualité, CI/CD et production

| Élément | État |
|---|---|
| Tests unitaires API (Vitest) | 🟡 |
| Tests e2e Playwright, tests PWA, tests de charge k6 | ⏳ |
| GitHub Actions | ⏳ |
| Images Docker des applications, Nginx, environnements staging/prod | ⏳ |
| Sauvegardes PostgreSQL / WAL / tests de restauration | ⏳ |

---

## Points d'attention

- **Le prix en Ariary n'est pas encore calculé côté serveur.** Le seul « devis » affiché (mobile) concerne les produits de démonstration et est présenté comme non contractuel ; le cahier des charges impose un calcul serveur à partir de données versionnées.
- **Deux sources de données produits coexistent** : le catalogue curé de l'API (`/products`) et la recherche en direct HioBuy appelée depuis les serveurs Nuxt. Le cahier des charges prévoit que l'intégration fournisseur passe par le backend.
- **Code dupliqué** entre `desktop` et `mobile` (routes `server/api/products/*`, `catalog`, `exchange-rate`) et entre `desktop` et `admin` (page et routes taux de change). Les `packages/` partagés sont prévus pour l'absorber.
- **Limites en mémoire** (throttler API, limiteur de recherche Nuxt) : à migrer vers Redis avant d'avoir plusieurs instances.
- Les apps Nuxt contiennent chacune un `package-lock.json` (npm) alors que le dépôt utilise pnpm ; `apps/mobile/.env.swp` est un fichier temporaire d'éditeur à supprimer.
- `apps/api/README.md` est le README par défaut de NestJS ; la documentation de configuration de l'API se trouve dans `apps/api/AGENTS.md`.
