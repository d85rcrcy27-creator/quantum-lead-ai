# QuantumLead AI

QuantumLead AI is an operations dashboard for managing client relationships, sales opportunities, engagements, payments, and delivery workflows.

The app combines a React frontend with Base44 application services and includes Stripe-backed payment diagnostics and reconciliation tools.

## Features

- Manage clients and their account details
- Track opportunities and engagements
- Record and review revenue and payment activity
- Reconcile legacy payments and diagnose Stripe payment issues
- Manage proposal acceptance and customer checkout workflows
- Monitor live Stripe account and payment health
- Use a built-in operations concierge for approved business workflows

## Tech Stack

- React 18
- Vite
- Base44 SDK and services
- React Router
- TanStack Query
- Tailwind CSS
- Radix UI
- Stripe
- TypeScript and JavaScript

## Getting Started

### Prerequisites

- Node.js 18 or newer
- npm
- A configured Base44 app
- Access to the project Base44 services

### Installation

```bash
git clone https://github.com/d85rcrcy27-creator/quantum-lead-ai.git
cd quantum-lead-ai
npm install
```

### Run the app

```bash
npm run dev
```

Open the local URL shown by Vite.

To run the complete Base44 development environment, including the app backend:

```bash
base44 dev
```

Install the Base44 CLI globally if it is not already available:

```bash
npm install -g base44@latest
```

## Environment Configuration

Frontend-only development may use a local `.env.local` file:

```bash
VITE_BASE44_APP_ID=your_app_id
VITE_BASE44_APP_BASE_URL=https://your-app.db.app
```

Never commit `.env.local` or secrets to the repository.

The Base44 backend requires Stripe integration values to be configured in the Base44 secret store, including:

- `STRIPE_SECRET_KEY`
- `STRIPE_LIVE_ACCOUNT_ID`
- `BASE44_APP_ID`

## Available Scripts

```bash
npm run dev        # Start the Vite development server
npm run build      # Build the application for production
npm run preview    # Preview the production build locally
npm run lint       # Run ESLint
npm run lint:fix   # Fix ESLint issues where possible
npm run typecheck  # Run JavaScript/TypeScript checks
```

## Project Structure

```text
.
├── AgencyLayout.jsx          # Main authenticated application layout
├── *Payment*.jsx             # Checkout, payment, and revenue UI components
├── *.jsonc                   # Base44 entities and concierge configuration
├── base44Client.js           # Base44 frontend client
├── entry.ts                  # Backend checkout workflow
├── paymentGate.ts            # Payment authorization and verification
├── stripeCustomer.ts         # Stripe customer lookup and creation
├── stripeWallet.ts           # Stripe account diagnostics
└── vite.config.js            # Vite and Base44 configuration
```

## Security

Live Stripe operations require an explicitly configured live account and proposal acceptance. The app is designed to avoid using the app owner as the customer payer and does not treat Checkout URLs or session creation as proof of settlement.

Only Stripe-confirmed live settlement should be used to mark payments as paid or release work.

## MILO & ZIPPY — The Muse Current

Meet Milo and Zippy Cork, our original fictional AI personas — a DJ duo running the Muse Club. Debut episode January 1, 2027 at 10:00 PM ET on Instagram and Threads [@milomusebykingalpha](https://www.instagram.com/milomusebykingalpha/) · [Threads](https://www.threads.net/@milomusebykingalpha). Road to 100K — tell everybody.

Produced and Directed by Milo Muse and King Alpha. Support is voluntary, separate from any service order, and not a charitable donation: https://quantum-lead-ai-sigma.vercel.app/welcome#support
