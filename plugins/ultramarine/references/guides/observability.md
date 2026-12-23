# Observability

## Use when

A criterion or the user asks for logs, metrics, tracing, a health check or an alert, or the Mission exists because a problem in production could not be explained.

## Do not use when

The Mission only follows the logging that the project already has. Do not add metrics or tracing because they may be useful one day.

## Rules

**Never record a secret or personal data**

- This holds for logs, traces, metric labels, error reports and the text of alerts, at any level, `debug` included.
- Choose the fields to record by name. Never record a whole request, body, set of headers, user or error object: an error from an HTTP client often carries the `Authorization` header, and a URL may carry a token. A list of what to hide always misses the next field.
- Identify people by the internal ID. The hash of a CPF, a phone or an e-mail is still personal data: all the possible values can be tried.

**Levels: stop at the first one that answers the declared need**

| Level | Need |
|---|---|
| 1. Structured logs | Find out what happened in one case |
| 2. Trace ID | Follow one case through more than one process |
| 3. Metrics and health | Know how the whole behaves, and whether to send traffic |
| 4. Alert | Someone must act when it happens |

**1. Logs**

- One event per result, in the format of the project, with a fixed name, IDs, duration and outcome as fields. Text built from what the user typed allows forged lines.
- Record an error once, where it is handled. `error` means that someone must look; a refusal by a rule is not one.
- A log can be lost and expires. A record that must exist, such as who moved money or changed a permission, goes in the database, in the same transaction.

**2. Trace ID**

- Use `traceparent` (W3C Trace Context) instead of inventing a header. Accept it from your own services; at the public edge, start a new trace.
- Take it also through the queue and the `outbox` table, where it is usually lost.

**3. Metrics and health**

- For what serves requests: rate, errors and duration, in percentiles, because an average hides the slow ones. For a scheduled job or a consumer: the time of the last success and the age of the oldest pending item.
- A label has few possible values. A user ID or a full URL creates one series per value and can bring the metrics server down.
- Separate two checks: alive (restart me) does not look at the database, or its failure restarts every instance at once; ready (send me traffic) looks at what no request can do without. Neither shows versions or addresses to the public.

**4. Alert**

- Each one has a symptom that the user feels, a number, a period, a named owner and the first thing to do. Without an owner, do not create it: put the question to the user.
- A job that stopped emits nothing. Alert on the absence of success, not only on errors.

## How to prove it

- Send a request with a made-up secret and a made-up CPF, also through a path that fails, and search for both in everything that was recorded: nothing found.
- Cause the failure and, using only what was recorded, find the case and its cause.
- Turn the database off: alive still passes, ready fails.
- Trigger the alert and confirm that it reached its owner. If that cannot be done here, the criterion is partial.
