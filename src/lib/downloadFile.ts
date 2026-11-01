// Mirrors Vocal Pop's browser flow. A browser can confirm a request, not completion.
export function downloadBlob(
  blob: Blob,
  filename: string,
  activeLink?: HTMLAnchorElement,
) {
  const url = URL.createObjectURL(blob);
  const link = activeLink ?? document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";

  // When called from a real anchor tap, keep that trusted browser gesture and
  // let its native download behavior run instead of creating a second click.
  if (!activeLink) {
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function downloadText(text: string, filename: string) {
  downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), filename);
}

export function downloadFromUrl(url: string, filename: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}