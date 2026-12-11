# Jack's CRM — Foodservice Sales

A full-stack CRM built for foodservice sales agencies. Track accounts, contacts, opportunities, activities, and your product catalog.

## Features

- **Recap My Day** — the main way activity gets in. A rep talks (or types) through their day once; Claude splits it into one sales log per stop, and the rep checks and saves. Recaps can also be emailed or forwarded to `recap@<your Mailgun domain>` or texted to a Twilio number; those land in a "Waiting for review" inbox. Nothing is saved as a sales log until the rep approves it. Single-call forms are still there under "Log one call".
- **Dashboard** — KPI cards, pipeline by stage, account breakdown, recent activities, upcoming close dates
- **Accounts** — Restaurants, hotels, schools, healthcare, catering — full CRUD with contacts/opportunities/activities linked
- **Contacts** — Decision makers per account (chefs, purchasing managers, F&B directors)
- **Pipeline** — Opportunity tracking with stage progression (Prospecting → Discovery → Proposal → Negotiation → Closed). List and Kanban views.
- **Activities** — Log calls, visits, emails, and demos. Linked to accounts, contacts, and opportunities.
- **Products** — Catalog with categories, SKU, unit, list price, cost, and margin display

## Tech Stack

- **Backend**: Node.js + Express + SQLite (via better-sqlite3)
- **Frontend**: React 18 + Vite + Tailwind CSS + React Router

## Getting Started

```bash
# Install all dependencies
npm run install:all

# Run dev (starts both API server on :3001 and React dev server on :5173)
npm run dev
```

Open [http://localhost:5173](http://localhost:5173)

The API runs at [http://localhost:3001/api](http://localhost:3001/api)

## Demo Data

On first run, the database seeds with:
- 6 sample accounts (restaurant, hotel, school, healthcare, catering)
- 6 primary contacts
- 10 food products across multiple categories
- 3 open opportunities
- 5 logged activities

## Account Types

`restaurant` · `hotel` · `school` · `healthcare` · `catering` · `other`

## Opportunity Stages

`Prospecting (10%)` → `Discovery (20%)` → `Proposal (50%)` → `Negotiation (75%)` → `Closed Won (100%)` / `Closed Lost (0%)`
