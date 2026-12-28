import { ImageResponse } from "next/og";
import path from "node:path";
import sharp from "sharp";
import { ARTICLES, TOPICS, findArticle } from "@/lib/blog";

/** The picture shown when an article is shared, and in its structured data: 1200 x 630. Made with the build. */
export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => ARTICLES.map((a) => ({ slug: a.slug }));

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const article = findArticle((await params).slug);
  if (!article) return new Response("Not found", { status: 404 });
  const { image } = article;
  const box = { width: 540, height: 630 };
  const photo = await sharp(path.join(process.cwd(), "public", image.src))
    .resize(image.cut ? { width: 500, height: 420, fit: "inside" } : { ...box, fit: "cover" })
    .flatten({ background: "#e9ecf0" })
    .jpeg({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0b0d10" }}>
        <div style={{ width: 660, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 52px" }}>
          <div style={{ display: "flex", fontSize: 26, color: "#ff5c5c" }}>{TOPICS[article.topic]}</div>
          <div style={{ display: "flex", fontSize: article.title.length > 55 ? 50 : 58, lineHeight: 1.12, fontWeight: 700, color: "#ffffff" }}>{article.title}</div>
          <div style={{ display: "flex", fontSize: 30, letterSpacing: "0.14em", color: "#ffffff" }}>
            RIDERZ<span style={{ color: "#f83030" }}>PRO</span>
          </div>
        </div>
        <div style={{ ...box, display: "flex", alignItems: "center", justifyContent: "center", background: "#e9ecf0" }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a PNG, not a page */}
          <img src={`data:image/jpeg;base64,${photo.data.toString("base64")}`} width={photo.info.width} height={photo.info.height} />
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
