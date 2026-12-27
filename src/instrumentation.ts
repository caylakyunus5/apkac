/** Starts preparing the database at boot. Requests that need it wait for the same promise. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { ready } = await import("@/lib/ready");
  // Not awaited: the server should answer health checks while saved apps are being restored.
  void ready().catch(() => undefined);
}
