// Public Instagram accounts, read signed out: the page Instagram serves for embedding a profile on another site, which
// carries the account's newest posts as JSON. Never store personal data beyond the short-lived cache (lib/cache.ts).
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Posting, liking, commenting, following or changing anything on Instagram: the skill only reads public accounts signed out";

export default defineSite({
  plugin: "instagram-posts",
  skill: "instagram-posts",
  repo: "hoaj/instagram-posts-plugin",
  version: "0.1.1",
  generatedWith: "0.35.3",
  origin: "https://www.instagram.com",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`.
  dailyCheck: true,
  // The CLI says who it is; it never poses as a browser.
  headers: { "user-agent": "instagram-posts (+https://github.com/hoaj/instagram-posts-plugin)" },
  bootstrap: async () => ({ headers: {} }),
  // Instagram sends a signed-out address that has asked much lately to its sign-in page.
  signInWall: { paths: ["/accounts/login/", "/accounts/login"] },
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says: every write, and Instagram's internal APIs.
  never: [
    { method: "POST", path: "/*", why: WRITES },
    { method: "PUT", path: "/*", why: WRITES },
    { method: "PATCH", path: "/*", why: WRITES },
    { method: "DELETE", path: "/*", why: WRITES },
    { path: "/api/*", why: "Instagram's internal API is for its own apps: the skill reads only the page meant for embedding" },
  ],
  accounts: async () => [],
});
