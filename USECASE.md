# Bechedaw.com: Use Case & RBAC Specification (USECASE.md)

> Source of truth for **behavior**: use cases, RBAC, state machines, API guards, and business rules. When `README.md` and this file disagree on behavior, **this file wins**.

## Contents

 1. How an AI agent must read this file
 2. Project summary & problem-solution table
 3. Actors, architecture & use case diagrams
 4. RBAC (role diagrams, decision flowchart, permission matrix, middleware & security rules)
 5. Data model (ERD & collections)
 6. State machines
 7. Use case index
 8. Detailed use cases
 9. Business rules
10. Notification matrix
11. Analytics (MongoDB aggregation)
12. AI assistant specification
13. API conventions & error codes
14. Requirement traceability
15. End-to-end test scenarios

---

## 0. How an AI agent must read this file

1. Read Sections **3 (RBAC)**, **5 (State Machines)**, and **8 (Business Rules)** before writing any backend code.
2. Every API endpoint must enforce the exact **guard** listed for it. Hiding a UI button is never security.
3. Status fields change **only** through the transitions in Section 5. Reject anything else with `409 INVALID_TRANSITION`.
4. Never trust `price`, `amount`, `role`, `sellerStatus`, `isBanned`, `sellerId`, `buyerId`, or any status sent by the client.
5. Reference IDs (`UC-xx`, `BR-xx`, `SEC-xx`) in service comments and commit messages.

---

## 1. Project summary

**Bechedaw.com** is a full-stack, role-based community marketplace for pre-owned goods.

| Problem in social-media groups | Bechedaw solution |
| --- | --- |
| Cannot verify sellers | Admin-approved seller accounts (`sellerStatus = approved`) |
| Fake or poor listings | Admin moderation before any listing is public |
| No structured search | Backend MongoDB search, filters, sort, pagination |
| Risky cash or manual transfer | Server-verified Stripe Checkout payments & webhooks |
| No accountability | Delivered-order reviews, ban/suspend tools, admin analytics |
| Hard to find the right item | Bechedaw Assistant (Gemini AI) grounded in real DB listings |

**Four mandatory challenges:**

1. **Challenge 1:** AI Shopping Assistant (Gemini via backend)
2. **Challenge 2:** Advanced Search, Filtering, Sorting & Pagination (backend MongoDB)
3. **Challenge 3:** JWT Token Verification & Role-Based Authorization (Better Auth + JWKS + Express RBAC)
4. **Challenge 4:** Advanced Analytics with MongoDB Aggregation Pipelines

---

## 2. Actors, architecture & use case diagrams

### 2.1 Actors

| Actor | How they get the role | What they are |
| --- | --- | --- |
| Guest | Not logged in | Visitor who browses and chats with AI |
| User (Buyer) | Registers with "I want to Buy" | Buys, wishlists, reviews, can apply to sell |
| Seller (pending / rejected) | Registers with "I want to Sell" | Can log in, cannot buy or sell until approved |
| Seller (approved) | Admin approves application or promotes | Buyer capabilities + full selling & inventory |
| Admin | **Seed script only** (never from signup) | Manages users, sellers, listings, categories, orders, transactions, reviews |
| System | Server handlers & callbacks | Payment verification, atomic listing claim, notifications, analytics |
| Stripe | External gateway | Hosted checkout, webhooks, refunds |
| Gemini | External LLM API | Intent extraction & grounded text generation |

### 2.2 System Architecture

```mermaid
flowchart LR
  B["Browser"] -->|"pages & auth"| N["Next.js + Better Auth"]
  B -->|"REST + Bearer JWT"| E["Express API"]
  N -->|"users, session, account, jwks"| M[("MongoDB")]
  E -->|"business collections + user lookup"| M
  E -->|"fetch JWKS"| N
  B -->|"hosted checkout"| S["Stripe"]
  E -->|"create session / refund / verify"| S
  S -->|"webhook (raw body)"| E
  E -->|"safe prompt data"| G["Gemini API"]
  B -->|"image upload"| I["ImgBB"]
```

