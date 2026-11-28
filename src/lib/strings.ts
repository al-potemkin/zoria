/**
 * All user-facing text lives here (AGENTS.md §2, requirements §3). Russian; the brand
 * name and tagline are the owner's wording and stay as written.
 * Enum-specific labels live with their feature (catalogue filters F3, order statuses F8).
 */
export const strings = {
  brand: {
    name: 'ZORIA',
    tagline: 'Scents with a soul.',
  },

  nav: {
    catalogue: 'Каталог',
    cart: 'Корзина',
    account: 'Кабинет',
    openMenu: 'Открыть меню',
    closeMenu: 'Закрыть меню',
    primaryNav: 'Основная навигация',
    mobileNav: 'Мобильная навигация',
    skipToContent: 'Перейти к содержимому',
    breadcrumbHome: 'Главная',
    /** Screen-reader text for the header badge: «3 товара в корзине». */
    cartCount: '{phrase} в корзине',
    cartCountForms: ['товар', 'товара', 'товаров'],
  },

  auth: {
    signIn: 'Войти',
    signUp: 'Регистрация',
    signOut: 'Выйти',
    /** Shown while the silent sign-in check is running on a page that needs a customer. */
    checking: 'Проверяем, входили ли вы ранее…',
    /** The customer is on the way to Keycloak's own login page. */
    redirecting: 'Перенаправляем на страницу входа…',
    /** No client id, or Keycloak unreachable: one short line, no internal names. */
    unavailable: 'Вход сейчас недоступен. Попробуйте ещё раз позже.',
    unavailableTitle: 'Не получилось войти',
    unavailableHint: 'Сервер входа не отвечает. Корзина и введённые данные сохранены.',
    retry: 'Попробовать ещё раз',
  },

  footer: {
    rights: 'Нишевый парфюмерный дом',
  },

  common: {
    retry: 'Повторить',
    loading: 'Загрузка',
    notSpecified: 'Не указано',
    supportCode: 'Код обращения',
  },

  states: {
    errorTitle: 'Не удалось загрузить',
    errorHint: 'Проверьте подключение и попробуйте ещё раз.',
    emptyTitle: 'Пока пусто',
  },

  /**
   * Friendly texts chosen by HTTP status. The status → text table lives in
   * `src/lib/errors.ts`; the wording lives here (all UI text in one module).
   * Raw `title`/`detail` from the backend are never used.
   */
  errors: {
    network: 'Нет соединения с сервером. Проверьте интернет и попробуйте ещё раз.',
    unexpected: 'Сервер ответил непредвиденной ошибкой. Попробуйте ещё раз.',
    status: {
      400: 'Проверьте введённые данные.',
      401: 'Нужно войти в аккаунт.',
      403: 'Недостаточно прав для этого действия.',
      404: 'Запрошенное не найдено.',
      409: 'Действие сейчас невозможно. Попробуйте ещё раз.',
      500: 'Сервер временно недоступен. Попробуйте ещё раз.',
    },
    /** The owner's wording for the two order actions and the stock shortage. */
    conflict: {
      stock: 'Некоторых товаров недостаточно на складе',
      cancel: 'Отменить заказ уже нельзя.',
      return: 'Запросить возврат сейчас нельзя.',
    },
  },

  /**
   * Backend enum values → Russian labels (requirements §1). A value the frontend does
   * not know is rendered as sent — see `labelFor` in `lib/labels.ts`.
   */
  genders: {
    UNISEX: 'Унисекс',
    WOMEN: 'Женские',
    MEN: 'Мужские',
  },
  scents: {
    AMBER: 'Амбровые',
    AROMATIC: 'Ароматические',
    GOURMAND: 'Гурманские',
    WOODY: 'Древесные',
    GREEN: 'Зелёные',
    FLORAL: 'Цветочные',
    AQUATIC: 'Морские',
    SPICY: 'Пряные',
    FRESH: 'Свежие',
    SWEET: 'Сладкие',
    FRUITY: 'Фруктовые',
    FOUGERE: 'Фужерные',
    CITRUS: 'Цитрусовые',
    CHYPRE: 'Шипровые',
  },

  catalogue: {
    title: 'Каталог',
    filters: 'Фильтры',
    closeFilters: 'Закрыть фильтры',
    reset: 'Сбросить фильтры',
    /** Names the row of removable tags above the results. */
    activeFilters: 'Активные фильтры',
    /** Prefix of a tag's accessible name: pressing it removes the filter it names. */
    removeFilter: 'Убрать фильтр',
    groups: {
      brand: 'Бренд',
      gender: 'Пол',
      scent: 'Ароматика',
      volume: 'Объём',
      price: 'Цена',
      inStock: 'В наличии',
    },
    priceFrom: 'от',
    priceTo: 'до',
    /** Accessible names for the two price controls: the fields and the slider handles. */
    priceMinLabel: 'Цена от',
    priceMaxLabel: 'Цена до',
    searchBrand: 'Найти бренд',
    searchBrandPlaceholder: 'Поиск',
    ml: 'мл',
    sortBy: 'Сортировка',
    sort: {
      NEWEST: 'Новинки',
      PRICE_ASC: 'Цена ↑',
      PRICE_DESC: 'Цена ↓',
      NAME: 'По названию',
    },
    fromPrice: 'от',
    inStockPlate: 'Нет в наличии',
    /** What cannot be ordered right now, in the middle of a sentence: a volume the quick-add
     *  menu leaves out, and the tail of an unavailable card's accessible name. */
    outOfStockOption: 'нет в наличии',
    /** The hover panel could not read the product; the tile itself still opens. */
    quickAddFailed: 'Объёмы сейчас не загрузились',
    imageAlt: '{name}, {brand}',
    noImage: 'Фотографии пока нет',
    empty: 'Ничего не найдено',
    emptyHint: 'Попробуйте изменить или сбросить фильтры.',
    page: 'Страница {current} из {total}',
    pagination: 'Постраничная навигация каталога',
    prevPage: 'Назад',
    nextPage: 'Вперёд',
  },

  /**
   * Product page (F4). Price/SKU/availability belong to a variant, so the words here are
   * about the choice: volumes, the photo strip, the add-to-cart result.
   */
  product: {
    back: 'Назад в каталог',
    notFoundTitle: 'Товар не найден',
    notFoundHint: 'Возможно, он снят с продажи. Начните с каталога.',
    toCatalogue: 'Смотреть каталог',
    photos: 'Фотографии товара',
    photoCount: '{current} из {total}',
    prevPhoto: 'Предыдущее фото',
    nextPhoto: 'Следующее фото',
    selectPhoto: 'Фото {index}',
    volumeLabel: 'Объём',
    skuLabel: 'Артикул',
    // With the colon in the string, the value starts one space after the label — the same
    // shape on every field, and nothing to remember when a new fact line is added.
    genderLabel: 'Пол:',
    scentsLabel: 'Ароматика:',
    descriptionLabel: 'Описание:',
    noVariants: 'Вариантов сейчас нет',
    add: 'В корзину',
    added: 'Добавлено',
  },

  home: {
    heroKicker: 'Нишевый парфюмерный дом',
    heroText: 'Ароматы, у которых есть характер. Малые тиражи, ручная работа, доставка по Украине.',
    productsTitle: 'Новые поступления',
    noProducts: 'В каталоге пока пусто.',
    toCatalogue: 'Смотреть каталог',
  },

  /**
   * Cart (F5). A line is a variant SKU. Every sum on this page is a display value: the
   * backend prices the order itself.
   */
  cart: {
    title: 'Корзина',
    linesCount: '{count} {form}',
    linesForms: ['позиция', 'позиции', 'позиций'],
    refreshing: 'Обновляем корзину',
    empty: 'Корзина пуста',
    emptyHint: 'Выберите аромат в каталоге — он появится здесь.',
    toCatalogue: 'Смотреть каталог',
    volume: '{volume} мл',
    unitPrice: 'Цена за штуку',
    quantity: 'Количество',
    decrease: 'Уменьшить количество',
    increase: 'Увеличить количество',
    lineTotal: 'Сумма',
    /** The basket at the end of a line is drawn as an icon; this is its name to a screen reader. */
    removeNamed: 'Удалить {name}',
    priceChanged: 'Цена изменилась',
    /** Why a line is marked; the line always stays until the user removes it. */
    reasons: {
      'not-found': 'Товар больше не продаётся',
      'variant-unavailable': 'Этот объём больше недоступен',
      'out-of-stock': 'Нет в наличии',
      error: 'Не удалось проверить наличие',
    },
    excludedFromTotal: 'Не участвует в сумме',
    total: 'Итого',
    totalEstimate: 'Итого, предварительно',
    totalHint: 'Цены и наличие проверяются на складе, сумма может измениться.',
    checkout: 'Оформить заказ',
    checkoutBlocked: 'Удалите недоступные товары, чтобы оформить заказ',
    /** Refused by the store when the order limit of 50 lines is already reached. */
    lineLimitReached: 'В корзине не больше 50 товаров. Удалите лишнее и попробуйте ещё раз.',
  },

  /** Placeholder copy for the F1 shell; each stage replaces its own page. */
  pages: {
    checkout: {
      title: 'Оформление заказа',
      note: 'Оформление заказа — этап F7.',
    },
    order: {
      title: 'Заказ',
      note: 'Страница заказа — этап F8.',
    },
    account: {
      title: 'Кабинет',
      note: 'Профиль, адрес и история заказов — этап F9.',
    },
    notFound: {
      title: 'Страница не найдена',
      note: 'Такой страницы нет. Начните с каталога.',
      toCatalogue: 'Вернуться в каталог',
    },
  },
} as const
