# Editing Guide (start here)

How to update your portfolio **from your browser**, with nothing installed.
You only need your GitHub account. For deeper changes, see
[MAINTENANCE_GUIDE.md](MAINTENANCE_GUIDE.md).

---

## How the site works, in one minute

- Your website's files live on GitHub, in the `main` branch.
- **Whenever `main` changes, Vercel rebuilds the site automatically.**
  About 2 minutes later, https://adityathakare.vercel.app shows the change.
- Almost all the text (projects, skills, certificates, experience, open
  source) lives in one file: **`src/data/portfolio.ts`**.

---

## The safe way to make any change (do this every time)

This gives you a **preview website** to check before anything goes live.

1. Open https://github.com/AdityaThakare72/portfolio-3d
2. Click into the folders to reach the file, e.g. `src` → `data` →
   `portfolio.ts`.
3. Click the **pencil icon** (✏️ "Edit this file") at the top right of the
   file.
4. Use **Ctrl + F** (Mac: Cmd + F) to find the part you want to change, and
   edit it. Follow the recipes below.
5. Click the green **Commit changes…** button (top right).
6. In the box that opens:
   - Write a short message, e.g. `agent harness -> live link`.
   - Choose **"Create a new branch for this commit and start a pull
     request"**.
   - Click **Propose changes**.
7. On the next page, click **Create pull request**.
8. Wait 1–2 minutes. A **Vercel bot comment** appears on the pull request
   with a **Preview** link. Open it and check your change.
   - A **red ✗** next to Vercel means the file has a typo (usually a
     missing comma or quote). **Don't merge.** Open the pull request's
     **Files changed** tab, compare with the recipe, fix it with the
     pencil icon, or ask for help.
9. If the preview looks right: on the pull request page, check it says
   *"wants to merge … into **main**"*, then click **Merge pull request**
   → **Confirm merge**.
10. About 2 minutes later, open https://adityathakare.vercel.app and press
    **Ctrl + Shift + R** (Mac: Cmd + Shift + R) to see the new version.

> **Golden rules when editing**
> - Text goes inside quotes: `'like this'`. If the text has an apostrophe,
>   use double quotes: `"Critic's score"`.
> - Every line inside a `{ … }` block ends with a comma `,`.
> - Copy an existing block and change its values — don't type the
>   structure from scratch.

---

## What the numbers on the site mean

The stat tiles at the top of the page mostly count themselves from
`portfolio.ts`, so you rarely edit a number:

| Tile | Where the number comes from |
|---|---|
| **"N deployed AI systems, 1 in client production · +N more projects on GitHub"** | counted from your projects and jobs (table below) |
| **"N upstream PRs (1 merged, 2 open)"** | counted from the open-source entries and their `prStatus` |
| **"3+ years in applied AI"** and **"70K chunks…"** | typed by hand in `src/components/page/ReadablePage.tsx` (`const stats = [`) |

How projects and jobs are counted:

| Your project or job… | Counted as |
|---|---|
| has a `live:` link (a demo anyone can open) | **deployed** |
| has no links at all (a client project running in production) | **deployed** |
| is a job under Experience with `inProduction: true,` (like the Neon AI contract) | **deployed**, and **in client production** |
| only has a `source:` GitHub link | one of the **"+N more projects on GitHub"** |
| has `status: 'in-progress',` | never counted as deployed |

