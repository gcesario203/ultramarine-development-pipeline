# Guides

Read a Guide only when its trigger matches the Mission.

| trigger | file |
|---|---|
| The code calls, or is called by, a system this project does not control: HTTP API, SDK, webhook, third-party queue, file exchange | integrations.md |
| The same operation can arrive twice, or two at once can dispute one record: payment, stock, coupon, booking, balance, queue consumer, webhook, double click | idempotency-and-locks.md |
| The proof is not obvious: money, permissions, SQL or transactions, changing code that has no tests, a flaky test, or a numeric load requirement | testing.md |
