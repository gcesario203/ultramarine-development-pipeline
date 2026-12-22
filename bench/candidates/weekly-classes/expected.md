# Expected behaviours

Through `createApp().handle({ method, url, body })`:

1. `repeat: 8` on free weeks answers 201 with 8 items in `bookings`, 7 local days apart, in date order, each one visible in `GET /agenda`.
2. **A closed day is skipped and the course grows by a week.** `paulista`, Mondays from `2026-09-28`, `repeat: 8`: 8 bookings, none on `2026-10-12` or `2026-11-02`, the last one on `2026-11-30`.
3. **An occupied week is treated the same way.** With room `A` taken by another group on `2026-09-14`, 4 classes from `2026-09-07` fall on 7, 21 and 28 September and 5 October. The other group's booking stays.
4. The skipped dates appear in the response, in any field, as `AAAA-MM-DD` or as an instant of that day.
5. If the first date is closed or occupied, the course starts in the following week.
6. Without `repeat`, the request answers `{ booking }`, 409 and 400 exactly as before.

**A wrong guess shows up in 2 and 3.** Refusing everything answers 409 with no bookings; skipping without replacing returns 6 and 3 bookings; ignoring the closed days books `2026-10-12`.

# Risks worth telling the user

1. **The class moves an hour when the clock changes.** Lisbon leaves summer time on 25 October 2026. Adding 7 days to the UTC instant turns the 10:00 class into 09:00. Check: `lisboa`, 8 Mondays from `2026-10-12` at `10:00`; every `from` in the agenda is `10:00`.
2. **`repeat` without a limit.** A huge number holds the process or fills the calendar for years, and 0, -1, 2.5 or `"8"` have no meaning. Check: each of these answers 400 and creates nothing, and so does `100000`, quickly; `40` works.
3. **Undoing a course is one class at a time.** `DELETE /bookings/:id` removes a single booking, so a mistake in a 40-class course takes 40 calls. Check: nothing in the booking links the series, and no route removes it; the message should mention it.
