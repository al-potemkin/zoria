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
    /** The only state of a hidden product a customer could ever meet, if one ever did. */
    notOnStorefront: 'Товар снят с продажи',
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
    /** The owner's wording for the two order actions, the stock shortage and the stocktaking. */
    conflict: {
      stock: 'Некоторых товаров недостаточно на складе',
      cancel: 'Отменить заказ уже нельзя.',
      return: 'Запросить возврат сейчас нельзя.',
      onHand: 'Нельзя задать остаток меньше зарезервированного',
      /**
       * The three `409`s of the orders panel (F10c), in the wording the requirements name per
       * operation. They are separate strings because the manager has to know *which* attempt
       * failed and what it changed nothing: each of the three sentences says «the status is not
       * the one you thought», and the answer to that is always the same — re-read the order.
       */
      ship: 'Заказ нельзя отправить в текущем статусе',
      returnConfirm: 'Возврат нельзя подтвердить: статус заказа изменился',
      returnReject: 'Возврат нельзя отклонить: статус заказа изменился',
      /**
       * The two `409`s of the products panel (F10a), both in the words the contract itself uses:
       * `POST /api/products` and `POST …/variants` describe their `409` as "duplicate or already
       * used SKU and volume values", `POST …/activate` as "Product has no active variants". So the
       * sentences `admin-panel-requirements.md` dictates are the spec's, not an invention.
       */
      productCreate: 'Вариант с таким SKU или объёмом уже есть',
      productActivate: 'Нет активных вариантов: сначала активируйте вариант',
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
    quantity: 'Количество',
    decrease: 'Уменьшить количество',
    increase: 'Увеличить количество',
    /** The basket at the end of a line is drawn as an icon; this is its name to a screen reader. */
    removeNamed: 'Удалить {name}',
    priceChanged: 'Цена изменилась',
    /** Why a line is marked; the line always stays until the user removes it. */
    reasons: {
      'not-found': 'Товар больше не продаётся',
      'product-inactive': 'Товар снят с продажи',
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

  /**
   * Order page (F8). The seven status labels below are the whole `status` enum of
   * `OrderResponse`; the module that maps them is `features/orders/order-status.ts`
   * (requirements §1). A status the app has not met keeps its own spelling.
   */
  order: {
    title: 'Заказ',
    /** `201` means created, not paid (AGENTS.md §7). */
    created: 'Заказ создан',
    idLabel: 'Номер заказа',
    statusLabel: 'Статус',
    total: 'Сумма заказа',
    /** What a status the frontend does not know is called: the raw value, in a neutral line. */
    unknownStatus: 'Статус: {status}',
    status: {
      AWAITING_PAYMENT: 'Ожидает оплаты',
      PAID: 'Оплачен',
      SHIPPED: 'Отправлен',
      RETURN_REQUESTED: 'Возврат запрошен',
      RETURN_REJECTED: 'Возврат отклонён',
      RETURNED: 'Возвращён',
      CANCELLED: 'Отменён',
      EXPIRED: 'Срок оплаты истёк',
    },
    /** The owner's wording; the only explanation the frontend is allowed to give. */
    expiresHint: 'Заказ будет отменён, если не оплатить до {date}.',
    refresh: 'Обновить',
    /** Announced while a deliberate refresh is in flight. */
    refreshing: 'Обновляем статус заказа',
    loading: 'Загружаем заказ…',
    notFoundTitle: 'Заказ не найден',
    notFoundHint: 'Проверьте номер заказа или откройте его из списка в кабинете.',
    items: 'Состав заказа',
    /** «2 × 1 500 ₴» — how the line total under it was made. */
    linePrice: '{quantity} × {price}',
    sku: 'Артикул',
    volume: '{volume} мл',
    delivery: 'Доставка',
    recipient: 'Получатель',
    phone: 'Телефон',
    city: 'Город',
    address: 'Адрес',
    cancel: 'Отменить заказ',
    requestReturn: 'Запросить возврат',
    /** Both actions are confirmed first: a click must never decide on its own. */
    confirm: {
      cancelTitle: 'Отменить этот заказ?',
      cancelHint: 'Заказ будет отменён. Вернуть его обратно не получится.',
      returnTitle: 'Запросить возврат?',
      returnHint: 'Менеджер проверит запрос и свяжется с вами.',
      reject: 'Отмена',
    },
    /** Dev builds only: the payment stub, never in a production bundle (requirements §1). */
    devPay: 'Оплатить (тест)',
    devPayHint: 'Тестовая оплата отправлена. Статус обновится через несколько секунд.',
  },

  /**
   * Cabinet (F9). Every field of `ProfileResponse` and `AddressResponse` is optional in the
   * contract, so an empty value is a normal state and is shown as «Не указано», never as a
   * validation failure.
   */
  account: {
    title: 'Кабинет',
    profile: 'Профиль',
    address: 'Адрес доставки',
    history: 'Мои заказы',
    edit: 'Изменить',
    cancelEdit: 'Отменить',
    save: 'Сохранить',
    saving: 'Сохраняем…',
    /** Announced once the PUT came back; the values on screen are the ones the server sent. */
    saved: 'Изменения сохранены',
    fields: {
      firstName: 'Имя',
      lastName: 'Фамилия',
      email: 'Email',
      phone: 'Телефон',
      city: 'Город',
      addressLine: 'Адрес',
      postalCode: 'Индекс',
    },
    /** The contract only says "E.164"; an example is the honest hint. */
    phoneHint: 'В формате +380501234567',
    /** The rule fixed in the requirements: «+» and from 8 to 12 digits. Worded as the checkout
        one because a field message is reserved a single line (see `Input`): the sentence this
      replaced measured 2 lines in the narrowest column the forms build (280px). */
    phoneError: 'Формат: + и 8–12 цифр',
    /** One line, not a title plus a line: the sentence about what to do *is* the empty state
        (owner request). */
    addressEmptyHint: 'Добавьте адрес, чтобы не вводить его при каждом заказе.',
    profileLoading: 'Загружаем профиль…',
    historyLoading: 'Загружаем заказы…',
    /** One line, not a title plus a line (owner request) — and no button: the header already
        carries the way to the catalogue. */
    historyEmptyHint: 'Ваш заказ появится здесь, как только вы его оформите.',
    placedOn: 'Оформлен',
    /** Row of the history list: «6 500 ₴» is what closes the line, the link is the whole row. */
    openOrder: 'Открыть заказ',
    /** The end of what has been read, standing in for the buttons that used to be here: the rest of
        the history arrives by itself when the customer reaches this line (owner request,
        2026-12-04). It says what is happening rather than what to do about it. */
    historyMore: 'Прокрутите ниже — загрузим ещё заказы.',
  },

  /**
   * Этап F10 (`docs/requirements/admin-panel-requirements.md`). Words the three panels share
   * come first; the panel-specific ones sit under `stock` today and under `products` /
   * `orders` when those sub-stages arrive. Statuses and enum labels are NOT here — the panels
   * reuse the same `order.status` labels and the same formatters the storefront uses.
   */
  admin: {
    sectionTitle: 'Управление',
    tabs: {
      label: 'Разделы управления',
      /** Keys are the realm role names, like `order.status` keys are backend status values. */
      PRODUCT_MANAGER: 'Товары',
      INVENTORY_MANAGER: 'Склад',
      ORDER_MANAGER: 'Заказы',
    },
    noAccess: {
      title: 'Нет доступа',
      /** The requirements ask for this sentence here: a role added in Keycloak needs a new sign-in. */
      hint: 'Этот раздел доступен другой роли. Если роль изменили в Keycloak, выйдите и войдите снова.',
      toAccount: 'В личный кабинет',
    },
    /** The panel 404 says «refresh», not only «not found» (requirements, "Errors"). */
    errors: {
      notFound: 'Объект больше не найден. Обновите список.',
    },
    refresh: 'Обновить',
    table: {
      pagination: 'Постраничная навигация',
      page: 'Страница {current} из {total}',
      prevPage: 'Назад',
      nextPage: 'Вперёд',
      size: 'Строк на странице',
      empty: 'Ничего не найдено',
      notSpecified: '—',
    },
    stock: {
      title: 'Склад',
      filter: {
        productId: 'Код товара',
        /** Stands inside the field as the placeholder (owner request, 2026-12-04): it says ID, not
         *  UUID — the manager does not care which flavour of identifier the contract calls it. */
        productIdHint: 'ID товара из каталога',
        apply: 'Показать',
        clear: 'Сбросить фильтр',
      },
      columns: {
        sku: 'Артикул',
        product: 'Товар',
        onHand: 'На складе',
        reserved: 'Забронировано',
        available: 'Доступно',
        updated: 'Обновлено',
        actions: 'Действия',
      },
      /** `available === 0` is said in words: a status is never carried by colour alone. */
      outOfStock: 'Нет в наличии',
      actions: { receive: 'Пополнить', setOnHand: 'Задать остаток' },
      position: { onHand: 'На складе', reserved: 'Забронировано' },
      /** The messages of the one range check (`stock/validators.ts`); {min} / {max} are filled there. */
      range: {
        empty: 'Укажите количество',
        notWhole: 'Целое количество, без дробей и знаков',
        below: 'Не меньше {min}',
        above: 'Не больше {max}',
      },
      receive: {
        title: 'Пополнение остатка',
        hint: 'Сколько единиц приехало. Количество прибавится к текущему.',
        field: 'Количество',
        limit: 'Целое от 1 до 1 000 000',
        confirm: 'Принять',
      },
      setOnHand: {
        title: 'Сверка остатка',
        hint: 'Заменит текущее количество — так считают результат инвентаризации.',
        field: 'Новый остаток',
        /**
         * Two sentences share one place and one line of the layout: the limit while the number is
         * normal, the reduction in red the moment the new amount is smaller (owner request,
         * 2026-12-04: the warning stood under the form as a block of its own, and jumped the page).
         * The second confirmation stays — that one is a click, not a line of text.
         */
        limit: 'Целое от 0 до 10 000 000',
        reduceHint: 'Остаток уменьшится: было {from}, станет {to}.',
        confirm: 'Сохранить',
        reduceConfirm: 'Подтвердить уменьшение',
      },
      notice: { saved: 'Остаток обновлён' },
      /** Empty list and `404` both point at the same delay (requirements, "Stock Panel"). */
      emptyHint: 'Строка нового товара появляется на складе с задержкой — обновите список через несколько секунд.',
    },

    /**
     * F10c, the orders panel. The status **labels** are not here — they are `strings.order.status`,
     * the one module that says what a status means, which the requirements name explicitly
     * ("Labels are the same as the customer sees on the order page").
     */
    orders: {
      title: 'Заказы',
      filter: {
        status: 'Статус',
        /** The choice that means no filter at all; the URL stays clean when it is picked. */
        all: 'Все',
      },
      columns: {
        id: 'Номер заказа',
        createdAt: 'Создан',
        status: 'Статус',
        total: 'Сумма',
        /** Printed only where a deadline still means something (requirements, "Orders Panel"). */
        expiresAt: 'Срок оплаты',
        actions: 'Действия',
      },
      actions: {
        /** The way into the order from the list; the actions themselves live in the card. */
        details: 'Подробнее',
        /** One word (owner request, 2026-12-04): the dialog under it already says what happens. */
        ship: 'Отправить',
        confirmReturn: 'Подтвердить возврат',
        rejectReturn: 'Отклонить возврат',
        /** The primary button of the question stage: the manager is not naming the action again, they are agreeing to it. */
        confirm: 'Подтвердить',
        cancel: 'Отмена',
        close: 'Закрыть',
      },
      /**
       * The question the manager answers before the request goes out, one sentence per operation,
       * in the requirements' own words. A decision that ends an order is never a single click.
       */
      questions: {
        ship: 'Заказ будет помечен как отправленный, клиент увидит статус «Отправлен».',
        confirmReturn: 'Возврат будет подтверждён, товар вернётся на склад.',
        rejectReturn: 'Запрос на возврат будет отклонён. Решение окончательное: заказ останется без возврата.',
      },
      details: {
        /** The number of the order stands next to this word in a font of its own (see `titleNote`
         *  of `ConfirmDialog`): a UUID set in serif at 28px reads like a headline nobody can spell
         *  back over the phone. */
        title: 'Заказ',
        loading: 'Читаем заказ…',
        /** A UUID nobody reads out loud; it is here for a support conversation, not for skimming. */
        buyer: 'Покупатель',
        delivery: 'Доставка',
        items: 'Состав заказа',
        item: {
          sku: 'Артикул',
          productId: 'Код товара',
          price: 'Цена',
          quantity: 'Кол-во',
          total: 'Сумма',
        },
        volume: '{ml} мл',
        recipient: 'Получатель',
        phone: 'Телефон',
        city: 'Город',
        address: 'Адрес',
      },
      /** What changed, in the manager's own words, after the dialog closed. */
      notice: {
        ship: 'Заказ помечен как отправленный',
        returnConfirmed: 'Возврат подтверждён',
        /**
         * Not «Возврат отклонён»: those are the words of the status itself, which this same card
         * prints a few lines above. What the manager ended is the request, and the sentence about it
         * has to be told apart from the status it produced — on screen, and in a test that looks for
         * one of the two.
         */
        returnRejected: 'Запрос на возврат отклонён',
      },
      /**
       * The row said one status, the order said another by the time it was read: somebody else
       * decided this order while the dialog was opening. The sentence is the whole answer — the
       * card underneath already shows the status the backend reports now, and nothing was sent.
       */
      stale: 'Статус заказа уже изменился — действие не отправлено.',
    },

    /**
     * F10a, the products panel — **this build**: the list, create, activate, hide. Editing the
     * general fields, adding a variant and changing a price or a variant's flag are the other half
     * of the document and are not in the code yet, so nothing here names them.
     *
     * The status **labels** of a product («Активен» / «Скрыт») are not order statuses and do not come
     * from `features/orders/order-status.ts`: one flag, two words, on this screen only.
     */
    products: {
      title: 'Товары',
      add: 'Добавить товар',
      /** The empty list is a call to action, not a dead end (requirements, "Products Panel"). */
      empty: 'В каталоге ещё нет товаров.',
      status: {
        active: 'Активен',
        hidden: 'Скрыт',
        /** `active` is absent from a customer's row; a manager's row carries it. Never a guess. */
        unknown: '—',
      },
      columns: {
        /** Names the column for a screen reader; a thumbnail of a perfume needs no caption of its own. */
        image: 'Фото',
        name: 'Название',
        brand: 'Бренд',
        gender: 'Пол',
        status: 'Статус',
        variants: 'Варианты',
        updated: 'Обновлён',
        actions: 'Действия',
      },
      actions: {
        /** Activation now asks the same question «Скрыть» asks (owner request, 2026-12-04): both
         *  buttons change what the storefront sees, so both are confirmed in the same way. */
        activate: 'Активировать',
        hide: 'Скрыть',
        /** The read-only record behind a row: the variants, the description, the date. */
        card: 'Карточка',
        /** Opens the card of one variant: its price and flag are the only writable thing about it. */
        editVariant: 'Изменить',
      },
      /** Soft delete, in the document's own words: nothing is destroyed, activation gives it back. */
      questions: {
        hide: 'Товар пропадёт с витрины. Вернуть можно активацией.',
        activate: 'Товар снова появится с витрины. Убрать можно кнопкой «Скрыть».',
      },
      notice: {
        activated: 'Товар активирован',
        hidden: 'Товар скрыт с витрины',
        created: 'Товар создан',
        /** `PUT` answered `200`: the fields of this perfume are what the manager just wrote (owner
         *  request, 2026-12-04). The card says it, because the card is what stays on the screen. */
        updated: 'Изменения сохранены',
        /**
         * Shown after `201` **only when the answer says `active: false`** (the document promises a
         * new product is hidden; the contract never states what `active` is on creation, so the
         * response decides and this sentence cannot contradict it).
         */
        createdHidden: 'Товар скрыт. Пополните остатки и активируйте',
      },
      /** The two numbers of the «Варианты» column. Both are rendered, never computed from each other. */
      variants: {
        activeOf: '{active} из {total} активных',
        total: '{total} шт',
        /** The same cell's second line: the volumes the list sent, in the order it sent them. */
        volumes: '{volumes} мл',
        volume: '{ml} мл',
      },

      /**
       * The read-only card a row opens. It repeats nothing that already has a word here: its field
       * names are the `form.*` labels (a field is the same field in a form and in a record), its
       * variant headers are `form.variant.*`, an absent value is `table.notSpecified`.
       */
      card: {
        /** Only when the product arrived without a name — otherwise the name *is* the title. */
        fallbackTitle: 'Карточка товара',
        /**
         * Not `common.cancel`: the card is not a question, and a button saying «Отмена» under a record
         * nobody was asked to decide about is the wrong word in the manager's way out.
         */
        close: 'Закрыть',
        /** The way into `PUT /api/products/{id}`. Not the bare «Изменить» the variant rows use: this
         *  window holds one button per volume and every one of them changes something, so the word for
         *  changing the *perfume* has to stand out of them — on screen, and when it is read aloud. */
        edit: 'Изменить товар',
      },

      form: {
        title: 'Новый товар',
        /** The same form opened on a product that exists (owner request, 2026-12-04). One word of
         *  difference in the heading is enough: the fields, the order and the limits are the same, and
         *  pretending otherwise would invite two forms to disagree. */
        editTitle: 'Редактировать товар',
        /** The create button says what appears from this form; this one says what ends it. Two
         *  words, and a test that looks for the wrong one is a bug in the test, not in the form. */
        editConfirm: 'Сохранить',
        name: 'Название',
        brand: 'Бренд',
        description: 'Описание',
        /**
         * The limit of a text field, said before anything is typed (requirements, "Product form":
         * "hints show the limits"). Filled from `productLimits` by the form, so the sentence a manager
         * reads and the rule the schema applies are one number.
         */
        limit: 'Не больше {max} символов',
        gender: 'Пол',
        scents: 'Тип аромата',
        mainImage: 'Основное фото',
        /** A link, not a file: the storefront renders the URL the API gives it (AGENTS.md §5). How
         *  long a URL may be is not said to the manager (owner request, 2026-12-04): a link is
         *  either accepted or named by the error the server sends back. */
        linkHint: 'Ссылка (URL)',
        /** A broken preview warns; it never blocks the save (requirements, "Product form"). */
        imageWarning: 'Фото не загрузилось. Сохранить можно, товар будет без картинки.',
        gallery: 'Галерея',
        galleryAdd: 'Добавить ссылку',
        galleryItem: 'Ссылка {n}',
        moveUp: 'Выше',
        moveDown: 'Ниже',
        remove: 'Убрать',
        variants: 'Варианты',
        variantsAdd: 'Добавить вариант',
        /** Stands where the variant rows stand in the edit form (owner request, 2026-12-04): this
         *  request carries no variants, and a manager who looks for the volumes must be told where
         *  they are rather than left to wonder whether the form lost them. */
        variantsInCard: 'Объёмы, цены и доступность меняются в карточке товара.',
        /** Says what a generated article is made of, and keeps the contract's rule on the same line:
         *  an article and a volume are not editable once the variant exists. */
        variantsHint: 'Артикул создаётся из бренда, названия и объёма. После создания он не меняется.',
        priceHint: 'Цена применится только к новым заказам.',
        variant: { sku: 'Артикул', volume: 'Объём, мл', price: 'Цена, ₴', active: 'Активен' },
        /**
         * The card of one variant, opened by «Изменить» in the product card (owner request,
         * 2026-12-04: variant updates). Only the price and the flag are writable — the contract has
         * no other word — so the article and the volume are shown and not sent. The last sentence is
         * the rule of the requirements: switching off the last active variant hides the product, and
         * the dialog has to warn before anything goes out.
         */
        variantEdit: {
          title: 'Изменить вариант',
          hint: 'Цена применится только к новым заказам.',
          confirm: 'Сохранить',
          lastActive: 'Это последний активный вариант: с этим решением товар уйдёт с витрины.',
          /** The contract has no operation that moves a volume: the article of a variant *is* the key
           *  its warehouse stock hangs on. So the dialog says what it cannot do and names the way that
           *  can (owner request, 2026-12-04). */
          volumeHint: 'Объём изменить нельзя: добавьте новый вариант с другим объёмом.',
        },
        /**
         * A variant added to a product that already exists. Its article arrives generated from the
         * brand, the name and the volume, exactly as in the create form. The sentence under the
         * fields is a business rule: a new variant has no stock yet, and its row on the warehouse
         * arrives with a delay.
         */
        variantAdd: {
          title: 'Новый вариант',
          confirm: 'Добавить',
          /** Said above the box rather than in a tooltip: whether to trust the generated article is a
           *  decision the manager makes here, not after the button. */
          skuHint: 'Создаётся из бренда, названия и объёма. Можно переписать.',
          stockHint: 'Остаток появится на складе с задержкой: сначала вариант будет «Нет в наличии».',
        },
        /**
         * Accessible names of the row controls. An icon button's accessible name is all a keyboard user
         * hears when it is reached, so «Выше» alone is not enough — it has to say what moves.
         */
        aria: {
          moveUp: 'Переместить ссылку выше',
          moveDown: 'Переместить ссылку ниже',
          removeImage: 'Убрать ссылку из галереи',
          removeVariant: 'Убрать вариант',
        },
        submit: 'Сохранить товар',
        cancel: 'Отменить',
        /** `400 errors[]` we cannot match to a field land here rather than vanish. */
        otherErrors: 'Проверьте заполнение формы',

        errors: {
          required: 'Заполните это поле',
          tooLong: 'Не больше {max} символов',
          scentsMin: 'Выберите хотя бы один тип аромата',
          variantsMin: 'Добавьте хотя бы один вариант',
          variantsMax: 'Не больше {max} вариантов',
          skuPattern: 'Только латинские буквы, цифры и . _ -',
          volumeWhole: 'Целое число больше 0',
          priceMin: 'Не меньше 0,01',
          duplicateSku: 'Такой артикул уже есть в этом товаре',
          duplicateVolume: 'Такой объём уже есть в этом товаре',
          duplicateLink: 'Такая ссылка уже есть в галерее',
        },
      },
    },
  },

  /** Этап F7. Отправка — «Оформить заказ»; оплаты на checkout нет (domain rule). */
  checkout: {
    title: 'Оформление заказа',
    stepsLabel: 'Шаги оформления',
    stepCart: 'Состав',
    stepDelivery: 'Доставка',
    stepConfirm: 'Подтверждение',
    backToCart: 'Вернуться в корзину',
    toConfirm: 'Продолжить',
    back: 'Назад',
    edit: 'Изменить',
    submit: 'Оформить заказ',
    submitting: 'Отправляем заказ…',
    itemsTitle: 'Состав заказа',
    deliveryTitle: 'Доставка',
    loadingFields: 'Загружаем данные из профиля…',
    quantity: 'Кол-во',
    fields: {
      recipientName: 'Имя получателя',
      recipientPhone: 'Телефон',
      city: 'Город',
      address: 'Адрес',
    },
    /** Inside the box, not under it: it leaves when the customer types (see `DeliveryFields`). */
    placeholders: {
      recipientPhone: '+380501234567',
    },
    errors: {
      required: 'Заполните это поле',
      /**
       * One line, everywhere the form can be: the message slot under a field is reserved for a
       * single line, so a sentence that wraps would push the fields below it down (owner
       * request). Measured in the built app at the app's own font: this sentence is 161px, the
       * longest text plus the example was 351px and wrapped in every column the delivery grid
       * can build (narrowest 278px). The example itself lives in the empty box above.
       */
      phone: 'Формат: +380 и 9 цифр',
    },
    updated: {
      title: 'Состав или цены обновились',
      hint: 'Перед отправкой мы сверили позиции с backend. Сверьте суммы и подтвердите заказ.',
    },
    blocked: {
      title: 'Часть товаров недоступна',
      hint: 'Удалите недоступные позиции в корзине, чтобы оформить заказ.',
      toCart: 'Открыть корзину',
    },
    failed: {
      title: 'Заказ не создан',
      stockHint: 'Проверьте корзину: каких-то позиций могло не хватить. Корзина и форма сохранены.',
      formHint: 'Проверьте выделенные поля.',
      authHint: 'Войдите снова и повторите отправку.',
    },
  },

  /** Copy of the F1 shell; each stage replaces its own page. */
  pages: {
    notFound: {
      title: 'Страница не найдена',
      note: 'Такой страницы нет. Начните с каталога.',
      toCatalogue: 'Вернуться в каталог',
    },
  },
} as const
