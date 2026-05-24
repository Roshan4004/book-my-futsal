# BookMyFutsal

A modern, full-stack web application for **futsal court discovery, booking, and management**. Designed to streamline the booking process for players while giving court owners powerful tools to manage their operations efficiently.

**Live Demo:** https://bookmyfutsal-test.13.201.124.41.nip.io

---

## 🎯 Overview

BookMyFutsal solves the fragmented futsal booking ecosystem. Players typically call owners, message on WhatsApp, or visit courts physically an inefficient and error-prone process. This system provides:

- **For Players:** Discover courts, view real-time availability, book slots, submit payments, and leave reviews
- **For Owners:** Manage court profiles, process bookings, verify payments manually (via QR codes), handle closures/delays, and view analytics
- **For Admins:** Review owner applications and manage platform moderation


---

## ✨ Key Features

### For Players
- **Court Discovery**: Search, filter by location/price/availability, and view detailed court profiles
- **Smart Slot Booking**: Real-time availability calendar with atomic double-booking prevention
- **Flexible Payment**: Submit off-platform payments (eSewa/Khalti/bank) with proof screenshots
- **Notifications**: Real-time booking status updates via in-app, push, and email
- **Reviews & Ratings**: Rate completed bookings and view aggregated court ratings

### For Court Owners
- **Venue Management**: Create profiles, manage images, set pricing, define opening hours, upload QR codes
- **Booking Controls**: Accept/reject bookings, request minimum payments, verify payments manually
- **Operations Management**: Create closures (maintenance/tournaments/delays), view analytics dashboard
- **Review Moderation**: View customer reviews, pin helpful ones, manage court reputation
- **Notifications**: Receive real-time alerts on new bookings and payment submissions

### Technical Highlights
- **Atomic Slot Locking**: PostgreSQL row-level locking prevents race conditions during concurrent bookings
- **Real-time Updates**: Server-Sent Events (SSE) stream booking status changes to connected clients
- **Auto-expiry**: 30-minute payment windows automatically cancel unpaid bookings
- **Audit Logging**: All owner actions tracked for transparency and debugging
- **Responsive Design**: Fully functional on mobile, tablet, and desktop

---

## 🏗️ Architecture

### System Overview

```
┌─────────────────────────────────────┐
│      Frontend (React + Vite)        │
│  - React Router for navigation      │
│  - Axios for API communication      │
│  - Tailwind CSS for responsive UI   │
│  - Custom hooks (useAuth, useSSE)   │
│  - localStorage-based auth state    │
└────────────┬────────────────────────┘
             │ HTTP/SSE
             │
┌────────────▼────────────────────────┐
│   Backend (Django REST Framework)   │
│  - JWT authentication               │
│  - 3 Django apps: accounts,         │
│    futsal, slots_booking            │
│  - Daphne ASGI server (SSE support) │
│  - Threading for async tasks        │
└────────────┬────────────────────────┘
             │ Connection pooling
             │
        ┌────▼────────┐
        │  Supabase   │
        │ PostgreSQL  │
        └─────────────┘
```

### Backend Structure

```
backend/
├── accounts/              # User auth & session management
│   ├── models.py         # User, Device, Session models
│   ├── views.py          # AuthViewSet (login, logout, refresh)
│   └── serializers/      # JWT token & profile serializers
│
├── futsal/               # Owner profiles & applications
│   ├── models.py         # Futsal, FutsalImage, WeeklySchedule
│   ├── views/
│   │   ├── views_owner_application.py  # Owner application flow
│   │   └── views_futsal.py             # Futsal CRUD & search
│   └── serializers/      # Futsal, image, schedule serializers
│
├── slots_booking/        # Booking engine & payment flow
│   ├── models.py         # SlotInstance, Booking, PaymentRecord
│   ├── views/
│   │   ├── views_slots.py         # Slot generation & availability
│   │   ├── views_booking.py       # Booking CRUD
│   │   └── views_payment.py       # Payment submission & verification
│   ├── utilities/
│   │   ├── notification_helpers.py     # Unified notification dispatcher
│   │   └── booking_finalizer.py        # Completion & auto-cleanup tasks
│   └── serializers/      # Booking, payment, slot serializers
│
└── core/
    ├── settings.py       # Django configuration
    ├── urls.py           # Root router
    └── asgi.py           # Daphne ASGI config
```

### Frontend Structure

