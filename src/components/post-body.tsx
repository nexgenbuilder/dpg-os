/** Renders the lightweight markup the Blog CMS stores: headings, lists, quotes, images and paragraphs. */
export function PostBody({ body }: { body: string | null }) {
  if (!body) return null;
  const blocks = body.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);

  return (
    <div className="space-y-6">
      {blocks.map((block, index) => {
        const key = `${index}-${block.slice(0, 12)}`;

        if (block.startsWith("### ")) {
          return (
            <h3 key={key} className="display text-xl sm:text-2xl">
              {block.slice(4)}
            </h3>
          );
        }
        if (block.startsWith("## ")) {
          return (
            <h2 key={key} className="display text-2xl sm:text-4xl">
              {block.slice(3)}
            </h2>
          );
        }
        if (block.startsWith("> ")) {
          return (
            <blockquote key={key} className="border-l-2 border-accent pl-5 text-lg italic leading-8 text-foreground">
              {block.replace(/^> ?/gm, "")}
            </blockquote>
          );
        }
        if (block.startsWith("![")) {
          const match = /!\[(.*?)\]\((.*?)\)/.exec(block);
          if (match) {
            return (
              <img
                key={key}
                src={match[2]}
                alt={match[1]}
                loading="lazy"
                className="w-full border border-border object-cover"
              />
            );
          }
        }
        if (block.startsWith("@[video](")) {
          const match = /@\[video\]\((.*?)\)(?:\s+"(.*?)")?/.exec(block);
          if (match) return <figure key={key}><video src={match[1]} controls preload="metadata" className="aspect-video w-full border border-border bg-card" />{match[2] ? <figcaption className="mt-2 text-xs text-muted-foreground">{match[2]}</figcaption> : null}</figure>;
        }
        if (block.startsWith("@[embed](")) {
          const match = /@\[embed\]\((.*?)\)/.exec(block);
          const raw = match?.[1];
          if (raw) {
            let embed = "";
            try {
              const url = new URL(raw);
              if (url.hostname === "youtu.be") embed = `https://www.youtube-nocookie.com/embed/${url.pathname.slice(1)}`;
              if (["youtube.com", "www.youtube.com"].includes(url.hostname)) embed = `https://www.youtube-nocookie.com/embed/${url.searchParams.get("v") ?? ""}`;
              if (["vimeo.com", "www.vimeo.com"].includes(url.hostname)) embed = `https://player.vimeo.com/video/${url.pathname.split("/").filter(Boolean)[0] ?? ""}`;
            } catch { embed = ""; }
            if (embed) return <iframe key={key} src={embed} title="Article video" loading="lazy" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowFullScreen className="aspect-video w-full border border-border" />;
          }
        }
        if (/^[-*] /m.test(block)) {
          const items = block.split("\n").filter((l) => /^[-*] /.test(l));
          return (
            <ul key={key} className="space-y-2">
              {items.map((item) => (
                <li key={item} className="flex gap-3 text-sm leading-7 text-muted-foreground">
                  <span className="mt-3 h-px w-4 shrink-0 bg-accent" />
                  {item.replace(/^[-*] /, "")}
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={key} className="text-sm leading-7 text-muted-foreground sm:text-base sm:leading-8">
            {block}
          </p>
        );
      })}
    </div>
  );
}
