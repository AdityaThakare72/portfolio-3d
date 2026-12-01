# portfolio-3d

Portfolio. Visitors land on a fast, readable page (light or
dark, following their OS) with experience, open source, projects, skills, writing and
certifications, plus a job-description matcher (instant keyword match, plus an optional
Gemini-powered fit analysis via a Vercel serverless function in `api/`). The 3D view at `#explore` is a small island you can drive around in a
rover (React Three Fiber + Rapier physics): each project, job and
open-source PR is a place on the island with an info card built from the
same data. It is only downloaded when opened.

All content (projects, skills, experience, certifications, blog posts) lives in
`src/data/` (mainly `portfolio.ts`). To update it from your browser, start with
[EDITING_GUIDE.md](EDITING_GUIDE.md); deeper changes are in
[MAINTENANCE_GUIDE.md](MAINTENANCE_GUIDE.md).

## Stack

Vite · React · TypeScript · React Three Fiber + drei · Rapier physics · Zustand · Tailwind CSS

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build → dist/
npm run preview  # preview the production build
```