An **open-source contribution** (your code in someone else's repository)
goes in the **Open source** section and never changes the project count
(see the recipes below).

---

## Recipes

### A project went live (it now has a demo link)

File: `src/data/portfolio.ts`. Press Ctrl + F and search for the
project's name, e.g. `agent-harness-demo`. Inside its `links: { … }`,
add a `live:` line with the demo address.

Before:

```ts
    links: {
      source: 'https://github.com/AdityaThakare72/agent-harness-demo',
    },
```

After:

```ts
    links: {
      live: 'https://your-demo-address.streamlit.app/',
      source: 'https://github.com/AdityaThakare72/agent-harness-demo',
    },
```

That's all. The site then shows a **Live demo** button for it, and
"4 deployed AI systems" becomes **5** everywhere. If the demo is on
Streamlit, the "may take ~30s to wake up" note appears by itself.

### An in-progress project is finished

Search for the project's name and **delete this one line**:

```ts
    status: 'in-progress',
```

The "In progress" badge disappears.

### Add a demo video to a project

The three live projects already have demos, recorded from the real apps,
in `public/demos/`. To add or replace one:

1. Keep the video short (20–40 seconds) and small (under ~5 MB). An MP4
   from any screen recorder is fine. Name it simply, e.g.
   `harness.mp4`.
2. On GitHub, open the `public/demos` folder, click **Add file → Upload
   files**, drop the video in, and commit it the same safe way (steps 5–9
   above). Uploading a file with the same name replaces the old video.
3. In `portfolio.ts`, find the project and add a `media:` line (and an
   optional caption) next to its `tags:` line:

```ts
    tags: ['Agentic AI', 'Python', 'Gemini API'],
    media: '/demos/harness.mp4',
    mediaNote: 'Recorded from the live demo',
```

The video then plays at the top of that project's card,
with the caption underneath. If you sped the recording up, say so in
the caption. (A `.gif` works the same way.)

### Add a new project

Copy a whole project block in `portfolio.ts`, from its `{` to its `},`,
paste it just before the `]` that closes the project list, and change
the values. Details, including the optional Problem / Key decision /
Outcome write-up, are in section 1 of
[MAINTENANCE_GUIDE.md](MAINTENANCE_GUIDE.md).

### Add a job (Experience) or an open-source contribution

File: `src/data/portfolio.ts`. Search for `const infoDefs`. Copy the
`neon-ai` block (a job) or the `oss-caura-fleet` block (an open-source
PR), paste it right below, and change the values. Give it a new `id`
(lowercase, dashes, e.g. `oss-langgraph-docs`).

- A job needs `kind: 'experience',`, a `role:`, dates in `description:`
  and its bullet points in `highlights:`. Add `inProduction: true,` only
  if the system you built is really running in production.
- An open-source contribution needs `kind: 'oss',`, the project name in
  `label:`, one honest sentence in `description:`, the PR's address in
  `links: { source: '…' },` and `prStatus: 'open',` or
  `prStatus: 'merged',`. The badge and the "upstream PRs" tile follow it.

Jobs appear in the order they're listed (newest first), and the AI job
matcher can cite them automatically.

### One of your open-source PRs got merged

Search for the PR's number in `portfolio.ts` (e.g. `pull/487`). A few
lines above it, change

```ts
    prStatus: 'open',
```

to

```ts
    prStatus: 'merged',
```

The badge turns green and "upstream PRs (… merged, … open)" updates
everywhere. If the description says "awaiting review", reword it too.

### Change the "Open to … roles" line

File: `src/data/portfolio.ts`, near the top: `export const AVAILABILITY`.
Edit the text between the quotes.

### Replace the resume

Open the `public` folder, click **Add file → Upload files**, and upload
your new PDF named exactly **`Aditya_Thakare_Resume_AI_Engineer.pdf`**. It replaces
the old one, and every Resume button keeps working.

---

## Turn on the AI job-description analysis

The "✨ Analyze fit with AI" button uses your Gemini API key, which is kept
secret on Vercel's servers. The same key lets Tok, the robot on the 3D
island, answer typed questions about you.

1. **Add the key in Vercel:** open https://vercel.com → your project
   **portfolio-3d** → **Settings → Environment Variables** → **Add**:
   - Key: `GEMINI_API_KEY`
   - Value: your key from https://aistudio.google.com/apikey
   - Environments: tick **Production** and **Preview**
   - Click **Save**.
2. **Redeploy:** **Deployments** tab → the latest one → **⋯ → Redeploy**.
   Variables only apply to new deployments.
3. **Cap the cost (important, since your key is on a paid tier):**
   - Open https://console.cloud.google.com → pick the project your key
     belongs to → **APIs & Services → Enabled APIs → Generative Language
     API → Quotas & System Limits**.
   - Find the **requests per day** limit for your model, click
     **Edit**, and set something like **300**. That's plenty for
     recruiters, and it stops abuse.
   - Optional: **Billing → Budgets & alerts → Create budget** (e.g. a
     small monthly amount) to get an email if spending rises.
4. **Test it:** open your site, paste a real job description, and click
   **Analyze fit with AI**.

To switch it off, delete `GEMINI_API_KEY` in Vercel and redeploy. The
button disappears, and the keyword match keeps working. Tok then only
answers its suggested questions.

---

## Visitor stats and private notes

### See how many people visit (one-time setup)

1. Open https://vercel.com → your project **portfolio-3d** → the
   **Analytics** tab.
2. Click **Enable** (Web Analytics). The free plan is enough.
3. That's it. From the next visit on, the Analytics tab shows visitors,
   page views, which sites they came from (LinkedIn, Google…), countries
   and devices.

Good to know:
- Only you see these numbers; nothing is shown on the site.
- No cookies are used, so no cookie banner is needed.
- Visitors with ad blockers may not be counted.
- The free plan counts up to 50,000 page views a month. If that's ever
  reached, counting pauses until the next month (you're never charged).

### Read the notes visitors leave (one-time setup)

The "Leave a note" form (on the page under **Get in touch**, and on the
3D island in the Home base card) stays hidden until this is set up.

1. **Add the notes database:** Vercel → **portfolio-3d** → the
   **Storage** tab → **Create Database** (or **Browse Marketplace**) →
   choose **Upstash** → **Upstash for Redis** → pick the **Free** plan
   and a region close to you (e.g. Mumbai or Singapore) → **Create**.
   When it asks which project to connect, choose **portfolio-3d** and tick
   **Production** and **Preview**. Vercel adds the connection settings by
   itself. (Button names can differ slightly; look for Upstash Redis.)
2. **Choose your private password:** **Settings → Environment Variables →
   Add**:
   - Key: `NOTES_ADMIN_KEY`
   - Value: a long password only you know (at least 12 characters, e.g.
     four random words). Save it in your password manager.
   - Tick **Production** and **Preview**, then **Save**.
3. **Redeploy:** **Deployments** → the latest one → **⋯ → Redeploy**.
4. **Read your notes:** open https://adityathakare.vercel.app/#notes and
   type the password. Bookmark that page; it isn't linked anywhere on the
   site. **Lock** forgets the password in that tab; **Delete** removes a
   note for good.

Notes show the date, the visitor's country, whether it came from the page
or the island, and their name and email if they gave them. The newest
1,000 are kept. The form has spam protection, so you shouldn't see junk;
if you ever do, delete it there.

---

## If something goes wrong

- **The preview shows a red ✗ / "Error":** don't merge. The change
  almost always has a missing comma, quote or bracket near what you
  edited. Compare it with the recipe above.
- **Already merged and the site broke:** open the merged pull request on
  GitHub and click **Revert**. That creates a new pull request that undoes
  it. Merge that one, and the site goes back to how it was.
