# Maintenance Guide

How to update this portfolio without knowing React or Three.js.

> New to this? Start with [EDITING_GUIDE.md](EDITING_GUIDE.md): it shows
> how to make changes from your browser on github.com, with nothing
> installed. This guide has the full details.

Almost everything you'll ever change lives in **one file**:
`src/data/portfolio.ts`. The readable page (what visitors see first), the
job matcher and the info cards on the 3D island are all generated from it —
edit the data once and every view updates automatically.

**Two views:** `https://adityathakare.vercel.app` opens the readable page
(`src/components/page/`). The 3D island (`src/world/`, see section 10b) opens
from the "Explore in 3D" buttons, or directly at
`https://adityathakare.vercel.app/#explore`. The 3D code only downloads when
someone opens it, so the page loads fast.

**Golden rules:**

1. After any change, run `npm run dev` and check http://localhost:5173
   in your browser before pushing.
2. Watch the commas. Every `{ ... }` block in a list ends with `},` —
   copy an existing block and you can't go wrong.
3. Text goes inside quotes: `'like this'`. If your text contains an
   apostrophe, use double quotes: `"Word2Vec's architecture"`.
4. IDs (like `'legal-agent'`) are lowercase-with-dashes, must be unique,
   and are how nodes connect to each other. Never reuse one.

---

## 1. Adding a new project

**File:** `src/data/portfolio.ts` — find `const projectDefs`. It's the list of project blocks, in display order. Copy one,
paste it before the closing `]`, and edit:

```ts
  {
    id: 'my-new-project',                      // unique, lowercase-with-dashes
    label: 'My New Project',                   // full name (panel + readable page)
    shortLabel: 'New Project',                 // optional — shorter 3D label
    description:
      'One or two sentences about what it does and how it was built.',
    links: {
      live: 'https://my-demo-url.app',         // delete this line if no demo
      source: 'https://github.com/AdityaThakare72/My-Repo',
    },
    tags: ['RAG', 'FastAPI', 'Docker'],        // shown as pills in the panel
    story: {                                   // optional — delete if not needed
      problem: 'What problem it solves, in one sentence.',
      decision: 'The key technical choice and why (X over Y because ...).',
      outcome: 'The result: a real metric, or where it runs.',
    },
    media: '/demos/my-new-project.mp4',        // optional demo MP4 or GIF
    mediaNote: 'Recorded from the live demo',  // optional caption
  },
```

`story` shows as **The bottleneck / The architecture / The proof** in the panel and
on the readable page's project card. Only write numbers you've actually measured.

**Demo GIF/video:** record 20–40 seconds of the app, save it as a `.gif`
or `.mp4` in the `public/demos/` folder, and set
`media: '/demos/<file name>'`.
It shows at the top of the project card.
Streamlit demo links automatically get a "may take ~30s to wake up"
note.

Use `shortLabel` when the full name is long: the island's signs use the
short name, while the readable page still shows the full `label`.

For a client project with no public links, delete the whole `links: { ... },`
block — the card will automatically show a "Client project" badge instead
of buttons.

**Work in progress?** Add `status: 'in-progress',` to the block. The
readable page and the island then show an "In progress" badge. Delete that one line when
the project is done.

**Connect it to skills.** Find `const projectSkillEdges`.
Each row is `['project-id', ['skill-id', 'skill-id', ...]]`. Add a row:

```ts
  ['my-new-project', ['rag', 'fastapi', 'docker']],
```

