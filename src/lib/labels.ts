/**
 * Enum labels (requirements §1). The Russian texts live in `strings.ts`; this module only
 * resolves a backend value to its label. A value the frontend does not know is rendered
 * exactly as the backend sent it — never hidden, never guessed.
 */
import { strings } from '@/lib/strings'

type LabelMap = Record<string, string>

export function labelFor(map: LabelMap, value: string): string {
  return map[value] ?? value
}

export const genderLabel = (value: string): string => labelFor(strings.genders, value)

export const scentLabel = (value: string): string => labelFor(strings.scents, value)
