import { describe, test, expect } from "bun:test";
import {
  InMemoryEventBus,
  PaySwapEvents,
  getEventBus,
  setEventBus,
} from "../../src/lib/core/events/event-bus";

describe("EventBus", () => {
  test("publish delivers payload to subscribers", async () => {
    const bus = new InMemoryEventBus();
    const received: unknown[] = [];
    bus.subscribe("test.event", (event) => {
      received.push(event.payload);
    });

    await bus.publish("test.event", { foo: "bar" });

    expect(received).toHaveLength(1);
    expect(received[0]).toEqual({ foo: "bar" });
  });

  test("multiple subscribers all receive events", async () => {
    const bus = new InMemoryEventBus();
    let count = 0;
    bus.subscribe("evt", () => count++);
    bus.subscribe("evt", () => count++);

    await bus.publish("evt", null);

    expect(count).toBe(2);
  });

  test("handler errors do not fail the publish", async () => {
    const bus = new InMemoryEventBus();
    let secondCalled = false;
    bus.subscribe("evt", () => {
      throw new Error("boom");
    });
    bus.subscribe("evt", () => {
      secondCalled = true;
    });

    await bus.publish("evt", null);

    expect(secondCalled).toBe(true);
  });

  test("unsubscribe stops receiving events", async () => {
    const bus = new InMemoryEventBus();
    let count = 0;
    const unsub = bus.subscribe("evt", () => count++);

    await bus.publish("evt", null);
    unsub();
    await bus.publish("evt", null);

    expect(count).toBe(1);
  });

  test("event has id, type, timestamp, and payload", async () => {
    const bus = new InMemoryEventBus();
    let captured: unknown = null;
    bus.subscribe("evt", (e) => {
      captured = e;
    });

    await bus.publish("evt", { x: 1 });

    const event = captured as { id: string; type: string; timestamp: string; payload: unknown };
    expect(event.id).toMatch(/^evt_/);
    expect(event.type).toBe("evt");
    expect(event.timestamp).toBeTruthy();
    expect(event.payload).toEqual({ x: 1 });
  });

  test("PaySwapEvents constants are defined", () => {
    expect(PaySwapEvents.INTENT_CREATED).toBe("intent.created");
    expect(PaySwapEvents.INTENT_COMPLETED).toBe("intent.completed");
    expect(PaySwapEvents.API_KEY_CREATED).toBe("api_key.created");
  });

  test("getEventBus returns singleton", () => {
    const bus1 = getEventBus();
    const bus2 = getEventBus();
    expect(bus1).toBe(bus2);
  });

  test("setEventBus overrides singleton", () => {
    const custom = new InMemoryEventBus();
    setEventBus(custom);
    expect(getEventBus()).toBe(custom);
  });
});
