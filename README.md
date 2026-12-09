# ue-apply — Unearthed Education online application

`apply.unearthededucation.org/<trip>` — each school trip has its own link (set on the dashboard's **Unearthed Application Form → Trips & links**). The link decides the trip, so students never pick a program.

| Step | The student / parent | Behind the scenes |
|---|---|---|
| 1 · About you | Name (as in passport), email, date of birth | Application row in Neon + a resume link. HubSpot contact created or updated (company tag *Unearthed Education*). Starting again with the same email for the same trip **emails** a continue link instead of opening the application. |
| 2 · Application | Every question from the Jotform form (edited on the dashboard), passport + photo uploads | Re-validated on the server. HubSpot: parent contacts (labelled **Parent** to the student), the deal in **Unearthed Education → Application Complete** (amount = the trip's payment-schedule total, name "Student — Destination"), and the student / parents / deal linked to the **Unearthed Program** record (labels **Student** / **Parent**) — which is what both portals use. The application is also saved as a submission in Jotform form **251396787451873** with the same field IDs, so both portals, leader edits, group exports and passport checks keep working unchanged. Staff alert email. |
| 3 · Permissions packet | A parent or guardian signs — on the student's device ("they're with me now"), or from an emailed link (`/sign?t=…`) on their own phone. **No deposit until it's signed** (every student is under 18). | Initials on each part (both parts for everyone by default), drawn signature, stored with the exact wording signed, IP and time. A PDF goes onto the student's and parents' HubSpot contacts and the deal; Jotform's "I have completely read and signed the permissions packet" is ticked; the signer gets a copy by email. A parent who signs from the link goes straight on to the deposit on the same page. |
| 4 · Deposit | Card (+3%) or NZ bank account (no fee, NZD trips) on Stripe Checkout — paid by the student from their link, or by the parent right after signing | Deposit = payment 1 of the trip's payment schedule set on the dashboard (`ue_trip_schedules`); without one, the dashboard's per-link override, else `payment_amount_1` on the trip's program record in HubSpot. Currency = the link's override, else `program_currency`. The deal amount is the schedule total, from the same source. Stripe metadata carries `hubspot_deal_id` and `base_amount`, so the dashboard's **payment sync** logs exactly the deposit on exactly this deal and moves it to **Deposit Paid**. Confirmation email to the student (parents cc'd) with the portal link. |

### Teachers & trip leaders

One more form, edited on the dashboard under **Teachers & leaders** (it starts as a copy of the student form without the parent / guardian questions, plus one emergency contact):

- `apply.unearthededucation.org/<trip>/teacher` → role **Teacher**; `…/<trip>/leader` → role **Trip Leader**. Same form; the link sets the role.
- About you → Application → **Waiver, signed by themselves** (no parent, no relationship) → done. No deposit, no deal, nothing in Jotform. Their HubSpot contact is created/updated; the signed PDF goes on it as a note and a copy is emailed to them.
- They are **not** put on the trip automatically: the Teacher / Trip Leader label on the Unearthed Program is what opens the leader portal (rosters, medical, passports), so staff approve each one on the dashboard (**Applications → open them → Approve**), choosing Teacher or Trip Leader. Labels: `UE_TEACHER_LABEL` (default "Teacher"), `UE_TRIP_LEADER_LABEL` (default "Trip Leader").
- The portals' data source serves their answers under form ID **990000000000001**. To show a teacher's application details in the leader portal, add that ID to the leader portal's `JOTFORM_APPLICATION_FORM_ID` (with the four existing IDs): `251396787451873,253477140703050,260388618557066,250747665126866,990000000000001`.
- Needs `MIGRATION-ue-apply-teachers.sql`.

Trips whose school collects payments (`school_collecting_payments` on the program) finish after step 3. A closed / full / past-closing-date trip refuses new applications; people already in can still finish.

## Testing without filling it in

- **Preview** — `apply.unearthededucation.org/<trip>?preview=1` (or *Preview ↗* on the dashboard's Trips tab). A bar at the top jumps to any step and has **Fill test answers** (fills the page, including a test signature on the permissions packet). Nothing is saved or sent — no application, HubSpot, Jotform, email or payment. Works on closed trips. Shows the *published* form.
- **Test run** — `…/<trip>?test=1` (*Test run ↗*). A real application end to end, with **Fill test answers** on each page: everything is filled except the email addresses (type ones you can check, so the signing link and receipts reach you); upload questions get a small test image. Afterwards refund the deposit in Stripe, *Mark withdrawn* on the dashboard, and delete the test contacts/deal in HubSpot and the Jotform submission.

## How it fits together

```
 pd-dashboard  /ue-apply-form/  ──writes──▶  Neon: ue_apply_forms, ue_apply_trips
                                                    │ reads
 applicant ──▶ ue-apply (this site) ────────────────┘
                 │ writes Neon: ue_applications, ue_apply_files (+ Blobs "ue-apply-uploads")
                 ├──▶ Jotform 251396787451873 (same field IDs → portals unchanged)
                 ├──▶ HubSpot (contacts, deal, program links, permissions PDF)
                 └──▶ Stripe — Unearthed's account (Checkout + webhook)

 Unearthed portal + leader portal: read Jotform as before. Uploaded files are
 links to https://apply.unearthededucation.org/api/file/<id>, which the portals
 fetch server-side with APPLY_SERVICE_KEY.
 pd-dashboard payment sync: logs the deposit (and every later portal payment)
 on the deal and moves its stage.
```

`public/form-kit.mjs` (form engine), `public/waiver-kit.mjs` (permissions packet) and `public/emails.mjs` (default email wording) have pinned copies in `pd-dashboard/ue-apply-form/` — copy them across after changing them here.

## Setup

1. **Database** — run `MIGRATION-ue-apply.sql` (in pd-dashboard) in the Neon SQL editor.
2. **Netlify site** from this repo (publish `public`, functions `netlify/functions` — already in `netlify.toml`). Domain: `apply.unearthededucation.org`.
3. **Environment variables**

   | Variable | Value |
   |---|---|
   | `APPLY_DATABASE_URL` | the dashboard site's `NETLIFY_DATABASE_URL` (same Neon DB) |
   | `APPLY_SITE_URL` | `https://apply.unearthededucation.org` |
   | `APPLY_SERVICE_KEY` | a long random secret (`openssl rand -hex 32`). The same value goes on the dashboard (`UE_APPLY_SERVICE_KEY`) and on **both** Unearthed portals (`APPLY_SERVICE_KEY`) |
   | `HUBSPOT_TOKEN` | private-app token — contacts, deals, custom objects (read/write), deal pipelines (read), files |
   | `JOTFORM_API_KEY` | the same key the portals use |
   | `STRIPE_SECRET_KEY` | **Unearthed's** Stripe key (the portal's) |
   | `STRIPE_WEBHOOK_SECRET` | from step 4 |
   | `SMTP_USER` / `SMTP_PASS` | the Unearthed mailbox + Google App Password (as the portal's magic-link email) |
   | `UE_APPLY_ALERT_EMAIL` | who hears about new applications and deposits (comma-separate; `off` to disable) |
   | `UE_PORTAL_URL` | the student portal, linked in the deposit email |
   | optional | `SMTP_FROM_NAME` (default "Unearthed Education"), `UE_DEAL_PIPELINE` (default 836668844), `UE_STUDENT_LABEL` / `UE_PARENT_LABEL` (default Student / Parent), `UE_COMPANY_TAG`, `UE_BANK_DEBIT_CURRENCIES` (default NZD), `JOTFORM_MIRROR=off`, `JOTFORM_FALLBACK=off`, `JOTFORM_UPSTREAM_URL`, `HUBSPOT_SYNC=off`, `DASHBOARD_URL` |

4. **Stripe webhook** (Unearthed account): Developers → Webhooks → `https://apply.unearthededucation.org/api/stripe-webhook`, events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`. Signing secret → `STRIPE_WEBHOOK_SECRET`. Successful portal checkouts are left to the dashboard's payment sync, but **any failed payment** on the account — deposits and student / leader portal payments — emails the family (payer, student, parents on the application or the HubSpot deal) and `UE_APPLY_ALERT_EMAIL`: a bank debit that fails after checkout straight away; a card/bank attempt that never succeeded when the checkout expires (Stripe: 24 h). Once per checkout. Wording: dashboard → Wording & emails → "Payment failed". Off: `UE_PAYMENT_FAILED_EMAILS=off`.
5. **Dashboard** — on pd-dashboard set `UE_APPLY_SITE_URL=https://apply.unearthededucation.org` and `UE_APPLY_SERVICE_KEY`. Open **Unearthed Application Form** → *Import from Jotform* → check the questions → *Permissions packet* → *Trips & links* (one link per school trip) → **Publish**.
6. **Portals** — on both Unearthed portal sites set `APPLY_SERVICE_KEY` (same secret) and deploy their updated `get-document` functions, so passport and photo files uploaded here open in the portals.
7. **School launch pages** — link each school's page on the Unearthed website to its `apply.unearthededucation.org/<trip>` link. UTM parameters on the link are recorded.

## The portals' data source (moving off Jotform)

`/api/jotform/*` on this site is a **Jotform-compatible API** in front of this site's database. Point both Unearthed portals at it and they read applications from here instead of Jotform — no portal code changes, because it answers the same requests (`GET /form/{id}/submissions`, `GET`/`POST /submission/{id}`) with the same shapes and field IDs.

- **Applications made here** are served from this database. Leader edits from the portals are saved here (and copied to the Jotform submission while `JOTFORM_MIRROR` is on). Uploaded files can't be changed through it.
- **Everything else** — old applicants who only exist in Jotform, the document-upload form (261220345497052), form details — goes straight through to Jotform while `JOTFORM_FALLBACK` is on (default).
- Every application has a permanent `submission_id`: its Jotform submission ID when it was copied to Jotform, otherwise a 19-digit ID starting with 9. That's the ID the portals see.
- A withdrawn application reads as a deleted submission, so it drops out of the portals.
- Auth: the portals already send their Jotform key; it must match this site's `JOTFORM_API_KEY` (or be `APPLY_SERVICE_KEY`).

**Switching a portal over** (do the SQL and this site's deploy first):
1. Run `MIGRATION-ue-apply-submission-ids.sql` (pd-dashboard repo) in the Neon SQL editor.
2. Deploy this site.
3. Check `https://apply.unearthededucation.org/api/jotform/health?apiKey=<the portal's JOTFORM_API_KEY>` — every line should be `true` (it shows yes/no only, no data).
4. On the portal's Netlify site: `JOTFORM_BASE_URL` = `https://apply.unearthededucation.org/api/jotform`, then redeploy. Undo = delete the variable and redeploy.

If anything about this site's own data fails (form not published, migration not run, database down), the portals still get everything from Jotform — the failure is logged under the **jotform-api** function, not shown to leaders.

**Later, to drop Jotform entirely:** copy every old Jotform applicant (and their files) into this database, replace the document-upload form, then `JOTFORM_MIRROR=off` and `JOTFORM_FALLBACK=off` here. The portals keep working unchanged.

Optional here: `JOTFORM_UPSTREAM_URL` (real Jotform, default `https://api.jotform.com`; never this site).

## Before switching the old Jotform off

While applications still come in on the old Jotform form, its own payment field and the UE Applications dashboard keep working as before. Once every school link points here:
- remove the payment field / hide the old form's link on the website (the form must stay **enabled** — it receives this site's submissions);
- Jotform notification / autoresponder emails fire on these submissions too — turn off any you don't want doubled.

## Tests

`npm test` (pure, incl. the portals' data source) · `npm run test:flow` (needs a local Postgres at `TEST_PG_URL`, default `postgres://postgres@127.0.0.1:55432/apply`; HubSpot, Jotform, Stripe, Blobs and email are faked).
