import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { fetchProxy } from "../src/runtime/proxy";
import postList from "../src/commands/post-list";
import { userName, wholeImage } from "../src/lib/posts";
import site from "../src/site";
import { failure, fakeFetch, html, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
const before = process.env.SITE_CLI_HOME;
beforeEach(() => {
  home = tempHome();
  process.env.SITE_CLI_HOME = home.dir;
});
afterEach(() => {
  if (before === undefined) delete process.env.SITE_CLI_HOME;
  else process.env.SITE_CLI_HOME = before;
  home.cleanup();
});

type O = Record<string, unknown>;
const at = (iso: string) => Date.parse(iso) / 1000;
// A post as the embed page holds it, as captured; values planted.
const node = (o: O = {}) => ({
  __typename: "GraphImage", id: "1", shortcode: "PlAnTeD1", is_video: false, display_url: "https://img.example/1.jpg", taken_at_timestamp: at("2030-01-10T10:00:00Z"),
  owner: { id: "9", username: "planted.bar" }, edge_media_to_caption: { edges: [{ node: { text: "Quiz on \"Friday\" 🎉\nFree \\ entry" } }] }, edge_liked_by: { count: 5 }, edge_media_to_comment: { count: 2 },
  like_and_view_counts_disabled: false, location: { id: "3", name: "Planted Bar", slug: "planted" }, coauthor_producers: [], pinned_for_users: [], ...o,
});
const context = (nodes: O[], o: O = {}) => ({ username: "planted.bar", full_name: "Planted Bar", followers_count: 10, posts_count: 40, graphql_media: nodes.map((n) => ({ shortcode_media: n })), ...o });
/** The page as Instagram sends it: JSON text inside a script's JSON. */
const page = (ctx: unknown) =>
  html(`<html><body><script>var a=1;</script><script>requireLazy([],function(){s.handle(${JSON.stringify({ x: [{ contextJSON: ctx === null ? null : JSON.stringify({ context: ctx }), other: 1 }] })});});</script></body></html>`);

const run = async (answer: () => Response, args: O = {}) => {
  const f = fakeFetch(answer);
  const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
  const out = (await postList.run((postList.args as any).parse({ user: "@Planted.Bar", ...args }), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  return { out, calls: f.calls };
};

describe("post list", () => {
  test("reads the embed page into posts, as itself and not as a browser", async () => {
    const { out, calls } = await run(() => page(context([node()])));
    expect(calls.map((c) => [c.method, c.url, c.headers["user-agent"]])).toEqual([["GET", "https://www.instagram.com/planted.bar/embed/", "instagram-posts (+https://github.com/hoaj/instagram-posts-plugin)"]]);
    expect(out).toMatchObject({ user: { username: "planted.bar", name: "Planted Bar", url: "https://www.instagram.com/planted.bar/", followersCount: 10, postsCount: 40 }, fromCache: false, reachedSince: null });
    expect(out.posts).toEqual([
      {
        id: "1", url: "https://www.instagram.com/p/PlAnTeD1/", type: "photo", time: "2030-01-10T10:00:00.000Z", text: "Quiz on \"Friday\" 🎉\nFree \\ entry", author: "planted.bar", coauthors: [],
        location: "Planted Bar", pinned: false, images: ["https://img.example/1.jpg"], likesCount: 5, commentsCount: 2,
      },
    ]);
  });

  test("a carousel gives every image, a post without text null, hidden likes null; newest first", async () => {
    const image = (n: number) => ({ node: { __typename: "GraphImage", display_url: `https://img.example/c${n}.jpg` } });
    const { out } = await run(() =>
      page(context([node({ id: "old", taken_at_timestamp: at("2030-01-01T10:00:00Z") }), node({ id: "new", __typename: "GraphSidecar", edge_sidecar_to_children: { edges: [image(1), image(2)] }, edge_media_to_caption: { edges: [] }, like_and_view_counts_disabled: true, location: null })])),
    );
    expect(out.posts.map((p: any) => p.id)).toEqual(["new", "old"]);
    expect(out.posts[0]).toMatchObject({ type: "carousel", images: ["https://img.example/c1.jpg", "https://img.example/c2.jpg"], text: null, likesCount: null, location: null });
  });

  test("--since keeps the newer posts and says whether all of them are there; a pinned old post proves nothing", async () => {
    const posts = [node({ id: "new" }), node({ id: "old", taken_at_timestamp: at("2030-01-01T10:00:00Z") })];
    const since = "2030-01-05T00:00:00Z";
    expect((await run(() => page(context(posts)), { since })).out).toMatchObject({ posts: [{ id: "new" }], reachedSince: true });
    expect((await run(() => page(context([posts[0]!, { ...posts[1]!, pinned_for_users: [{}] }])), { since, maxAge: 0 })).out.reachedSince).toBe(false);
    expect((await run(() => page(context([posts[0]!], { posts_count: 1 })), { since, maxAge: 0 })).out.reachedSince).toBe(true);
  });

  test("a reading is kept: the second ask within --max-age costs no request, and --max-age 0 always asks", async () => {
    expect((await run(() => page(context([node()])))).out.fromCache).toBe(false);
    const again = await run(() => page(context([])), { user: "https://www.instagram.com/planted.bar/?hl=da" });
    expect(again).toMatchObject({ calls: [], out: { fromCache: true, posts: [{ id: "1" }] } });
    expect((await run(() => page(context([node({ id: "2" })])), { maxAge: 0 })).out).toMatchObject({ fromCache: false, posts: [{ id: "2" }] });
  });

  test("an account Instagram does not show is wrong input, and is not kept; an empty one has no posts", async () => {
    expect(await failure(run(() => page(null)))).toMatchObject({ kind: "input" });
    expect(await failure(run(() => page(context([], { posts_count: 7 }))))).toMatchObject({ kind: "input" });
    expect((await run(() => page(context([], { posts_count: 0 })))).out).toMatchObject({ fromCache: false, posts: [] });
  });

  test("a page without the data, or with a changed post, is Drift; the sign-in page is a wall", async () => {
    expect(await failure(run(() => html("<html><body><script>var a=1</script></body></html>")))).toMatchObject({ kind: "drift" });
    expect(await failure(run(() => page(context([node({ taken_at_timestamp: "yesterday" })]))))).toMatchObject({ kind: "drift" });
    const wall = () => new Response(null, { status: 302, headers: { location: "https://www.instagram.com/accounts/login/?next=x" } });
    expect(await failure(run(wall))).toMatchObject({ kind: "network", details: { blocked: "sign-in-wall" } });
  });

  test("refuses what is no account or no time before asking", async () => {
    expect(await failure(run(() => page(null), { user: "https://www.instagram.com/p/PlAnTeD1/" }))).toMatchObject({ kind: "input" });
    expect(await failure(run(() => page(null), { since: "in a while" }))).toMatchObject({ kind: "input" });
  });
});

test("an account from a link, @name or name", () => {
  expect(["https://instagram.com/Raindogs_NV", "@raindogs_nv", "raindogs_nv/"].map(userName)).toEqual(["raindogs_nv", "raindogs_nv", "raindogs_nv"]);
  expect(["", "../x", "a b", "https://example.com/a"].map(userName)).toEqual([undefined, undefined, undefined, undefined]);
});

test("an image is the largest whole one: the square Instagram shows cuts the date off a poster", () => {
  const square = "https://img.example/1.jpg?stp=c0.128.1088.1088a_dst-jpg_s1080x1080&x=1";
  const r = (src: string, config_width: number) => ({ src, config_width });
  const m = (...display_resources: ReturnType<typeof r>[]) => ({ __typename: "GraphImage", display_url: square, display_resources });
  expect(wholeImage(m(r("https://img.example/1.jpg?stp=dst-jpg_p640x640", 640), r(square, 1080)))).toBe("https://img.example/1.jpg?stp=dst-jpg_p640x640");
  expect(wholeImage(m(r("https://img.example/a.jpg?stp=dst-jpg_p640x640", 640), r("https://img.example/b.jpg", 1080)))).toBe("https://img.example/b.jpg");
  expect(wholeImage(m(r(square, 1080)))).toBe(square);
});

test("SITE_CLI_PROXY: one of the list, never shown when wrong", () => {
  expect(fetchProxy({})).toBeUndefined();
  expect(fetchProxy({ SITE_CLI_PROXY: "http://u:p@one.example:80, two.example:3128" }, () => 0.9)).toBe("http://two.example:3128");
  for (const bad of ["http://secret@:bad", "socks5://secret@one.example:1"]) {
    expect(() => fetchProxy({ SITE_CLI_PROXY: bad })).toThrow(/no http\(s\) proxy URL/);
    try { fetchProxy({ SITE_CLI_PROXY: bad }); } catch (e) { expect(String(e)).not.toContain("secret"); }
  }
});