The skill IDs must already exist (see section 3 for the full list of
skill IDs — or search the file for the skill's label).

**Connect it to categories.** Find `const projectCategoryEdges` and add:

```ts
  ['my-new-project', ['cat-genai', 'cat-backend']],
```

Category IDs: `cat-languages`, `cat-genai`, `cat-vectorstores`,
`cat-mldl`, `cat-backend`, `cat-mlops`.

Done. The project appears on the readable page and in the job matcher.
Projects with a `story` get a full card there; the rest are listed under
"More projects".

**On the 3D island:** a project without a `story` shows up in **The
Workshop** by itself. A project with a `story` needs its own place on the
island; until it has one it isn't shown there (see section 10b).

---

## 2. Removing a project

Three deletions, all in `src/data/portfolio.ts`:

1. Delete its whole `{ ... },` block from `projectDefs`.
2. Delete its row from `projectSkillEdges`.
3. Delete its row from `projectCategoryEdges`.

Search the file for the project's id (e.g. `agent-harness-demo`) to make
sure nothing is left. If anything still references a deleted id, that
edge is silently skipped — but keep the file clean anyway.

---

## 3. Adding a new skill

**File:** `src/data/portfolio.ts` — find `const categoryDefs`. Each category has a `skills:` list. Add yours to the right
category:

Before:

```ts
    skills: [
      { id: 'fastapi', label: 'FastAPI' },
      { id: 'rest-apis', label: 'REST APIs' },
      { id: 'streamlit', label: 'Streamlit' },
      { id: 'pydantic', label: 'Pydantic' },
    ],
```

After (added Flask):

```ts
    skills: [
      { id: 'fastapi', label: 'FastAPI' },
      { id: 'rest-apis', label: 'REST APIs' },
      { id: 'streamlit', label: 'Streamlit' },
      { id: 'pydantic', label: 'Pydantic' },
      { id: 'flask', label: 'Flask' },
    ],
```

That's it — the category→skill edge, the position (clustered around its
category), the color (all skills share the category violet), and the readable page
listing all happen automatically.

**If a project uses the new skill,** add its id to that project's row in
`projectSkillEdges`:

```ts
  ['legal-agent', ['rag', 'langchain', 'chromadb', 'gemini-api', 'streamlit', 'nginx', 'flask']],
```

---

## 4. Adding a new blog post

**File:** `src/data/portfolio.ts` — find `const blogDefs`. Copy a block, paste before the closing `]`:

```ts
  {
    id: 'blog-my-topic',
    label: 'Short Title',
    description:
      'One sentence describing what the article covers.',
    links: {
      live: 'https://medium.com/@adityathakare72/your-article-url-here',
    },
    tags: ['LLM', 'RAG'],
  },
```

Optionally connect it to a related skill in `const blogSkillEdges`
:

```ts
  { source: 'blog-my-topic', target: 'llm' },
```

---

## 5. Adding a new certification

**File:** `src/data/portfolio.ts` — find `const certDefs`. All certification data lives in that list. Copy a block:

```ts
  {
    id: 'cert-aws-ml',
    label: 'AWS ML Specialty',                  // short name
    description: 'AWS Certified Machine Learning — Amazon · Jan 2027',
    credentialId: 'ABC123',                     // delete if there is none
    links: {
      live: 'https://your-verification-url',    // delete links if there is none
    },
  },
```

The `description` follows the pattern `Course Name — Issuer · Month Year`
and is what shows in the panel and on the readable page. `credentialId` shows under
it, and `links.live` becomes the "View" button. Optionally connect it to a
skill in `const certSkillEdges`:

```ts
  { source: 'cert-aws-ml', target: 'sklearn' },
```

---

## 6. Updating experience / open source / education

**File:** `src/data/portfolio.ts` — find `const infoDefs`. Each block has
a `kind`, which decides where it shows up on the readable page and on the
3D island:

| `kind` | Blocks today | Shown in |
|---|---|---|
| `'experience'` | `neon-ai`, `experience` (MITU) | Experience (in list order) |
| `'oss'` | `oss-caura-fleet`, `oss-langchain-mongodb-486`, `oss-langchain-mongodb-487` | Open source (with a Merged / Open badge from `prStatus`) |
| `'education'` | `edu-cdac`, `edu-sppu` | Education |

A job has a `role`, its dates in `description`, and a `highlights` list
(one string per bullet):

```ts
  {
    id: 'neon-ai',
    kind: 'experience',
    label: 'Neon AI',
    role: 'AI Consultant & Developer (Contract)',
    description: 'May 2026 – Jul 2026',
    highlights: [
      'One bullet point.',
      'Another bullet point.',
    ],
    tags: ['LangGraph', 'FastAPI'],
    inProduction: true, // counts in "deployed AI systems"; only if true
    size: 0.7,
  },
```

To link a job or contribution to skills for the keyword job match, add
edges in `const infoEdges` near the bottom of the file, like the `neon-ai`
ones.

---

## 6b. Workshops (job matcher only)

