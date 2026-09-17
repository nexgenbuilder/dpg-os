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
