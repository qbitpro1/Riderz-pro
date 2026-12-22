"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { APP_HOME_SECTIONS, NOTICE_MAX, type AppHomeSettings } from "@/lib/app-home";
import { api, ApiFailure } from "@/lib/vendor/client";

/** Order, show or hide the app's home sections, and write its notice (PUT /api/admin/settings/app-home). */
export function AppHomeEditor({ sections: saved, notice: savedNotice }: AppHomeSettings) {
  const router = useRouter();
  const [sections, setSections] = useState(saved);
  const [notice, setNotice] = useState(savedNotice ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = JSON.stringify(sections) !== JSON.stringify(saved) || notice.trim() !== (savedNotice ?? "");

  const move = (from: number, to: number) => {
    const next = [...sections];
    next.splice(to, 0, ...next.splice(from, 1));
    setSections(next);
    setMessage(null);
  };

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await api("/api/admin/settings/app-home", { method: "PUT", body: { sections, notice: notice.trim() || null } });
      setMessage({ ok: true, text: "Saved. Phones show it within about a minute." });
      router.refresh();
    } catch (e) {
      setMessage({ ok: false, text: e instanceof ApiFailure ? e.message : "Couldn't save. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-8 max-w-2xl">
      <label className="label" htmlFor="app-notice">Notice at the top (optional)</label>
      <input
        id="app-notice"
        className="field"
        value={notice}
        maxLength={NOTICE_MAX}
        onChange={(e) => {
          setNotice(e.target.value);
          setMessage(null);
        }}
        placeholder="Orders placed on 26 January leave on the 27th."
      />

      <ol className="mt-6 grid gap-2" aria-label="Home screen sections, top to bottom">
        {sections.map((s, i) => {
          const info = APP_HOME_SECTIONS.find((x) => x.id === s.id)!;
          return (
            <li key={s.id} className="card flex items-center gap-3 p-4">
              <div className="flex flex-col">
                <button type="button" className="p-1 text-ash hover:text-accent disabled:opacity-30" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move ${info.name} up`}>
                  <ChevronUp size={18} aria-hidden />
                </button>
                <button type="button" className="p-1 text-ash hover:text-accent disabled:opacity-30" disabled={i === sections.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move ${info.name} down`}>
                  <ChevronDown size={18} aria-hidden />
                </button>
              </div>
              <div className={`min-w-0 flex-1 ${s.on ? "" : "opacity-50"}`}>
                <p className="font-display text-sm font-extrabold uppercase tracking-[0.04em]">{info.name}</p>
                <p className="mt-1 text-xs text-ash">{info.text}</p>
              </div>
              <button
                type="button"
                className={`chip ${s.on ? "chip-active" : ""}`}
                aria-pressed={s.on}
                aria-label={`Show ${info.name}`}
                onClick={() => {
                  setSections(sections.map((x) => (x.id === s.id ? { ...x, on: !x.on } : x)));
                  setMessage(null);
                }}
              >
                {s.on ? "Shown" : "Hidden"}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button type="button" className="btn btn-primary btn-sm" disabled={!changed || busy} onClick={() => void save()}>
          {busy ? "Saving…" : "Save"}
        </button>
        {message && <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-ash" : "text-danger"}`}>{message.text}</p>}
      </div>
    </div>
  );
}