`src/data/workshops.ts` lists your workshops and FDPs. The site no longer
shows them; the AI job matcher still reads the workshop and institution
counts, so it can answer job descriptions that ask for training or
mentoring experience. Add a line at the bottom when you run a new one:

```ts
  { year: 2026, dates: '12 Jan – 14 Jan', topic: 'Generative AI', venue: 'COEP, Pune' },
```

---

## 7. Changing the bio / summary / stat line

The intro text appears in a few places (each is plain text — edit
between the `>` and `<` or inside the quotes):

| What | File | What to look for |
|---|---|---|
| Headline and the line under it (everywhere on the site; the resume has its own) | `src/data/portfolio.ts` | `export const HEADLINE` and `export const TAGLINE` near the top |
| Summary paragraph (readable page + the island's Home base card) | `src/data/portfolio.ts` | `export const SUMMARY` |
| "Open to … roles" availability line (everywhere) | `src/data/portfolio.ts` | `export const AVAILABILITY` |
| Stat tiles on the readable page | `src/components/page/ReadablePage.tsx` | `const stats = [` |
| Page title, description, social share tags | `index.html` | `<title>`, `og:*`, `twitter:*` (site URL is `https://adityathakare.vercel.app`) |

The "deployed AI systems" number counts itself: a project in
`projectDefs` counts once it has a `live` demo link, or is a client
project (no links); a job in `infoDefs` counts when it has
`inProduction: true`. Projects marked `status: 'in-progress'` never count. Add a
live link to a new project and the number goes up everywhere.

The "upstream PRs" number counts the `kind: 'oss'` blocks, split by
their `prStatus`, so a merged PR is a one-word edit. The "3+ years" and
"70K chunks" tiles are typed by hand in `const stats = [`.

---

## 8. Changing social links

GitHub / LinkedIn / Email are defined on the readable page:

**Readable page:** `src/components/page/ReadablePage.tsx`, the
`const socials = [` list near the top, plus the "Get in touch" section at
the bottom (search for `mailto:`).

---

## 9. Updating the resume PDF

Replace the file, keep the name:

```bash
cp /path/to/new-resume.pdf public/Aditya_Thakare_Resume_AI_Engineer.pdf
```

Nothing else to change — every "Resume" button points at that filename.
(If you rename the file, search the whole `src/` folder for
`Aditya_Thakare_Resume` and update each match.)

Same idea for the profile photo: replace `public/avatar.jpg` with a new
JPEG of the same name.

---

## 10. Changing colors / accent

The readable page uses Tailwind classes like `bg-sky-600` /
`dark:bg-sky-400`, mostly through the shared styles in
`src/components/page/ui.tsx`. Keep the accent sky-blue unless you're ready
for a bigger find-and-replace.

The 3D island has its own palette in `src/world/palette.ts` (sky, sea,
grass, building colors). Change a value there and the whole island
follows.

---

## 10b. The 3D island

Opening "Explore in 3D" (or `/#explore`) loads a small island you can drive
around in a rover. Each place on the island shows part of your data:

| Place | Shows |
|---|---|
| Home base | headline, summary, availability, MITU, education |
| Neon AI Tower | the `neon-ai` job |
| The Law Library | `legal-agent` |
| Router Race Track | `typed-decision-models` |
| Research Lab | `research-agent` |
| The Factory | `equipment-maintenance` |
| Open Source Harbour | every `kind: 'oss'` PR (docked boat = merged, boat waiting outside = open) |
| The Workshop | every project without a `story` |

The cards read from `portfolio.ts`, so editing a project updates its card.
Merging a PR (`prStatus: 'merged'`) docks its boat automatically.

**Files** (`src/world/`):

- `landmarks.ts` — the list of places: title, one-line tagline, which
  data ids the card shows, and where it stands along the road
  (`beside(x, z, 'in' | 'out', offset)`: the nearest bit of road to that
  point, which side, and how far from the road). Start here.
- `roadPath.ts` — the scenic road loop (its control points).
- `terrain.ts` — the hills: height, the road and each place's flat pad,
  and `heightAt(x, z)` used by everything that sits on the ground. Also
  the stream's course (`STREAM_PATH`), the pond (`POND`) and where the
  footbridge goes.
- `Landmarks.tsx` — picks the building for each place and adds its name label.
- `buildings/` — one file per building (Tea House, Windmill, Archive Tower,
  Greenhouse Lab, Rest Stop, Mill, Race Track, Harbour), all modelled in code.
- `buildings/kit.tsx` — the shared parts those buildings use: painted
  textures (plaster, timber, tiles, stone), walls, roofs, windows, doors,
  lanterns and plants. Change a colour here and every building picks it up.
- `Rover.tsx` — driving, camera, "jump to a place", and putting the car
  back on the road.
- `Van.tsx` — what the car looks like: the Retro Explorer van (colours at
  the top of the file) and its robot form when parked.
- `Hud.tsx` — the buttons, info card, Places list and phone joystick.
- `Island.tsx`, `Terrain.tsx`, `Road.tsx` — ground, the dirt lane (and
  the cobbles at each parking spot), sea, mossy boulders, clover patches
  and the distant mountain
  ridges (`RIDGES` in `Terrain.tsx`: distance, height, colours, snow).
- `Water.tsx` — the stream, pond, cattails and the stone footbridge.
- `Props.tsx` — what the roadside things look like: fences, stone walls,
  lamps, milestones, signposts and Home's mailbox. Where they go is in
  `propsLayout.ts`; milestone distances and signpost names are worked out
  from the road and `landmarks.ts`, so they follow if a place moves.
- `Trees.tsx` — the painted trees: oak, pine, bushes, willows round the
  pond and blossom trees by the Tea House (each kind at the top of the
  file: crown puffs, leaf colours, trunk), how many grow on High / Low
  quality, the falling petals and the rope swing.
- `Animals.tsx` — the cat on its rock at Home, the fox, rabbits, the pond
  turtle and the songbirds on the fence (they fly up when the van is near).
- `Life.tsx` — pollen, dandelion seeds, butterflies, fireflies and the
  dragonfly at the pond, bees by the Tea House and the birds overhead.
- `Guide.tsx` — Tok, the floating clockwork robot: its colours (`COLORS`
  at the top), its parts, and its faces (`drawFace`: idle, curious,
  thinking, happy). The chat panel is `GuideChat.tsx`.
- `Welcome.tsx` — the "take a two-minute breather" card shown once per
  visit when the island opens.
- `daylight.ts` — the day cycle: golden hour, dusk, a starry night and dawn
  every `DAY_LENGTH` seconds (8 minutes). Each stage's colours and light are
  in the `GOLDEN`, `DUSK`, `NIGHT` and `DAWN` blocks and `KEYS` says when each
  happens. `glowAtNight(material, day, night)` makes a material glow brighter
  after dark (windows, lamps, the van's lights, Tok's lantern). The ☾/☀
  button in the top bar skips ahead; with reduced motion the clock stands
  still at golden hour.
- `cruise.ts` — Cruise mode's autopilot (follows the road loop, slows on
  bends and near places) and its film camera (`SHOTS`: chase, low side,
  drone, front; how long each is held and how long the blend takes).
