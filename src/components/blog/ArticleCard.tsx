import Image from "next/image";
import Link from "next/link";
import { TOPICS, articleHref, readingMinutes, type Article } from "@/lib/blog";

/** One guide on the blog's front page and under an article. */
export function ArticleCard({ article, topic = true, sizes = "(min-width:1024px) 30vw, (min-width:640px) 46vw, 92vw" }: { article: Article; /** Off where the heading above says it. */ topic?: boolean; sizes?: string }) {
  return (
    <article className="card card-hover relative flex h-full flex-col">
      <ArticlePicture article={article} sizes={sizes} className="aspect-[16/10]" />
      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs text-dim">
          {topic && <><span className="font-semibold text-accent">{TOPICS[article.topic]}</span> · </>}{readingMinutes(article)} min read
        </p>
        <h3 className="mt-2 text-balance font-display text-lg font-bold leading-snug">
          {/* The whole card opens the article; the link's name stays its headline. */}
          <Link href={articleHref(article.slug)} className="after:absolute after:inset-0 hover:text-accent">
            {article.title}
          </Link>
        </h3>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ash">{article.description}</p>
      </div>
    </article>
  );
}

/** Its picture: photos fill the frame, products on a see-through background stand in it. */
export function ArticlePicture({ article, sizes, className, priority = false }: { article: Article; sizes: string; className: string; priority?: boolean }) {
  const { image } = article;
  return (
    <div className={`relative overflow-hidden ${image.cut ? "bg-[#e9ecf0]" : "bg-graphite"} ${className}`}>
      <Image src={image.src} alt={image.alt} fill sizes={sizes} priority={priority} className={image.cut ? "object-contain p-[6%]" : `object-cover ${image.width < image.height * 1.2 ? "object-[50%_12%]" : ""}`} />
    </div>
  );
}
