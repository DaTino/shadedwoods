# Hosting Shaded Woods

How to put the woods on the internet for friends to playtest. The whole app is one image (the root
`Dockerfile`: the built page, the API and the WebSocket, at one address), plus Postgres and Redis.

## What it needs, wherever it runs

| Setting | What it is |
|---|---|
| `SECRET_KEY` | Your own random text, 32 characters or more. Signs people in and keeps tomorrow's woods secret. Keep it the same between deploys, or everyone is signed out and today's woods change. |
| `INVITE_CODE` | What friends type to make an account, 8 characters or more. Capitals don't matter. Change it to stop new accounts; existing ones keep working. |
| `DATABASE_URL` | Postgres. The address hosts give you works as it is. |
| `REDIS_URL` | Redis. It only holds tonight's things (who's here, the last few minutes of chat, the day's best scores and traces), so it needs no backups. |
| `CLIENT_IP_HEADER` | The header your host's proxy puts the visitor's address in, so limits on guessing apply to each visitor. On Railway: `X-Real-IP`. Leave it out if you aren't behind a proxy. |

The app won't start until the first four are right. Its log lists everything that's wrong with them.

**Run exactly one copy, always on.** Who's connected and the games in play are kept in memory, so two
copies would be two separate woods, and a service that sleeps drops everyone.

## Try it on your own machine first

This runs the same image a host would, with its own empty database, beside your development setup.

1. Make a file called `hosted.env` in this folder (git ignores it):

   ```
   SECRET_KEY=paste a random key here
   INVITE_CODE=pick something friends can type
   ```

   For a random key:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(36).toString('base64url'))"
   ```

2. Start it, then open http://localhost:8080:

   ```powershell
   docker compose -f docker-compose.hosted.yml --env-file hosted.env up --build
   ```

## On Railway

Steps checked against Railway's documentation in December 2026. Names on their site may move around.

1. **Push the branch** you want to host to GitHub.
2. **Make an account** at https://railway.com on the Hobby plan, and connect your GitHub account.
3. **New project → Deploy from GitHub repo**, and pick this repository. In the service's settings, choose
   the branch to deploy. Railway finds the `Dockerfile` by itself. (The first deploy fails until step 7 is
   done: it has no settings yet.)
4. **Add the databases** to the same project: one PostgreSQL, one Redis. Do this before the next step, which
   links to them, and wait until both say they're online.
   - **Keep all three services in one region**, near your players: distance adds lag to walking, chat and the
     shared games. New services start in your account's preferred region. Change it in each service's
     settings, and move the databases while they're still empty.
5. **Set the app's variables** (the app service → Variables):

   ```
   SECRET_KEY=a random key, made as above
   INVITE_CODE=what friends will type
   CLIENT_IP_HEADER=X-Real-IP
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   REDIS_URL=${{Redis.REDIS_URL}}
   ```

   The last two point at the databases by their service names, so change them if yours are called
   something else. If you saved them before the databases existed, set them again.
6. **In the app's settings:** set the healthcheck path to `/api/v1/health`, leave it at one replica, and
   leave Serverless off.
7. **Press Deploy.** Railway holds changes to variables and settings until you do, so without this the app
   keeps running with the old ones.
8. **Give it an address:** Settings → Networking → generate a domain. (Your own domain can be added there.)
9. **Keep an eye on cost:** the workspace's Usage page has an email alert, and a hard limit ($10 at least) that takes
   everything offline when it's reached.

**If a deploy fails,** open it and read the end of its deploy log.

| What you see | What to do |
|---|---|
| `can't start until these settings are put right` | Fix each one it lists, then press Deploy. If they look right already, they were probably saved but not deployed. |
| `DATABASE_URL is empty` or `REDIS_URL is empty` | The link points at a service that isn't there, or has another name. Check the name, then set the variable again. |
| "Application not found" in the browser | Nothing is running yet: look at the latest deploy. |

Databases with 500 MB of storage mean you're on Railway's Free or Trial plan (Hobby gives 5 GB). Move to
Hobby before inviting people, so the woods don't go offline when a trial runs out.

Deploys happen when you push to the branch. Each one restarts the server: people are reconnected within
seconds under a new name, and any Runebreak round ends. So push between sessions, not during one.

## Looking after it

From a shell in the running app (`railway ssh`, or `docker compose ... exec app sh`):

```
python -m app.manage set-password friend@example.com
python -m app.manage reports
```

There's no "forgot password" email: `set-password` is how a friend gets back in. `reports` shows conduct
reports, with the reported person's own recent lines.

Turn on backups for the PostgreSQL service if you'd mind losing the accounts. It holds only accounts and
reports; journals and maps live in each player's own browser.

## Good to know before inviting people

- **The arcade isn't there.** Hosted builds leave out the arcade, the demos and the first version, which
  need no login and show every game. To keep them, build with `VITE_PROTOTYPES=true` (on Railway, set it
  as a variable and redeploy).
- **Finding each other.** Friends land at random spots on the shore, under names that last one visit. Agree
  an hour, talk on a call, and name a clearing to meet in.
- **Guessing is limited:** 10 tries for an email, or 40 from one address, in 15 minutes. A house full of
  friends shares an address, but tries that succeed don't count.
- **The woods regrow at midnight** US Central Standard Time (1 am in summer).
- **Changing the database's shape** isn't automated: tables are only created if missing. Adding a column
  to an existing table needs doing by hand (or Alembic) before it's hosted.
