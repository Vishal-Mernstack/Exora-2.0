import { MongoClient } from "mongodb";

export function databaseName(env) {
  const name = env.MONGODB_DB || "exora_crm";
  if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,62}$/.test(name) || /^(admin|local|config)$/i.test(name)) {
    throw new Error("Choose a dedicated CRM database");
  }
  return name;
}

export function databaseClient(
  uri,
  { production = process.env.NODE_ENV === "production", pool = 5 } = {},
) {
  if (!uri) throw new Error("Database not configured");
  // Some driver versions turn hostname bypasses into callbacks instead of flags.
  for (const [key, value] of new URLSearchParams(uri.split("?").slice(1).join("?"))) {
    if (
      /^(tlsinsecure|tlsallowinvalidcertificates|tlsallowinvalidhostnames|tlsdisablecertificaterevocationcheck|tlsdisableocspendpointcheck)$/i.test(
        key,
      ) &&
      value.toLowerCase() !== "false"
    )
      throw new Error("MongoDB requires verified TLS");
  }
  let client;
  try {
    client = new MongoClient(uri, {
      maxPoolSize: pool,
      minPoolSize: 0,
      maxIdleTimeMS: 30000,
      serverSelectionTimeoutMS: 5000,
      waitQueueTimeoutMS: 5000,
    });
  } catch {
    throw new Error("Invalid database configuration");
  }
  // Check the options after the driver has normalized aliases and decoded the URI.
  const opts = client.options;
  const loopback =
    !opts.srvHost &&
    opts.hosts.length > 0 &&
    opts.hosts.every(({ host }) => ["localhost", "127.0.0.1", "::1"].includes(host));
  if (
    opts.tlsInsecure ||
    opts.tlsAllowInvalidCertificates ||
    opts.tlsAllowInvalidHostnames ||
    opts.rejectUnauthorized === false ||
    ((!loopback || production) && !opts.tls)
  ) {
    throw new Error("MongoDB requires verified TLS outside local development");
  }
  return client;
}
