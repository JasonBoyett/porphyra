import { app } from "./app"

const port = 4000
// The launcher sets this to keep password-less sign-in on this computer only.
const hostname = process.env.PORPHYRA_AUTH_HOST
console.log(`Porphyra auth server listening on http://localhost:${port}`)
Bun.serve({ fetch: app.fetch, hostname, port })
