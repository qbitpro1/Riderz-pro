/** The browser preview: forgotten when the tab closes. The web version is never shipped. */
export const readSecret = (name: string): string | null => window.sessionStorage.getItem(`riderzpro.${name}`);
export function keepSecret(name: string, value: string | null): void {
  if (value === null) window.sessionStorage.removeItem(`riderzpro.${name}`);
  else window.sessionStorage.setItem(`riderzpro.${name}`, value);
}
