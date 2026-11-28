/**
 * Russian numeral agreement (one / two-four / five-plus / twenty-one…). The word form is
 * kept in `strings.ts` together with all other user-facing text; this module only picks
 * the right one of the three forms.
 */
export type PluralForms = readonly [one: string, few: string, many: string]

export function pluralRu(count: number, forms: PluralForms): string {
  const value = Math.abs(Math.trunc(count))
  const lastTwo = value % 100
  const lastOne = value % 10

  if (lastTwo >= 11 && lastTwo <= 14) return forms[2]
  if (lastOne === 1) return forms[0]
  if (lastOne >= 2 && lastOne <= 4) return forms[1]
  return forms[2]
}
