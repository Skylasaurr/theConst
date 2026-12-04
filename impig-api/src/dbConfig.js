export function sslOptionsFor(host) {
  if (process.env.DB_SSL_CA) return { ca: process.env.DB_SSL_CA };

  const isLocalHost = ["localhost", "127.0.0.1", "::1"].includes(
    String(host ?? "").toLowerCase(),
  );
  return isLocalHost
    ? { rejectUnauthorized: false }
    : { rejectUnauthorized: true };
}
