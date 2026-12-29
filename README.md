# CYFO – Smart Gym Management System

**Tagline:** Train Smart. Track Progress. Stay Strong.

A modern full-stack gym management platform built with React, TypeScript, Tailwind CSS, Recharts, QR code generation/scanning, PDF/Excel reporting, and Firebase (Authentication + Firestore).

## Key Modules
- **Role-Based Authentication:** Admin / Gym Owner, Trainer, and Gym Member workspaces secured by Google Sign-In and Firestore security rules.
- **Admin Dashboard:** 8 live KPI cards and 4 interactive charts (monthly income, daily attendance, active vs. expired members, membership growth).
- **Member Management:** Auto-generated Member IDs, plan assignment with automatic expiry calculation, trainer assignment, full profiles with unique scannable QR passes, and isolated medical notes.
- **Attendance & QR Check-In:** Camera QR scanning, manual QR verification, check-in/check-out logging, duplicate same-day check-in prevention, and membership validity checks.
- **Fees & Payments:** Payment ledger (Cash, UPI, Bank Transfer, Other), admin-only payment verification, printable receipts, and WhatsApp reminder links.
- **Membership Plans & Renewals:** Monthly, quarterly, half-yearly, annual, and custom plans with one-click renewals.
- **Trainers:** Coach directory, assigned member counts, shift attendance, schedule, and ratings.
- **Member Portal:** Personal membership card, QR pass, attendance calendar, assigned trainer details, and payment history.
- **Notifications & Reports:** In-app announcements, renewal reminders, and downloadable PDF/Excel reports with date filtering.
- **Settings & Audit Logs:** Branding preferences, currency, expiry window, JSON backup export, and immutable activity audit trail.

## Development
1. Install dependencies: `npm install`
2. Configure Firebase via `firebase-applet-config.json`.
3. Deploy Firestore rules (`firestore.rules`).
4. Start dev server: `npm run dev`
5. Build production bundle: `npm run build`
