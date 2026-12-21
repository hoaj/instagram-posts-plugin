// From captures/post-list/GET-id-embed.shape.json: the page Instagram serves for showing a profile on another site, with
// its 6 newest posts in a script's `contextJSON`. For an account it does not let others embed, contextJSON is null.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { contextOf, profile } from "../lib/posts";

export default defineOperation({
  name: "GET /:user/embed/",
  effect: "read",
  rest: { method: "GET", path: "/:user/embed/" },
  html: { fields: { scripts: { css: "script", all: true } } },
  variables: z.object({ user: z.string().regex(/^[a-z0-9._]+$/) }),
  needs: { user: { value: "instagram" } },
  response: z.object({ scripts: z.array(z.string()) }).transform((page, ctx) => {
    const context = contextOf(page.scripts);
    if (context === null) return null;
    const parsed = profile.safeParse(context);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) ctx.addIssue({ ...issue, path: ["context", ...issue.path] } as never);
      return z.NEVER;
    }
    return parsed.data;
  }),
});
