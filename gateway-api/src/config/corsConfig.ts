export function buildCorsOptions(origins: readonly string[]) {
  return {
    origin: [...origins],
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  };
}
