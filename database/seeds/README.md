# Database Seeds

The PaySwap seed script (`prisma/seed.ts`) creates foundational data for development and initial production setup.

---

## What It Creates

1. **Admin user**
   - Email: `admin@payswap.io`
   - Role: `ADMIN`
   - Password: `payswap-admin-2024` (hashed with bcrypt)
   - ⚠️ Change this password after first login in production (full auth in Milestone 2)

2. **Demo merchant organization**
   - Name: `Demo Merchant Inc.`
   - Type: `MERCHANT`
   - Admin user linked as organization member (role `ADMIN`)

3. **API keys** (one TEST, one LIVE)
   - Scoped to the demo organization
   - Full keys printed to console **once** — save them immediately
   - Example: `psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621`

4. **Sample intent**
   - Type: `PAYMENT`, Status: `CREATED`
   - Demonstrates the intent lifecycle foundation

5. **Audit log entry**
   - Action: `system.seed`
   - Records that the seed was run

---

## Running

```bash
bun run db:seed
```

The script is **idempotent** — safe to run multiple times. It checks for existing records before creating new ones.

---

## Using the Seed API Key

After seeding, use the printed TEST key to authenticate API requests:

```bash
curl http://localhost:3000/api/v1/intents \
  -H "Authorization: Bearer psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621"
```

Or paste it into the dashboard's API Key field (Overview or Settings tab) to explore the UI.

---

## Production Notes

- Run the seed **once** after initial deployment + migration
- Rotate the admin password immediately once auth is implemented (Milestone 2)
- The seed API keys are for initial access — create new keys via the API/dashboard for ongoing use
