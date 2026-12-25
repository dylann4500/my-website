import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { defaultContent, sanitizeContent } from "../lib/content.ts";

// Snapshot of the published content right before the minimalist redesign.
const savedContent = JSON.parse(
  await readFile(
    new URL("../backups/site-content-2026-09-29.json", import.meta.url),
    "utf8",
  ),
);

test("moves saved content onto the minimalist homepage copy", () => {
  const content = sanitizeContent(savedContent);

  assert.equal(content.designVersion, 15);
  assert.equal(content.greeting, "hi! i'm dylan nguyen.");
  assert.equal(content.bio, defaultContent.bio);
  assert.deepEqual(content.socials, [
    { label: "github", url: "https://github.com/dylann4500" },
    { label: "X", url: "https://x.com/dylann4500" },
    { label: "youtube", url: "https://www.youtube.com/@DylanNguyenn" },
    {
      label: "linkedin",
      url: "https://www.linkedin.com/in/dylan-nguyen-b765482a8/",
    },
  ]);
});

test("keeps the rest of the saved content untouched", () => {
  const content = sanitizeContent(savedContent);

  assert.equal(content.email, savedContent.email);
  assert.deepEqual(content.awards, savedContent.awards);
  assert.deepEqual(content.projects, savedContent.projects);
  assert.deepEqual(content.videos, savedContent.videos);
  assert.deepEqual(content.photos, savedContent.photos);
});

test("migrated social links keep their saved urls", () => {
  const content = sanitizeContent({
    ...savedContent,
    socials: [{ label: "GitHub", url: "https://github.com/someone-else" }],
  });

  assert.equal(
    content.socials.find((link) => link.label === "github")?.url,
    "https://github.com/someone-else",
  );
});

test("content saved from the new editor keeps its edits", () => {
  const edited = {
    ...sanitizeContent(savedContent),
    greeting: "hello!",
    bio: "first paragraph\n\nsecond paragraph\n\nthird paragraph",
    portraitUrl: "/api/media/portrait.jpg",
    portraitNote: "",
    socials: [{ label: "instagram", url: "https://www.instagram.com/nnguyen.dylann/" }],
  };
  const content = sanitizeContent(edited);

  assert.equal(content.greeting, "hello!");
  assert.equal(content.bio, edited.bio);
  assert.equal(content.portraitUrl, "/api/media/portrait.jpg");
  assert.equal(content.portraitNote, "");
  assert.deepEqual(content.socials, edited.socials);
});

test("folds fun facts into the bio and moves to the big photo", () => {
  const saved = {
    ...sanitizeContent(savedContent),
    designVersion: 13,
    bio: "currently loving fish. some fun facts:",
    facts: ["plays violin", "types fast"],
    portraitUrl: "/api/media/old.jpg",
    portraitNote: undefined,
  };
  const content = sanitizeContent(saved);

  assert.equal(
    content.bio,
    "currently loving fish. some fun facts: plays violin, types fast.",
  );
  assert.equal(content.portraitUrl, "/me.jpg");
  assert.equal(content.portraitNote, "<-- me");
  assert.equal("facts" in content, false);
  // Saving and loading again must not repeat the migration.
  assert.deepEqual(sanitizeContent(content), content);
  assert.equal(
    sanitizeContent({ ...saved, bio: "no facts here.", facts: [] }).bio,
    "no facts here.",
  );
});

test("drops vocalis from experience and leads with the current entry", () => {
  const current = {
    title: "exploring",
    organization: "?",
    period: "Present",
    description: "",
  };
  const saved = { ...sanitizeContent(savedContent), designVersion: 14 };
  saved.experience = savedContent.experience;
  const content = sanitizeContent(saved);

  assert.deepEqual(content.experience, [
    current,
    ...savedContent.experience.filter((entry) => entry.organization !== "Vocalis"),
  ]);
  assert.deepEqual(defaultContent.experience[0], current);
  // A stale editor tab saving version 14 must not add the entry twice.
  assert.deepEqual(
    sanitizeContent({ ...content, designVersion: 14 }).experience,
    content.experience,
  );
  // Edits made after the update stick.
  assert.deepEqual(sanitizeContent({ ...content, experience: [] }).experience, []);
});

test("starter content already uses the minimalist copy", () => {
  const content = sanitizeContent(defaultContent);

  assert.equal(content.greeting, defaultContent.greeting);
  assert.equal(content.bio, defaultContent.bio);
  assert.deepEqual(content.socials, defaultContent.socials);
});
