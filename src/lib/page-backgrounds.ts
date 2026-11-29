/**
 * Test build only (owner request, 2026-11-29): wallpaper behind two pages.
 *
 * The files live in `public/images/`, so the paths below are served as they are; nothing here
 * comes from the API and no component builds an image URL (`AGENTS.md` §5 — the rule is about
 * product images, which still arrive as plain strings from the gateway).
 *
 * To revert: delete this module and the two `background` props that read it
 * (`HomePage`, `CataloguePage`). The images then go with it.
 */
export const pageBackgrounds = {
  home: '/images/main_page_background.png',
  catalogue: '/images/catalog_page_background.png',
} as const
