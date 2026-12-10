import type { JSONContent } from "@tiptap/core";
import { parseInline, type InlineNode } from "./rich-text";
import { writingHeadings, type WritingBlock, type WritingRun } from "./writing";

function legacyRuns(nodes: InlineNode[], marks: Omit<WritingRun, "text"> = {}): WritingRun[] {
  return nodes.flatMap((node): WritingRun[] => {
    if (typeof node === "string") return [{ ...marks, text: node }];
    if ("url" in node) return [{ ...marks, text: node.label, href: node.url }];
    const mark = { strong: "bold", em: "italic", u: "underline" }[node.style];
    return legacyRuns(node.children, { ...marks, [mark]: true });
  });
}

function inlineContent(run: WritingRun): JSONContent[] {
  if (run.note) return [{ type: "footnote", attrs: { note: run.note } }];
  const marks: NonNullable<JSONContent["marks"]> = (["bold", "italic", "underline"] as const)
    .filter((type) => run[type]).map((type) => ({ type }));
  if (run.href) marks.push({ type: "link", attrs: { href: run.href } });
  return run.text.split("\n").flatMap((text, index): JSONContent[] => [
    ...(index ? [{ type: "hardBreak" }] : []),
    ...(text ? [{ type: "text", text, marks }] : []),
  ]);
}

export function toWritingDocument(blocks: WritingBlock[]): JSONContent {
  const content = blocks.map((block): JSONContent => {
    if (block.type === "image") return {
      type: "image", attrs: { src: block.url, alt: block.alt },
    };
    const level = writingHeadings.findIndex((type) => type === block.type) + 1;
    return {
      type: level ? "heading" : "paragraph",
      ...(level && { attrs: { level } }),
      content: (block.runs ?? legacyRuns(parseInline(block.text, true))).flatMap(inlineContent),
    };
  });
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

export function fromWritingDocument(doc: JSONContent): WritingBlock[] {
  return (doc.content ?? []).map((node, index): WritingBlock => {
    const base = { id: `block-${index}`, text: "", url: "", alt: "" };
    if (node.type === "image") return {
      ...base, type: "image", url: node.attrs?.src || "", alt: node.attrs?.alt || "",
    };
    const runs = (node.content ?? []).map((part): WritingRun => {
      if (part.type === "footnote") return { text: "", note: part.attrs?.note };
      if (part.type === "hardBreak") return { text: "\n" };
      const marks = part.marks ?? [];
      const href = marks.find((mark) => mark.type === "link")?.attrs?.href;
      return {
        text: part.text ?? "",
        ...(marks.some((mark) => mark.type === "bold") && { bold: true }),
        ...(marks.some((mark) => mark.type === "italic") && { italic: true }),
        ...(marks.some((mark) => mark.type === "underline") && { underline: true }),
        ...(href && { href }),
      };
    });
    return {
      ...base,
      type: node.type === "heading" ? writingHeadings[(node.attrs?.level ?? 1) - 1] : "paragraph",
      text: runs.map((run) => run.text).join(""),
      runs,
    };
  });
}
