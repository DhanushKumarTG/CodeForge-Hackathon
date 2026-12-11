import { randomBytes } from 'crypto';
import { z } from 'zod';
import type { ChatClient } from '../agent/openrouter.client';
import type { HandsOn, PageState, Step, TestAccount } from './browser-learner.service';

const stepSchema = z.object({
  action: z.enum(['click', 'type', 'select', 'goto', 'done']),
  id: z.coerce.number().int().optional(),
  text: z.string().max(300).optional(),
  url: z.string().max(300).optional(),
  why: z.string().max(200).optional(),
});

/** A fresh throwaway customer for each learning run, so runs never collide on "username already taken". */
export function makeTestAccount(productName: string): TestAccount {
  const tag = randomBytes(3).toString('hex');
  return {
    name: 'Mia Tester',
    username: `mm_tester_${tag}`,
    email: `mm.tester.${tag}@example.test`,
    password: `Mm!${randomBytes(6).toString('hex')}9A`,
    company: `${productName.replace(/[^a-z0-9 ]/gi, '').slice(0, 20).trim() || 'Demo'} Test ${tag}`,
  };
}

const COMMON = [
  'You operate a web product through a real browser, one action at a time, to learn how it works so a sales agent can demo it later.',
  'This is the owner\'s own test environment, so signing up, signing in and creating test records is allowed and expected.',
  'Each turn you get the current screen and a numbered list of elements. Reply with ONE JSON object only:',
  '{"action":"click|type|select|goto|done","id":<element number>,"text":"<for type/select>","url":"<for goto>","why":"<short reason>"}',
  'Use placeholders for personal details, they are filled in for you: {NAME} {USERNAME} {EMAIL} {PASSWORD} {COMPANY}. Never invent a password.',
  'Rules: one field per step. Fill every required field before pressing submit. If a step failed, read the message and change approach. Do not sign out, delete anything, or change the account password. Stay inside this product.',
  'Never use SSO or social sign-in (Microsoft, Google, Okta, Azure, "Sign in with SSO", and the like). Only use visible email/username and password fields, then the ordinary Sign in button next to them.',
  'Say {"action":"done","why":"..."} as soon as the goal below is met or clearly impossible.',
];

const GOALS = {
  account: [
    'GOAL: sign in with the saved demo email and password when those fields are on screen; otherwise create a brand new account using the sign-up form (find it from the home page or a "Sign up"/"Create account"/"Get started" link), then sign in with that same account if the product asks for it.',
    'Fill the form with the placeholders. If it asks for a plan, workspace or company name, choose the first sensible option or use {COMPANY}. If sign-up is not possible, say done.',
    'You are finished when you can see the signed-in product (a dashboard or menu, not a login or sign-up form).',
  ],
  data: [
    'GOAL: you are signed in. Learn the product by using it. Work through each main section from its menu: open it, and if it has an add/create/new form, create ONE realistic test record with made-up data and see what happens, then move on.',
    'You are already signed in: never open the sign-up or sign-in pages again, and never create another account or workspace.',
    'Prefer click on menu links, or goto a known path. Spend at most 3 or 4 steps on a section. Finish with done once every section has been tried.',
  ],
} as const;

const line = (e: PageState['elements'][number]) =>
  `[${e.id}] ${e.tag}${e.type && e.type !== e.tag ? `(${e.type})` : ''} "${e.label}"${e.value ? ` value="${e.value}"` : ''}${e.options ? ` options=${e.options.join('|')}` : ''}${e.href ? ` -> ${e.href}` : ''}${e.disabled ? ' DISABLED' : ''}`;

/** Turns the learner's questions into model calls. Returns null when the model fails, which ends hands-on mode gracefully. */
export function makeHandsOn(client: ChatClient, model: string, account: TestAccount, maxSteps: number): HandsOn {
  return {
    account,
    maxSteps,
    async decide(phase, state, history, known): Promise<Step | null> {
      const user = [
        `Current screen: ${state.url}`,
        `Title: ${state.title}`,
        `Headings: ${state.headings.join(' | ') || '-'}`,
        state.alert ? `Message on screen: ${state.alert}` : '',
        `Text: ${state.text}`,
        known.length ? `Known screens: ${known.join(', ')}` : '',
        '',
        'Elements:',
        ...state.elements.map(line),
        '',
        history.length ? `What you did so far:\n${history.map((h, i) => `${i + 1}. ${h}`).join('\n')}` : 'You have not done anything yet.',
        '',
        'Next action (JSON only):',
      ]
        .filter((l) => l !== '')
        .join('\n');
      const res = await client.chat({
        model,
        messages: [
          { role: 'system', content: [...COMMON, ...GOALS[phase]].join('\n') },
          { role: 'user', content: user },
        ],
        temperature: 0.2,
        reasoning: { effort: 'low' },
        response_format: { type: 'json_object' },
      });
      const raw = (res.choices[0]?.message.content ?? '').replace(/^```(?:json)?|```$/gim, '').trim();
      return stepSchema.parse(JSON.parse(raw)) as Step;
    },
  };
}
