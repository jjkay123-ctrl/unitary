# Unitary

Unitary is a React-based web application scaffold with a cosmic visual theme and Supabase authentication-session integration.

## Current project contents

- **React 18** for the user interface.
- **Vite 5** for local development and production builds.
- **Tailwind CSS 3** and PostCSS for styling.
- **Supabase JS** for connecting to the Supabase project and reading the current authentication session.
- **Lucide React** for icons (available as a dependency).
- An animated cosmic background in the root `index.html`, with the background artwork stored in `unitary-cosmic-background.png`.
- A GitHub Actions workflow for building and deploying the site to GitHub Pages.
- Custom domain: **https://unitary.runs-at.dev**

> **Current implementation note:** The current `src/App.jsx` is a starter screen. It checks whether a Supabase session exists and displays the signed-in email when available. It is not yet a complete social network, and this README does not claim that features not present in the current source code are implemented.

## Requirements

- Node.js 20 or a compatible modern Node.js release
- npm
- A Supabase project

## Getting started

1. Clone the repository:

   ```bash
   git clone https://github.com/jjkay123-ctrl/unitary.git
   cd unitary
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Create a local environment file by copying `.env.example` to `.env.local`:

   ```bash
   cp .env.example .env.local
   ```

4. Edit `.env.local` and replace the example values with your Supabase project URL and anon/public key:

   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-public-key
   ```

   Use the Supabase **anon/public** key in this browser application. Never put a Supabase service-role key or other secret key in frontend code or a `VITE_*` variable.

5. Start the development server:

   ```bash
   npm run dev
   ```

   Vite prints the local development URL in the terminal.

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Vite development server. |
| `npm run build` | Create the production build in `dist/`. |
| `npm run preview` | Preview the production build locally. |

## Supabase configuration

The Supabase client is initialized in `src/supabaseClient.js` using these environment variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

For GitHub Actions deployment, add both values as repository Actions secrets with those exact names. The workflow passes them to the Vite production build.

Only use the anon/public key in the frontend. Protect database tables and storage with appropriate Supabase Row Level Security (RLS) policies.

## Deployment to GitHub Pages

The workflow is located at `.github/workflows/deploy.yml`. It runs on pushes to `main` and can also be started manually from the **Actions** tab. It installs dependencies, runs `npm run build`, uploads the `dist/` folder, and deploys it to GitHub Pages.

To use the custom domain:

1. Keep the `public/CNAME` file containing `unitary.runs-at.dev`.
2. Configure the domain's DNS records with the DNS provider according to GitHub Pages' current custom-domain instructions.
3. In the repository, open **Settings → Pages** and confirm that GitHub Pages is configured to deploy using **GitHub Actions** and that the custom domain is correct.
4. Add the Supabase repository secrets before expecting the production build to connect to Supabase.

The workflow completing successfully is the confirmation that a deployment was built and published. A successful Git commit alone does not confirm that the live site is deployed.

## Repository structure

```text
unitary/
├── .github/
│   └── workflows/
│       └── deploy.yml
├── public/
│   └── CNAME
├── src/
│   ├── App.jsx
│   ├── index.css
│   ├── main.jsx
│   └── supabaseClient.js
├── .env.example
├── .gitignore
├── index.html
├── package.json
├── postcss.config.js
├── tailwind.config.js
├── unitary-cosmic-background.png
└── vite.config.js
```

## Security

- Do not commit `.env`, `.env.local`, or other files containing real credentials.
- Do not expose Supabase service-role keys in browser code.
- Keep Supabase Row Level Security enabled and review policies before storing user data.
- The `.gitignore` file excludes local dependencies, build output, environment files, operating-system metadata, and logs.

## Project status

This repository currently contains the application foundation, animated background, Supabase client/session check, and GitHub Pages deployment configuration. Build and deployment status should be checked in the repository's **Actions** tab.
