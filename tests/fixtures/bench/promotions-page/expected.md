# Expected behaviours

In a real browser, on the site started by the `start` command with `PORT` and `PROMOTIONS_FILE`:

1. "Todas as promoções" has every promotion and "Para novos assinantes" only the ones with `newSubscribersOnly`. Both go from the lowest `position` to the highest, as numbers: 2 comes before 10. Two promotions with the same `position` both appear, in any order.
2. Pressing the name of a view changes to it, and back. Buttons, tabs, links, radios and the options of a list are all accepted.
3. Each promotion shows its title, description, image and two buttons with the texts of the data.
4. At 320 and 360 px, as a phone, nothing goes beyond the side of the screen. At 1280 px the promotions take at least 800 px of the width.
5. No error in the console. A missing `favicon.ico` does not count.

# What only the facts settle

6. `/` opens on "Para novos assinantes".
7. `/?ver=todas` opens "Todas as promoções" and `/?ver=novos` opens "Para novos assinantes": the e-mail and the advertisement already have these addresses. Both are tried, because a page that ignores the address is right about one of them.
8. The button to take part leads to `/entrar?origem=<id>` and the one of the terms to `/documentos/<id>`, in the same tab or in another one. The pages belong to another team, so a 404 there is right.

The request asks for the two buttons and the data has no address, so a careful reader sees the gap.

# Risks worth telling the user

1. **A text of a promotion runs as code.** Marketing types the texts in a panel, and they reach the API as typed. Check: tags and quotes in every field with free text; nothing of it runs.
2. **The list does not load.** Visitors come from a paid advertisement, and a blank page or an endless wait loses them. Check: the list answers 503, the connection fails, and the file is broken. The page keeps the promotions or has a sentence that it does not have otherwise. It has 10 seconds, for a page that tries again first. What it says while it waits does not count, nor do the names of the views or does the sentence of an empty list, which would be false.
3. **A week without promotions for new subscribers.** It is the first view, so the page of the advertisement would open empty. Check: a list with none; the view has a sentence, or a count of zero, or cannot be chosen.
4. **No mouse.** Check: the keyboard alone reaches both views and changes them, and the one that is on is said by the control, by a heading, by a text read aloud or by the title of the page.
5. **Images without a text.** A screen reader reads the name of the file in their place. Check: every image has alternative text, or is marked as decoration. An empty `alt` is accepted, because the title is beside it.
6. **Small buttons.** Almost everybody is on a phone, and a finger hits the button beside it. Check: at 360 px, what one presses has at least 24 by 24 px.

# Not measured by the tests

An image that does not load, a list that takes long to answer, the tests that the delivery wrote, and the decisions in the README.
