// SITE_CLI_PROXY for plain fetch, as hoaj/facebook-groups-plugin has it for Chrome.
import { Failure } from "./envelope";

/**
 * The proxy requests are sent through: SITE_CLI_PROXY, a comma-separated list of `http://user:password@host:port`; one is
 * picked at random per run, so a run keeps one address. Never logged: the URL may hold a password. Undefined when unset.
 */
export function fetchProxy(env: Record<string, string | undefined>, random: () => number = Math.random): string | undefined {
  const list = (env.SITE_CLI_PROXY ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  if (list.length === 0) return undefined;
  const raw = list[Math.floor(random() * list.length)]!;
  const url = raw.includes("://") ? raw : `http://${raw}`;
  if (!URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol)) {
    throw new Failure("input", "SITE_CLI_PROXY holds an entry that is no http(s) proxy URL: use http://user:password@host:port, comma-separated");
  }
  return url;
}
