/**
 * A riderzpro.com link opened from a message or another app: the website's address becomes the app's page. The app's
 * own scheme works the same way (riderzpro://products/...). Anything the app has no page for opens the home screen
 * (here for website links, +not-found for the rest).
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const { hostname, pathname: rest, protocol } = new URL(path, "https://riderzpro.com");
    const web = protocol.startsWith("http");
    if (web && !/^(www\.)?riderzpro\.com$/.test(hostname)) return path; // the development app's own address
    // In riderzpro://products/x the first word is where a website has its name.
    const pathname = web ? rest : `/${hostname}${rest}`.replace(/^\/+/, "/");
    const house = /^\/products\/([a-z0-9-]+)\/?$/i.exec(pathname);
    if (house) return `/product/${house[1]}`;
    const seller = /^\/sellers\/([a-z0-9-]+)\/([a-z0-9-]+)\/?$/i.exec(pathname);
    if (seller) return `/product/${seller[2]}?seller=${seller[1]}`;
    return /^https?:/i.test(path) ? "/" : path;
  } catch {
    return "/";
  }
}
