# Supermart Invoice – Plus (Discounts, GST Split, Barcode, Auth, Print Preview)

A full-stack **invoice** app for a supermarket with:
- Stylish React (Vite) + Tailwind UI
- Node/Express + SQLite (file DB) + PDFKit
- **Search-select** for customers/items + **barcode field**
- **Per-line discount %** and optional **invoice-level discount** (flat)
- **GST split**: CGST/SGST (intra-state) or IGST (inter-state) using state code logic
- **Auth**: JWT login (default user: `admin` / `admin123`)
- **Save → PDF** and **HTML Print Preview**

## Quick Start

### Prerequisites
- Node.js 18+
- npm 9+

### Backend
```bash
cd backend
npm install
npm run seed       # prepare database with demo data
npm start          # http://localhost:4000
```

### Frontend
```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

> Login with **admin / admin123** to use the app.

## Notes
- DB at `backend/data/data.db`
- PDFs at `backend/data/invoices/`
- Company state code configured at `backend/src/config.js` (default "33" for Tamil Nadu)
- Customers have a `state_code` for GST: equal means CGST+SGST, else IGST.
