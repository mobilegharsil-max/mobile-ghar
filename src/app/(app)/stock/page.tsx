import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/page";
import { ReportTable, Unavailable } from "@/components/report-table";
import { buttonVariants } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { formatDateTime, formatPlainDate } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { can } from "@/lib/permissions";
import { getDb } from "@/server/db";
import { stockReport } from "@/server/services/stock";
import { requirePermission } from "@/server/session";

export const metadata = { title: "Stock" };

const pieces = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
const linkStyle = "font-semibold text-primary underline-offset-4 hover:underline";
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim().slice(0, 200) : "");

export default async function StockPage({ searchParams }: PageProps<"/stock">) {
  const user = await requirePermission("view");
  // Closing value is purchase cost, which only admins see (SPEC §3.7).
  const showValue = can(user.role, "viewReports");
  const sp = await searchParams;
  const filter = { brand: str(sp.brand) || null, q: str(sp.q) };
  const report = await stockReport(getDb(), filter);
  const several = report.snapshots.length > 1;
  const href = (brand: string) => "/stock?" + new URLSearchParams({ brand }).toString();

  const description = report.snapshots.length
    ? report.snapshots.map((s) => `${s.company}: closing stock on ${formatPlainDate(s.asOf)}, read ${formatDateTime(s.syncedAt)}`).join(" · ")
    : "Closing stock from Tally, by brand.";

  return (
    <div className="space-y-5">
      <PageHeader title={report.brand ? report.brand.label + " stock" : "Stock"} description={description}
        back={report.brand ? { href: "/stock", label: "All brands" } : undefined} />

      {report.snapshots.length === 0 ? (
        <EmptyState title="No stock from Tally yet">
          Stock appears here after the billing PC runs the updated Tally connector with TallyPrime open. It is read every 30 minutes.
        </EmptyState>
      ) : <>
        {report.waiting.length > 0 && <p className="rounded-lg border p-3 text-sm text-muted-foreground">
          Waiting for stock from {report.waiting.join(", ")}. Keep that company open in TallyPrime on the billing PC.</p>}

        <form action="/stock" className="panel flex flex-wrap items-end gap-3 p-4">
          {report.brand && <input type="hidden" name="brand" value={report.brand.key} />}
          <div className="min-w-56 flex-1 space-y-1.5"><Label htmlFor="stock-q">Search models</Label>
            <Input id="stock-q" name="q" type="search" maxLength={100} defaultValue={filter.q} placeholder="Model or stock group" />
          </div>
          <div className="flex gap-2">
            <button type="submit" className={buttonVariants()}>Search</button>
            {filter.q && <Link href={report.brand ? href(report.brand.key) : "/stock"} className={buttonVariants({ variant: "ghost" })}>Clear</Link>}
          </div>
        </form>

        {!report.brand && !filter.q && (
          <ReportTable caption="Stock by brand" columns={["Brand", { label: "Models", number: true }, { label: "Pieces", number: true },
            ...(showValue ? [{ label: "Closing value", number: true as const }] : [])]}>
            {report.groups.map((g) => <tr key={g.key}>
              <td><Link href={href(g.key)} className={linkStyle}>{g.label}</Link>
                {g.negative > 0 && <span className="block text-xs text-muted-foreground">{g.negative} with negative stock in Tally</span>}</td>
              <td data-number>{g.models.toLocaleString("en-IN")}</td>
              <td data-number>{pieces.format(g.pieces)}</td>
              {showValue && <td data-number className="whitespace-nowrap">{formatPaise(g.valuePaise)}</td>}
            </tr>)}
            <tr className="font-semibold">
              <td>Total</td>
              <td data-number>{report.groups.reduce((t, g) => t + g.models, 0).toLocaleString("en-IN")}</td>
              <td data-number>{pieces.format(report.totals.pieces)}</td>
              {showValue && <td data-number className="whitespace-nowrap">{formatPaise(report.totals.valuePaise)}</td>}
            </tr>
          </ReportTable>
        )}

        {(report.brand || filter.q) && (report.lines.length === 0 ? (
          <EmptyState title="No models match">Try another model name, or clear the search.</EmptyState>
        ) : (
          <ReportTable caption="Models in stock" columns={["Model", ...(report.brand ? [] : ["Brand"]), "Tally stock group",
            ...(several ? ["Tally company"] : []), { label: "In stock", number: true },
            ...(showValue ? [{ label: "Closing value", number: true as const }] : [])]}>
            {report.lines.map((line, i) => <tr key={line.company + i}>
              <td>{line.name}{line.quantity < 0 && <span className="block text-xs text-destructive">Negative stock. Check this item in Tally.</span>}</td>
              {!report.brand && <td><Link href={href(line.brand.key)} className={linkStyle}>{line.brand.label}</Link></td>}
              <td>{line.group || <Unavailable />}</td>
              {several && <td>{line.company}</td>}
              <td data-number className="whitespace-nowrap">{pieces.format(line.quantity)} {line.unit}</td>
              {showValue && <td data-number className="whitespace-nowrap">{line.valuePaise === null ? <Unavailable /> : formatPaise(line.valuePaise)}</td>}
            </tr>)}
          </ReportTable>
        ))}
      </>}
    </div>
  );
}
