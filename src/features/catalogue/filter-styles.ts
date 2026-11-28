/**
 * Shared class strings of the filter block. They live apart from the panel so the panel file
 * keeps exporting components only (hot reload), and so both places where the filter column
 * scrolls — the desktop panel's option lists and the phone's filter sheet — wear one skin.
 */

/**
 * The one scrollbar skin of the filter block: a hairline of sand with no visible track, warm
 * to the accent while the pointer is on it. Chromium and WebKit take the `::-webkit-scrollbar`
 * rules, Firefox the two `scrollbar-*` properties, so the list looks the same either way.
 *
 * It is written on the element that scrolls, never globally: the rest of the site keeps its
 * native scrollbar, which users know and operating systems style for their own accessibility.
 */
export const scrollbarSkin = [
  '[scrollbar-width:thin]',
  '[scrollbar-color:var(--color-sand)_transparent]',
  '[&::-webkit-scrollbar]:w-1.5',
  '[&::-webkit-scrollbar-track]:bg-transparent',
  '[&::-webkit-scrollbar-thumb]:rounded-full',
  '[&::-webkit-scrollbar-thumb]:bg-sand',
  '[&::-webkit-scrollbar-thumb:hover]:bg-accent',
].join(' ')
