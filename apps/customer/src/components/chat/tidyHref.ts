/**
 * Isha sometimes writes an app link her own way: prayana://monuments,
 * app:/monuments or a bare "monuments/search?…". All mean the site path.
 */
export function tidyHref(href: string): string {
  const h = href.trim();
  const custom = /^(?:prayana|prayanaai|app):\/{0,2}(.*)$/i.exec(h);
  if (custom) return `/${custom[1].replace(/^\/+/, '')}`;
  if (/^[a-z][\w-]*(?:[/?#]|$)/i.test(h) && !/^[a-z][\w+.-]*:/i.test(h)) return `/${h}`;
  return h;
}
