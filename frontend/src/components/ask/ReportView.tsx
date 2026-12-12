"use client";

import { colorForValue, formatValue } from "../../lib/indicators";
import type { Cell, ReportCard, ReportSection } from "../../lib/ask/report-types";
import AskLineChart from "./AskLineChart";
import RichText from "./RichText";

// The "How this was worked out" audit trail (tool calls, number check, token use).
const SHOW_WORKINGS = true;

const EYEBROW: Record<string, string> = { snapshot: "Snapshot", compare: "Comparison", rank: "Ranking", trend: "Trend", event: "Event explainer", help: "About the index", answer: "Answer" };

function CellView({ v, isValue }: { v: Cell; isValue: boolean }) {
  if (v == null) return <span className="text-foreground/40">—</span>;
  if (isValue && typeof v === "number") {
    return (
      <span className="inline-block min-w-14 rounded-md px-2 py-0.5 text-center font-mono text-xs font-semibold text-foreground" style={{ background: colorForValue(v) }}>
        {formatValue(v)}
      </span>
    );
  }
  return <>{v}</>;
}

function Table({ s }: { s: Extract<ReportSection, { kind: "table" }> }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-foreground/10">
      <table className="w-full min-w-[28rem] text-left text-sm">
        <thead className="bg-surface-muted text-xs uppercase tracking-wide text-foreground/60">
          <tr>{s.columns.map((c) => <th key={c} scope="col" className="px-3 py-2 font-semibold">{c}</th>)}</tr>
        </thead>
        <tbody>
          {s.rows.map((r, i) => (
            <tr key={i} className={`border-t border-foreground/10 ${s.highlightRow === i ? "bg-accent/5 font-semibold" : ""}`}>
              {r.map((c, j) => (
                <td key={j} className="px-3 py-2 align-middle">
                  <CellView v={c} isValue={!!s.valueCols?.includes(j)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The site's score colour (as in tables and maps), made solid enough to read as a bar. */
function solidScoreColor(v: number): string {
  return colorForValue(v).replace(/,([\d.]+)\)$/, (_m, a) => `,${Math.max(0.85, Number(a))})`);
}

function Bars({ s }: { s: Extract<ReportSection, { kind: "bars" }> }) {
  const max = Math.max(...s.rows.map((r) => Math.abs(r.value)), 0.01);
  const isScore = /score/i.test(s.unit); // scores get the score colours; counts (e.g. months) use the brand colour
  const show = (v: number) => (isScore ? formatValue(v) : Number.isInteger(v) ? String(v) : v.toFixed(2));
  return (
    <figure className="flex flex-col gap-2">
      <ol className="flex flex-col gap-2.5" aria-label={s.title}>
        {s.rows.map((r) => (
          // Phones: name on its own line, bar and value below. Wider screens: name | bar | value in one row.
          <li key={r.label + (r.sub ?? "")} className="grid grid-cols-[1fr_3.5rem] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(7rem,11rem)_1fr_3.5rem]">
            <span className="col-span-2 min-w-0 leading-tight sm:col-span-1">
              <span className={`block truncate text-sm ${r.highlight ? "font-bold" : "font-medium"}`}>{r.label}</span>
              {r.sub && <span className="block truncate text-xs text-foreground/55">{r.sub}</span>}
            </span>
            <span className="h-3 rounded-full bg-foreground/5" aria-hidden="true">
              <span className="block h-full rounded-full"
                style={{ width: `${Math.max(3, (Math.abs(r.value) / max) * 100)}%`,
                         background: isScore ? solidScoreColor(r.value) : "var(--accent)" }} />
            </span>
            <span className="text-right font-mono text-sm font-semibold tabular-nums">{show(r.value)}</span>
          </li>
        ))}
      </ol>
      <figcaption className="text-xs text-foreground/60">
        {isScore ? "Score: 0 is normal for that place; longer, redder bars are more unusual." : `Unit: ${s.unit}`}
      </figcaption>
    </figure>
  );
}

function Section({ s }: { s: ReportSection }) {
  if (s.kind === "news") {
    return (
      <aside className="rounded-xl border-2 border-dashed border-foreground/25 bg-surface-muted p-4" aria-label="Reported context">
        <h3 className="text-xs font-bold uppercase tracking-wider text-foreground/60">{s.title}</h3>
        <p className="mt-1 text-sm text-foreground/80">{s.body}</p>
      </aside>
    );
  }
  return (
    <section className="flex flex-col gap-2">
      {s.title && <h3 className="text-sm font-bold uppercase tracking-wide text-foreground/70">{s.title}</h3>}
      {s.kind === "text" && <RichText text={s.body} className="text-[15px] leading-relaxed" />}
      {s.kind === "table" && <Table s={s} />}
      {s.kind === "lines" && <AskLineChart s={s} />}
      {s.kind === "bars" && <Bars s={s} />}
      {"note" in s && s.note && <p className="text-xs text-foreground/60">{s.note}</p>}
    </section>
  );
}

export default function ReportView({
  report,
}: { report: ReportCard }) {
  const u = report.usage;

  return (
    <article className="report-card flex flex-col gap-6 rounded-2xl border border-foreground/10 bg-surface p-5 shadow-card sm:p-8" aria-label={report.title}>
      <header className="flex flex-col gap-1">
        <span className="eyebrow">{EYEBROW[report.feature] ?? "Answer"}</span>
        <h2 className="text-2xl font-bold tracking-tight">{report.title}</h2>
        <p className="text-sm text-foreground/60">{report.subtitle}</p>
      </header>

      {report.sections.map((s, i) => <Section key={i} s={s} />)}

      <section className="rounded-xl bg-surface-muted p-4 text-xs leading-relaxed text-foreground/75">
        <h3 className="mb-1 text-xs font-bold uppercase tracking-wide">Notes</h3>
        <p><strong>Baseline:</strong> {report.method.baseline}. <strong>Index:</strong> {report.method.index}, {report.method.version}. <strong>Data:</strong> {report.method.source}.</p>
        <ul className="mt-1 list-disc pl-4">{report.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </section>

      {SHOW_WORKINGS && <details className="rounded-xl border border-foreground/10 p-4 text-sm">
        <summary className="cursor-pointer font-semibold">How this was worked out</summary>
        <p className="mt-2 text-xs text-foreground/70">
          Every number comes from these calculations on the published index values. The AI only chose what to look up and wrote the sentences; each number in its text was checked against these results
          ({report.grounding.status === "verified" ? "all verified" : report.grounding.status === "repaired" ? "rewritten once to fix unverified numbers" : "some unverifiable sentences were removed"}).
        </p>
        <ol className="mt-3 flex flex-col gap-2">
          {report.trace.map((t, i) => (
            <li key={i} className="rounded-lg bg-surface-muted p-2.5 text-xs">
              <code className="font-mono font-bold">{t.name}</code>
              <code className="mt-1 block break-words font-mono text-[11px] text-foreground/70">{JSON.stringify(t.args)}</code>
              <span className={t.ok ? "text-foreground/80" : "text-rose-700"}>{t.summary}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-foreground/60">
          {u.provider === "none" ? "Fixed text: no writing model used. " : `${report.feature === "answer" ? "Your model chose the tools and wrote the answer" : "Writing"} (${u.model}, your key): ${u.calls} call${u.calls === 1 ? "" : "s"}, about ${u.inputTokens.toLocaleString()} tokens in and ${u.outputTokens.toLocaleString()} out. `}
          {report.router && `Routing (${report.router.models.join(" + ")}, site key): ${report.router.calls} call${report.router.calls === 1 ? "" : "s"}, ${report.router.tokens.toLocaleString()} tokens, $${report.router.costUsd.toFixed(5)}.`}
        </p>
      </details>}
    </article>
  );
}
