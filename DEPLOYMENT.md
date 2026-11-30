# Deployment

Cloudflare Pages serves the Vite output as a static SPA. The deployment contains `dist/` only.

| Setting | Value |
| --- | --- |
| Git repository | chriisworkss/NEXUS-NOC |
| Production branch | main |
| Root | Repository root |
| Build command | npm run build |
| Output | dist |
| Required environment variables | None |

Connect the repository in Cloudflare Pages and verify the production deployment's commit against GitHub. The pinned Node version is recorded in `.node-version`. The build copies `public/_redirects` to the output for direct entry and refresh on client routes. Check the overview, simulator and wallboard on the deployed origin. Browser-local records belong to the origin, so using the hosted app starts a separate demonstration workspace. [Cloudflare Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/)
