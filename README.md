# Porphyra

A free and open-source church management platform from Acts 2:44 Technology.

## Just want to try Porphyra? (Mac)

**Developers: skip this section and go to [Development](#development).**

`Porphyra.dmg` is for people who want to use Porphyra without writing code. A
`.dmg` is the usual way to deliver a Mac app: open it and drag the app into
Applications. The Porphyra app then installs, starts and updates Porphyra for
you, with no Terminal needed.

It runs a demo copy on your own Mac only, for trying things out. It is not a
hosted service for a church to run on. You need a Mac with an Apple chip (M1 or
newer), an internet connection and an administrator password.

1. Download `Porphyra.dmg` from the
   [latest release](https://github.com/JasonBoyett/porphyra/releases/latest).
2. Open it and drag **Porphyra** onto **Applications**.
3. Open Porphyra. macOS will block it the first time because it is not yet
   signed with Apple. Go to **System Settings → Privacy & Security**, scroll down
   and press **Open Anyway**.
4. Press **Set up**, and enter your Mac password if asked.
5. Press **Start**, and sign in with `dev@a244.tech`.

Your data is kept in `~/Library/Application Support/Porphyra`.

## Development

```sh
bun install
cd server/api && uv sync && cd ../..
bun run dev
```

This opens the Turborepo terminal UI. Use the arrow keys to select a running task and `i` to interact with it. The web application runs at <http://localhost:3000>. The auth service runs at port 4000 and the API at port 8000. Expo launches Planning, Volunteer, and Kiosk on ports 8081–8083.

The initial development account is `dev@a244.tech`.

## Building the Mac launcher

`launcher/` holds the source of `Porphyra.dmg`. It runs the web app, API and
sign-in server, listening on that Mac only. The Expo apps are not included.

```sh
launcher/build.sh                          # builds launcher/dist/Porphyra.dmg
cd launcher && uv run pytest               # tests
```

Attach the `.dmg` to a GitHub release. **Update** in the app pulls the latest
`main`, so whatever is merged there reaches users.

Setup installs the Bun version pinned by `packageManager` in `package.json`. If
the updated launcher crashes, or setup never finished, the app opens the launcher
built into the `.dmg` instead. Changes to `launcher/app.py` only reach people who
download a new `.dmg`.
