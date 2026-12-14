# MetaMate — jury evaluation and trophy readiness

**Verdict: a strong hackathon prototype, with one story worth defending: a buyer gets a real product demo, a human joins with context when needed, and the same conversation produces useful product feedback.** My provisional jury estimate is **75/100**. The design covers both trophy features named in the pitch; neither official eligibility nor a successful live run can be certified from the supplied evidence.

Reviewed [local `dev` at `86785054`](https://github.com/DhanushKumarTG/CodeForge-Hackathon/tree/86785054), which matched the local `origin/dev` tracking ref. This is a source review and local test run, not a production assessment or live demo rehearsal.

## What the rules actually say

- The [MetaThon guidelines](MetaThon_1.0_Hackathon_Guidelines%20%281%29.docx) specify a functional prototype with its core journey, a walkthrough of problem/approach/value/next steps, source code **or** a prototype link for evaluation, and a **15–20 minute live demo**. The listed close is **11 December, 6:30 PM**.
- The guidelines call the rubric **proposed** and say the organizers will confirm the detailed challenge, final rules and judging framework. They do **not** list trophy-specific pass/fail rules. They also say production readiness, full integrations and complete feature coverage are expected, while separately instructing teams to focus on the core solution. Ask in the common channel how that applies to missing integrations; don’t assume the stricter wording is waived.
- The [one-page pitch](MetaMate_One-Page_Pitch%20%281%29.docx) names **zero-setup demos** and **demo analytics** as the two trophy constraints. The [team’s options plan](MetaMate%201%20-%20Solution%20Options%20to%20Win%20MetaThon%201.0.pdf) uses the same labels. These establish the target, not the organizer’s final eligibility decision.

## Jury scorecard

Scores below are my assessment, not organizer scores. Each denominator is the published weight; the total is **20 + 21 + 16 + 10 + 8 = 75/100**.

### Problem understanding & business value — 20/25

The problem is specific: buyers wait, sellers spend skilled time on repeat walkthroughs, and product teams lose first-hand evidence. The solution addresses all three in one journey. The pitch still lacks a measured baseline or pilot result. Show one realistic before/after workflow and name the metrics you would collect: time to first useful answer, seller minutes per call and actionable product findings. Avoid presenting savings, conversion or 24/7 reliability as proven.

### Prototype functionality & demonstration — 21/30

The repo has a prospect entry, live meeting, product learning and rendering paths, consent-based handoff, same-room join for linked calls, and post-call reporting. That is more than a click-through. It is not proof that all those things run together reliably. Browser/login and live media are the highest-risk dependencies; text or seeded fallbacks do not earn the same functionality credit. Also, the original scheduled-demo promise is incomplete: the handoff flow can store a follow-up slot, but no prospect-facing pre-call booking flow or automatic calendar invite was found.

### Innovation & creativity — 16/20

AI narration, browser crawling and transcript summaries are not individually novel. The best differentiator is the combination: ask before escalating, route by topic, transfer the context without moving the buyer to a new call, and put the outcome in front of Product. Show the brief and the teammate answering in the existing room; otherwise the jury may see a demo bot plus a dashboard.

### Technical approach & feasibility — 10/15

React/TanStack, NestJS, PostgreSQL, LiveKit, browser automation and event-based reports make an explainable prototype. Bounded learning, encrypted optional demo passwords, permissioned product analytics and fallbacks support feasibility. Against that: the meeting frontend fails a TypeScript check on the current revision, and no end-to-end live A/V + browser + handoff verification was run. Google OAuth support is not proof that routing checks real calendars. The repository README also still describes parts of video/browser/voice as unbuilt, which will confuse a source-code evaluator.

### UX & presentation — 8/10

The prospect, teammate and product perspectives each have a visible screen, and the AI notice, handoff brief and report make the story easy to follow. This is a code-based UX estimate, not a usability test. Pre-stage logins, keep the same call visible across the live handoff, distinguish fresh results from sample/cached data, and don’t let account setup take over the stage.

## Trophy readiness

### 1. Zero-setup demos — implemented for a supported path; needs a live proof

- **What exists:** Adding a URL can start bounded browser learning or a simpler HTTP crawl. Browser/model analysis can generate features, workflows and tours without a training video, authored tour or document upload. A password-protected product can use a demo login, stored encrypted. See [Products service](../backend/src/modules/products/products.service.ts), [Browser learner](../backend/src/modules/products/browser-learner.service.ts) and [Product Map analysis](../backend/src/modules/products/analyst.ts).
- **What does not qualify as proof:** A built-in sample map, a pre-recorded walkthrough alone, or a features-only heuristic result when the claim is that it discovered a workflow. “Zero setup” does not mean bypassing authentication or supporting every website. SSO-only and browser/frame failures are plausible demo blockers.
- **Jury acceptance test:** Add a fresh, authorized, non-sample URL; show the map source and at least one real page and workflow discovered without manual tour authoring. Ask a goal-specific question and show MetaMate reaching the learned page. For an authenticated sandbox, state exactly what credentials were supplied. If the official rule is strictly URL-only, prove it with a publicly accessible, authorized test product.

### 2. Demo analytics — supported in-app; needs a fresh trace, and delivery clarified

- **What exists:** Call events record questions, confusion, feature gaps and handoffs. The call report exposes the timeline, deeper Insights adds structured observations and product actions, and authorized users can see cross-call signals in Product Voice. See [Call report](../backend/src/modules/calls/report.ts), [Insights service](../backend/src/modules/calls/insights.service.ts) and [Product Voice](../backend/src/modules/voice/voice.service.ts).
- **What is missing:** Product-team access exists in the workspace; automatic Slack/email delivery of findings was not found. The follow-up email feature is a draft, not proof of sending. Signal quality is not validated; implied interest is a heuristic, not buyer intent or revenue.
- **Jury acceptance test:** In the live call, ask a distinctive question, express a genuine point of confusion and complete a human handoff. End the call and open the fresh report. Trace a finding to the call text/time and show where a product teammate can find or act on it. If official wording requires proactive delivery, a dashboard alone is insufficient.

**Eligibility call:** Strong functional alignment with both pitch constraints. Official trophy eligibility is **unverified**, pending the final challenge rules and a demonstrable live run.

## Submission and ground rules

- **Core prototype:** Implemented paths are present; the live acceptance test below is still needed. The repo exists, but jury access to the exact source revision or a working prototype URL was not verified. Test the submission link as a judge, without your developer credentials.
- **Walkthrough:** The [companion pitch deck](metamate-pitch-deck.md) covers the required topics and has a 17-minute run of show. A deck does not replace the required live demo.
- **Team/provenance:** Verify no more than four registered members, challenge-specific work started after release, and no external contributors. Repo inspection alone cannot attest to registration, timing or provenance. Disclose approved AI tools, AI-generated components (including these drafts if submitted) and dependencies. Use synthetic data and non-production credentials.
- **Production expectation:** Do not claim production readiness, full calendar integration, external meeting-bot support or complete feature coverage. If organizers treat these as eligibility gates, those gaps matter beyond the weighted score.

## What to improve, in order

1. **Fix and recheck the meeting typecheck.** The meeting route renders `agent.state?.pointer?.label`, but `MeetingAgentState` omits `pointer`. Align the shared state contract with the optional field in `DemoState`, including the teammate state that may not have a pointer. Rerun the frontend typecheck and test both views. This is a confirmed static error, not proof that the page crashes at runtime.
2. **Rehearse both trophy proofs and the handoff back to back.** Run twice from clean browser profiles on the jury setup: authorized URL → learned workflow → live product screen → prospect accepts handoff → teammate sees brief and exchanges a line in the same room → fresh report and product signal. Record where time is lost. If sign-in or rendering is flaky, choose a simpler authorized sandbox and keep a labeled, previously learned map and backup recording. Keep text fallback available, but don’t count it as a live-room success.
3. **Remove claims the implementation can’t back up.** In the judging walkthrough and submission README, mark calendar/free-busy, external invites and product notifications as incomplete. Don’t imply the system has sent an email based on booking copy. Link the working demo and give judges a way to distinguish live, cached and synthetic flows.
4. **Strengthen the business case and then close integration gaps.** Pick one buyer workflow and measure actual first-answer time and teammate effort in rehearsal. After the core demo is stable, wire genuine calendar free/busy and invitation delivery, add product-owner notification where needed, and automate an end-to-end regression over the live happy path.

## Verification notes

- **Frontend:** `npm test` passed **11/11**. `tsc --noEmit` failed with **TS2339** for `pointer` in the [meeting route](../frontend/src/routes/_mm.meeting.$token.tsx), which consumes the [meeting agent state](../frontend/src/components/app/call/MeetingAgent.tsx).
- **Backend:** `npm run typecheck` passed. The first Jest run timed out in one room-token test; the isolated meeting suite subsequently passed **5/5** and the full rerun passed **67/67**. The room-token test exercises JWT room scoping, not live audio/video.
- **Handoff evidence:** The [call engine](../backend/src/modules/calls/call-engine.service.ts) links a handoff to the call’s active meeting; the [handoff screen](../frontend/src/routes/_mm.app.handoff.$handoffId.tsx) sends the teammate there and the [meetings service](../backend/src/modules/meetings/meetings.service.ts) scopes join tokens to the room. When no linked meeting exists, the alternate handoff path is text, not same-room video.
- No live cross-browser rehearsal, jury access check or production validation was performed for this assessment. The score should rise or fall on what the jury sees live, especially the 30% functionality category.
