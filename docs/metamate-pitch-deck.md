# MetaMate — MetaThon 1.0 pitch deck

*Your demo’s best teammate.*

Speaker-ready Markdown · 10 slides · 17-minute walkthrough · [Source: `dev` at `86785054`](https://github.com/DhanushKumarTG/CodeForge-Hackathon/tree/86785054)

---

## 1. Show the real product while the buyer is still interested

**MetaMate gives prospects an on-demand product demo, brings the right teammate into the conversation when judgment is needed, and turns what happened into feedback the product team can use.**

Opening line: “A buyer wants to see how approvals work. Why should they have to book a sales call just to find out?”

---

## 2. Three things break in today’s demo workflow

- **The prospect waits.** Interest is immediate; access to a skilled demo presenter isn’t.
- **The seller gets pulled into routine walkthroughs.** But a real person is still the right choice for pricing, exceptions and customer-specific commitments.
- **The product team misses the signal.** Questions and sticking points get buried in individual call notes.

Start with B2B software teams that run repeatable demos in a browser and already have a safe demo workspace.

---

## 3. From first question to product feedback

1. A seller gives MetaMate the product URL, plus a sandbox login only if needed. MetaMate builds a map of what it can access; there’s no tour to record or document to upload.
2. The prospect tells MetaMate what they want to see. MetaMate identifies itself as AI and guides them through the product in a web meeting.
3. If a question needs a human, MetaMate asks the prospect first. The assigned teammate gets a brief and can join the same live room.
4. The workspace gets a call report. Questions, confusion and feature gaps can become product follow-up rather than disappearing into the transcript.

---

## 4. The difference is what happens when the agent shouldn’t answer

“Can our whole regional team get custom pricing?” should not produce a made-up commitment. MetaMate asks permission to bring in Sales. Sales sees who the prospect is, what was already shown and what they asked before joining.

The comparison to make is with a self-serve tour or a standalone AI presenter: **keep the speed of self-service without forcing the buyer to start over when a human is needed.** Then reuse that same conversation to improve the next demo or the product.

---

## 5. Live proof, part one: teach it a product and ask a question

- Start with a new product entry for an authorized, non-confidential demo URL. Show learning progress and open the resulting Product Map. Point out a real feature and, if the map recovered one, a real workflow.
- As the prospect, request a live demo with a specific goal. Ask a question on the product selected for the rehearsal, such as “Where would I approve a request?”
- Show the actual product view changing in response. Say what the audience is seeing: MetaMate’s rendered browser view inside the meeting. Don’t present a seeded sample screen as live navigation.

What the jury should see: **URL → discovered product knowledge → a relevant answer on a real screen.**

---

## 6. Live proof, part two: consent, a warm handoff, and a report

- Ask a pricing or custom-setup question. Show the agent offering help without claiming to know the answer. Say “yes” before the invite is triggered.
- In a separate teammate session, open the in-app invite and show the brief. Accept it and show the teammate appearing in the prospect’s meeting; exchange a spoken line to establish that they share the room.
- End the call. Open that call’s report, show the question and handoff, and pull out one useful product observation. Use a genuine confusion or feature-gap signal if captured; show it in Product Voice when it appears.

What the jury should see: **one request, one call, one accountable product signal.**

---

## 7. Why it is feasible

- **Experience:** React/TanStack frontend and LiveKit for the web meeting. The app renders the product view and handles the AI presenter’s voice separately from the human meeting media.
- **Orchestration:** NestJS and PostgreSQL manage product maps, calls, routing and recorded events. Browser automation learns and shows accessible pages; learning and agent behavior have bounded paths and fallbacks.
- **Insights:** The event timeline is the record of what happened. Post-call analysis turns it into a structured report and product recommendations, with a rules-based fallback for the analysis.

Disclosure for Q&A: use only an authorized sandbox and synthetic prospect data. Disclose LiveKit, browser automation, configured model and speech providers, and any AI-generated components the team used. The current handoff uses in-app availability and routing; a stored follow-up slot is not an external calendar invite.

---

## 8. What we would measure in a pilot

- **Prospect:** median and 90th-percentile time from request to first useful answer; compare with the current booking flow.
- **Sales:** teammate minutes per demo, accepted handoffs and handoff wait time. Watch that speed doesn’t reduce demo usefulness.
- **Product:** how often an insight has a usable call reference and becomes an actionable ticket or decision.

These are proposed measurements, not validated results. Start with one product, one seller team and one or two reliable workflows.

---

## 9. Next steps

1. Make sign-in, product rendering and human join repeatable across clean browser sessions. Add an end-to-end regression test for the full loop.
2. Connect real free/busy and calendar invitations, then test the no-one-available path.
3. Add product-owner notifications and measure whether teams follow through on the evidence.

**Ask:** pilot with one sandbox product and one sales team. Validate that prospects get useful answers sooner without losing access to a human.

---

## 10. Close

“A buyer gets the right answer while they’re still in the room. A teammate joins with context. And the product team gets a signal it can act on.”

### Presenter run of show — 17 minutes

- **0:00–3:00 —** Problem, product promise and why the handoff matters.
- **3:00–6:00 —** Start a fresh learn and show a verified map. If learning is still running, switch to a previously learned map of the same sandbox and label it as such.
- **6:00–9:00 —** Join as the prospect, show the real product and ask a goal-specific question.
- **9:00–12:00 —** Ask the escalation question, consent, open the brief and prove the teammate is in the same room.
- **12:00–15:00 —** End the call and open the fresh report. Trace a signal to its call and then to a product action. If deeper Insights are still generating, show the fresh event report first.
- **15:00–17:00 —** Architecture, pilot measures, next steps and close.

Stage setup: two isolated browser profiles, a teammate signed in and marked Free, an approved sandbox, and a separately labeled recording of a successful run. If LiveKit drops to the text fallback, say the live-room beat was not completed; don’t present the fallback as same-room proof.
