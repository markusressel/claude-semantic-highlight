---
id: s1-thread
scheme: summary
kind: thread
expects: [answer]
long: true
---

Summarize this team thread for me; I was away.

> **Lena** (Mon 09:12): Release 4.2 is planned for Thursday. Blocker: the payment webhook retries twice on timeouts and we saw double charges in staging.
> **Omar** (Mon 09:30): I can add an idempotency key on the webhook handler. Needs a DB migration (new unique index on payment_events.external_id).
> **Lena** (Mon 09:41): OK, Omar takes it. Can the index be built without locking? The table has 12M rows.
> **Kai** (Mon 10:05): CREATE INDEX CONCURRENTLY works, but not inside our migration tool's transaction. We'd have to run it by hand.
> **Omar** (Mon 10:20): Fine, I'll run it by hand Wednesday evening.
> **Priya** (Mon 11:02): Separate topic: marketing wants the new pricing page live with 4.2. Design is not final yet.
> **Lena** (Mon 11:15): Pricing page is not a blocker. If design isn't final by Wednesday noon, it goes in 4.3.
> **Kai** (Tue 08:50): Staging double charges also happen when the user double-clicks "Pay". The webhook fix won't cover that.
> **Priya** (Tue 09:10): Should we disable the button after the first click? Or is that a backend thing?
> **Lena** (Tue 09:30): Both, I think. Who has capacity?
> (no reply yet)
