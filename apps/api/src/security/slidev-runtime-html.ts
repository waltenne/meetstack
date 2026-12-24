// Slidev's static client accesses storage during initialization. An opaque
// sandbox cannot use browser-managed storage, so provide document-local
// storage when the browser rejects access. Reloading discards all values.
const isolatedStorageScript = `<script>
(() => {
  for (const name of ["localStorage", "sessionStorage"]) {
    try {
      void window[name];
      continue;
    } catch (error) {
      if (error.name !== "SecurityError") throw error;
    }
    const values = new Map();
    // The sandbox does not delegate the screen-wake-lock permission.
    if (name === "localStorage") values.set("slidev-wake-lock", "false");
    Object.defineProperty(window, name, {
      value: {
        get length() { return values.size; },
        key(index) { return Array.from(values.keys())[index] ?? null; },
        getItem(key) { return values.get(String(key)) ?? null; },
        setItem(key, value) { values.set(String(key), String(value)); },
        removeItem(key) { values.delete(String(key)); },
        clear() { values.clear(); },
      },
    });
  }
})();
</script>`;

export function prepareSlidevRuntimeHtml(
  html: string,
  baseHref: string,
): string {
  return html.replace(
    /<head(\s[^>]*)?>/i,
    `$&<base href="${baseHref}">${isolatedStorageScript}`,
  );
}
