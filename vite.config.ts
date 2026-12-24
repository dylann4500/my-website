import vinext from "vinext";
import { defineConfig } from "vite";
import hostingConfig from "./.openai/hosting.json";
import { sites } from "./build/sites-vite-plugin";

const SITE_CREATOR_PLACEHOLDER_DATABASE_ID =
  "00000000-0000-4000-8000-000000000000";

const { d1, r2 } = hostingConfig;

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";

const localBindingConfig = {
  main: "./worker/index.ts",
  compatibility_flags: ["nodejs_compat"],
  d1_databases: d1
    ? [
        {
          binding: d1,
          database_name: "site-creator-d1",
          database_id: SITE_CREATOR_PLACEHOLDER_DATABASE_ID,
        },
      ]
    : [],
  r2_buckets: r2
    ? [
        {
          binding: r2,
          bucket_name: "site-creator-r2",
        },
      ]
    : [],
};

export default defineConfig(async () => {
  const databaseId = process.env.CLOUDFLARE_D1_ID;
  const mediaId = process.env.CLOUDFLARE_KV_ID;
  if (databaseId && !/^[a-f0-9]{32}$/i.test(mediaId ?? "")) {
    throw new Error("Set CLOUDFLARE_KV_ID to the media namespace ID");
  }
  if (databaseId && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(databaseId)) {
    throw new Error("CLOUDFLARE_D1_ID must be a D1 database UUID");
  }
  // Keep Wrangler and Miniflare state project-local. These are non-secret tool
  // settings; application environment belongs in ignored `.env*` files.
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  return {
    server: isCodexSeatbeltSandbox
      ? { watch: { useFsEvents: false, usePolling: true } }
      : undefined,
    plugins: [
      vinext(),
      !databaseId && sites(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        config: databaseId ? {
          main: "./worker/index.ts",
          name: "dylnguyen",
          compatibility_flags: ["nodejs_compat"],
          compatibility_date: "2026-05-15",
          vars: { EDITOR_MODE: "standalone" },
          ratelimits: [{
            name: "EDITOR_LOGIN_LIMIT",
            namespace_id: "1001",
            simple: { limit: 5, period: 60 },
          }],
          d1_databases: [{
            binding: "DB",
            database_name: "dylnguyen-db",
            database_id: databaseId,
            // Wrangler resolves this from the generated dist/server/wrangler.json.
            migrations_dir: "../../drizzle",
          }],
          kv_namespaces: [{ binding: "MEDIA_KV", id: mediaId! }],
        } : localBindingConfig,
      }),
    ],
  };
});