- `CruiseUi.tsx` — starting and stopping Cruise: the button, the start
  on its own after `IDLE` seconds without input (once per visit, never
  with music), any key/click/touch to stop, and the place cards.
- `sound.ts` — wind, waves and effects (made in code) and the music. The
  track is `public/audio/irish-waltz.mp3` ("Irish Waltz" by Pufino,
  freetouse.com); its volume and fade times are `MUSIC_VOLUME`, `FADE_IN`
  and `FADE_OUT`. To swap the song, replace that file and update
  `MUSIC_CREDIT` (the credit shows on the welcome card and the ♫ button).
- `Atmosphere.tsx` — sky, clouds, sunlight and fog. The fog thickness is
  `FOG.density` in `paint.ts` (bigger = mistier); the grass, water and
  trees read it from there so everything fades together.
- `Meadow.tsx` — the grass and wildflowers around the camera, and how
  many blades each quality level draws. Where grass may grow comes from
  `grassMask()` in `terrain.ts` (none on the road, beach or places).
- `paint.ts` — shared painted-look pieces: leaf and willow-strand
  textures, the warm-light / cool-shadow shading used by the trees, and
  the fog.
- `palette.ts` — colors.

**A new project with a `story`:** the simplest option is to point an
existing place at it — add its id to that place's `nodeIds` in
`landmarks.ts` (the card then shows both). A brand-new building needs a
new entry in `landmarks.ts`, a new file in `buildings/` and a line in
`Landmarks.tsx`; that's a code change, so ask for help or follow the existing ones closely.

