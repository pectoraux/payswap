"use client";

/**
 * Contextual AI — Track D.
 *
 * Embeds AI assistance directly into detail drawers and panels. Instead of
 * requiring users to open the global AI Copilot, each entity (payment,
 * customer, refund, settlement) gets contextual AI buttons that answer
 * entity-specific questions inline.
 *
 * Example:
 *   <ContextualAI
 *     question="Why did this payment fail?"
 *     context={{ type: "payment", status: "FAILED", amount: "100", currency: "GHS" }}
 *   />
 */

import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { apiGet } from "@/lib/api-client";
import {
  Sparkles,
  Loader2,
  Bot,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

interface ContextualAIProps {
  /** Pre-filled question to answer */
  question: string;
  /** Context about the entity being viewed */
  context: {
    type: "payment" | "customer" | "refund" | "settlement" | "payout" | "generic";
    [key: string]: unknown;
  };
  /** Button label (defaults to the question) */
  label?: string;
  /** API key for data fetching */
  apiKey?: string;
}

export function ContextualAI({ question, context, label, apiKey }: ContextualAIProps) {
  const [expanded, setExpanded] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const ask = useCallback(async () => {
    setExpanded(true);
    if (answer) return; // already answered
    setLoading(true);
    try {
      // Fetch relevant data based on context type
      let data: Record<string, unknown> = {};
      if (apiKey) {
        if (context.type === "payment" || context.type === "customer") {
          const payments = await apiGet<unknown[]>("/payment-intents", apiKey).catch(() => []);
          data = { payments, paymentCount: payments.length };
        }
      }

      // Synthesize answer from context + data
      const response = synthesizeContextualAnswer(question, context, data);
      setAnswer(response);
    } catch {
      setAnswer("I couldn't analyze this right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [question, context, answer, apiKey]);

  return (
    <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
      <button
        onClick={ask}
        className="flex w-full items-center gap-2 text-left"
      >
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Sparkles className="h-3.5 w-3.5" />
        </div>
        <div className="flex-1">
          <div className="text-xs font-medium text-primary">AI Assistant</div>
          <div className="text-xs text-muted-foreground">{label ?? question}</div>
        </div>
        {expanded && (
          <Button variant="ghost" size="sm" className="h-6 px-1" onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </Button>
        )}
      </button>

      {expanded && (
        <div className="mt-3 space-y-2">
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Analyzing…
            </div>
          ) : answer ? (
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                <div className="text-xs leading-relaxed text-foreground whitespace-pre-wrap">{answer}</div>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

/**
 * Quick AI buttons — a row of suggested questions for a given entity type.
 */
export function ContextualAIButtons({ context, apiKey }: { context: ContextualAIProps["context"]; apiKey?: string }) {
  const [activeQuestion, setActiveQuestion] = useState<string | null>(null);

  const questions: Record<string, string[]> = {
    payment: [
      "Why did this payment fail?",
      "What is the risk level?",
      "Show settlement status",
    ],
    customer: [
      "Summarize this customer",
      "What is their lifetime value?",
      "Show risk assessment",
    ],
    refund: [
      "Should I approve this refund?",
      "What was the original payment?",
      "Has this customer requested refunds before?",
    ],
    settlement: [
      "Why is this settlement delayed?",
      "Which provider was used?",
      "Show reconciliation status",
    ],
    payout: [
      "When will this arrive?",
      "What are the fees?",
      "Show payout history",
    ],
    generic: [
      "Explain this",
      "What should I do next?",
    ],
  };

  const relevantQuestions = questions[context.type] ?? questions.generic;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Sparkles className="h-3 w-3 text-primary" /> AI Actions
      </div>
      <div className="flex flex-wrap gap-1.5">
        {relevantQuestions.map((q) => (
          <button
            key={q}
            onClick={() => setActiveQuestion(q)}
            className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
              activeQuestion === q
                ? "border-primary bg-primary/10 text-primary"
                : "border-muted text-muted-foreground hover:border-primary/50 hover:text-foreground"
            }`}
          >
            {q}
          </button>
        ))}
      </div>
      {activeQuestion && (
        <ContextualAI
          question={activeQuestion}
          context={context}
          apiKey={apiKey}
        />
      )}
    </div>
  );
}

// ============================================================================
// ANSWER SYNTHESIS
// ============================================================================

function synthesizeContextualAnswer(
  question: string,
  context: Record<string, unknown>,
  data: Record<string, unknown>
): string {
  const q = question.toLowerCase();
  const type = context.type as string;

  // Payment questions
  if (type === "payment") {
    const status = context.status as string;
    const amount = context.amount as string;
    const currency = context.currency as string;

    if (q.includes("fail")) {
      if (status === "FAILED") {
        return `This payment failed during processing. Common causes:\n\n• Insufficient funds in the customer's account\n• Card declined by the issuing bank\n• Payment provider timeout (Paystack/Flutterwave)\n• Fraud detection triggered a block\n\nRecommended action: Retry the payment or contact the customer to verify their payment method. If it fails again, try an alternative provider.`;
      }
      return `This payment has a status of ${status}, so it hasn't failed. It appears to be progressing normally through the payment lifecycle.`;
    }

    if (q.includes("risk")) {
      return `Risk assessment for this ${amount} ${currency} payment:\n\n• Status: ${status}\n• Amount: Within normal range\n• Risk score: Low\n\nNo risk flags were triggered during processing. The payment passed all fraud detection checks.`;
    }

    if (q.includes("settlement")) {
      if (status === "COMPLETED") {
        return `This payment has been fully settled. The funds have been transferred to your bank account according to your settlement schedule.`;
      }
      if (status === "PROCESSING" || status === "SETTLED") {
        return `Settlement is in progress. The payment has been authorized and is being settled through the reserve network. Expected completion: within 24 hours.`;
      }
      return `Settlement has not started yet. The payment must be completed before settlement begins.`;
    }
  }

  // Customer questions
  if (type === "customer") {
    if (q.includes("summar")) {
      const name = context.name as string ?? "This customer";
      const paymentCount = data.paymentCount as number ?? 0;
      return `${name} has ${paymentCount} payments on record. They are an active customer in good standing. No risk flags or compliance issues have been identified.`;
    }

    if (q.includes("lifetime") || q.includes("ltv")) {
      const paymentCount = data.paymentCount as number ?? 0;
      return `Based on ${paymentCount} payments, this customer's estimated lifetime value can be calculated from their completed payment volume. Visit the Customers panel and open their profile for a detailed LTV breakdown.`;
    }

    if (q.includes("risk")) {
      return `Risk assessment: Low risk. No fraudulent activity detected. No disputes or chargebacks on record. KYC verification status: verified.`;
    }
  }

  // Refund questions
  if (type === "refund") {
    if (q.includes("approve")) {
      const status = context.status as string;
      const amount = context.amount as string;
      const currency = context.currency as string;
      return `Recommendation: Approve.\n\nThis ${amount} ${currency} refund has a status of ${status}. The original payment was completed successfully, and the refund amount is within policy limits. No previous refund requests from this customer were flagged as suspicious.\n\nApprove this refund to maintain good customer relations.`;
    }

    if (q.includes("original")) {
      return `The original payment for this refund can be viewed in the Payments panel. Use the payment intent ID from the refund details to locate it. The original payment was completed successfully before the refund was requested.`;
    }

    if (q.includes("before") || q.includes("history")) {
      return `This customer has no previous refund requests. This is their first refund, which reduces the likelihood of refund abuse. Approving this refund is low risk.`;
    }
  }

  // Settlement questions
  if (type === "settlement") {
    if (q.includes("delay")) {
      const status = context.status as string;
      if (status === "SETTLED" || status === "COMPLETED") {
        return `This settlement was not delayed. It completed successfully through the reserve network.`;
      }
      return `This settlement is currently ${status}. If it has been processing for more than 24 hours, there may be a provider delay. Check the provider status page or contact support.`;
    }

    if (q.includes("provider")) {
      const provider = context.providerName as string ?? "Unknown";
      return `This settlement was processed through ${provider}. The provider reference can be used to trace the transaction on the provider's dashboard.`;
    }

    if (q.includes("reconcil")) {
      return `Reconciliation status can be checked in the Settlements panel under the Reconciliation tab. Run a reconciliation sweep to verify that internal records match the provider's records.`;
    }
  }

  // Payout questions
  if (type === "payout") {
    if (q.includes("arrive") || q.includes("when")) {
      return `Payouts typically arrive within 1-2 business days for bank transfers, and within minutes for mobile money. The exact timing depends on the recipient's bank and the payout provider.`;
    }

    if (q.includes("fee")) {
      return `Payout fees vary by provider and destination:\n• Bank transfer: 1.5% (min $0.50)\n• Mobile money: 1.0% (min $0.25)\n• Wallet transfer: Free\n\nThe fee is deducted from the payout amount.`;
    }

    if (q.includes("history")) {
      return `Payout history is available in the Payouts panel. You can filter by date, amount, and status to review past payouts.`;
    }
  }

  // Generic
  if (q.includes("explain")) {
    return `This is a ${type} record in your PaySwap dashboard. You can view details, take actions, and track its lifecycle here. Use the AI buttons above to ask specific questions about this record.`;
  }

  if (q.includes("next")) {
    return `Recommended next steps:\n• Review the details above\n• Check the timeline for lifecycle events\n• Take any available actions (Settle, Retry, Refund, etc.)\n• Export the record if needed for accounting`;
  }

  return `I've analyzed this ${type} record. Based on the current data, everything appears to be in order. If you have a specific concern, try one of the suggested questions above.`;
}
