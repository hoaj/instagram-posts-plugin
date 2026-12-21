import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { cached, DEFAULT_MAX_AGE, keep } from "../lib/cache";
import { reached, toReading, userName } from "../lib/posts";
import showProfileEmbed from "../operations/showProfileEmbed";

const post = z.object({
  id: z.string().min(1),
  url: z.string().min(1),
  type: z.string().min(1),
  time: z.string().min(1),
  text: z.string().nullable(),
  author: z.string().min(1),
  coauthors: z.array(z.string()),
  location: z.string().nullable(),
  pinned: z.boolean(),
  images: z.array(z.string().min(1)).min(1),
  likesCount: z.number().nullable(),
  commentsCount: z.number().nullable(),
});

export default defineCommand({
  name: "post list",
  summary:
    "The newest posts of a public Instagram account (the 6 Instagram shows signed out), newest first: link, time, whole text, type, images, tagged place and counts; reachedSince says whether every post after --since is there",
  args: z.object({
    user: z.string().min(1).describe("the account: its link (https://www.instagram.com/raindogs_nv/), @name or name"),
    since: z.string().optional().describe("only posts published after this time, ISO 8601 (2026-12-06T10:00:00Z)"),
    maxAge: z.coerce.number().min(0).default(DEFAULT_MAX_AGE).describe(`take a kept reading up to this many minutes old instead of asking Instagram (default ${DEFAULT_MAX_AGE}; 0 always asks)`),
  }),
  uses: [showProfileEmbed],
  output: z.object({
    user: z.object({ username: z.string().min(1), name: z.string().nullable(), url: z.string().min(1), followersCount: z.number().nullable(), postsCount: z.number() }),
    readAt: z.string().min(1),
    fromCache: z.boolean(),
    posts: z.array(post),
    reachedSince: z.boolean().nullable(),
  }),
  run: async ({ user, since, maxAge }, { call }) => {
    const name = userName(user);
    if (!name) inputFailure("--user is no Instagram account: give its link, @name or name.");
    const after = since === undefined ? undefined : Date.parse(since);
    if (after !== undefined && Number.isNaN(after)) inputFailure("--since is no time: give it as ISO 8601, 2026-12-06T10:00:00Z.");

    const kept = cached(name!, maxAge);
    let reading = kept;
    if (!reading) {
      const profile = await call(showProfileEmbed, { user: name! });
      if (!profile || (profile.graphql_media.length === 0 && profile.posts_count > 0)) {
        inputFailure(`Instagram shows no posts of ${name} signed out: check the name; the account may be private or have embedding turned off.`);
      }
      reading = toReading(profile!, new Date());
      keep(name!, reading);
    }
    return {
      ...reading,
      fromCache: kept !== undefined,
      posts: after === undefined ? reading.posts : reading.posts.filter((p) => Date.parse(p.time) > after),
      reachedSince: after === undefined ? null : reached(reading, after),
    };
  },
});