### 2.3 Use Case Diagram: Guest & Buyer

```mermaid
flowchart LR
  G(["Guest"])
  U(["User (Buyer)"])
  G --- A1["UC-01/02 Register"]
  G --- A2["UC-03/04 Login"]
  G --- P1["UC-10 to 14 Browse marketplace"]
  G --- P2["UC-15 AI assistant"]
  U --- P1
  U --- P2
  U --- B1["UC-21 Wishlist"]
  U --- B2["UC-22/23 Checkout & pay"]
  U --- B3["UC-24 to 26 Track, cancel, receive"]
  U --- B4["UC-27 Review seller"]
  U --- B5["UC-08/09 Become a seller"]
  B2 --- ST{{"Stripe"}}
```

### 2.4 Use Case Diagram: Seller & Admin

```mermaid
flowchart LR
  S(["Approved Seller"])
  AD(["Admin"])
  S --- S1["UC-31 Overview"]
  S --- S2["UC-32 to 35 Manage listings"]
  S --- S3["UC-36/37 Ship & deliver"]
  S --- S4["UC-38 Purchases & profile"]
  AD --- M1["UC-40 Analytics"]
  AD --- M2["UC-41/42 Users & sellers"]
  AD --- M3["UC-43/44 Listings & categories"]
  AD --- M4["UC-45/46 Orders & transactions"]
  AD --- M5["UC-47 Reviews"]
```

---

## 3. RBAC (Role-Based Access Control)

### 3.1 Role & Status Lifecycle Diagram

```mermaid
flowchart TD
  G["Guest"] -->|"register Buy"| U["role = user"]
  G -->|"register Sell"| SP["role = seller, sellerStatus = pending"]
  U -->|"application approved / admin promote"| SA["role = seller, sellerStatus = approved"]
  SP -->|"application approved / admin promote"| SA
  SP -->|"application rejected"| SR["role = seller, sellerStatus = rejected"]
  SR -->|"re-apply"| SP
  SEED["Seed script only"] --> AD["role = admin"]
```

> `isBanned = true` overrides **every** role. A banned account is blocked from logging in and receives `403 ACCOUNT_BANNED` on every protected API call.

### 3.2 Request Authorization Decision Flowchart

```mermaid
flowchart TD
  R["Incoming API Request"] --> T{"Valid Bearer JWT (JWKS)?"}
  T -->|No| E1["401 UNAUTHENTICATED"]
  T -->|Yes| L["Load user from MongoDB"]
  L --> B{"User exists & !isBanned?"}
  B -->|No| E2["403 ACCOUNT_BANNED / 401"]
  B -->|Yes| RO{"Role allowed?"}
  RO -->|No| E3["403 FORBIDDEN"]
  RO -->|Yes| SS{"Seller route & sellerStatus != approved?"}
  SS -->|Yes| E4["403 SELLER_NOT_APPROVED"]
  SS -->|No| OW{"Owns resource?"}
  OW -->|No| E5["403 FORBIDDEN"]
  OW -->|Yes| OK["Execute Controller / Service"]
```

### 3.3 Permission Matrix

Legend: `YES` allowed · `NO` denied · `OWN` only own records

