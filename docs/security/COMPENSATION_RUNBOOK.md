# Compensation Runbook

> Step-by-step guide for handling provider defaults and user compensation.

## Scenario 1: Provider Default (Failed Settlement)

### Detection
1. Settlement timeout detected (TTL exceeded)
2. OR: Provider reported as disappeared
3. OR: Multiple settlement failures from same provider

### Steps

```
1. Report Fraud Incident
   POST /fraud
   {
     "providerId": "<provider>",
     "fraudType": "SETTLEMENT_TIMEOUT",
     "severity": "HIGH",
     "description": "Provider failed to settle within TTL",
     "evidence": [{"type": "SYSTEM_LOG", "description": "Settlement timeout"}]
   }

2. Confirm Fraud
   PATCH /fraud/:id
   { "action": "confirm" }

3. Mark Guarantees as Claimable
   POST /guarantees/:id/settle (PATCH)
   { "fraudIncidentId": "<incident_id>" }

4. Create Compensation Claims (one per affected user)
   POST /claims-governance
   {
     "claimantId": "<user>",
     "providerId": "<provider>",
     "amount": "<loss>",
     "currency": "GHS",
     "reason": "FAILED_PAYMENT",
     "description": "Settlement failed"
   }

5. Move to Voting
   (Claims automatically enter voting phase)

6. Community + Governance Vote
   POST /claims-governance/:id/vote
   {
     "voterId": "<voter>",
     "voterType": "COMMUNITY_PROVIDER",
     "vote": "APPROVE",
     "reason": "Evidence supports claim"
   }

7. Approve Claim (triggers automatic payout)
   POST /claims-governance/:id/approve
   {
     "decidedBy": "admin",
     "reason": "Approved by governance"
   }

8. Verify Compensation
   GET /claims-governance/:id
   → status should be "PAID"
   → compensationAmount should be set
   → paidAt should be set
```

### What Happens Automatically

- Insurance pool pays the claimant
- Provider collateral is slashed (insurance portion)
- Provider reputation is reduced
- Provider capacity is reduced
- Provider penalty record is created
- Ledger entries are posted (debit insurance, credit claimant)
- Audit logs are generated
- Evidence package is created

## Scenario 2: User Files False Claim

### Detection
1. Claim evidence is weak or contradictory
2. User has history of rejected claims
3. AI risk agent flags low evidence strength

### Steps

```
1. Review Evidence
   GET /claims-governance/:id/evidence

2. AI Analysis (advisory)
   InsuranceRiskAgent.analyzeEvidence()

3. Governance Vote
   POST /claims-governance/:id/vote
   { "vote": "REJECT", "reason": "Insufficient evidence" }

4. Reject Claim
   POST /claims-governance/:id/reject
   { "decidedBy": "admin", "reason": "False claim" }

5. User Risk Automatically Increases
   → riskScore += 20
   → If score >= 30: MEDIUM risk, LIMITED restrictions
   → If score >= 60: HIGH risk, RESTRICTED
   → If score >= 80: BANNED, BLOCKED from claims
```

## Scenario 3: Provider Appeals Slashing

### Steps

```
1. Provider Opens Appeal
   POST /appeals
   {
     "providerId": "<provider>",
     "reason": "Settlement failed due to network outage, not fraud",
     "evidence": { "networkLogs": "..." }
   }

2. Admin Reviews
   PATCH /appeals/:id
   { "action": "review", "reviewedBy": "admin" }

3. Decision
   PATCH /appeals/:id
   { "action": "approve", "reviewNotes": "Network outage confirmed", "resolution": "Slashing reversed" }
   OR
   { "action": "reject", "reviewNotes": "No evidence of outage" }
```

**Important**: Appeals do NOT block user compensation. Users are paid first; appeals are resolved after.

## Emergency Procedures

### Insurance Pool Depletion

1. System detects available balance < minimum threshold
2. Pool status changes to DEPLETED
3. New claims cannot be paid from insurance
4. Admin must:
   - Contribute emergency funds: `POST /insurance`
   - OR: Tap emergency reserve (future)
   - OR: Pause new transactions for affected currency

### Mass Provider Default

1. Multiple providers default simultaneously
2. System processes claims in order of severity
3. Insurance pool may be insufficient for all claims
4. Priority: CRITICAL severity claims first, then HIGH, then MEDIUM
5. Unpaid claims remain as PENDING until pool replenishes

## Monitoring

### Key Metrics

- **Loss Ratio**: Paid claims / Total contributions (target < 20%)
- **Pool Utilization**: Reserved + Paid / Total balance (target < 50%)
- **Average Claim Resolution Time**: Target < 48 hours
- **False Claim Rate**: Rejected claims / Total claims (target < 10%)
- **Provider Default Rate**: Defaulted providers / Active providers (target < 2%)
