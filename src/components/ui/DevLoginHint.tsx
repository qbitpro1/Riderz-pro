import { DEV_LOGIN_EMAIL, DEV_LOGIN_PASSWORD, devLoginOn } from "@/lib/dev-login";

/** On a local development site only: the shared dev login (src/lib/dev-login.ts). Renders nothing in production. */
export function DevLoginHint({ code = false }: { code?: boolean }) {
  if (!devLoginOn()) return null;
  return (
    <p className="rounded-sm border border-dashed border-gold/40 px-3 py-2 text-xs text-ash">
      Development login: <span className="font-semibold text-chalk">{DEV_LOGIN_EMAIL}</span> with {code ? "code" : "password"}{" "}
      <span className="font-semibold text-chalk tnum">{DEV_LOGIN_PASSWORD}</span>
    </p>
  );
}