**From the readable page:** "Visit it on the 3D island →" on a project card
opens the island parked at that project's place. In the job matcher,
"Light these up on the 3D island →" puts a light beam over every place
that matches the job description.

**Controls:** W A S D or the arrow keys on a computer, a joystick on
phones, and a **Places** button to jump anywhere without driving. **R** or
the **Reset car** button puts the car back on the road; driving into the
sea does the same by itself. The island pauses while its browser tab is
hidden. If WebGL
is unavailable the island shows a short message and a link back to the
page.

**The little game:**

- **Tokens:** 24 gold coins around the island; collect them all and the
  rover turns gold.
- **Bugs:** 6 beetles wander near the places; drive into one to "fix" it.
- **Hallucination ghost:** floats around claiming to be "100% confident";
  it runs when chased, and catching it removes the claim.
- **Robot mode:** park the van for a second and it unfolds into the
  Explorer robot, holding a lantern and waving.
- **Looking around:** drag the view (mouse, or a finger away from the
  joystick) to swing the camera round the van; C flips to its front.
  Parked away from a place, the camera drifts round to the front by
  itself, and driving off brings it back behind (`orbit` in `Rover.tsx`).

The score pill at the top shows progress. Progress is saved in the
visitor's own browser only. Sound is off by default (speaker button in the
pill); all sounds are generated in code, so there are no audio files.
Files: `src/world/game.ts` (score and messages), `Collectibles.tsx`
(tokens, bugs, ghost), `sound.ts`.

**Tok, the guide robot:** a small drone that follows the rover. Click it
(or **Ask Tok**) to chat.

- The suggested questions are answered in `src/world/guide.ts` straight
  from your data: instant, free, and they work even without the API. To
  change a suggested question or its answer, edit the `SUGGESTED` list
  there.
- Typed questions go to `api/guide.ts`, which uses the same Gemini key,
  model and quota as the job matcher. Its rules (only facts from your
  profile, third person, short answers, suggest emailing you when it
  doesn't know) are the `SYSTEM_PROMPT` at the top of that file. Limits: 8
  questions a minute and 60 a day per visitor.
- Like the matcher, the island only shows ids that exist in your data, and
  "Take me to …" only appears for real places.
- Without `GEMINI_API_KEY`, Tok answers the suggested questions and asks
  visitors to email you for anything else.

---

## 10c. Light / dark theme (nothing to edit)

The readable page follows the visitor's OS setting; the sun/moon button
in its header overrides it and is remembered. The 3D island always uses
its own daytime colors. When adding something to the page, give each color a light and a
`dark:` version — the shared styles in `src/components/page/ui.tsx`
already do this, so reuse them.

## 10d. Job description matcher

On the readable page (Skills section), a visitor can paste a job
description and see which of your skills it mentions, plus the projects
using them. It's plain keyword matching in the browser — nothing is sent
anywhere.

It matches each skill's label automatically. To teach it a synonym (e.g.
"vector database" → ChromaDB), add it in `src/data/skillAliases.ts`:

```ts
  chromadb: ['chroma', 'vector database', 'vector store'],
```

Only add true synonyms — a match should never claim a skill you don't
have. Broader terms for a whole category ("machine learning") go in
`categoryAliases` in the same file.

### AI analysis (Gemini)

When a Gemini key is configured, an **"✨ Analyze fit with AI"** button
appears under the job description box. It lists the job's requirements as
matched / partial / not shown on profile, with evidence from your projects,
plus the most relevant projects. The keyword match stays underneath and is
the fallback if the AI is unavailable.

How it works:

- `api/match.ts` is a Vercel serverless function. It holds the key and
  calls Gemini with strict JSON output.
- The facts it may use come from `src/data/profile.ts`, which is built
  automatically from `portfolio.ts` and `workshops.ts`. Edit your data as
  usual and the AI uses the new version.
