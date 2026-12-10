export const writingBlockTypes = [
  "paragraph",
  "heading",
  "subheading",
  "image",
  "heading3",
  "heading4",
  "heading5",
  "heading6",
] as const;

export type WritingBlockType = (typeof writingBlockTypes)[number];

export const writingHeadings = ["heading", "subheading", "heading3", "heading4", "heading5", "heading6"] as const;

export type WritingRun = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  href?: string;
  note?: string;
};

export type WritingBlock = {
  id: string;
  type: WritingBlockType;
  text: string;
  url: string;
  alt: string;
  runs?: WritingRun[];
};

export const writingVisibilities = ["private", "unlisted", "public"] as const;

export type WritingVisibility = (typeof writingVisibilities)[number];

export type WritingArticle = {
  id: string;
  slug: string;
  title: string;
  writtenAt: string;
  blocks: WritingBlock[];
  visibility: WritingVisibility;
  createdAt: string;
  updatedAt: string;
};

export type WritingSummary = Pick<
  WritingArticle,
  "id" | "slug" | "title" | "writtenAt" | "visibility" | "updatedAt"
>;

function cleanText(value: unknown, maxLength = 20_000) {
  return typeof value === "string"
    ? value.replace(/\r\n?/g, "\n").slice(0, maxLength)
    : "";
}

function cleanImageUrl(value: unknown) {
  const text = cleanText(value, 2_000).trim();
  if (!text) return "";
  if (text.startsWith("/api/media/")) return text;
  try {
    const url = new URL(text);
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function cleanLink(value: unknown) {
  try {
    const url = new URL(cleanText(value, 2_000));
    if (["http:", "https:"].includes(url.protocol)) return url.toString();
  } catch {
    return undefined;
  }
}

function cleanRuns(value: unknown): WritingRun[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const runs: WritingRun[] = [];
  let remaining = 20_000;
  for (const run of value) {
    if (remaining <= 0 || runs.length >= 2_000) break;
    if (!run || typeof run !== "object") continue;
    const note = cleanText(run.note, Math.min(remaining, 4_000)).trim();
    const text = note ? "" : cleanText(run.text, remaining);
    if (!text && !note) continue;
    remaining -= text.length + note.length;
    const href = cleanLink(run.href);
    runs.push(note ? { text: "", note } : {
      text,
      ...(run.bold === true && { bold: true }),
      ...(run.italic === true && { italic: true }),
      ...(run.underline === true && { underline: true }),
      ...(href && { href }),
    });
  }
  return runs;
}

export function sanitizeBlocks(value: unknown): WritingBlock[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 300).flatMap((candidate, index) => {
    if (!candidate || typeof candidate !== "object") return [];
    const block = candidate as Partial<WritingBlock>;
    const type = writingBlockTypes.includes(block.type as WritingBlockType)
      ? (block.type as WritingBlockType)
      : "paragraph";
    const runs = type === "image" ? undefined : cleanRuns(block.runs);
    return [{
      id: cleanText(block.id, 100) || `block-${index}`,
      type,
      text: runs ? runs.map((run) => run.text).join("") : cleanText(block.text),
      ...(runs && { runs }),
      url: cleanImageUrl(block.url),
      alt: cleanText(block.alt, 500),
    }];
  });
}

export function sanitizeArticleInput(value: unknown) {
  const candidate = value && typeof value === "object"
    ? (value as Partial<WritingArticle> & { published?: boolean })
    : {};
  const writtenDate = new Date(cleanText(candidate.writtenAt, 100));
  const visibility = writingVisibilities.includes(candidate.visibility as WritingVisibility)
    ? candidate.visibility as WritingVisibility
    : candidate.published === true ? "public" : "private";
  return {
    id: cleanText(candidate.id, 100),
    title: cleanText(candidate.title, 300).trim(),
    writtenAt: Number.isNaN(writtenDate.valueOf())
      ? new Date().toISOString()
      : writtenDate.toISOString(),
    blocks: sanitizeBlocks(candidate.blocks),
    visibility,
  };
}

export function formatWritingDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    hourCycle: "h23",
    minute: "2-digit",
  }).format(date);
}
