/** Runs on already-sanitized post.html_content at RENDER time, never
 * persisted — reserves layout space for body-content images via an explicit
 * inline aspect-ratio, more robust than relying solely on the browser's
 * implicit width/height-attribute-driven intrinsic ratio (older content has
 * no persisted dimensions at all — see image-with-caption.ts). Prevents
 * cumulative layout shift as each image loads in on an image-heavy post.
 *
 * Safe by construction: the regex only matches a width/height value that is
 * PURELY digits immediately followed by the closing quote — anything else
 * (including any injection attempt smuggled through a direct API call, since
 * this runs on data straight from Firestore, not just editor-produced HTML)
 * simply fails to match and the tag passes through unmodified, never
 * interpolated into the style string. */
export function reserveImageAspectRatio(html: string): string {
  return html.replace(/<img\b([^>]*)>/gi, (tag, attrs: string) => {
    const width = attrs.match(/\swidth="(\d+)"/i)?.[1];
    const height = attrs.match(/\sheight="(\d+)"/i)?.[1];
    if (!width || !height) return tag;
    return `<img${attrs} style="aspect-ratio:${width}/${height}">`;
  });
}
