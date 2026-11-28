/**
 * `Intl.NumberFormat` puts non-breaking spaces in prices (uk-UA groups thousands with
 * U+00A0/U+202F). DOM Testing Library's default matcher normalises the DOM text but
 * compares it against the raw expected string, so `getByText('3 200 ₴')` never matches.
 * This matcher normalises whitespace on both sides and only considers leaf elements, so
 * the assertion points at the element that actually holds the text.
 */
export function textIs(expected: string) {
  const normalise = (value: string) => value.replace(/\s+/g, ' ').trim()
  const wanted = normalise(expected)

  return (_content: string, element: Element | null): boolean =>
    element !== null &&
    element.childElementCount === 0 &&
    normalise(element.textContent ?? '') === wanted
}