```
frontend/src/
├── pages/
│   ├── Authentication/    # Login, Register, Email Verification
│   ├── Customer/          # Booking, Booking Detail, My Bookings
│   ├── Owner/             # Dashboard, Bookings, Reviews, Closures
│   └── components/        # Home, Courts, FutsalDetail, Navbar
├── hooks/
│   ├── useAuth.js         # Auth state & token refresh
│   └── useSSE.js          # Real-time status subscriptions
├── providers/
│   └── AuthProvider.jsx   # Context for authentication
├── services/
│   ├── api.js             # Axios instance with JWT interceptors
│   └── appwrite.js        # File upload/retrieval
├── store/
│   └── authStore.js       # localStorage-backed auth state
└── utils/
    └── helpers.js         # Date/time formatting, validation
```

---

## 🔌 Core System Design

### 1. Booking Lifecycle & Atomic Transactions

```
OPEN → PENDING → PAYMENT_REQUESTED → BOOKED → COMPLETED
 ↓                     ↓
 └─── CANCELLED ◄──────┘

Atomic Operations (using Django transactions + SELECT FOR UPDATE):
- Slot locking during booking creation
- Status transitions prevent race conditions
- Prevents double-booking even with concurrent requests
```

**Why this matters:** Multiple players simultaneously trying to book the same slot is prevented at the database level using PostgreSQL row-level locks, not just application logic.

### 2. Slot Generation Pipeline

- **Weekly Schedule** configured by owner (e.g., Mon-Fri 6 AM-10 PM)
- **Daily Cron Job** generates SlotInstance rows for 7th day from today
- **Rolling Window** maintains 7-day forward availability
- **Old Slots Cleanup** removes yesterday's non-booked slots
- **Price Snapshotting** captures price at generation time (for historical accuracy)

### 3. Payment Verification Model

```
Owner requests payment
        ↓
Customer sees minimum amount + QR code
        ↓
Customer pays externally (eSewa/Khalti/bank)
        ↓
Customer submits: Amount paid + Transaction ID + Screenshot
        ↓
Owner manually verifies in dashboard
        ↓
Owner clicks "Verify Payment" → Booking → BOOKED
        ↓
Auto-expiry: 30-minute window from PAYMENT_REQUESTED to auto-cancel if unverified
```

**Why semi-manual?** Many small futsal owners in Nepal prefer manual verification to prevent chargebacks and maintain control. Fully automated payment gateways don't suit this market. However, we will be providing option for fully automatic in-system payment option.

### 4. Real-time Notification System

**Unified notification dispatcher** (`notify_booking_event()`) sends across 3 channels:

```
Booking Status Change
        ↓
┌───────┴────────┬──────────────┐
│                │              │
In-app           FCM Push       Email
(Django Model)   (Firebase)     (SMTP)
                 (async thread)
```

- **In-app**: Stored in DB, user sees in notifications panel
- **FCM Push**: Sent asynchronously via threading to mobile browsers
- **Email**: Optional, uses Gmail SMTP with app-specific password


### 5. Review & Rating System

```
After booking completes:
  - Customer can submit 1-5 star rating + text review
  - Owner can pin/unpin helpful reviews for visibility
  - Ratings aggregated on court listing (avg stars + count)
  - Customers can filter courts by minimum rating
```

---

## 🛠️ Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Frontend** | React 18+ | UI framework |
| | React Router v6 | Client-side routing |
| | Axios | HTTP client with JWT interceptors |
| | Tailwind CSS | Responsive styling |
| | Vite | Fast bundler & dev server |
| **Backend** | Django 5.2 | Web framework |
| | Django REST Framework | RESTful API |
| | Simple JWT | JWT token generation & validation |
| | Daphne | ASGI server (SSE support) |
| | Firebase Admin SDK | Push notifications |
| | Appwrite SDK | File storage (images, screenshots) |
| **Database** | PostgreSQL (Supabase) | Relational database with row-level locking |
| **Deployment** | AWS EC2 (t3.micro) | Application server |
| | Nginx | Reverse proxy & static file serving |
| | NIP.io | DNS resolution for custom domain |

---

## 📡 API Architecture

All endpoints follow REST conventions with JWT authentication. Response format:

```json
{
  "success": true,
  "message": "Operation successful",
  "data": { /* response payload */ }
}
```

### Key Endpoint Groups

**Authentication:**
- `POST /accounts/auth/login/` → JWT tokens
- `POST /accounts/auth/refresh/` → New access token
- `POST /accounts/auth/logout/` → Revoke session
- `GET /accounts/auth/me/` → Current user profile

**Futsal Discovery:**
- `GET /futsal/list/?location=&price_min=&price_max=` → Search courts
- `GET /futsal/{id}/` → Court details
- `GET /futsal/{id}/reviews/` → Ratings & reviews

**Booking Engine:**
- `GET /slots/bookings/available/?futsal={id}&date=` → Available slots
- `POST /slots/bookings/` → Create booking
- `GET /slots/bookings/{id}/` → Booking details
- `PUT /slots/bookings/{id}/status/` → Owner accepts/rejects/requests payment

