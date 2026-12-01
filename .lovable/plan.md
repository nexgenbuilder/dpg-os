# Go live: reset DPG OS for real users

## 1. Clear all demo data
- Delete every demo record: customers, companies, contacts, leads, opportunities, bids/estimates, proposals and PDFs, projects, change orders, tasks, invoices, payments, expenses, communications, team messages, Ask DPG conversations, notifications, media, files and audit/activity logs.
- Also clear catalogs: vendors, material prices, labor and subcontractor rates, factors, assemblies, inventory.
- Keep configuration that makes the app work: roles, measurement units, cost categories, settings options, website content and site settings.
- Remove the 6 demo accounts (ricardo, dave, carlos, janet, monica, tyler @dpgos.com) and the stored demo files.

## 2. Create the real team (auto-confirmed, shared temporary password)
| Person | Title | Access |
|---|---|---|
| Dave Garcia | Owner | Super admin (owner) |
| Silvia Zerbato | Office Manager | Admin |
| Mike Mikolajcik | Senior Designer & Consultant | Estimator + sales |
| Christian Garcia | Project Supervisor | Project manager |
| Steve Monroy | Construction Manager | Project manager |
| Mary Ann Bettencourt | Executive Assistant | Accounting / office |
- Each profile gets name, title, phone and email. Everyone must change the temporary password on first sign-in.
- Default access for Mike, Christian, Steve and Mary Ann can be changed afterwards by Dave or Silvia.

## 3. Permissions control for Dave and Silvia
- New "Team & Permissions" screen (owner/admin only): view every user, change roles, deactivate, add new users.
- Silvia can manage everyone except Dave; only Dave can change the owner.

## 4. Standard team sign-in page
- Replace the current portal sign-in with a clean White-theme login: logo, email, password, "Forgot password", reset-password page. Remove demo account shortcuts and sign-up.

## 5. White theme only
- Website and portal use the White theme and white logo everywhere, intro included. Remove the Dark/White switch and dark theme option.

## 6. Guided tutorial
- First-sign-in walkthrough plus a "Tour" button in the portal menu; one step per menu item (Home/briefing, CRM, Pipeline, Proposal Studio, Projects, Media Studio, Messages, Approvals, Ask DPG + voice, Accounting, Website/Journal CMS, Team & Permissions), shown only for screens that person can access. Progress saved per person.

## 7. "Fully functional" check
- Walk through every menu screen with empty data as Dave and as one team member; fix any broken screens or empty states. Email/SMS sending stays off until a sending domain is connected.

## Technical details
- Migration: add `admin` value to app_role; `is_admin()` covers owner_admin + admin; RPC `set_user_roles` (security definer) guarded so only owner/admin, never editing owner unless caller is owner; profiles get title/phone columns if missing, `must_change_password`, `tour_completed_at`.
- Users created server-side with admin API, email_confirm true; temporary password never stored in code.
- Data wipe via deletes in dependency order (one approval prompt).