| Capability | Guest | User | Seller (pending/rejected) | Seller (approved) | Admin |
| --- | --- | --- | --- | --- | --- |
| Browse, search, filter, view public listings | YES | YES | YES | YES | YES |
| Use Bechedaw AI Assistant | YES | YES | YES | YES | YES |
| View/edit own profile (`PATCH /users/me`) | NO | OWN | OWN | OWN | OWN |
| Wishlist (`GET/POST/DELETE /wishlist`) | NO | OWN | NO | OWN | NO |
| Place order & pay (`POST /orders`) | NO | YES | NO | YES (not own item) | NO |
| View an order (`GET /orders/:id`) | NO | OWN (buyer) | NO | OWN (buyer/seller) | YES |
| Cancel unpaid order | NO | OWN | NO | OWN (as buyer) | NO |
| Request refund (paid order) | NO | OWN | NO | OWN (as buyer) | NO |
| Mark order shipped | NO | NO | NO | OWN (as seller) | NO |
| Mark order delivered | NO | OWN (buyer) | NO | OWN (buyer/seller) | NO |
| Write review (delivered, once) | NO | OWN (buyer) | NO | OWN (as buyer) | NO |
| Submit seller application | NO | YES | YES | NO | NO |
| Create / edit / delete listing | NO | NO | NO | OWN | NO create/edit, YES remove |
| Seller analytics & sales | NO | NO | NO | OWN | NO |
| Approve/reject sellers & listings | NO | NO | NO | NO | YES |
| Ban/unban, promote, categories, refunds | NO | NO | NO | NO | YES |
| All orders, transactions, reviews, analytics | NO | NO | NO | NO | YES |

### 3.4 Express Middleware Table

| Middleware | Responsibility | Failure Response |
| --- | --- | --- |
| `optionalAuth` | Attaches `req.user` if valid JWT present | never fails |
| `verifyJWT` | Verifies JWT via JWKS, loads DB user, checks `isBanned` | `401` / `403 ACCOUNT_BANNED` |
| `requireRole(...roles)` | Checks DB `req.user.role` | `403 FORBIDDEN` |
| `requireApprovedSeller` | `role === "seller"` and `sellerStatus === "approved"` | `403 SELLER_NOT_APPROVED` |
| `requireBuyer` | `role === "user"` or approved seller | `403 FORBIDDEN` |
| Service Ownership Check | `resource.sellerId` or `buyerId` === `req.user.id` | `403 FORBIDDEN` |

### 3.5 Mandatory Security Rules

| ID | Rule |
| --- | --- |
| SEC-01 | Block `role` changes through Better Auth `update-user` hook. |
| SEC-02 | Signup can only produce `user` or `seller`. `sellerStatus` and `isBanned` are never client input. |
| SEC-03 | Enforce password complexity on the server (6+ chars, uppercase + lowercase). |
| SEC-04 | Express always reads `role`, `sellerStatus`, and `isBanned` from MongoDB, never trusting token claims alone. |
| SEC-05 | Ownership checked on every `:id` route; `sellerId` and `buyerId` always come from `req.user.id`. |
| SEC-06 | Validate every body, query, and param with Zod. Never spread `req.body` into MongoDB. |
| SEC-07 | Escape user text before `$regex`. Reject objects where strings are expected. |
| SEC-08 | `nidOrDocument` is private: only owner and admin receive it. |
| SEC-09 | CORS allows only `CLIENT_URL`. Rate limit `/ai/chat` and `/contact`. |
| SEC-10 | Stripe secret, webhook secret, Gemini key, and MongoDB URI exist only in server env vars. |

---

## 4. Data model

### 4.1 Entity Relationship Diagram

```mermaid
erDiagram
  USERS ||--o{ LISTINGS : "sells"
  CATEGORIES ||--o{ LISTINGS : "groups"
  USERS ||--o{ ORDERS : "buys or sells"
  LISTINGS ||--o{ ORDERS : "ordered in"
  ORDERS ||--o{ PAYMENTS : "paid by"
  ORDERS ||--o| REVIEWS : "reviewed once"
  USERS ||--o{ SELLER_APPLICATIONS : "submits"
  USERS ||--o{ NOTIFICATIONS : "receives"
```

### 4.2 Collections & Indexes