- The page only shows skills/projects that exist in your data. A "match"
  without real evidence is shown as "not shown on profile".

Settings (Vercel → your project → **Settings → Environment Variables**,
then redeploy):

| Variable | Required | What it does |
|---|---|---|
| `GEMINI_API_KEY` | yes | Your Gemini API key. Without it the AI button is hidden and Tok only answers its suggested questions. |
| `GEMINI_MODEL` | no | Model name, default `gemini-3.1-flash-lite`. Change it if Google renames or retires the model. |

The same key and model also power Tok on the 3D island (`api/guide.ts`,
section 10b). The helpers both functions share (same-site check, rate
limit, the Gemini call) are in `api/_shared.ts`.

To turn the AI off, delete `GEMINI_API_KEY` and redeploy. Keep a daily
request quota on the key in Google Cloud (see EDITING_GUIDE.md) so a flood
of visitors can't run up costs.

---

## 10e. Visitor analytics and private notes

**Analytics:** Vercel Web Analytics, added as two `<script>` lines at the
end of `<head>` in `index.html` (page views only, no cookies). The script
only exists on Vercel, so it does nothing locally. Turned on in the Vercel
dashboard (EDITING_GUIDE.md, "Visitor stats and private notes"). Counting
specific actions (e.g. resume downloads) needs Vercel's paid plan.

**Notes:**

| File | What it does |
|---|---|
| `api/notes.ts` | Saves notes (POST); lists and deletes them for the owner (GET/DELETE with the `x-notes-key` header). Stored in Upstash Redis through its REST API. |
| `src/components/page/NoteForm.tsx` | The form, used on the page and on the island. |
| `src/hooks/notes.ts` | Asks the server once whether notes are set up; the form stays hidden until they are. |
| `src/notes/NotesView.tsx` | The private page at `#notes` (loaded only when opened). |

Settings (Vercel environment variables): the Upstash connection
(`KV_REST_API_URL` / `KV_REST_API_TOKEN`, or the `UPSTASH_REDIS_REST_*`
names; the Marketplace integration adds them) and `NOTES_ADMIN_KEY`, your
password for the notes page.

Limits: messages 5–1000 characters, name up to 80, email up to 120; 3
notes a minute and 10 a day per visitor; a hidden field catches bots; the
newest 1,000 notes are kept. Wrong passwords on the notes page are
rate-limited too.

---

## 11. Updating the OG image (social share card)

After meaningful content changes, retake the screenshot so link
previews stay current:

1. `npm run dev`
2. Open http://localhost:5173 in Chrome.
3. Open DevTools (F12) → toggle device toolbar (Ctrl+Shift+M) → set
   "Responsive" size to exactly **1200 × 630**.
4. DevTools menu (⋮) → "Capture screenshot".
5. Save/rename it to `public/og-image.png` (overwrite the old one).
6. Commit and push. After deploying, verify with https://www.opengraph.xyz
   by pasting your site URL.

---

## 12. Common commands

```bash
cd /home/aditya/portfolio-3d

npm run dev        # local dev server → http://localhost:5173
npm run build      # production build (must pass before pushing)
npm run preview    # test the production build locally
npm run lint       # code style check

# save + publish (Vercel redeploys automatically on push)
git add -A
git commit -m "Update portfolio content"
git push
```

If `npm run build` fails after an edit, the error message names the file
and line — it's almost always a missing comma, quote, or bracket near
whatever you just changed. Undo with `git checkout -- <file>` if stuck.

---

## Resume Updates

Source of truth: `~/GEN_AI_GOOGLE_NEW/Resume_and_job/resumes/Aditya_Thakare_Resume_Final.html`

Workflow:

1. Edit the source HTML above
2. Export to PDF via browser print (Ctrl+P → Save as PDF, A4, no margins)
3. Copy PDF to this repo: `cp ~/path/to/exported.pdf public/Aditya_Thakare_Resume_AI_Engineer.pdf`
4. Commit and push — Vercel auto-deploys

Do NOT keep a copy of the HTML in this repo (or anywhere else). One
source, one truth. The old duplicate at
`~/Personal_Website/context/Aditya_Thakare_Resume_Final.html` was
deleted on 2026-07-30 after it silently drifted behind the master.
