// Posts from the JSON in Instagram's profile embed page. Never logs values.
import { z } from "zod";

const count = z.object({ count: z.number() }).nullish();
const media = z.object({
  __typename: z.string().min(1),
  display_url: z.string().min(1),
  display_resources: z.array(z.object({ src: z.string().min(1), config_width: z.number() })).nullish(),
});

/** A post as the page holds it: only the fields read here. */
export const node = media.extend({
  id: z.string().min(1),
  shortcode: z.string().min(1),
  taken_at_timestamp: z.number().positive(),
  owner: z.object({ username: z.string().min(1) }),
  edge_media_to_caption: z.object({ edges: z.array(z.object({ node: z.object({ text: z.string() }) })) }),
  edge_liked_by: count,
  edge_media_to_comment: count,
  like_and_view_counts_disabled: z.boolean().nullish(),
  location: z.object({ name: z.string() }).nullish(),
  coauthor_producers: z.array(z.object({ username: z.string() })).nullish(),
  pinned_for_users: z.array(z.unknown()).nullish(),
  edge_sidecar_to_children: z.object({ edges: z.array(z.object({ node: media })) }).nullish(),
});
type Node = z.output<typeof node>;

/** The profile and its newest posts, as the page's `contextJSON` holds them. */
export const profile = z.object({
  username: z.string().min(1),
  full_name: z.string().nullish(),
  followers_count: z.number().nullish(),
  posts_count: z.number(),
  graphql_media: z.array(z.object({ shortcode_media: node })),
});
export type Profile = z.output<typeof profile>;

/**
 * The `contextJSON` in the page's scripts, a JSON text inside the script's JSON: the parsed value, null when Instagram
 * writes null (no such account, or one it does not let others embed), undefined when no script has it.
 */
export function contextOf(scripts: readonly string[]): unknown {
  for (const script of scripts) {
    const m = /"contextJSON":(null|"(?:[^"\\]|\\.)*")/.exec(script);
    if (!m) continue;
    try {
      const text = JSON.parse(m[1]!) as string | null;
      return text === null ? null : (JSON.parse(text) as { context?: unknown }).context;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * The largest image that is whole. `display_url` is often cut to a square, which cuts the date off a poster; a cut one
 * says so in its address (`stp=c0.128.1088.1088a_…`). When every one is cut, `display_url`.
 */
export function wholeImage(m: z.output<typeof media>): string {
  const whole = (m.display_resources ?? []).filter((r) => !/[?&]stp=c\d/.test(r.src));
  return whole.sort((a, b) => b.config_width - a.config_width)[0]?.src ?? m.display_url;
}

const KINDS: Record<string, "photo" | "video" | "carousel"> = { GraphImage: "photo", GraphVideo: "video", GraphSidecar: "carousel" };

export function toPost(n: Node) {
  const parts = n.edge_sidecar_to_children?.edges.map((e) => e.node) ?? [n];
  return {
    id: n.id,
    url: `https://www.instagram.com/p/${n.shortcode}/`,
    type: KINDS[n.__typename] ?? n.__typename,
    time: new Date(n.taken_at_timestamp * 1000).toISOString(),
    text: n.edge_media_to_caption.edges[0]?.node.text ?? null,
    author: n.owner.username,
    coauthors: (n.coauthor_producers ?? []).map((c) => c.username),
    location: n.location?.name ?? null,
    pinned: (n.pinned_for_users ?? []).length > 0,
    // a video's is its cover
    images: (parts.length ? parts : [n]).map(wholeImage),
    likesCount: n.like_and_view_counts_disabled ? null : (n.edge_liked_by?.count ?? null),
    commentsCount: n.edge_media_to_comment?.count ?? null,
  };
}

/** One reading of an account: its newest posts, newest first. */
export function toReading(p: Profile, readAt: Date) {
  return {
    user: { username: p.username, name: p.full_name || null, url: `https://www.instagram.com/${p.username}/`, followersCount: p.followers_count ?? null, postsCount: p.posts_count },
    readAt: readAt.toISOString(),
    posts: p.graphql_media.map((m) => toPost(m.shortcode_media)).sort((a, b) => b.time.localeCompare(a.time)),
  };
}
export type Reading = ReturnType<typeof toReading>;

/**
 * Whether every post after `since` (milliseconds) is in the reading: it holds one at or before `since` that is not
 * pinned (a pinned one can be of any age), or all the account has.
 */
export function reached(r: Reading, since: number): boolean {
  return r.posts.length >= r.user.postsCount || r.posts.some((p) => !p.pinned && Date.parse(p.time) <= since);
}

/** An account as its address names it, from a link, "@name" or the name; undefined for anything else. */
export function userName(input: string): string | undefined {
  const m = /^(?:https?:\/\/(?:www\.)?instagram\.com\/|@)?([A-Za-z0-9._]{1,30})\/?(?:\?.*)?$/.exec(input.trim());
  return m?.[1]!.toLowerCase();
}
