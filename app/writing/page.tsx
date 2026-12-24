import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { WritingList } from "@/components/SiteSections";
import { getPublicWritingSummaries } from "@/lib/writing-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  description: "Essays and notes by Dylan.",
};

export default async function WritingPage() {
  const articles = await getPublicWritingSummaries();
  return (
    <SiteShell active="writing" heading="writing">
      <p className="writing-intro">
        a list of (currently) public, sporadic brain dumps.
      </p>
      <WritingList articles={articles} />
    </SiteShell>
  );
}