| Collection | Core Fields | Required Indexes |
| --- | --- | --- |
| `users` | `_id, name, email, image, phone, address, role, sellerStatus, businessName, businessDescription, isBanned, wishlist[], createdAt, updatedAt` | unique `email`; `{ role: 1, sellerStatus: 1 }` |
| `categories` | `_id, name, description, image, isActive, createdAt` | unique `name` |
| `listings` | `_id, title, description, images[], price, categoryId, condition, location, sellerId, status, isFeatured, views, isDeleted, soldOrderId, rejectionNote, createdAt, updatedAt` | `{ status: 1, createdAt: -1 }`; `categoryId`; `sellerId`; `price`; `views` |
| `orders` | `_id, buyerId, sellerId, listingId, listingSnapshot{title,image,price}, amount, status, paymentStatus, shippingAddress, timeline[{status,at}], refundRequest{reason,at}, createdAt, updatedAt` | `buyerId`; `sellerId`; `status`; `createdAt` |
| `payments` | `_id, orderId, transactionId, amount, method, status, gatewayResponse, createdAt` | unique `transactionId`; partial unique `orderId` where `status="paid"` |
| `reviews` | `_id, orderId, reviewerId, sellerId, listingId, rating, comment, createdAt` | unique `orderId`; `sellerId` |
| `notifications` | `_id, userId, type, title, message, link, isRead, createdAt` | `{ userId: 1, isRead: 1, createdAt: -1 }` |
| `sellerApplications` | `_id, userId, businessName, businessDescription, nidOrDocument, status, reviewNote, reviewedBy, reviewedAt, createdAt` | partial unique `userId` where `status="pending"` |

---

## 5. State machines

### 5.1 Seller Application

```mermaid
stateDiagram-v2
  [*] --> pending : submit
  pending --> approved : admin approves
  pending --> rejected : admin rejects
  rejected --> [*]
  approved --> [*]
```

### 5.2 Listing

```mermaid
stateDiagram-v2
  [*] --> pending : seller creates
  pending --> approved : admin approves
  pending --> rejected : admin rejects
  rejected --> pending : seller edits
  approved --> pending : seller edits
  approved --> sold : payment verified
  sold --> approved : refund before shipping
```

### 5.3 Order

```mermaid
stateDiagram-v2
  [*] --> pending : buyer places order
  pending --> confirmed : payment verified
  pending --> cancelled : buyer cancels
  confirmed --> shipped : seller ships
  shipped --> delivered : buyer or seller confirms
  confirmed --> refunded : admin refunds
  shipped --> refunded : admin refunds
  delivered --> refunded : admin refunds
```

### 5.4 Payment

```mermaid
stateDiagram-v2
  [*] --> pending : checkout session created
  pending --> paid : verified (callback/webhook)
  pending --> failed : expired / failed / cancelled
  paid --> refunded : admin refund
```

---

## 6. Use case index

| Area | ID | Use Case | Actor |
| --- | --- | --- | --- |
| Auth | UC-01 to UC-06 | Register (Buyer/Seller), Login, Google, Logout, Session | Guest / Auth |
| Account | UC-07 | Manage own profile | Any logged in |
| Upgrade | UC-08, UC-09 | Submit, track & re-apply seller application | User / unapproved Seller |
| Public | UC-10 to UC-14 | Home, Search/Filter/Sort/Page, Details, Categories, Contact | Anyone |
| AI | UC-15 | Ask Bechedaw Assistant | Anyone |
| Buyer | UC-20 to UC-27 | Overview, Wishlist, Order, Pay, Track, Cancel/Refund Req, Deliver, Review | Buyer |
| Common | UC-28 | Read notifications | Any logged in |
| Seller | UC-30 to UC-38 | Gate, Overview, Listing CRUD, Ship, Deliver, Purchases, Profile | Approved Seller |
| Admin | UC-40 to UC-47 | Analytics, Users, Sellers, Listings, Categories, Orders/Refunds, Transactions, Reviews | Admin |
| System | UC-50 to UC-52 | Notifications, Stripe Payment Verification, Seed Script | System |

---

## 7. Detailed Use Cases (Key Flows)

### 7.1 Stripe Payment & Atomic Listing Claim (UC-23 / UC-51)

