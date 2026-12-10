import { Fragment, type ReactNode } from "react";
import { RichText } from "@/components/RichText";
import { formatWritingDate, writingHeadings, type WritingArticle, type WritingRun } from "@/lib/writing";

const headingTags = ["h2", "h3", "h4", "h5", "h6", "h6"] as const;

function formattedRun(run: WritingRun): ReactNode {
  let text: ReactNode = run.text;
  if (run.bold) text = <strong>{text}</strong>;
  if (run.italic) text = <em>{text}</em>;
  if (run.underline) text = <u>{text}</u>;
  if (run.href) {
    text = <a className="inline-link" href={run.href} target="_blank" rel="noreferrer">{text}</a>;
  }
  return text;
}

export function WritingArticleView({ article }: { article: WritingArticle }) {
  const notes = article.blocks.flatMap((block) => block.runs ?? []).flatMap((run) => run.note ? [run.note] : []);
  const noteStarts = new Map<string, number>();
  let priorNotes = 0;
  for (const block of article.blocks) {
    noteStarts.set(block.id, priorNotes);
    priorNotes += block.runs?.filter((run) => run.note).length ?? 0;
  }
  const prefix = `footnote-${article.id}`;
  return (
    <article className="writing-article">
      <header className="writing-article-header">
        <h1>{article.title || "Untitled"}</h1>
        <p>
          <time dateTime={article.writtenAt}>
            {formatWritingDate(article.writtenAt)}
          </time>
        </p>
      </header>
      <div className="writing-article-body">
        {article.blocks.map((block) => {
          if (block.type === "image") {
            return block.url ? (
              <figure key={block.id}>
                <img src={block.url} alt={block.alt} />
                {block.alt && <figcaption>{block.alt}</figcaption>}
              </figure>
            ) : null;
          }
          let number = noteStarts.get(block.id) ?? 0;
          const content = block.runs
            ? block.runs.map((run, index) => {
                if (!run.note) return <Fragment key={index}>{formattedRun(run)}</Fragment>;
                number += 1;
                return (
                  <sup key={index} id={`${prefix}-ref-${number}`}>
                    <a href={`#${prefix}-${number}`} aria-label={`Footnote ${number}`}>{number}</a>
                  </sup>
                );
              })
            : <RichText text={block.text} formatting />;
          const level = writingHeadings.findIndex((type) => type === block.type);
          if (level >= 0) {
            const Heading = headingTags[level];
            return <Heading key={block.id} className={block.runs ? `writing-heading-${level + 1}` : undefined}>{content}</Heading>;
          }
          return (block.runs?.length ?? block.text.length) ? (
            <p key={block.id}>{content}</p>
          ) : <div className="writing-space" key={block.id} />;
        })}
        {notes.length > 0 && (
          <section className="writing-footnotes" aria-label="Footnotes">
            <h2>Footnotes</h2>
            <ol>
              {notes.map((note, index) => (
                <li key={index} id={`${prefix}-${index + 1}`}>
                  {note}{" "}
                  <a href={`#${prefix}-ref-${index + 1}`} aria-label={`Back to footnote reference ${index + 1}`}>↩</a>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </article>
  );
}
