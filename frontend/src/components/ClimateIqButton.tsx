import Link from "next/link";
import type { CountrySlug } from "../lib/ask/labels";

interface ClimateIqButtonProps {
  /** Pre-selects this country on /ask when launched from a country portal. */
  country?: CountrySlug;
  /** "light" for light page grounds (/ and /india); "dark" for navy .hero-panel (/uk and /nepal). */
  surface?: "light" | "dark";
}

export default function ClimateIqButton({ country, surface = "light" }: ClimateIqButtonProps) {
  const href = country ? `/ask?country=${country}` : "/ask";
  const isDark = surface === "dark";

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Link
        href={href}
        className={
          isDark
            ? "inline-flex items-center justify-center gap-2 px-5 py-3 text-sm sm:text-base font-semibold text-foreground bg-surface hover:bg-white/95 rounded-xl transition-all duration-300 hover:-translate-y-0.5 shadow-card hover:shadow-card-lg"
            : "inline-flex items-center justify-center gap-2 px-7 py-3.5 text-sm sm:text-base font-semibold text-header-fg bg-header-bg hover:opacity-90 rounded-lg transition-all duration-300 hover:-translate-y-0.5 shadow-card hover:shadow-card-lg"
        }
      >
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
        </svg>
        <span>
          Climate{" "}
          <strong className={`font-extrabold ${isDark ? "text-accent-strong" : "text-accent"}`}>
            IQ
          </strong>{" "}
          Agent <span aria-hidden="true">→</span>
        </span>
      </Link>
      <span className={`text-sm ${isDark ? "text-white/75" : "text-foreground/60"}`}>
        Ask questions about the index in plain language
      </span>
    </div>
  );
}
