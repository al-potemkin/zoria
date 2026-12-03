/**
 * The one scrollbar skin of the app's own scrollable regions: a hairline of sand with no visible
 * track, warm to the accent while the pointer is on it. Chromium and WebKit take the
 * `::-webkit-scrollbar` rules, Firefox the two `scrollbar-*` properties, so the list looks the
 * same either way.
 *
 * It is written on the element that scrolls, never globally: the rest of the site keeps its
 * native scrollbar, which users know and operating systems style for their own accessibility.
 *
 * It lives in `components/ui` because more than one feature wears it — the filter block of the
 * catalogue (where it was born), the option list of the size menu and the order list of the
 * cabinet — and a shared class string does not belong to one of them (AGENTS.md §5).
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
