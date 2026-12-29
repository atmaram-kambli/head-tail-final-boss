# Heads vs Tails: deploy on Vercel
1. Unzip, then push the `coin-game` folder contents to a new GitHub repository (keep the `api` folder).
2. In Vercel: Add New > Project, import the repository, leave settings as they are, and Deploy.
3. In the project: Storage tab (or Marketplace) > Upstash > Redis > free plan, and connect it to this project.
4. Redeploy (Deployments > latest > Redeploy).

No build step or packages. To reset scores, delete the `coin-game` key in the Upstash data browser.
