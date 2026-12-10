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
npm start        # run the production build (reads .env.local)
```

### Database (Neon Postgres)

The app is linked to a Neon project. Its config is in `neon.ts`, and the project link is in `.neon`, which is not committed.

- **Connection strings.** `neon deploy` or `neon env pull` writes them to `.env.local`, which is gitignored and must never be committed:
  - `DATABASE_URL` is pooled, for app queries.
  - `DATABASE_URL_UNPOOLED` is direct, for migrations and dumps.
- **Server code** queries through `db()` in `src/lib/db.server.ts`, which wraps Neon's serverless driver over HTTP. Import it only from server routes or server functions, never from a component.
- **Health check.** `GET /api/health` runs `select 1`. It returns `{"ok":true}` when the database is reachable, and HTTP 503 when it isn't.
- **Hosting.** On a host, set `DATABASE_URL` in the host's environment settings.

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
- the copy;
- this README.

**External dependencies.**

| Dependency                       | Used for                                   |
| -------------------------------- | ------------------------------------------ |
| React, TanStack Start and Router | App framework and routing                  |
| Vite                             | Dev server and build                       |
| Tailwind CSS v4                  | Styling                                    |
| shadcn/ui on Radix UI            | UI primitives                              |
| Motion (`motion/react`)          | Interactive animation                      |
| Lucide                           | Icons                                      |
| Vitest, Testing Library, jsdom   | Tests                                      |
| ESLint, Prettier                 | Linting and formatting                     |
| Geist and Geist Mono             | Fonts, loaded from Google Fonts at runtime |

The full list is in `package.json`.

**Data.** The repo holds no production credentials and no customer or company data.
