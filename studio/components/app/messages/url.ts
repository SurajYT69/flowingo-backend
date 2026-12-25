/** People type "yoursite.com/page". The https:// is our job, everywhere a link is typed. */
export const fullUrl = (s: string) => (/^https?:\/\//i.test(s.trim()) ? s.trim() : `https://${s.trim()}`);
/** A real address: a name, a dot, an ending. No spaces. */
export const isUrl = (s: string) => /^https?:\/\/[^\s/.]+(\.[^\s/.]+)+([/?#]\S*)?$/i.test(fullUrl(s));
