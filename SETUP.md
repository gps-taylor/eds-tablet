# Going live

You need Cloudflare, Clerk, and a Stripe account for Clerk to take cards through. Do it once in test mode, then once for real.

## 1. Clerk (test mode first)
1. Create a new application, separate from your other project. Turn on email plus any sign-in you want, such as Google.
2. **Organizations:** turn on. Each organization is one practice location. Let people create them. Keep the default Admin and Member roles.
3. **Billing:** turn on for organizations. Test mode uses Clerk's shared test gateway, so no Stripe yet.
4. Add a plan **for organizations**: name `Clinic`, monthly and annual price, free trial 14 days.
5. Add a feature to that plan with the slug exactly `clinic`. This is what unlocks the app. Do not add it to the free plan.
6. Copy the publishable key and secret key.

## 2. Cloudflare
1. Workers & Pages, Create, import this GitHub repo. Deploy command: `npx wrangler deploy`. The database creates itself.
2. Under Settings, Variables and Secrets, add:

| Name | Type | Value |
|---|---|---|
| `CLERK_PUBLISHABLE_KEY` | Text | from Clerk |
| `CLERK_SECRET_KEY` | **Secret** | from Clerk |
| `CLERK_WEBHOOK_SIGNING_SECRET` | **Secret** | from step 3 |
| `APP_ORIGIN` | Text | the exact address, e.g. `https://app.visionaid.ai` |
| `SUPPORT_EMAIL` | Text | shown to signed-in staff |
| `TERMS_URL`, `PRIVACY_URL` | Text | shown on the sign-in page |

Never put a secret key in this repo or in a chat.

## 3. Connect them
In Clerk, Webhooks, add `https://YOUR-ADDRESS/api/webhooks/clerk`. Choose every `subscription` and `subscriptionItem` event, plus `organization.deleted`. Copy the signing secret into Cloudflare.

In Clerk, Paths, set the sign-in page to `/signin.html` and sign-up to `/signin.html?new=1` on your address, so invitations land in the app.

## 4. Address
Suggested: `app.visionaid.ai`. A Worker needs its domain's DNS on Cloudflare, and visionaid.ai is on GoDaddy's DNS today.
1. Add visionaid.ai to Cloudflare. **Check that every existing record came across, email and website included,** before switching nameservers at GoDaddy.
2. On the Worker, Domains, add `app.visionaid.ai`.
3. For production, Clerk asks for a few DNS records. Add them in Cloudflare, set to DNS only.
4. If you choose another domain, change `clerk.visionaid.ai` in `public/_headers` to match.

## 5. Try it in test mode
- [ ] Sign up, name a practice, start a trial with a Stripe test card. The app unlocks by itself.
- [ ] Invite a second person. They join as Staff and cannot see billing.
- [ ] Pair a tablet. Remove it. It locks within about five minutes.
- [ ] Cancel. Access lasts to the end of the period.
- [ ] Open a take-home link signed out, on a phone.

## 6. Switch to real
Create Clerk's production instance, connect the real Stripe account, recreate the plan and the `clinic` feature, replace the keys in Cloudflare, add the webhook again.

## Before charging anyone
- [ ] Clinician and legal review of `public/data.js` and `worker/pro.txt`
- [ ] Terms, privacy policy, and a refund policy
- [ ] Sales tax advice. Clerk Billing does not calculate or collect it
- [ ] Make this repo private. The preview site stops working at that point, unless your GitHub plan covers private Pages

## Known limits of Clerk Billing (Dec 2026)
In beta. US dollars only. Refunds are issued in Stripe. Cards that need 3D Secure fail, mostly UK and EU. Up to 20 people per practice without Clerk's paid B2B add-on.
