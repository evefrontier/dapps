import type { EntityData } from '@evefrontier/dapp-kit'

/** `Section 1`, `Section 2`… by position in the layout. */
export const sectionName = (index: number): string => `Section ${index + 1}`

/** The section each component is in, by component id. */
export function sectionNames(entity: EntityData): Map<string, string> {
  const names = new Map<string, string>()
  entity.layout?.sections.forEach((section, i) => {
    for (const id of section.moduleIds) names.set(id, sectionName(i))
  })
  return names
}
