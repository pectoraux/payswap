# PaySwap Test Suite — Milestone 1

This directory contains the foundation test suite. Tests are written as plain
TypeScript scripts runnable with `bun test` or `bun run`.

## Running

```bash
# Run all unit tests
bun test tests/

# Run a specific test
bun test tests/unit/event-bus.test.ts
```

## Test Coverage (Milestone 1)

| Test | File | Verifies |
|------|------|----------|
| Event Bus | `unit/event-bus.test.ts` | publish/subscribe, handler isolation, unsubscribe |
| Provider Interfaces | `unit/providers.test.ts` | registry registration, retrieval, interface shape |
| Security | `unit/security.test.ts` | encryption round-trip, API key generation, password hashing |
| Shared Types | `unit/shared.test.ts` | enum values, JSON utilities |
| Config | `unit/config.test.ts` | environment loading, defaults |
| Blockchain | `unit/blockchain.test.ts` | network enum, provider registry, stub errors |

## Integration Tests

| Test | File | Verifies |
|------|------|----------|
| API Health | `integration/health.test.ts` | GET /api/v1/health returns 200 with services |
| API Auth | `integration/auth.test.ts` | Protected endpoints reject missing/invalid keys |
| Intents API | `integration/intents.test.ts` | Create + list intents with valid API key |

> Integration tests require the dev server running on port 3000 (`bun run dev`).

## Notes

- Tests use Bun's built-in test runner (`bun:test`).
- No external test framework (Jest, Vitest) is required.
- Database tests use the sandbox SQLite instance.
- Add new tests alongside new features in future milestones.
