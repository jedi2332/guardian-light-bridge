export function reportLovableError(_error: unknown, _context: Record<string, unknown> = {}) {
  // Intentionally local-only: retain caller error UI and fixed console
  // diagnostics, but never forward errors/context to platform callbacks.
}
