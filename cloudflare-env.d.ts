declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    MEDIA: R2Bucket; // Original Sites host only
    MEDIA_KV?: KVNamespace;
    EDITOR_PASSWORD: string;
    EDITOR_SESSION_TOKEN: string;
    EDITOR_MODE?: "standalone";
    EDITOR_LOGIN_LIMIT?: RateLimit;
  }
}