**Payment Flow:**
- `POST /slots/bookings/{id}/payment/submit/` → Customer submits proof
- `PUT /slots/bookings/{id}/payment/verify/` → Owner verifies

**Owner Dashboard:**
- `GET /slots/bookings/owner/list/` → All bookings for owner's futsals
- `GET /futsal/{id}/analytics/` → Analytics: hours booked, occupancy, revenue
- `POST /futsal/{id}/closures/` → Create closure (maintenance/delay/tournament)

**Reviews:**
- `POST /futsal/{id}/reviews/` → Submit review
- `PUT /reviews/{id}/pin/` → Owner pins review
- `GET /futsal/{id}/reviews/?sort=` → View reviews with filtering

Complete API docs available at `/api/schema/swagger/` (drf-spectacular).

---

## 🔐 Security & Design Patterns

### Race Condition Prevention

```python
# Core pattern: Atomic transaction with SELECT FOR UPDATE
with transaction.atomic():
    slot = SlotInstance.objects.select_for_update().get(id=slot_id, state='open')
    slot.state = 'pending'
    slot.save()
    booking = Booking.objects.create(slot=slot, ...)
```

This ensures only one booking can transition a slot from OPEN → PENDING, even with concurrent requests.

### JWT Token Management

- **Access Token**: 15 minutes (short-lived)
- **Refresh Token**: 7 days (long-lived)
- Frontend proactively refreshes before expiry via `AuthProvider`
- Tokens stored in localStorage

---

## 🚀 Deployment Overview

**Hosted on AWS with the following setup:**

```
┌──────────────────────────────────────────────┐
│        AWS EC2 (t3.micro)                   │
│                                              │
│  ┌────────────────────────────────────────┐ │
│  │         Nginx (Port 80/443)            │ │
│  │  - Reverse proxy to Daphne             │ │
│  │  - Serves static frontend build        │ │
│  │  - SSL termination                     │ │
│  └────────────┬─────────────────────────┘ │
│               │                            │
│  ┌────────────▼─────────────────────────┐ │
│  │  Daphne (Port 8000 - ASGI)           │ │
│  │  - Django application server          │ │
│  │  - WebSocket/SSE support              │ │
│  │  - Handles API & real-time updates    │ │
│  └────────────┬─────────────────────────┘ │
│               │                            │
│  ┌────────────▼─────────────────────────┐ │
│  │  PostgreSQL Connection Pool           │ │
│  │  (to Supabase)                        │ │
│  └────────────────────────────────────────┘ │
│                                              │
│  DNS: NIP.io (xip.io-style DNS)             │
└──────────────────────────────────────────────┘

External Services:
  - Supabase PostgreSQL (database)
  - Firebase (push notifications)
  - Appwrite (file storage)
  - Gmail SMTP (email)
```

**Environment Configuration:**
All sensitive credentials (API keys, DB passwords, OAuth secrets) are in `.env` file (not committed to repo). Use `.env.example` as a template.

---


## 📊 Database Schema

**Key Models:**

- **User**: Base authentication, roles (customer/owner/admin)
- **Futsal**: Court profile, location, pricing, QR code
- **WeeklySchedule**: Recurring availability
- **SlotInstance**: Individual 1-hour bookable slots (generated daily)
- **Booking**: Customer reservation with status lifecycle
- **PaymentRecord**: Off-platform payment submission & verification
- **Closure**: Owner-created blocks (maintenance, delays, tournaments)
- **Review**: Customer ratings & feedback post-completion
- **Notification**: In-app notifications across all events
- **Session**: JWT session tracking for multi-device support

All tables use UUID primary keys and include `created_at`/`updated_at` timestamps for audit trails.

---

## 🤝 Contributing

This is an academic project submitted as a minor project to **Tribhuvan University, Institute of Engineering, Pashchimanchal Campus**.

**Team:**
- [Binay Niroula](https://github.com/ignoredexpert)
- [Roshan Gautam](https://github.com/roshan4004)
- [Samit Poudel](https://github.com/samitpoudel60)
- [Samyog Adhikari](https://github.com/adhikarisamyog10)


---

## 📄 License

This project is provided as-is for educational and commercial use. All rights reserved by the team members.

---

## 🔗 Links

- **Live Demo**: https://bookmyfutsal-test.13.201.124.41.nip.io
- **API Documentation**: `/api/schema/swagger/` (live on deployed instance)
- **Project Report**: Submitted to IoE, Pashchimanchal Campus (May 2026)


---

**Made with ❤️ by the Team. ⚽**