```mermaid
sequenceDiagram
  actor B as Buyer
  participant C as Client
  participant E as Express API
  participant S as Stripe
  participant DB as MongoDB
  B->>C: Confirm shipping
  C->>E: POST /orders
  E->>DB: Read price & save order (pending/unpaid)
  C->>E: POST /payments/checkout-session
  E->>DB: Save payment (pending)
  E->>S: Create Checkout Session
  S-->>E: Hosted URL
  E-->>C: { url }
  C->>S: Redirect & pay
  S->>E: Callback + Webhook
  E->>S: Verify session / signature
  E->>DB: Atomic claim listing=sold, payment=paid, order=confirmed
  E->>DB: Notify buyer & seller
  E-->>C: Redirect to /payment/success
```

### 7.2 AI Assistant Grounded Flow (UC-15)

```mermaid
flowchart TD
  Q["User message"] --> V["Validate & rate limit"]
  V --> I["Gemini: extract JSON intent"]
  I --> K{"Product search?"}
  K -->|Yes| D["MongoDB public listings (max 6, safe fields)"]
  K -->|No| F["Platform FAQ context"]
  D --> P["Gemini: reply strictly from provided data"]
  F --> P
  P --> R["Return { reply, listings }"]
```

---

## 8. Business rules

| ID | Rule |
| --- | --- |
| BR-01 | Email is unique |
| BR-02 | Admin accounts are created by seed script only |
| BR-03 | Only `sellerStatus = approved` can use seller APIs |
| BR-04 | At most one pending seller application per user |
| BR-05 | Listings are public only after admin approval |
| BR-06 | Price must be > 0; for Stripe BDT checkout keep between `100` and `999,999` |
| BR-07 | Every listing is a single item (quantity 1) |
| BR-08 | A seller cannot buy their own listing |
| BR-09 | Order `amount` always comes from MongoDB |
| BR-10 | Orders freeze a `listingSnapshot`; listing edits/deletes never alter history |
| BR-11 | At most one `paid` payment per order |
| BR-12 | Payment status updates only after server-side Stripe verification |
| BR-13 | Cancelled or invalid orders cannot initiate payment |
| BR-14 | Reviews require a `delivered` order, once per order |
| BR-15 | Categories with attached listings cannot be deleted (`409 CATEGORY_IN_USE`) |
| BR-16 | Destructive actions require confirmation on the UI |
| BR-17 | Banned users cannot log in or call APIs, and their listings are hidden |

---

## 9. Notification matrix

| Type | Trigger | Recipient |
| --- | --- | --- |
| `seller_approved` | UC-42 / UC-41 | applicant |
| `seller_rejected` | UC-42 | applicant |
| `listing_approved` | UC-43 | seller |
| `listing_rejected` | UC-43 | seller |
| `order_placed` | UC-51 (after payment) | seller |
| `payment_success` | UC-51 | buyer |
| `order_shipped` | UC-36 | buyer |
| `order_delivered` | UC-26 / UC-37 | the other party |
| `review_received` | UC-27 | seller |
| `refund_processed` | UC-45 / UC-51 | buyer & seller |

---

## 10. End-to-end test scenarios

| \# | Scenario | Expected |
| --- | --- | --- |
| T1 | Pending seller calls `POST /api/listings` | `403 SELLER_NOT_APPROVED` |
| T2 | Admin approves seller; seller creates listing | Listing is `pending`, not public |
| T3 | Admin approves listing | Public; seller notified |
| T4 | Buyer pays with Stripe test card `4242...4242` | Order `confirmed` + `paid`, listing `sold` |
| T5 | Callback hit twice | Still only one `paid` payment |
| T6 | Two concurrent buyers pay for same item | One confirmed, one auto-refunded |
| T7 | Ship → deliver → review → review again | Second review returns `409 ALREADY_REVIEWED` |
| T8 | Buyer opens another buyer's order ID | `403 FORBIDDEN` |
| T9 | Buyer sends `amount: 1` in `POST /api/orders` | Ignored; DB price used |
| T10 | Admin bans a logged-in user | Next API call returns `403 ACCOUNT_BANNED` |
| T11 | Delete a listing that has an order | Order details still render from snapshot |
| T12 | Delete a category with listings | `409 CATEGORY_IN_USE` |
| T13 | Spam `POST /api/ai/chat` over limit | `429 RATE_LIMITED` |