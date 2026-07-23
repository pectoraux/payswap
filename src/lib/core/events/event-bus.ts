/**
 * PaySwap EventBus — foundation for all domain events.
 *
 * Future systems (payments, settlement, blockchain) publish events here.
 * Subscribers react asynchronously (webhooks, notifications, ledger updates).
 *
 * In-memory implementation for Milestone 1. Future: Redis Pub/Sub, Kafka.
 */

export type EventHandler<T = unknown> = (event: PaySwapEvent<T>) => void | Promise<void>;

export interface PaySwapEvent<T = unknown> {
  id: string;
  type: string;
  payload: T;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

export interface EventBus {
  publish<T>(type: string, payload: T, metadata?: Record<string, unknown>): Promise<void>;
  subscribe<T = unknown>(type: string, handler: EventHandler<T>): () => void;
}

// ============================================================================
// In-Memory Event Bus
// ============================================================================

export class InMemoryEventBus implements EventBus {
  private handlers = new Map<string, Set<EventHandler>>();

  async publish<T>(
    type: string,
    payload: T,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    const event: PaySwapEvent<T> = {
      id: `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      type,
      payload,
      timestamp: new Date().toISOString(),
      metadata,
    };

    const handlers = this.handlers.get(type);
    if (!handlers) return;

    // Execute all handlers, log errors but don't fail the publish
    await Promise.all(
      Array.from(handlers).map(async (handler) => {
        try {
          await handler(event);
        } catch (err) {
          console.error(`[EventBus] Handler error for "${type}":`, err);
        }
      })
    );
  }

  subscribe<T = unknown>(type: string, handler: EventHandler<T>): () => void {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, new Set());
    }
    this.handlers.get(type)!.add(handler as EventHandler);

    // Return unsubscribe function
    return () => {
      this.handlers.get(type)?.delete(handler as EventHandler);
    };
  }
}

// ============================================================================
// Singleton
// ============================================================================

let globalBus: EventBus | null = null;

export function getEventBus(): EventBus {
  if (!globalBus) {
    globalBus = new InMemoryEventBus();
  }
  return globalBus;
}

export function setEventBus(bus: EventBus): void {
  globalBus = bus;
}

// ============================================================================
// Standard Event Types (extensible)
// ============================================================================

export const PaySwapEvents = {
  INTENT_CREATED: "intent.created",
  INTENT_PROCESSING: "intent.processing",
  INTENT_COMPLETED: "intent.completed",
  INTENT_FAILED: "intent.failed",
  INTENT_REVERSED: "intent.reversed",
  API_KEY_CREATED: "api_key.created",
  API_KEY_REVOKED: "api_key.revoked",
  ORGANIZATION_CREATED: "organization.created",
  AUDIT_LOG_CREATED: "audit_log.created",
  // Future:
  // PAYMENT_INITIATED: "payment.initiated",
  // SETTLEMENT_CREATED: "settlement.created",
  // BLOCKCHAIN_TX_CONFIRMED: "blockchain.tx.confirmed",
} as const;
