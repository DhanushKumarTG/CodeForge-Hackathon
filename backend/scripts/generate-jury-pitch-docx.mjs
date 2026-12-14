import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.join(__dirname, "..", "..", "docs", "MetaMate_5-Minute_Jury_Pitch.docx");

function p(text, opts = {}) {
  return new Paragraph({
    spacing: { after: 200 },
    ...opts,
    children: [new TextRun(text)],
  });
}

function heading(text, level = HeadingLevel.HEADING_1) {
  return new Paragraph({
    heading: level,
    spacing: { before: 240, after: 120 },
    children: [new TextRun({ text, bold: true })],
  });
}

const doc = new Document({
  creator: "MetaMate Team",
  title: "MetaMate — 5-Minute Jury Pitch",
  description: "Speaker script for MetaThon jury presentation",
  sections: [
    {
      properties: {},
      children: [
        heading("MetaMate — 5-Minute Jury Pitch", HeadingLevel.TITLE),
        p("Tagline: Your demo's best teammate.", { spacing: { after: 400 } }),

        heading("0:00–0:45 — Hook and problem"),
        p(
          'A buyer wants to see how approvals work in your product. Why should they wait three days on a calendar just to find out?',
        ),
        p(
          "In most B2B teams, three things break at once: the prospect waits while interest is still high; sales gets pulled into the same walkthrough again and again; and the product team never hears the real questions and blockers—they're buried in one-off call notes.",
        ),
        p(
          "We built MetaMate for that gap: an on-demand demo that runs now, brings in a human when judgment matters, and turns the call into feedback product can actually use.",
        ),

        heading("0:45–1:30 — What MetaMate is"),
        p(
          "MetaMate is an AI demo agent. It joins a live video meeting, identifies itself as AI, and walks the prospect through your real product in the browser—not a slide deck.",
        ),
        p(
          "Setup is light: you give us a product URL and, if needed, a sandbox login. MetaMate learns what pages and flows it can show and builds a product map your team can review before prospects ever see it.",
        ),
        p(
          "The prospect says what they care about; MetaMate shows the right screen and answers what it safely can. Everything is recorded as structured events—questions, confusion, handoffs, feature gaps—so you're not reconstructing the story from a transcript later.",
        ),

        heading("1:30–2:45 — How a demo runs (four beats)"),
        p(
          "One—request. The prospect asks for a demo from a link. They choose team mode: MetaMate plus a teammate when needed, or solo if they only want AI and email follow-up.",
        ),
        p(
          "Two—live product. MetaMate logs in with the demo account, shares the product view in the meeting, and highlights answers on screen. Voice and chat keep the conversation natural.",
        ),
        p(
          "Three—routing. When the topic needs a person—pricing, security, custom setup, integrations, missing features—MetaMate asks the prospect first. Only after yes does it invite someone. Routing rules send the alert to the right role—sales, business analyst, product, operations—with a brief: who they are, what was shown, what they asked.",
        ),
        p(
          "Four—after the call. The workspace gets a call report and deeper insights: what to follow up on, what confused people, what to feed into Product Voice so PMs see patterns across demos, not one lonely note.",
        ),

        heading("2:45–3:45 — Why we're different (human in the loop)"),
        p(
          "Plenty of tools give you a chatbot or a click-through tour. MetaMate is built for the moment the agent should not guess.",
        ),
        p(
          "What's your price for 25 seats with a custom approval flow? is not something we want invented on the call. MetaMate stops, offers Sales, and Sales joins the same live room with context—not a cold transfer and not 'we'll email you.'",
        ),
        p(
          "For sellers, that means fewer repetitive demos but no loss of control on deals. For product, it means signals tied to real calls—with timing and wording—not generic 'users want feature X' slides.",
        ),
        p(
          "On our side, reps get in-app alerts with a countdown when a prospect is waiting, plus audible reminders, so handoffs feel urgent and measurable, not invisible inbox noise.",
        ),

        heading("3:45–4:30 — What we'll show you live"),
        p(
          "In the demo we'll run end-to-end on an authorized sandbox—synthetic prospect data, disclosed stack: React frontend, NestJS and PostgreSQL backend, LiveKit for meetings, browser automation for learn-and-show, and a configured LLM with a rules fallback if the model fails.",
        ),
        p(
          "You'll see: URL → learned map → prospect question → real screen; then a pricing or setup question → consent → teammate brief → join the same room; then end call → fresh report → one product signal you could act on.",
        ),
        p(
          "We're honest about boundaries: handoffs today use in-app availability and routing; a booked follow-up slot is stored in the product—we're not claiming full external calendar sync in this build. The core story—speed plus accountable human escalation plus product feedback—is what we're proving live.",
        ),

        heading("4:30–5:00 — Close and ask"),
        p(
          "MetaMate in one line: the buyer gets a useful answer while they're still in the room; the right teammate joins with context; the product team gets a signal it can act on.",
        ),
        p(
          "Our ask for the jury: judge us on that full loop—learn, demo, consent, handoff, report—not on AI talking alone.",
        ),
        p(
          "We'd love a pilot with one sandbox product and one sales team to measure time-to-first-answer, handoff acceptance, and how often insights become real follow-up. Thank you—we're happy to take questions.",
        ),

        heading("Presenter checklist (quick notes)", HeadingLevel.HEADING_2),
        p("• One sandbox product (e.g. TaskNest) and two browsers: prospect + sales rep marked Free."),
        p('• Prospect says "yes" before handoff so the invite fires; show My alerts and join.'),
        p("• If video fails, say the text path is fallback—don't claim same-room proof without LiveKit."),
      ],
    },
  ],
});

const buffer = await Packer.toBuffer(doc);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, buffer);
console.log("Wrote", outPath);