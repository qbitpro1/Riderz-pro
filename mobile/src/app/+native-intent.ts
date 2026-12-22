/**
 * A riderzpro.com link opened from a message or another app: the website's address becomes the app's page.
 * Anything the app has no page for opens the home screen.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const { hostname, pathname, protocol } = new URL(path, "https://riderzpro.com");
    if (protocol.startsWith("http") && !/^(www\.)?riderzpro\.com$/.test(hostname)) return path; // the development app's own address
    const house = /^\/products\/([a-z0-9-]+)\/?$/i.exec(pathname);
    if (house) return `/product/${house[1]}`;
    const seller = /^\/sellers\/([a-z0-9-]+)\/([a-z0-9-]+)\/?$/i.exec(pathname);
    if (seller) return `/product/${seller[2]}?seller=${seller[1]}`;
    return path;
  } catch {
    return "/";
  }
}
