declare namespace Cloudflare {
  interface Env {
    MODEL_API_KEY?: string;
    MODEL_BASE_URL?: string;
    MODEL_NAME?: string;
    MODEL_ENABLE_THINKING?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
