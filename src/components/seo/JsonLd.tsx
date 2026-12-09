/**
 * Structured data for search engines; renders nothing for null. Names and descriptions are user-entered,
 * so `<` is escaped: a "</script>" in a competition name must not end the tag.
 */
export function JsonLd({ data }: { data: object | null }) {
  if (!data) return null;
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
