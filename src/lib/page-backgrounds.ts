/**
 * Test build only (owner request, 2026-11-29): wallpaper behind the main page.
 *
 * The file lives in `public/images/`, so the path below is served as it is; nothing here comes
 * from the API and no component builds an image URL (`AGENTS.md` §5 — the rule is about product
 * images, which still arrive as plain strings from the gateway).
 *
 * To revert: delete this module and the one `background` prop that reads it (`HomePage`). The
 * image then goes with it. The catalogue page had a wallpaper too; the owner removed it.
 */
export const pageBackgrounds = {
  home: '/images/main_page_background.png',
} as const
