import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { CatalogCard } from "@/components/catalog/CatalogCard";
import { anchor, type Block } from "@/lib/blog";
import type { ShelfKey } from "@/lib/blog/types";
import { sortItems } from "@/lib/catalog";
import type { ShopItem } from "@/lib/catalog/types";
import { rupees } from "@/lib/format";
import { listingItems } from "@/lib/server/listing";

/** What can be bought on a shelf now. Without the database an article is still there, only without its products. */
async function onSale(shelf: ShelfKey): Promise<ShopItem[]> {
  const items = await listingItems(`shelf:${shelf}`).catch(() => null);
  return sortItems((items ?? []).filter((i) => i.buyable && i.price !== null), "popular");
}

const LINK = "font-semibold text-chalk underline decoration-accent decoration-2 underline-offset-4 hover:text-accent";

/** A text with **bold** and [links](/shop). */
export function Rich({ text }: { text: string }) {
  const parts: ReactNode[] = text.split(/(\*\*.+?\*\*|\[[^\]]+\]\([^)]+\))/g).map((t, i) => {
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(t);
    if (link) return <Link key={i} href={link[2]} className={LINK}>{link[1]}</Link>;
    const bold = /^\*\*(.+)\*\*$/.exec(t);
    if (bold) return <strong key={i} className="font-semibold text-chalk">{bold[1]}</strong>;
    return <Fragment key={i}>{t}</Fragment>;
  });
  return <>{parts}</>;
}

export function ArticleBody({ blocks }: { blocks: Block[] }) {
  return (
    <div className="space-y-5 text-base leading-[1.75] text-ash md:text-[1.0625rem]">
      {blocks.map((b, i) => (
        <BlockView key={i} block={b} />
      ))}
    </div>
  );
}

function BlockView({ block: b }: { block: Block }) {
  if ("p" in b) return <p><Rich text={b.p} /></p>;
  if ("h2" in b) return <h2 id={anchor(b.h2)} className="scroll-mt-28 text-balance pt-5 font-display text-2xl font-bold leading-tight text-chalk md:text-[1.75rem]">{b.h2}</h2>;
  if ("h3" in b) return <h3 className="pt-2 font-display text-lg font-bold leading-snug text-chalk">{b.h3}</h3>;
  if ("ul" in b)
    return (
      <ul className="space-y-2.5">
        {b.ul.map((t) => (
          <li key={t} className="flex gap-3">
            <span aria-hidden className="mt-[0.7em] h-1.5 w-1.5 shrink-0 bg-accent" />
            <span className="min-w-0"><Rich text={t} /></span>
          </li>
        ))}
      </ul>
    );
  if ("ol" in b)
    return (
      <ol className="space-y-2.5">
        {b.ol.map((t, i) => (
          <li key={t} className="flex gap-3">
            <span aria-hidden className="w-5 shrink-0 font-display font-bold text-accent tnum">{i + 1}.</span>
            <span className="min-w-0"><Rich text={t} /></span>
          </li>
        ))}
      </ol>
    );
  if ("note" in b) return <p className="border border-tint/15 bg-carbon p-4 text-[0.9375rem] leading-relaxed"><Rich text={b.note} /></p>;
  if ("table" in b) return <ArticleTable {...b.table} />;
  if ("from" in b) return <FromPrice {...b.from} />;
  return <Products {...b.products} />;
}

/** On a phone a table with sentences in it becomes one block per row; one with short values stays a table. */
function ArticleTable({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
  const stack = rows.some((r) => r.slice(1).some((c) => c.length > 12));
  const cell = stack ? "max-sm:block max-sm:border-0 max-sm:px-0 max-sm:py-1" : "";
  return (
    // The roles keep it a table for screen readers where the phone layout shows it as blocks.
    <table role="table" className={`w-full border-collapse text-left text-[0.9375rem] leading-snug ${stack ? "max-sm:block" : ""}`}>
      <caption className={`pb-3 text-left text-sm text-dim ${stack ? "max-sm:block" : ""}`}>{caption}</caption>
      <thead role="rowgroup" className={stack ? "max-sm:sr-only" : ""}>
        <tr role="row" className="border-b-2 border-tint/20 align-bottom">
          {head.map((h, i) => (
            <th key={i} role="columnheader" scope="col" className={`py-2.5 pr-3 font-display text-sm font-bold text-chalk last:pr-0 ${stack ? "" : i ? "text-right" : ""}`}>
              {h || <span className="sr-only">Compared</span>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className={stack ? "max-sm:block" : ""}>
        {rows.map((r) => (
          <tr key={r[0]} role="row" className={`border-b border-tint/12 align-top ${stack ? "max-sm:block max-sm:py-3" : ""}`}>
            {r.map((c, i) =>
              i === 0 ? (
                <th key={i} role="rowheader" scope="row" className={`py-2.5 pr-3 font-semibold text-chalk ${stack ? "sm:w-[26%]" : ""} ${cell}`}>{c}</th>
              ) : (
                <td key={i} role="cell" className={`py-2.5 pr-3 last:pr-0 ${stack ? "" : "text-right tnum"} ${cell}`}>
                  {stack && <span aria-hidden className="block text-xs text-dim sm:hidden">{head[i]}</span>}
                  {c}
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

async function FromPrice({ shelf, text }: { shelf: ShelfKey; text: string }) {
  const prices = (await onSale(shelf)).map((i) => i.price!);
  if (prices.length === 0) return null;
  return <p><Rich text={text.replace("{price}", `**${rupees(Math.min(...prices))}**`)} /></p>;
}

async function Products({ shelf, title, slugs = [], limit = 3 }: { shelf: ShelfKey; title: string; slugs?: string[]; limit?: number }) {
  const all = await onSale(shelf);
  const first = slugs.flatMap((s) => all.find((i) => i.slug === s) ?? []);
  const items = [...first, ...all.filter((i) => !first.includes(i))].slice(0, limit);
  if (items.length === 0) return null;
  return (
    <aside aria-label={title} className="border-y border-tint/12 py-6 leading-normal">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="font-display text-lg font-bold text-chalk">{title}</p>
        <Link href={`/shop/${shelf}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline underline-offset-4">See all</Link>
      </div>
      {/* A row to swipe on a phone: two cards side by side are too narrow for their prices and buttons at 320 px. */}
      <ul className="rail -mx-[1.125rem] mt-3 scroll-pl-[1.125rem] px-[1.125rem] sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:px-0">
        {items.map((i) => (
          <li key={i.id} className="w-[64%] max-w-[15rem] sm:w-auto sm:max-w-none"><CatalogCard item={i} sizes="(min-width:1024px) 236px, (min-width:640px) 30vw, 64vw" /></li>
        ))}
      </ul>
    </aside>
  );
}
