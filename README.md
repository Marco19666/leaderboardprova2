# LeaderboardOnline Server

Your own online leaderboard server for the LeaderboardOnline App Inventor extension.
Free on Cloudflare: your server, your scores, forever.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Marco19666/leaderboard-online)

## Create your server (3 steps)

1. Click **Deploy to Cloudflare** above.
2. Sign in to Cloudflare and GitHub, choose names, and set **API_KEY** to a long
   random secret you invent. Cloudflare creates the Worker and the D1 database
   for you and deploys everything.
3. Copy your Worker address (like `https://leaderboard.yourname.workers.dev`)
   into the **ServerUrl** property in App Inventor Designer, and paste the same
   secret into **ApiKey**.

## Check it works

Open `https://your-worker-address/health` in a browser.
It should answer `{"ok":true,"version":"1.2.1","db":"connected"}`.

## Notes

- One server holds many games: each game uses its own `GameId`.
- GameId is case-insensitive: `Pacman` and `pacman` are the same leaderboard.
- Trial mode of the extension uses the demo server with limits
  (1 game, top 5, scores expire after 30 days) and ignores your ServerUrl.
  A valid LicenseKey unlocks your own server with no limits.
