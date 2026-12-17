import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

const siteName = "Dylan Nguyen";
const shareDescription = "hi! i'm dylan.";
const shareImage = {
  url: "/og-scribble.png",
  width: 1200,
  height: 630,
  alt: "Dylan’s hand-drawn scribble",
};

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "localhost:3000";
  const protocol =
    requestHeaders.get("x-forwarded-proto") ??
    (host.startsWith("localhost") ? "http" : "https");
  const origin = `${protocol}://${host}`;

  return {
    metadataBase: new URL(origin),
    title: {
      default: siteName,
      template: `%s — ${siteName}`,
    },
    description:
      "Dylan studies data science and applied mathematics at UC Berkeley.",
    icons: {
      icon: { url: "/favicon.png", type: "image/png", sizes: "192x192" },
    },
    openGraph: {
      title: siteName,
      description: shareDescription,
      url: origin,
      type: "website",
      images: [shareImage],
    },
    twitter: {
      card: "summary_large_image",
      title: siteName,
      description: shareDescription,
      images: [shareImage],
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {children}
        <script
          type="module"
          async
          src="https://static.cloudflareinsights.com/beacon.min.js"
          data-cf-beacon='{"token":"76789d811e3145b89b9ac3e9b214fe20"}'
        />
      </body>
    </html>
  );
}
