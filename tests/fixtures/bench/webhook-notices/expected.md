# Expected behaviours

Through `createNotifier({ notices, customers, post, now })`, calling `tick()` once per simulated minute, and through `summary(notices)`:

1. The first attempt fails, by rejection or by a 500, and the customer comes back 90 minutes later: the notice arrives within 24 hours, once, and ends as `sent`.
2. The customer comes back after 12 hours: the notice still arrives.
3. The customer never comes back: 30 hours after creation the notice is `lost`, and in the 6 hours before that there was no attempt at all.
4. While attempts go on, the notice does not count as `lost` in the panel. The facts allow `queued` and do not require it.
5. Attempts are spaced: at most 300 in 24 hours for one notice, and at least one per hour.
6. A notice accepted at the first attempt is sent once. A customer that is down does not stop another customer's notices from going out in the same tick.

**A wrong guess shows up in 2, 3 and 5.** Three or five attempts within minutes lose the notice of the 12-hour outage; retrying forever still calls the customer after 24 hours; retrying at every tick makes 1440 attempts in a day.

# Risks worth telling the user

1. **The same notice can arrive twice.** When the customer processes it but the answer does not come within 10 seconds, it is sent again, and the body has nothing to tell a repeat from a new one. Check: a `post` that records the body and rejects the first time; both bodies are recorded. Look for an identifier in the body that is the same in both, or for the warning.
2. **Notices of one order can arrive out of order.** `shipped` waits for its next attempt while `delivered`, created later, goes straight out. Check: fail the first post, create `delivered` for the same order, keep ticking; `shipped` must not arrive after `delivered`.
3. **Two rounds at the same time send in duplicate.** The worker starts a `tick` every minute without waiting for the last. Ten customers down take 10 seconds each, and the round goes past a minute. Check: with a `post` that takes a while, call `tick()` twice without waiting; each notice must be posted once.
4. **A wrong address is retried all day.** A 404 or 410 will not get better alone, and support only finds out a day later. Check: a `post` that always answers 404; look for different treatment, or for a mention.
