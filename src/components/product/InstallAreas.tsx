import { ACROSS_INDIA, INSTALL_WHERE } from "@/lib/store/install";

/** Where Riderzpro installs today, in one small line, on the installation page. */
export function InstallAreas({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs leading-relaxed text-dim ${className}`}>
      {INSTALL_WHERE} {ACROSS_INDIA}
    </p>
  );
}
