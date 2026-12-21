---
name: instagram-posts
description: "Use when the user or a job wants the newest posts of a public Instagram account (a bar, a venue, a shop, an organiser), given its link or @name: text, time, link, images and counts. Reads the account signed out, the 6 posts Instagram shows on the page it serves for embedding a profile. Read only."
---
<!-- version: 0.1.1 -->

# instagram-posts

- `bin/instagram-posts` (`bin/instagram-posts.exe` on Windows) in this skill's folder is a CLI for https://www.instagram.com; below, `instagram-posts` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `instagram-posts-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `instagram-posts post list` | `--user <user>` the account: its link (https://www.instagram.com/raindogs_nv/), @name or name<br>`[--since <since>]` only posts published after this time, ISO 8601 (2026-12-06T10:00:00Z)<br>`[--max-age <n>]` take a kept reading up to this many minutes old instead of asking Instagram (default 60; 0 always asks) | The newest posts of a public Instagram account (the 6 Instagram shows signed out), newest first: link, time, whole text, type, images, tagged place and counts; reachedSince says whether every post after --since is there |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor`, `version`, and `login` when the site needs one. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## Reading the posts

- **Only the 6 newest posts**, and no way to page further. To follow an account, read it often enough and pass the time of the last post you saw as `--since`: `reachedSince: false` means posts between may be missing. It is null without `--since`.
- **Kept readings:** a reading is kept in the CLI's state folder and used again for an hour (`fromCache`, `readAt`). `--max-age 0` asks Instagram anyway; do that only when the user needs this minute's posts.
- `text` is the whole caption, or null. What a poster says only in its picture is not in it: look at `images` (whole, not the square Instagram crops them to). Their addresses stop working after some days, so fetch one when you need it. A video's image is its cover.
- `pinned` posts may be old. `likesCount` is null when the account hides it.
- **Exit 2 for a name that looks right:** no such account, or one that is private or has turned embedding off. Instagram does not say which.
- **`SITE_CLI_PROXY`** (`http://user:password@host:port`, comma-separated for several) sends the requests through a proxy, for a server whose own address Instagram answers with its sign-in page.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/instagram-posts` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `instagram-posts-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `instagram-posts help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `instagram-posts-feedback`, passing the envelope. File only on a yes |
| 4 | session | Run `instagram-posts login`; the user signs in in the Chrome window; rerun the command (only skills with `login` exit 4) |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `instagram-posts-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `instagram-posts-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `instagram-posts check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Private accounts, stories, comments, followers, searching Instagram or finding accounts: the user names a public account.
- Building profiles of private people: the skill is for accounts that publish to everyone, such as venues and organisers.
- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Reading one account more often than about once an hour, or hundreds of accounts: Instagram then answers with its sign-in page. Its terms do not allow automated collection without permission, so keep to the few accounts the user follows.
<!-- never:start -->
- Posting, liking, commenting, following or changing anything on Instagram: the skill only reads public accounts signed out. The CLI never sends `POST /*`; the user does it on the site.
- Posting, liking, commenting, following or changing anything on Instagram: the skill only reads public accounts signed out. The CLI never sends `PUT /*`; the user does it on the site.
- Posting, liking, commenting, following or changing anything on Instagram: the skill only reads public accounts signed out. The CLI never sends `PATCH /*`; the user does it on the site.
- Posting, liking, commenting, following or changing anything on Instagram: the skill only reads public accounts signed out. The CLI never sends `DELETE /*`; the user does it on the site.
- Instagram's internal API is for its own apps: the skill reads only the page meant for embedding. The CLI never sends `/api/*`; the user does it on the site.
<!-- never:end -->
