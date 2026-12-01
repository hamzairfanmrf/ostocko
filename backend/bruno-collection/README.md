# Pharma Platform API — Bruno Collection

[Bruno](https://www.usebruno.com/) API collection for the Pharma Platform backend.

## Prerequisites

1. **Install Bruno** — download from [usebruno.com](https://www.usebruno.com/)
2. **Backend running** — `pnpm start:dev` (default: `http://localhost:3001`)
3. **Database seeded** — `pnpm db:seed` to create test accounts

## Getting Started

### 1. Open the collection in Bruno

1. Launch Bruno
2. Click "Open Collection"
3. Select the `bruno-collection/` folder in this repo

### 2. Select an environment

Pick **Local** from the environment dropdown (top-right in Bruno).

### 3. Authenticate

1. Open **Auth → Login** and click Send
2. The server sets `access_token` and `refresh_token` as httpOnly cookies automatically
3. Bruno's post-response script also stores `accessToken` as a collection variable
4. All authenticated requests use `{{accessToken}}` as the Bearer token

### Test accounts (after `pnpm db:seed`)

| Email | Password | Role |
|---|---|---|
| `admin@pharmaproc.com` | `Admin@12345` | platform_admin |
| `owner@pharmaproc.com` | `Admin@12345` | platform_owner |
| `owner@healthcare-pharmacy.com` | `Admin@12345` | organization_admin |
| `staff@healthcare-pharmacy.com` | `Admin@12345` | organization_member |

## Collection Structure

```
bruno-collection/
├── environments/
│   ├── Local.bru          # http://localhost:3001
│   ├── Development.bru
│   └── Production.bru
├── Auth/
│   ├── Signup.bru
│   ├── Login.bru
│   ├── Refresh Token.bru
│   ├── Get Current User.bru
│   └── Logout.bru
├── RFQ/
│   ├── Create RFQ.bru             # status: DRAFT (default) saves, SENT sends
│   ├── List RFQs.bru
│   ├── Get RFQ.bru
│   ├── Update Draft RFQ.bru
│   ├── Send RFQ.bru
│   ├── Get RFQ Invitations.bru
│   ├── Cancel RFQ.bru
│   ├── Close RFQ.bru
│   ├── List Invited RFQs (Supplier).bru
│   └── Decline RFQ (Supplier).bru
├── Admin/                         # platform_admin / platform_owner only
│   ├── List Organizations.bru     # + Get / Create / Update Organization
│   ├── List Users.bru             # + Get / Create / Update User, Reset User Password
│   ├── List Roles.bru
│   └── Get Settings.bru           # + Update Settings
├── Organizations/                 # caller's own org (tenant-scoped)
│   ├── Get My Org.bru             # + Update My Org, List Roles
│   ├── Invite User.bru            # + Validate / Accept / List / Cancel / Resend Invite
│   └── List Members.bru           # + Update / Remove Member
├── Users/                         # org-scoped users (no invite flow)
│   └── List Users.bru             # + Get / Create / Update User, Reset User Password
├── Uploads/
│   └── Upload Product Image.bru
└── README.md
```

## Conventions (read before adding requests)

These rules keep the collection from growing combinatorially. Follow them for every new request.

**One `.bru` file = one route (method + path). Never one file per filter or scenario.**
Folders mirror the controllers in `src/modules/*`. A route gains a file; a removed route loses one.

1. **Short, human names.** The name is the action; the folder is the context — `List Members`,
   `Invite User`, `Get My Org`. Not `GET /organizations/members (paginated)`.

2. **Optional filters → disabled `~params`, not new files.** Active params with real defaults go
   in `params:query`; every optional filter goes on the same block prefixed with `~` so Bruno shows
   it greyed-out and you toggle it on with a click. List the allowed enum values in `docs`.
   ```
   params:query {
     page: 1
     limit: 20
     ~status: SENT      # optional — toggle on in the UI
     ~search: Vaccine   # optional
   }
   ```

3. **Behavior variants → one request, `docs` explains the toggle.** When one field drives different
   outcomes, keep a single file. Example — `RFQ/Create RFQ.bru`: `status: "DRAFT"` (default) saves,
   `status: "SENT"` sends. Split only for genuinely distinct routes (`POST /rfqs/:id/send` is its
   own endpoint → its own file).

4. **Chain IDs with `post-response` scripts — never hand-paste.** A request that creates something
   stores its id in a collection variable later requests consume.
   ```
   script:post-response {
     if (res.status === 201 && res.body.data?.id) {
       bru.setVar("orgId", res.body.data.id);
     }
   }
   ```

5. **Auth + docs on every request.** `auth: bearer` with `{{accessToken}}` for protected routes,
   `auth: none` for `@Public()` ones. The `docs` block states the required permission, required vs
   optional fields, enum values, and the response shape.

> Bruno caches the collection tree in its GUI. After adding / deleting / renaming `.bru` files,
> right-click the collection → **Refresh** (or reopen it) to see the changes.

## RFQ Flow (Phase 2.1)

```
# As a PHARMACY admin (owner@healthcare-pharmacy.com):
POST /api/uploads/product-image  → upload an image, sets {{productImageUrl}}
POST /api/rfqs                    → Create RFQ — status: DRAFT (default) saves, SENT sends
GET  /api/rfqs                    → list own RFQs (filter ?status=, ?search=)
PATCH /api/rfqs/:id               → edit a draft (incl. supplier selection)
POST /api/rfqs/:id/send           → send a draft to its suppliers
GET  /api/rfqs/:id/invitations    → supplier invitation statuses

# As a SUPPLIER admin (owner@medsupply.com):
GET  /api/rfqs/invited            → RFQs sent to me
GET  /api/rfqs/:id                → view an invited RFQ (marks VIEWED)
POST /api/rfqs/:id/decline        → decline the invitation
```

`Create RFQ` and `Upload Product Image` set the `rfqId` / `productImageUrl`
collection variables automatically. Set `supplierId1` / `supplierId2` to real
supplier org IDs before sending (suppliers are seeded as `owner@medsupply.com`
and `owner@pharmadist.com` orgs).

## Authentication Flow

```
POST /api/auth/signup   → create account + org (email verification required)
POST /api/auth/login    → access_token + refresh_token set as httpOnly cookies
GET  /api/auth/me       → current user profile + permissions
POST /api/auth/refresh  → rotate token pair (uses refresh_token cookie)
POST /api/auth/logout   → revoke all refresh tokens + clear cookies
```

## Environment Variables

| Variable | Description |
|---|---|
| `baseUrl` | API base URL (e.g. `http://localhost:3001`) |
| `accessToken` | JWT access token — set automatically by Login post-response script |
| `rfqId` | RFQ id — set automatically by Create RFQ post-response script |
| `productImageUrl` | Uploaded image URL — set automatically by Upload Product Image |
| `supplierId1`, `supplierId2` | Supplier org IDs to invite — set manually |
| `orgId` | Organization id — set automatically by Admin → Create Organization |
| `userId` | User id — set automatically by Create User (Admin / Users) |
| `memberId` | Member id — set automatically by Organizations → List Members |
| `inviteId` | Invitation id — set automatically by Organizations → Invite User |
| `roleId` | Role id — set manually (see Admin → List Roles or Organizations → List Roles) |
| `inviteToken` | Invite email token — set manually to test Validate / Accept Invite |

## API Docs (Scalar)

Available in development at: `http://localhost:3001/api/docs`

## Troubleshooting

| Problem | Fix |
|---|---|
| 401 Unauthorized | Run Login again — token may have expired (15min TTL) |
| 403 Forbidden | Check that the logged-in user has the required permission for that endpoint |
| Connection refused | Confirm the backend is running and `baseUrl` matches your port |
| 404 Not Found | All endpoints use `/api/` prefix (no `/v1`) |
