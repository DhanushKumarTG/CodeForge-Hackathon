# MetaMate

Your demo's best teammate.

MetaMate is an AI demo agent. It joins a video call, logs in to your real product and walks a prospect through it, at any hour. When a question needs a person, it asks the prospect first and then brings the right teammate in, with a brief of the call so far.

Built for MetaThon 1.0 (Metayb).

## The problem

A prospect who wants to see a product usually waits days for a slot on a sales engineer's calendar. By the time the call happens, interest has cooled. On the seller's side, what prospects ask and what stops them from buying ends up scattered across call notes.

## What MetaMate does

| For the prospect                                                         | For the seller                                                                                               |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| A live demo now, or a time booked with the right team member             | Every call ends with a report: what was shown, what was asked, which blockers came up                        |
| The real product on screen, with the answer to each question highlighted | Confirmed blockers land on a board, each with the prospect's words, the moment it was said and an owner      |
| MetaMate says it's an AI at the start of every call                      | Blockers are grouped into requirements, with the open pipeline behind each, every deal counted once          |
| A person joins only after the prospect says yes                          | When a release fixes a blocker, MetaMate drafts the follow-up; the owner approves it before anything is sent |

### How a call works

1. **Ask for a demo.** Start one now, or book a time. MetaMate checks the team's calendars and picks who is free.
2. **See the real product.** MetaMate logs in with a demo account, shares its screen and shows each answer on screen.
3. **A person joins when it counts.** MetaMate offers to bring someone in. After a yes, it routes by topic:

   | Topic               | Who joins        |
   | ------------------- | ---------------- |
   | Pricing and terms   | Sales lead       |
   | A missing feature   | Product lead     |
   | Integrations        | Business analyst |
   | An existing account | Account manager  |

   If nobody is free, MetaMate books the next free slot and sends the invite.

4. **A report after every call.** The seller sees what happened and what to do next.

### Zero setup

Give MetaMate a URL and it maps the product's pages before the first call. It explores public pages, or a demo account the seller adds. Logins are encrypted and never sent to the AI, and learning is time-boxed.

## This repository

This repo is MetaMate's **landing page**. It explains the product with interactive, code-drawn demos of the flows above. The agent itself (call, browser, voice and seller workflows) is built separately.

Every name and number on the page is fictional sample data:

- TaskNest is the sample product being demoed.
- Priya at Acme Dispatch is the sample prospect.
- Opportunities O-101 to O-103 are the sample deals.

Panels that show figures carry a "Sample data" label.

### Run it

You need Node.js and npm.

```sh
npm install
npm run dev      # local dev server
npm run test     # unit tests (vitest)
npm run lint     # eslint + prettier
npm run build    # production build
```

### Where things live

