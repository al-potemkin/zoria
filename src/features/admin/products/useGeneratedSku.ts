import { useEffect, useRef } from 'react'

/**
 * Keeps an article generated from the brand, the name and the volume — until the manager writes one.
 *
 * The article is a convenience, never a decision. The moment a character is typed into the field the
 * field belongs to that person: the brand is corrected, the volume is changed, the article stays as it
 * was written, because somewhere in the warehouse there is a label printed with it.
 *
 * @param generated The article for the current brand, name and volume. Empty means "nothing to generate
 *                  from yet" and leaves the field alone.
 * @param write     Puts the generated article into the field. Must keep its identity between renders,
 *                  otherwise the article would be rewritten on every keystroke of anything else.
 * @returns         Call it from the field's own change handler to stop generating, permanently.
 */
export function useGeneratedSku(generated: string, write: (sku: string) => void): () => void {
  const written = useRef('')
  const writtenByHand = useRef(false)

  useEffect(() => {
    if (writtenByHand.current || generated === '' || generated === written.current) return
    written.current = generated
    write(generated)
  }, [generated, write])

  return () => {
    writtenByHand.current = true
  }
}
