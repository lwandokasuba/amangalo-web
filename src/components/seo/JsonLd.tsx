/**
 * Structured data for search engines. Names and descriptions are user-entered, so `<` is escaped:
 * a "</script>" in a competition name must not end the tag.
 */
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