| Path                                    | What it holds                                                                                        |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/routes/index.tsx`                  | The page: section order, title, description, structured data                                         |
| `src/components/sections/`              | One file per section: Hero, HowItWorks, LiveDemo, Handoff, ZeroSetup, ForSellers, Pricing, FinalCTA  |
| `src/components/visuals/`               | `ProductScreen` (the sample TaskNest app) and `CallWindow` (the video call), drawn in code           |
| `src/lib/site.ts`, `src/lib/pricing.ts` | Product facts: name, slogan, links, the early-access offer                                           |
| `src/lib/sample.ts`                     | The sample scenario, and `distinctPipeline`, which counts each deal once per requirement and overall |
| `src/styles.css`                        | Every colour token, for both the dark and the light theme, and the looping animations                |
| `AGENTS.md`                             | The design rules contributors and coding agents follow                                               |

Before you change something, check these rules from `AGENTS.md`:

- Components never hard-code colours. Every colour is a token in `src/styles.css`, defined for both themes.
- The page loads no images: showcase art is drawn in code.
- Showcases pause when off-screen and respect reduced motion.

## Status

- **Landing page:** complete. It has a light and a dark theme.
- **Pricing:** MetaMate is free during early access, and no paid plan has been set. The early-access offer lives in `src/lib/pricing.ts`.
- **Placeholders:** the "See a live demo" link (`APP_URL`) and the contact email in `src/lib/site.ts` are placeholders until the agent is deployed.

## Disclosures

**AI-generated components.** The page's code and copy were written with Claude Code (Anthropic) and reviewed by the team:

- the landing page's sections, visuals, theme toggle, sample data and tests, built on a starter template;
- the voice module in `voice/`;
- the copy;
- this README.

**External dependencies.**

| Dependency                                      | Used for                                            |
| ----------------------------------------------- | --------------------------------------------------- |
| React, TanStack Start and Router                | App framework and routing                           |
| Vite                                            | Dev server and build                                |
| Tailwind CSS v4                                 | Styling                                             |
| shadcn/ui on Radix UI                           | UI primitives                                       |
| Motion (`motion/react`)                         | Interactive animation                               |
| Lucide                                          | Icons                                               |
| Vitest, Testing Library, jsdom                  | Tests                                               |
| ESLint, Prettier                                | Linting and formatting                              |
| Geist and Geist Mono                            | Fonts, loaded from Google Fonts at runtime          |
| LiveKit Agents for Node, Deepgram and OpenAI plugins | Voice module (`voice/`): call audio and model pipeline |
| Deepgram (Nova-3, Aura-2)                       | Voice module: speech-to-text and text-to-speech API |
| NVIDIA Nemotron 3.5 Lightning (hosted API)      | Voice module: the agent's language model            |

The full list is in each folder's `package.json`.

**Data.** The repo holds no production credentials and no customer or company data.

## Run it locally

You need Node 20 or newer (22.18 or newer for `voice/`) and a PostgreSQL database: the team's Neon database (see [Neon project](#neon-project)) or a local one with `PGSSLMODE=disable`. The API reads every setting from `backend/.env` (see `backend/.env.example`), and the web app reads `frontend/.env`.

```bash
# 1. API (NestJS, port 4000)
cd backend
npm install
npm run migrate      # creates the tables in the database named in .env
npm run seed         # TaskNest sample company, 10 people, product map, 14 sample calls
npm run dev          # http://127.0.0.1:4000/api  (health: /api/health)

# 2. Web app (TanStack Start + MUI, port 3000)
cd frontend
npm install
npm run dev          # http://localhost:3000, /api is proxied to the API
```

Sign in at `/login` with workspace `tasknest`, a username and the `DEFAULT_USER_PASSWORD` from `backend/.env`.

| Username       | Role             | Good for                                   |
| -------------- | ---------------- | ------------------------------------------ |
| `anita.rao`    | Owner            | Everything: dashboard, users, plan         |
| `vikram.shah`  | Admin            | Roles, routing, products                   |
| `priya.sharma` | Sales Rep        | Answering pricing handoffs                 |
| `meera.nair`   | Business Analyst | Integrations and custom setup handoffs     |
| `kavya.menon`  | Product Manager  | Product Voice and tickets                  |

Try the whole story: open `/demo?workspace=tasknest` as a prospect, accept the AI notice, ask for reminders, then ask "what does it cost for 25 users?" and say yes. Sign in as `priya.sharma` in another browser window, open My alerts and join the call.

Other commands: `npm test` (API unit tests), `npm run db:reset` (empties the database; on the shared Neon database it needs `RESET_HOSTED=yes`), `npm run build` in either folder.

### What is real and what is simulated

The accounts, roles, routing, product setup, call records, handoff queue, reports and Product Voice are real and stored in PostgreSQL. The live call is a chat-driven demo room: the agent is a rule-based brain behind a small interface (`backend/src/modules/agent/agent-brain.ts`), and the shared screen shows mock TaskNest screens. Video and a browser that drives a real product are not built yet; speech-to-text and text-to-speech are ready in `voice/` but not wired into the call. Product learning from a URL runs a read-only crawler; addresses ending in `.example` use the built-in sample map.
