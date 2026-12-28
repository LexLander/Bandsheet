export const locales = ['en', 'uk', 'ru'] as const

export type StaticLocale = (typeof locales)[number]
export type Locale = string

type TranslationTree = {
  app: {
    menu: string
    account: string
    main: string
    administration: string
    logout: string
    verifyDevice: string
    setlistsongAdmin: string
    nav: {
      overview: string
      groups: string
      library: string
      setlists: string
      events: string
      profile: string
      settings: string
      users: string
      plans: string
      languages: string
      logs: string
      adminPanel: string
    }
    openMenu: string
    closeMenu: string
    close: string
  }
  lang: {
    label: string
    uk: string
    ru: string
    en: string
  }
  dashboard: {
    greeting: string
    myGroups: string
    library: string
    mySongs: string
    libraryPreparing: string
    events: string
    concerts: string
    profile: string
    settings: string
    upcomingEvents: string
    noEvents: string
    createGroup: string
    active: string
    groups: (n: number) => string
  }
  events: {
    back: string
    noSetlist: string
    setlist: string
    statusDraft: string
    statusActive: string
    statusArchived: string
    key: string
    noDate: string
    noVenue: string
  }
  songCore: {
    signIn: string
    loading: string
    syncing: string
    synced: string
    offline: string
    error: string
    waiting: string
    rejected: string
    hide: string
  }
  songLibrary: {
    title: string
    search: string
    show: string
    all: string
    personal: string
    public: string
    archived: string
    empty: string
    notFound: string
    more: string
    newSong: string
    name: string
    saveTo: string
    create: string
    importSongs: string
    proposals: string
    otherProposals: string
    back: string
    missing: string
    view: string
    edit: string
    print: string
    printNow: string
    stage: string
    exitStage: string
    version: string
    capo: string
    asVersion: string
    chords: string
    remove: string
    removeConfirm: string
    oldLibrary: string
  }
  setlistsPage: {
    title: string
    group: string
    newSetlist: string
    placeholder: string
    create: string
    upcoming: string
    past: string
    empty: string
    noGroups: string
    back: string
    missing: string
    oldEvents: string
  }
  songEditor: {
    key: string
    tempo: string
    timeSignature: string
    capo: string
    required: string
    capoHint: string
    publish: string
    saveChanges: string
    saveDraft: string
    suggest: string
    statusDraft: string
    statusPublished: string
    statusArchived: string
    errors: string
    warnings: string
    notPublished: string
    dismiss: string
    missing_key: string
    missing_tempo: string
    missing_time_signature: string
    unknown_chord: string
    empty_section: string
    arrangement_missing_section: string
    empty_body: string
  }
  songUrlImport: {
    link: string
    load: string
    loading: string
    unauthorized: string
    plan: string
    unsupported_site: string
    not_found: string
    unavailable: string
    too_large: string
    no_song: string
  }
  songImport: {
    paste: string
    pasteHint: string
    addText: string
    files: string
    group: string
    personal: string
    title: string
    authors: string
    language: string
    key: string
    confirmKey: string
    keyUnconfirmed: string
    flatB: string
    capoShapes: string
    timeConflict: string
    unknown: string
    text: string
    duplicateTitle: string
    duplicateLine: string
    identical: string
    asVersion: string
    asSong: string
    remove: string
    save: string
    undecided: string
    needTitle: string
    saved: string
    failed: string
    versionKey: string
    unsupported: string
    damaged: string
    too_large: string
    empty: string
  }
  songVersions: {
    versions: string
    original: string
    translation: string
    arrangement: string
    language: string
    kind: string
    label: string
    labelHint: string
    key: string
    createFromCurrent: string
    create: string
    attachSong: string
    attachHint: string
    attach: string
    song: string
    showOriginal: string
    missingSections: string
    saveInKey: string
    remove: string
    removeConfirm: string
  }
  songMedia: {
    title: string
    empty: string
    add: string
    suggest: string
    save: string
    edit: string
    cancel: string
    remove: string
    removeConfirm: string
    open: string
    kind: string
    name: string
    link: string
    folder: string
    file: string
    version: string
    allVersions: string
    key: string
    tempo: string
    asSong: string
    stems: string
    stemsHint: string
    megabytes: string
    uploading: string
    needsNetwork: string
    otherKey: string
    otherTempo: string
    badLink: string
    needSource: string
    badKey: string
    badTempo: string
    file_type: string
    file_size: string
    file_empty: string
    reference: string
    audio: string
    video: string
    multitrack: string
    sheet: string
    click: string
  }
  arrangement: {
    title: string
    asText: string
    add: string
    earlier: string
    later: string
    remove: string
    missing: string
  }
  setlistEditor: {
    name: string
    date: string
    leader: string
    status: string
    draft: string
    ready: string
    done: string
    noSongs: string
    addSong: string
    searchHint: string
    notFound: string
    songMissing: string
    moveUp: string
    moveDown: string
    settings: string
    remove: string
    lastTime: string
    version: string
    key: string
    tempo: string
    asSong: string
    noKey: string
    note: string
    noteHint: string
    segue: string
    order: string
    media: string
    otherKey: string
    memberHint: string
    needsNetwork: string
    view_edit: string
    view_rehearsal: string
    view_print: string
    stage: string
    print: string
    copy: string
    removeSetlist: string
    removeConfirm: string
  }
  stage: {
    song: string
    settings: string
    wholeSong: string
    bySections: string
    transpose: string
    capo: string
    textSize: string
    metronome: string
    metronomeOn: string
    metronomeOff: string
    nextSong: string
    segue: string
    empty: string
    midiConnect: string
    midiRelearn: string
    midiPressNext: string
    midiPressPrevious: string
    midiFailed: string
    cancel: string
    exit: string
    offline: string
    loading: string
    linkGone: string
    linkFailed: string
  }
  setlistShare: {
    title: string
    hint: string
    days: string
    create: string
    replace: string
    revoke: string
    copy: string
    copied: string
    until: string
    expired: string
    needsNetwork: string
    confirmReplace: string
    confirmRevoke: string
  }
  songView: {
    key: string
    tempo: string
    timeSignature: string
    capo: string
    chordShapes: string
    semitoneDown: string
    semitoneUp: string
    textSmaller: string
    textLarger: string
    previousSection: string
    nextSection: string
    next: string
    verse: string
    chorus: string
    bridge: string
    intro: string
    interlude: string
    outro: string
  }
  songProposals: {
    title: string
    empty: string
    accept: string
    reject: string
    memberEdit: string
    offlineConflict: string
    newRecord: string
    waiting: string
    before: string
    after: string
    needsNetwork: string
  }
  library: {
    title: string
    searchPlaceholder: string
    searchButton: string
    searchResults: string
    noResults: string
    addToLibrary: string
    added: string
    adding: string
    remove: string
    removing: string
    addFailed: string
    removeFailed: string
    myLibrary: string
    empty: string
    emptyHint: string
    songKey: string
    songBpm: string
  }
  profile: {
    title: string
    subtitle: string
    email: string
    bio: string
    interfaceSettings: string
    theme: string
    themeSystem: string
    themeLight: string
    themeDark: string
    compactView: string
    showTimestamps: string
    save: string
    saving: string
    saved: string
    loading: string
  }
  groups: {
    title: string
    create: string
    noGroups: string
    createFirst: string
    back: string
    newTitle: string
    groupName: string
    groupNamePlaceholder: string
    creating: string
    createSubmit: string
    members: string
    membersCount: (n: number) => string
    unknownUser: string
    inviteTitle: string
    pendingTitle: string
    roles: {
      leader: string
      deputy: string
      switcher: string
      member: string
    }
    invite: {
      searchPlaceholder: string
      noName: string
      noUsersFound: string
      chooseUser: string
      sent: string
      sending: string
      send: string
      cancel: string
      cancelling: string
      cancelConfirm: string
    }
  }
  auth: {
    subtitle: string
    updatePasswordTitle: string
    newPassword: string
    confirmPassword: string
    savePassword: string
    savingPassword: string
    passwordTooShort: string
    passwordsDoNotMatch: string
    loginTitle: string
    passwordUpdated: string
    invalidLink: string
    accountBlocked: string
    passwordLabel: string
    forgotPassword: string
    loginSubmitting: string
    loginSubmit: string
    noAccount: string
    registerLink: string
    registerTitle: string
    nameLabel: string
    namePlaceholder: string
    passwordPlaceholder: string
    registerSubmitting: string
    registerSubmit: string
    registerDuplicateEmail: string
    hasAccount: string
    loginLink: string
    forgotTitle: string
    forgotDescription: string
    forgotSent: string
    forgotSubmitting: string
    forgotSubmit: string
    backToLogin: string
    checkEmailTitle: string
    checkEmailDescription: string
    checkEmailConfirmed: string
    resetTitle: string
    resetDescription: string
    resetPlaceholder: string
    resetConfirmLabel: string
    resetConfirmPlaceholder: string
    resetSubmitting: string
    resetSubmit: string
  }
  errors: {
    appLoadFailed: string
    appRetry: string
    authFailed: string
    authRetry: string
    adminFailed: string
    adminRefresh: string
  }
  admin: {
    layout: {
      panelTitle: string
      signedInAs: string
      defaultActorName: string
    }
    users: {
      tableUser: string
      tableRole: string
      tableStatus: string
      tableActions: string
      noName: string
      noEmail: string
      roleRootAdmin: string
      roleAdmin: string
      roleUser: string
      statusBlacklisted: string
      statusBlocked: string
      statusActive: string
      open: string
      back: string
      backToUsers: string
      notFound: string
      blockedReason: string
      blacklistedReason: string
    }
    verifyDevice: {
      title: string
      description: string
      codePlaceholder: string
      submit: string
      errors: {
        invalidCode: string
        config: string
        deviceSaveFailed: string
        fallback: string
      }
    }
    createAdmin: {
      title: string
      namePlaceholder: string
      passwordPlaceholder: string
      submit: string
      submitting: string
      success: string
      unknownError: string
    }
    userActions: {
      unknownError: string
      blockReason: string
      block: string
      unblock: string
      blacklistReason: string
      blacklist: string
      hardDelete: string
      removeAdmin: string
      blocked: string
      unblocked: string
      blacklisted: string
      deleted: string
      adminRemoved: string
    }
    userGroups: {
      createdGroups: string
      noCreatedGroups: string
      memberGroups: string
      noMemberGroups: string
      leader: string
      rolePrefix: string
      openAsApp: string
      noName: string
      noEmail: string
    }
    i18n: {
      pageTitle: string
      pageDescription: string
      fallbackSuccess: string
      fallbackError: string
      loadingLanguages: string
      loadingMatrix: string
      loadingAudit: string
      importExportTitle: string
      exportJson: string
      importJson: string
      auditTitle: string
      noAudit: string
      addLanguage: string
      saveLanguage: string
      noLanguages: string
      enabled: string
      disabled: string
      defaultLanguage: string
      systemLanguage: string
      disable: string
      enable: string
      delete: string
      bootstrapCatalog: string
      coverageLabel: string
      generateDrafts: string
      selectAll: string
      selectedRows: string
      targetLanguage: string
      disableSelected: string
      deleteSelected: string
      englishShort: string
      ukrainianShort: string
      russianShort: string
      addVariable: string
      variableDescriptionPlaceholder: string
      sourceTextPlaceholder: string
      saveVariable: string
      saveSource: string
      matrixTitle: string
      noVariables: string
      noDescription: string
      variableEnabled: string
      variableDisabled: string
      translationEnabled: string
      translationDisabled: string
      translationMissing: string
      enterTranslation: string
      save: string
      statusDraft: string
      statusNeedsReview: string
      statusPublished: string
      providerLabel: string
      disableTranslation: string
      enableTranslation: string
      deleteTranslation: string
    }
    languages: {
      title: string
      searchPlaceholder: string
      addBtn: string
      selected: string
      translate: string
      enable: string
      disable: string
      delete: string
      translateTitle: string
      emptyOnly: string
      emptyOnlyHint: string
      allValues: string
      allValuesHint: string
      cancel: string
      source: string
      system: string
      enabled: string
      disabled: string
      matrixTitle: string
      notFilled: string
      filterAll: string
      filterEmpty: string
      columnLanguage: string
      columnCode: string
      columnStatus: string
      columnCoverage: string
      columnKey: string
      columnEnglish: string
    }
    settings: {
      title: string
      description: string
      menuSite: string
      menuAccess: string
      menuIntegrations: string
      general: string
      contacts: string
      registration: string
      maintenance: string
      aiTranslation: string
      appName: string
      appSlogan: string
      contactEmail: string
      privacyUrl: string
      termsUrl: string
      allowRegistration: string
      allowRegistrationHint: string
      enableMaintenance: string
      enableMaintenanceHint: string
      maintenanceWarning: string
      maintenanceTitle: string
      maintenanceMessage: string
      maintenanceEta: string
      maintenanceEtaPlaceholder: string
      preview: string
      aiProvider: string
      aiApiKey: string
      providerAnthropic: string
      providerOpenai: string
      aiHint: string
      verify: string
      verifyValid: string
      verifyInvalid: string
      show: string
      hide: string
      currentKey: string
      save: string
      saved: string
    }
    plans: {
      title: string
      description: string
      navLabel: string
      tableSort: string
      tableName: string
      tablePrice: string
      tableYearlyPrice: string
      tableFree: string
      tableActive: string
      tableTrialDays: string
      tableActions: string
      limitsSectionTitle: string
      featuresSectionTitle: string
      createTitle: string
      editTitle: string
      fieldName: string
      fieldDescription: string
      fieldPriceMonthly: string
      fieldPriceYearly: string
      fieldFirstMonthPrice: string
      fieldTrialDays: string
      fieldSortOrder: string
      fieldIsActive: string
      fieldIsFreePlan: string
      limitInfinite: string
      save: string
      saving: string
      create: string
      creating: string
      delete: string
      deleteConfirm: string
      successCreated: string
      successUpdated: string
      successDeleted: string
      errorLoad: string
      cannotDeleteFree: string
      cannotDeleteHasUsers: string
      valueInfiniteHint: string
      unknownError: string
    }
  }
}

export const translations: Record<StaticLocale, TranslationTree> = {
  uk: {
    app: {
      menu: 'Меню',
      account: 'Акаунт',
      main: 'Головне',
      administration: 'Адміністрування',
      logout: 'Завершити сеанс',
      verifyDevice: 'Підтвердити пристрій',
      setlistsongAdmin: 'BandSheet Admin',
      nav: {
        overview: 'Огляд',
        groups: 'Групи',
        library: 'Бібліотека',
        setlists: 'Сетлисти',
        events: 'Події',
        profile: 'Профіль',
        settings: 'Налаштування сайту',
        users: 'Користувачі',
        plans: 'Тарифні плани',
        languages: 'Мови і переклади',
        logs: 'Логи',
        adminPanel: 'Адмін-панель',
      },
      openMenu: 'Відкрити меню',
      closeMenu: 'Закрити меню',
      close: 'Закрити',
    },
    lang: {
      label: 'Мова',
      uk: 'Українська',
      ru: 'Русский',
      en: 'English',
    },
    dashboard: {
      greeting: 'Привіт,',
      myGroups: 'Мої групи',
      library: 'Бібліотека',
      mySongs: 'Мої пісні',
      libraryPreparing:
        'Інструменти бібліотеки готуються. Ви вже можете керувати групами та подіями.',
      events: 'Події',
      concerts: 'Концерти',
      profile: 'Профіль',
      settings: 'Налаштування',
      upcomingEvents: 'Найближчі сетлисти',
      noEvents: 'Активних подій поки немає',
      createGroup: 'Створити групу →',
      active: 'Активна',
      groups: (n) => `${n} груп`,
    },
    events: {
      back: '← Події',
      noSetlist: 'Сетліст ще не сформовано',
      setlist: 'Сетліст',
      statusDraft: 'Чернетка',
      statusActive: 'Активна',
      statusArchived: 'Архів',
      key: 'Тональність',
      noDate: 'Дата не вказана',
      noVenue: 'Місце не вказано',
    },
    songCore: {
      signIn: 'Спершу увійдіть у застосунок.',
      loading: 'Завантаження…',
      syncing: 'Синхронізація…',
      synced: 'Синхронізовано',
      offline: 'Без мережі, правки зберігаються на пристрої',
      error: 'Помилка синхронізації, буде повтор',
      waiting: 'Чекають надсилання',
      rejected: 'Сервер відхилив правку',
      hide: 'Сховати',
    },
    songLibrary: {
      title: 'Пісні',
      search: 'Пошук',
      show: 'Показати',
      all: 'Усі пісні',
      personal: 'Особисті',
      public: 'Спільна бібліотека',
      archived: 'Архів',
      empty: 'Пісень ще немає. Створіть першу або імпортуйте готові.',
      notFound: 'Нічого не знайдено',
      more: 'Показати ще',
      newSong: 'Нова пісня',
      name: 'Назва пісні',
      saveTo: 'Куди зберегти',
      create: 'Створити',
      importSongs: 'Імпорт пісень',
      proposals: 'Є пропозиції',
      otherProposals: 'Пропозиції щодо нових і видалених пісень',
      back: 'До списку пісень',
      missing: 'Пісню видалено або вона недоступна',
      view: 'Перегляд',
      edit: 'Правити',
      print: 'Друк',
      printNow: 'Друкувати',
      stage: 'Сцена',
      exitStage: 'Вийти',
      version: 'Версія',
      capo: 'Каподастр',
      asVersion: 'як у версії',
      chords: 'Акорди',
      remove: 'Видалити пісню',
      removeConfirm: 'Видалити «{title}»?',
      oldLibrary: 'Мої пісні зі старої бібліотеки',
    },
    setlistsPage: {
      title: 'Сетлисти',
      group: 'Група',
      newSetlist: 'Новий сетлист',
      placeholder: 'Служіння або репетиція',
      create: 'Створити',
      upcoming: 'Майбутні',
      past: 'Історія',
      empty: 'Майбутніх сетлистів немає',
      noGroups: 'Сетлисти створюють для групи. Спершу створіть групу або прийміть запрошення.',
      back: 'До всіх сетлистів',
      missing: 'Сетлист видалено або він недоступний',
      oldEvents: 'Попередні події',
    },
    songEditor: {
      key: 'Тональність',
      tempo: 'Темп',
      timeSignature: 'Розмір',
      capo: 'Каподастр',
      required: "обов'язково",
      capoHint: 'вкажіть лад, 0 — без каподастра',
      publish: 'Опублікувати',
      saveChanges: 'Зберегти зміни',
      saveDraft: 'Зберегти чернетку',
      suggest: 'Запропонувати правку',
      statusDraft: 'Чернетка',
      statusPublished: 'Опубліковано',
      statusArchived: 'В архіві',
      errors: 'Щоб опублікувати, виправте',
      warnings: 'Варто перевірити',
      notPublished: 'Сервер залишив пісню чернеткою',
      dismiss: 'Зрозуміло',
      missing_key: 'Вкажіть тональність, наприклад D або F#m',
      missing_tempo: 'Вкажіть темп від 20 до 300',
      missing_time_signature: 'Вкажіть розмір, наприклад 4/4',
      unknown_chord: 'Невідомий акорд',
      empty_section: 'Порожня секція',
      arrangement_missing_section: 'У порядку виконання є секція, якої немає в тексті',
      empty_body: 'Додайте текст пісні',
    },
    songUrlImport: {
      link: 'Посилання на сторінку пісні',
      load: 'Завантажити',
      loading: 'Завантаження…',
      unauthorized: 'Спершу увійдіть у застосунок',
      plan: 'Імпорт за посиланням доступний у платних тарифах. Текст пісні можна безкоштовно вставити вище.',
      unsupported_site: 'Підтримуються лише сторінки пісень із сайтів: {sites}',
      not_found: 'Такої сторінки немає',
      unavailable: 'Сайт не відповів. Спробуйте пізніше або вставте текст пісні вище.',
      too_large: 'Сторінка завелика',
      no_song: 'На сторінці не знайдено тексту з акордами. Скопіюйте його й вставте вище.',
    },
    songImport: {
      paste: 'Вставте текст пісні',
      pasteHint: 'Акорди над текстом або ChordPro',
      addText: 'Розібрати текст',
      files: 'Файли .docx, .cho, .txt або .zip',
      group: 'Куди зберегти',
      personal: 'Особисті пісні',
      title: 'Назва',
      authors: 'Автори',
      language: 'Мова',
      key: 'Тональність',
      confirmKey: 'Підтвердити тональність {key}',
      keyUnconfirmed: 'Тональність не підтверджено, її можна вказати пізніше',
      flatB: 'B у цьому файлі означає сі-бемоль (німецький запис)',
      capoShapes: 'Акорди записано для каподастра на {capo} ладу, перерахувати у звучання',
      timeConflict: 'У тексті вказано два розміри. Який правильний?',
      unknown: 'Невідомі акорди',
      text: 'Текст ChordPro',
      duplicateTitle: 'Вже є пісня з такою назвою: «{title}»',
      duplicateLine: 'Схожий перший рядок у пісні «{title}»',
      identical: 'Текст повністю збігається',
      asVersion: 'Додати як нову версію',
      asSong: 'Зберегти окремою піснею',
      remove: 'Прибрати зі списку',
      save: 'Зберегти чернетки ({count})',
      undecided: 'Вирішіть, що робити з дублікатами: {count}',
      needTitle: 'Вкажіть назву',
      saved: 'Збережено: {count}',
      failed: 'Не вдалося зберегти',
      versionKey: 'Без тональності вважатиметься, що версія записана в тональності пісні',
      unsupported: 'цей формат не підтримується',
      damaged: 'файл не вдалося прочитати',
      too_large: 'файл завеликий',
      empty: 'немає тексту пісні',
    },
    songVersions: {
      versions: 'Версії пісні',
      original: 'Оригінал',
      translation: 'Переклад',
      arrangement: 'Аранжування',
      language: 'Мова',
      kind: 'Тип',
      label: 'Назва версії',
      labelHint: 'наприклад, акустика',
      key: 'Тональність тексту',
      createFromCurrent: 'Створити версію з поточної',
      create: 'Створити',
      attachSong: 'Приєднати іншу пісню',
      attachHint:
        'Версії вибраної пісні додадуться сюди, а сама вона перейде в архів. Списки, у яких вона є, не зміняться.',
      attach: 'Приєднати',
      song: 'Пісня',
      showOriginal: 'Показати оригінал поруч',
      missingSections: 'Порівняно з оригіналом бракує секцій',
      saveInKey: 'Зберегти новою версією в {key}',
      remove: 'Видалити версію',
      removeConfirm: 'Видалити цю версію?',
    },
    songMedia: {
      title: 'Медіа',
      empty: 'Файлів і посилань ще немає',
      add: 'Додати медіа',
      suggest: 'Запропонувати',
      save: 'Зберегти',
      edit: 'Змінити',
      cancel: 'Скасувати',
      remove: 'Видалити',
      removeConfirm: 'Видалити «{title}»?',
      open: 'Відкрити',
      kind: 'Тип',
      name: 'Назва',
      link: 'Посилання',
      folder: 'Посилання або шлях до теки',
      file: 'Файл',
      version: 'Версія',
      allVersions: 'для всіх версій',
      key: 'Тональність файлу',
      tempo: 'Темп файлу',
      asSong: 'як у пісні',
      stems: 'Стеми',
      stemsHint: 'ударні, бас, клік, підказки',
      megabytes: 'МБ',
      uploading: 'Завантаження…',
      needsNetwork: 'потрібна мережа',
      otherKey: 'Файл у тональності {file}, а пісня в {song}',
      otherTempo: 'Темп файлу {file}, а пісні {song}',
      badLink: 'Вкажіть посилання, що починається з https://',
      needSource: 'Виберіть файл або вкажіть посилання, що починається з https://',
      badKey: 'Вкажіть тональність, наприклад D або F#m',
      badTempo: 'Вкажіть темп від 20 до 300',
      file_type: 'Такий файл не підходить для цього типу',
      file_size: 'Файл більший за 50 МБ',
      file_empty: 'Файл порожній',
      reference: 'Референс',
      audio: 'Аудіо',
      video: 'Відео',
      multitrack: 'Мультитрек',
      sheet: 'Ноти та схеми',
      click: 'Клік і сигнали',
    },
    arrangement: {
      title: 'Порядок виконання',
      asText: 'Як у тексті',
      add: 'Додати секцію',
      earlier: 'Раніше',
      later: 'Пізніше',
      remove: 'Прибрати',
      missing: 'У тексті немає секцій',
    },
    setlistEditor: {
      name: 'Назва сетлиста',
      date: 'Дата й час',
      leader: 'Ведучий',
      status: 'Статус',
      draft: 'Чернетка',
      ready: 'Готовий',
      done: 'Минув',
      noSongs: 'Пісень ще немає',
      addSong: 'Додати пісню з бібліотеки',
      searchHint: 'Назва, автор або тег',
      notFound: 'Нічого не знайдено',
      songMissing: 'Пісню видалено або вона недоступна',
      moveUp: 'Вище',
      moveDown: 'Нижче',
      settings: 'Налаштування',
      remove: 'Прибрати зі списку',
      lastTime: 'Останній раз',
      version: 'Версія',
      key: 'Тональність служіння',
      tempo: 'Темп служіння',
      asSong: 'Як у пісні',
      noKey: 'У пісні не вказано тональність',
      note: 'Нотатка',
      noteHint: 'наприклад, вступ лише гітара',
      segue: 'Перехід без паузи',
      order: 'Порядок секцій',
      media: 'Медіа',
      otherKey: 'не в {key}',
      memberHint: 'Ваші зміни побачить лідер і вирішить, чи приймати їх.',
      needsNetwork: 'Ім’я завантажиться з мережею',
      view_edit: 'Редагування',
      view_rehearsal: 'Репетиція',
      view_print: 'Друк',
      stage: 'Сцена',
      print: 'Друкувати',
      copy: 'Копіювати сетлист',
      removeSetlist: 'Видалити сетлист',
      removeConfirm: 'Видалити цей сетлист?',
    },
    stage: {
      song: 'Пісня',
      settings: 'Налаштування',
      wholeSong: 'Уся пісня',
      bySections: 'По секціях',
      transpose: 'Транспонування',
      capo: 'Каподастр',
      textSize: 'Розмір тексту',
      metronome: 'Метроном',
      metronomeOn: 'Увімкнути метроном',
      metronomeOff: 'Вимкнути метроном',
      nextSong: 'Наступна пісня',
      segue: 'Без паузи далі',
      empty: 'У сетлисті ще немає пісень',
      midiConnect: 'Підключити MIDI-педаль',
      midiRelearn: 'Змінити кнопки MIDI-педалі',
      midiPressNext: 'Натисніть педаль «вперед»',
      midiPressPrevious: 'Тепер натисніть педаль «назад»',
      midiFailed: 'MIDI недоступне в цьому браузері',
      cancel: 'Скасувати',
      exit: 'До сетлистів',
      offline: 'Без мережі',
      loading: 'Завантаження…',
      linkGone: 'Посилання більше не діє. Попросіть у лідера нове.',
      linkFailed: 'Не вдалося завантажити. Спробуємо ще раз, щойно з’явиться мережа.',
    },
    setlistShare: {
      title: 'Перегляд за QR-кодом',
      hint: 'Хто має це посилання, бачить сетлист із текстами й нотатками без входу, лише для перегляду.',
      days: 'Діє, днів',
      create: 'Створити посилання',
      replace: 'Замінити посилання',
      revoke: 'Відкликати',
      copy: 'Копіювати посилання',
      copied: 'Скопійовано',
      until: 'Діє до',
      expired: 'Строк посилання минув',
      needsNetwork: 'Щоб керувати посиланням, потрібен інтернет',
      confirmReplace: 'Старий QR-код перестане працювати. Замінити?',
      confirmRevoke: 'Гості втратять доступ до сетлиста. Відкликати?',
    },
    songView: {
      key: 'Тональність',
      tempo: 'Темп',
      timeSignature: 'Розмір',
      capo: 'Каподастр',
      chordShapes: 'аплікатура',
      semitoneDown: 'На півтон нижче',
      semitoneUp: 'На півтон вище',
      textSmaller: 'Менший текст',
      textLarger: 'Більший текст',
      previousSection: 'Попередня секція',
      nextSection: 'Наступна секція',
      next: 'Далі',
      verse: 'Куплет',
      chorus: 'Приспів',
      bridge: 'Бридж',
      intro: 'Вступ',
      interlude: 'Програш',
      outro: 'Кінцівка',
    },
    songProposals: {
      title: 'Запропоновані правки',
      empty: 'Немає правок, що чекають на рішення',
      accept: 'Прийняти',
      reject: 'Відхилити',
      memberEdit: 'Пропозиція учасника',
      offlineConflict: 'Розбіжність після роботи без мережі',
      newRecord: 'Новий запис',
      waiting: 'Чекає на рішення лідера',
      before: 'Було',
      after: 'Стане',
      needsNetwork: 'Щоб прийняти або відхилити, потрібен інтернет',
    },
    library: {
      title: 'Бібліотека',
      searchPlaceholder: 'Пошук пісень за назвою або виконавцем...',
      searchButton: 'Пошук',
      searchResults: 'Результати пошуку',
      noResults: 'Нічого не знайдено',
      addToLibrary: 'Додати',
      added: 'Вже є',
      adding: 'Додаю...',
      remove: 'Видалити',
      removing: 'Видаляю...',
      addFailed: 'Не вдалося додати пісню',
      removeFailed: 'Не вдалося видалити пісню',
      myLibrary: 'Моя бібліотека',
      empty: 'Бібліотека порожня',
      emptyHint: 'Додайте пісні через пошук вище.',
      songKey: 'Тональність',
      songBpm: 'BPM',
    },
    profile: {
      title: 'Профіль',
      subtitle: 'Редагуйте вашу основну інформацію та налаштування інтерфейсу.',
      email: 'Email',
      bio: 'Про себе',
      interfaceSettings: 'Налаштування інтерфейсу',
      theme: 'Тема',
      themeSystem: 'Система',
      themeLight: 'Світла',
      themeDark: 'Темна',
      compactView: 'Компактний вигляд',
      showTimestamps: 'Показувати часові мітки',
      save: 'Зберегти',
      saving: 'Збереження...',
      saved: 'Збережено',
      loading: 'Завантаження...',
    },
    groups: {
      title: 'Групи',
      create: '+ Створити',
      noGroups: 'У тебе ще немає груп',
      createFirst: 'Створити першу групу',
      back: 'Назад',
      newTitle: 'Нова група',
      groupName: 'Назва групи',
      groupNamePlaceholder: 'Назва твоєї групи',
      creating: 'Створюю...',
      createSubmit: 'Створити групу',
      members: 'Учасники',
      membersCount: (n) => `${n} учасників`,
      unknownUser: 'Невідомий',
      inviteTitle: 'Запросити',
      pendingTitle: 'Очікують відповіді',
      roles: {
        leader: 'Лідер',
        deputy: 'Заступник',
        switcher: 'Перемикач',
        member: 'Учасник',
      },
      invite: {
        searchPlaceholder: "Почніть вводити ім'я або email",
        noName: 'Без імені',
        noUsersFound: 'Користувачів не знайдено',
        chooseUser: 'Оберіть користувача зі списку',
        sent: 'Запрошення надіслано!',
        sending: 'Надсилаю...',
        send: 'Надіслати запрошення',
        cancel: 'Скасувати',
        cancelling: 'Скасовую...',
        cancelConfirm: 'Скасувати це запрошення? Після цього людина не зможе приєднатися за ним.',
      },
    },
    auth: {
      subtitle: 'OPEN. PLAY. SHINE.',
      updatePasswordTitle: 'Оновлення пароля',
      newPassword: 'Новий пароль',
      confirmPassword: 'Підтвердити пароль',
      savePassword: 'Зберегти пароль',
      savingPassword: 'Зберігаю...',
      passwordTooShort: 'Пароль має бути не менше 6 символів',
      passwordsDoNotMatch: 'Паролі не співпадають',
      loginTitle: 'Вхід',
      passwordUpdated: 'Пароль успішно оновлено. Тепер увійдіть з новим паролем.',
      invalidLink: 'Посилання недійсне або протерміноване. Запросіть новий лист.',
      accountBlocked: 'Ваш акаунт заблоковано. Зверніться до адміністратора.',
      passwordLabel: 'Пароль',
      forgotPassword: 'Забули пароль?',
      loginSubmitting: 'Входжу...',
      loginSubmit: 'Увійти',
      noAccount: 'Ще немає акаунту?',
      registerLink: 'Зареєструватись',
      registerTitle: 'Реєстрація',
      nameLabel: "Ім'я",
      namePlaceholder: 'Олексій',
      passwordPlaceholder: 'мінімум 6 символів',
      registerSubmitting: 'Реєструю...',
      registerSubmit: 'Створити акаунт',
      registerDuplicateEmail:
        'Цей email вже зареєстрований. Якщо це ваш акаунт, спробуйте увійти або відновити пароль.',
      hasAccount: 'Вже є акаунт?',
      loginLink: 'Увійти',
      forgotTitle: 'Відновлення пароля',
      forgotDescription: 'Введіть email, і ми надішлемо посилання для встановлення нового пароля.',
      forgotSent: 'Лист відправлено. Перевірте пошту та перейдіть за посиланням.',
      forgotSubmitting: 'Надсилаю...',
      forgotSubmit: 'Надіслати посилання',
      backToLogin: 'Повернутися до входу',
      checkEmailTitle: 'Перевір пошту',
      checkEmailDescription:
        'Ми надіслали посилання для підтвердження на твій email. Натисни на нього, щоб активувати акаунт.',
      checkEmailConfirmed: 'Вже підтвердив?',
      resetTitle: 'Новий пароль',
      resetDescription: 'Введіть новий пароль для вашого акаунту.',
      resetPlaceholder: 'мінімум 6 символів',
      resetConfirmLabel: 'Підтвердіть пароль',
      resetConfirmPlaceholder: 'повторіть пароль',
      resetSubmitting: 'Зберігаю...',
      resetSubmit: 'Оновити пароль',
    },
    errors: {
      appLoadFailed: 'Не вдалося завантажити сторінку',
      appRetry: 'Спробувати знову',
      authFailed: 'Помилка авторизації',
      authRetry: 'Спробувати ще раз',
      adminFailed: 'Помилка в адмін-панелі',
      adminRefresh: 'Оновити',
    },
    admin: {
      layout: {
        panelTitle: 'Адмін-панель',
        signedInAs: 'Вхід',
        defaultActorName: 'Адміністратор',
      },
      users: {
        tableUser: 'Користувач',
        tableRole: 'Роль',
        tableStatus: 'Статус',
        tableActions: 'Дії',
        noName: 'Без імені',
        noEmail: 'email не вказано',
        roleRootAdmin: 'Головний адміністратор',
        roleAdmin: 'Адміністратор',
        roleUser: 'Користувач',
        statusBlacklisted: 'Чорний список',
        statusBlocked: 'Заблокований',
        statusActive: 'Активний',
        open: 'Відкрити',
        back: '← Назад',
        backToUsers: '← Назад до користувачів',
        notFound: 'Користувача не знайдено',
        blockedReason: 'Причина блокування',
        blacklistedReason: 'Причина чорного списку',
      },
      verifyDevice: {
        title: 'Підтвердження входу адміністратора',
        description:
          'Це другий крок авторизації. Введіть код безпеки, після чого пристрій буде збережений як довірений.',
        codePlaceholder: 'Код другого кроку',
        submit: 'Підтвердити пристрій',
        errors: {
          invalidCode: 'Невірний код другого кроку. Спробуйте ще раз.',
          config:
            'Код другого кроку не налаштовано на сервері. Зверніться до адміністратора системи.',
          deviceSaveFailed: 'Не вдалося підтвердити пристрій. Спробуйте ще раз пізніше.',
          fallback: 'Сталася помилка. Спробуйте ще раз.',
        },
      },
      createAdmin: {
        title: 'Створити адміністратора',
        namePlaceholder: "Ім'я",
        passwordPlaceholder: 'Складний пароль',
        submit: 'Створити',
        submitting: 'Створюю...',
        success: 'Адміністратора створено',
        unknownError: 'Сталася помилка під час виконання дії',
      },
      userActions: {
        unknownError: 'Сталася помилка під час виконання дії',
        blockReason: 'Причина блокування',
        block: 'Блокувати',
        unblock: 'Розблокувати',
        blacklistReason: 'Причина чорного списку',
        blacklist: 'У чорний список',
        hardDelete: 'Повне видалення',
        removeAdmin: 'Забрати права адміністратора',
        blocked: 'Користувача заблоковано',
        unblocked: 'Користувача розблоковано',
        blacklisted: 'Користувача внесено у чорний список',
        deleted: 'Користувача видалено',
        adminRemoved: 'Права адміністратора знято',
      },
      userGroups: {
        createdGroups: 'Створені групи',
        noCreatedGroups: 'Немає створених груп',
        memberGroups: 'Групи участі',
        noMemberGroups: 'Не бере участі в групах',
        leader: 'Лідер',
        rolePrefix: 'Роль',
        openAsApp: 'Відкрити як у застосунку',
        noName: 'Без імені',
        noEmail: 'email не вказано',
      },
      i18n: {
        pageTitle: 'Мови і переклади',
        pageDescription:
          'Формат: одна змінна (`app.nav.users`) і багато перекладів за мовами. Можна додавати, вимикати і видаляти мови, змінні та окремі переклади.',
        fallbackSuccess: 'Операцію виконано',
        fallbackError: 'Сталася помилка',
        loadingLanguages: 'Завантаження мов...',
        loadingMatrix: 'Завантаження матриці перекладів...',
        loadingAudit: 'Завантаження аудиту...',
        importExportTitle: 'Імпорт / Експорт',
        exportJson: 'Експорт JSON',
        importJson: 'Імпортувати JSON',
        auditTitle: 'Аудит змін перекладів',
        noAudit: 'Записів поки немає',
        addLanguage: 'Додати мову',
        saveLanguage: 'Зберегти мову',
        noLanguages: 'Мов поки немає',
        enabled: 'увімкнено',
        disabled: 'вимкнено',
        defaultLanguage: 'default',
        systemLanguage: 'system',
        disable: 'Вимкнути',
        enable: 'Увімкнути',
        delete: 'Видалити',
        bootstrapCatalog: 'Синхронізувати built-in каталог',
        coverageLabel: 'Покриття',
        generateDrafts: 'Виконати переклад',
        selectAll: 'Вибрати все',
        selectedRows: 'Вибрано рядків',
        targetLanguage: 'Цільова мова',
        disableSelected: 'Вимкнути переклади',
        deleteSelected: 'Видалити переклади',
        englishShort: 'Анг',
        ukrainianShort: 'Укр',
        russianShort: 'Рус',
        addVariable: 'Додати змінну перекладу',
        variableDescriptionPlaceholder: 'Пункт меню «Мови і переклади»',
        sourceTextPlaceholder: 'Source text in English',
        saveVariable: 'Зберегти змінну',
        saveSource: 'Зберегти source',
        matrixTitle: 'Матриця перекладів',
        noVariables: 'Змінних поки немає',
        noDescription: 'Без опису',
        variableEnabled: 'змінна увімкнена',
        variableDisabled: 'змінна вимкнена',
        translationEnabled: 'переклад увімкнено',
        translationDisabled: 'переклад вимкнено',
        translationMissing: 'переклад ще не задано',
        enterTranslation: 'Введіть переклад',
        save: 'Зберегти',
        statusDraft: 'Чернетка',
        statusNeedsReview: 'Потребує перевірки',
        statusPublished: 'Опубліковано',
        providerLabel: 'Провайдер',
        disableTranslation: 'Вимкнути переклад',
        enableTranslation: 'Увімкнути переклад',
        deleteTranslation: 'Видалити переклад',
      },
      languages: {
        title: 'Мови і переклади',
        searchPlaceholder: 'Пошук мови для додавання...',
        addBtn: '+ Додати',
        selected: 'Вибрано',
        translate: 'Перевести',
        enable: 'Увімкнути',
        disable: 'Вимкнути',
        delete: 'Видалити',
        translateTitle: 'Перекласти мову',
        emptyOnly: 'Тільки порожні значення',
        emptyOnlyHint: 'Перекласти тільки ті ключі де переклад відсутній',
        allValues: 'Всю мову',
        allValuesHint: 'Замінити всі існуючі переклади новими',
        cancel: 'Скасувати',
        source: 'source',
        system: 'System',
        enabled: '✓ Увімкнено',
        disabled: 'Вимкнено',
        matrixTitle: 'Матриця перекладів',
        notFilled: 'не заповнено',
        filterAll: 'Всі',
        filterEmpty: 'Порожні',
        columnLanguage: 'Мова',
        columnCode: 'Код',
        columnStatus: 'Статус',
        columnCoverage: 'Покриття',
        columnKey: 'Ключ',
        columnEnglish: 'English',
      },
      settings: {
        title: 'Налаштування сайту',
        description: 'Керуйте глобальними параметрами проекту, що відображаються по всьому сайту.',
        menuSite: 'Site',
        menuAccess: 'Access',
        menuIntegrations: 'Integrations',
        general: 'General',
        contacts: 'Contacts',
        registration: 'Registration',
        maintenance: 'Maintenance',
        aiTranslation: 'AI Translation',
        appName: 'Назва сайту',
        appSlogan: 'Слоган',
        contactEmail: 'Support email',
        privacyUrl: 'Privacy Policy URL',
        termsUrl: 'Terms of Service URL',
        allowRegistration: 'Дозволити нові реєстрації',
        allowRegistrationHint: 'Якщо вимкнено, нові користувачі не зможуть зареєструватися',
        enableMaintenance: 'Увімкнути maintenance mode',
        enableMaintenanceHint: 'Поки режим увімкнений, користувачі бачитимуть технічну сторінку',
        maintenanceWarning: '⚠ Maintenance mode is ON — visitors cannot access the site',
        maintenanceTitle: 'Title',
        maintenanceMessage: 'Message',
        maintenanceEta: 'Expected completion time',
        maintenanceEtaPlaceholder: 'e.g. 15:00, March 16 2026',
        preview: 'Preview',
        aiProvider: 'Provider',
        aiApiKey: 'API Key',
        providerAnthropic: 'Anthropic (Claude)',
        providerOpenai: 'OpenAI (GPT)',
        aiHint: 'Used for automatic translation of interface variables from English',
        verify: 'Verify',
        verifyValid: '✓ Valid',
        verifyInvalid: '✗ Invalid',
        show: 'Показати',
        hide: 'Сховати',
        currentKey: 'Поточний ключ',
        save: 'Зберегти',
        saved: 'Збережено',
      },
      plans: {
        title: 'Тарифні плани',
        description: 'Управління тарифами та ліцензіями',
        navLabel: 'Плани',
        tableSort: 'Порядок',
        tableName: 'Назва',
        tablePrice: 'Місячна ціна',
        tableYearlyPrice: 'Річна ціна',
        tableFree: 'Безкоштовний',
        tableActive: 'Активний',
        tableTrialDays: 'Пробних днів',
        tableActions: 'Дії',
        limitsSectionTitle: 'Ліміти',
        featuresSectionTitle: 'Функції',
        createTitle: 'Новий план',
        editTitle: 'Редагувати план',
        fieldName: 'Назва',
        fieldDescription: 'Описание',
        fieldPriceMonthly: 'Ціна за місяць',
        fieldPriceYearly: 'Ціна за рік',
        fieldFirstMonthPrice: 'Ціна першого місяця',
        fieldTrialDays: 'Пробні дні',
        fieldSortOrder: 'Порядок сортування',
        fieldIsActive: 'Активний',
        fieldIsFreePlan: 'Безкоштовний план',
        limitInfinite: 'Безліміт',
        save: 'Зберегти',
        saving: 'Збереження...',
        create: 'Створити план',
        creating: 'Створюю план...',
        delete: 'Видалити',
        deleteConfirm: 'Видалити план?',
        successCreated: 'План створено',
        successUpdated: 'План оновлено',
        successDeleted: 'План видалено',
        errorLoad: 'Не вдалося завантажити плани',
        cannotDeleteFree: 'Безкоштовний план не можна видалити',
        cannotDeleteHasUsers: 'Неможливо видалити план — є активні користувачі',
        valueInfiniteHint: 'Порожньо або -1 = безліміт',
        unknownError: 'Сталася помилка',
      },
    },
  },
  ru: {
    app: {
      menu: 'Меню',
      account: 'Аккаунт',
      main: 'Основное',
      administration: 'Администрирование',
      logout: 'Завершить сеанс',
      verifyDevice: 'Подтвердить устройство',
      setlistsongAdmin: 'BandSheet Admin',
      nav: {
        overview: 'Обзор',
        groups: 'Группы',
        library: 'Библиотека',
        setlists: 'Сетлисты',
        events: 'События',
        profile: 'Профиль',
        settings: 'Настройки сайта',
        users: 'Пользователи',
        plans: 'Тарифные планы',
        languages: 'Языки и переводы',
        logs: 'Логи',
        adminPanel: 'Админ-панель',
      },
      openMenu: 'Открыть меню',
      closeMenu: 'Закрыть меню',
      close: 'Закрыть',
    },
    lang: {
      label: 'Язык',
      uk: 'Украинский',
      ru: 'Русский',
      en: 'English',
    },
    dashboard: {
      greeting: 'Привет,',
      myGroups: 'Мои группы',
      library: 'Библиотека',
      mySongs: 'Мои песни',
      libraryPreparing:
        'Инструменты библиотеки готовятся. Вы уже можете управлять группами и событиями.',
      events: 'События',
      concerts: 'Концерты',
      profile: 'Профиль',
      settings: 'Настройки',
      upcomingEvents: 'Ближайшие сетлисты',
      noEvents: 'Активных событий пока нет',
      createGroup: 'Создать группу →',
      active: 'Активно',
      groups: (n) => `${n} групп`,
    },
    events: {
      back: '← События',
      noSetlist: 'Сетлист ещё не сформирован',
      setlist: 'Сетлист',
      statusDraft: 'Черновик',
      statusActive: 'Активно',
      statusArchived: 'Архив',
      key: 'Тональность',
      noDate: 'Дата не указана',
      noVenue: 'Место не указано',
    },
    songCore: {
      signIn: 'Сначала войдите в приложение.',
      loading: 'Загрузка…',
      syncing: 'Синхронизация…',
      synced: 'Синхронизировано',
      offline: 'Нет сети, правки сохраняются на устройстве',
      error: 'Ошибка синхронизации, будет повтор',
      waiting: 'Ждут отправки',
      rejected: 'Сервер отклонил правку',
      hide: 'Скрыть',
    },
    songLibrary: {
      title: 'Песни',
      search: 'Поиск',
      show: 'Показать',
      all: 'Все песни',
      personal: 'Личные',
      public: 'Общая библиотека',
      archived: 'Архив',
      empty: 'Песен пока нет. Создайте первую или импортируйте готовые.',
      notFound: 'Ничего не найдено',
      more: 'Показать ещё',
      newSong: 'Новая песня',
      name: 'Название песни',
      saveTo: 'Куда сохранить',
      create: 'Создать',
      importSongs: 'Импорт песен',
      proposals: 'Есть предложения',
      otherProposals: 'Предложения по новым и удалённым песням',
      back: 'К списку песен',
      missing: 'Песня удалена или недоступна',
      view: 'Просмотр',
      edit: 'Править',
      print: 'Печать',
      printNow: 'Печатать',
      stage: 'Сцена',
      exitStage: 'Выйти',
      version: 'Версия',
      capo: 'Каподастр',
      asVersion: 'как в версии',
      chords: 'Аккорды',
      remove: 'Удалить песню',
      removeConfirm: 'Удалить «{title}»?',
      oldLibrary: 'Мои песни из старой библиотеки',
    },
    setlistsPage: {
      title: 'Сетлисты',
      group: 'Группа',
      newSetlist: 'Новый сетлист',
      placeholder: 'Служение или репетиция',
      create: 'Создать',
      upcoming: 'Будущие',
      past: 'История',
      empty: 'Будущих сетлистов нет',
      noGroups: 'Сетлисты создают для группы. Сначала создайте группу или примите приглашение.',
      back: 'Ко всем сетлистам',
      missing: 'Сетлист удалён или недоступен',
      oldEvents: 'Прежние события',
    },
    songEditor: {
      key: 'Тональность',
      tempo: 'Темп',
      timeSignature: 'Размер',
      capo: 'Каподастр',
      required: 'обязательно',
      capoHint: 'укажите лад, 0 — без каподастра',
      publish: 'Опубликовать',
      saveChanges: 'Сохранить изменения',
      saveDraft: 'Сохранить черновик',
      suggest: 'Предложить правку',
      statusDraft: 'Черновик',
      statusPublished: 'Опубликовано',
      statusArchived: 'В архиве',
      errors: 'Чтобы опубликовать, исправьте',
      warnings: 'Стоит проверить',
      notPublished: 'Сервер оставил песню черновиком',
      dismiss: 'Понятно',
      missing_key: 'Укажите тональность, например D или F#m',
      missing_tempo: 'Укажите темп от 20 до 300',
      missing_time_signature: 'Укажите размер, например 4/4',
      unknown_chord: 'Неизвестный аккорд',
      empty_section: 'Пустая секция',
      arrangement_missing_section: 'В порядке исполнения есть секция, которой нет в тексте',
      empty_body: 'Добавьте текст песни',
    },
    songUrlImport: {
      link: 'Ссылка на страницу песни',
      load: 'Загрузить',
      loading: 'Загрузка…',
      unauthorized: 'Сначала войдите в приложение',
      plan: 'Импорт по ссылке доступен в платных тарифах. Текст песни можно бесплатно вставить выше.',
      unsupported_site: 'Поддерживаются только страницы песен с сайтов: {sites}',
      not_found: 'Такой страницы нет',
      unavailable: 'Сайт не ответил. Попробуйте позже или вставьте текст песни выше.',
      too_large: 'Страница слишком большая',
      no_song: 'На странице не найден текст с аккордами. Скопируйте его и вставьте выше.',
    },
    songImport: {
      paste: 'Вставьте текст песни',
      pasteHint: 'Аккорды над текстом или ChordPro',
      addText: 'Разобрать текст',
      files: 'Файлы .docx, .cho, .txt или .zip',
      group: 'Куда сохранить',
      personal: 'Личные песни',
      title: 'Название',
      authors: 'Авторы',
      language: 'Язык',
      key: 'Тональность',
      confirmKey: 'Подтвердить тональность {key}',
      keyUnconfirmed: 'Тональность не подтверждена, её можно указать позже',
      flatB: 'B в этом файле означает си-бемоль (немецкая запись)',
      capoShapes: 'Аккорды записаны для каподастра на {capo} ладу, пересчитать в звучание',
      timeConflict: 'В тексте указаны два размера. Какой правильный?',
      unknown: 'Неизвестные аккорды',
      text: 'Текст ChordPro',
      duplicateTitle: 'Уже есть песня с таким названием: «{title}»',
      duplicateLine: 'Похожая первая строка в песне «{title}»',
      identical: 'Текст полностью совпадает',
      asVersion: 'Добавить как новую версию',
      asSong: 'Сохранить отдельной песней',
      remove: 'Убрать из списка',
      save: 'Сохранить черновики ({count})',
      undecided: 'Решите, что делать с дубликатами: {count}',
      needTitle: 'Укажите название',
      saved: 'Сохранено: {count}',
      failed: 'Не удалось сохранить',
      versionKey: 'Без тональности будет считаться, что версия записана в тональности песни',
      unsupported: 'этот формат не поддерживается',
      damaged: 'файл не удалось прочитать',
      too_large: 'файл слишком большой',
      empty: 'нет текста песни',
    },
    songVersions: {
      versions: 'Версии песни',
      original: 'Оригинал',
      translation: 'Перевод',
      arrangement: 'Аранжировка',
      language: 'Язык',
      kind: 'Тип',
      label: 'Название версии',
      labelHint: 'например, акустика',
      key: 'Тональность текста',
      createFromCurrent: 'Создать версию из текущей',
      create: 'Создать',
      attachSong: 'Присоединить другую песню',
      attachHint:
        'Версии выбранной песни добавятся сюда, а сама она перейдёт в архив. Списки, в которых она есть, не изменятся.',
      attach: 'Присоединить',
      song: 'Песня',
      showOriginal: 'Показать оригинал рядом',
      missingSections: 'По сравнению с оригиналом не хватает секций',
      saveInKey: 'Сохранить новой версией в {key}',
      remove: 'Удалить версию',
      removeConfirm: 'Удалить эту версию?',
    },
    songMedia: {
      title: 'Медиа',
      empty: 'Файлов и ссылок ещё нет',
      add: 'Добавить медиа',
      suggest: 'Предложить',
      save: 'Сохранить',
      edit: 'Изменить',
      cancel: 'Отмена',
      remove: 'Удалить',
      removeConfirm: 'Удалить «{title}»?',
      open: 'Открыть',
      kind: 'Тип',
      name: 'Название',
      link: 'Ссылка',
      folder: 'Ссылка или путь к папке',
      file: 'Файл',
      version: 'Версия',
      allVersions: 'для всех версий',
      key: 'Тональность файла',
      tempo: 'Темп файла',
      asSong: 'как у песни',
      stems: 'Стемы',
      stemsHint: 'ударные, бас, клик, подсказки',
      megabytes: 'МБ',
      uploading: 'Загрузка…',
      needsNetwork: 'нужна сеть',
      otherKey: 'Файл в тональности {file}, а песня в {song}',
      otherTempo: 'Темп файла {file}, а песни {song}',
      badLink: 'Укажите ссылку, которая начинается с https://',
      needSource: 'Выберите файл или укажите ссылку, которая начинается с https://',
      badKey: 'Укажите тональность, например D или F#m',
      badTempo: 'Укажите темп от 20 до 300',
      file_type: 'Такой файл не подходит для этого типа',
      file_size: 'Файл больше 50 МБ',
      file_empty: 'Файл пустой',
      reference: 'Референс',
      audio: 'Аудио',
      video: 'Видео',
      multitrack: 'Мультитрек',
      sheet: 'Ноты и схемы',
      click: 'Клик и сигналы',
    },
    arrangement: {
      title: 'Порядок исполнения',
      asText: 'Как в тексте',
      add: 'Добавить секцию',
      earlier: 'Раньше',
      later: 'Позже',
      remove: 'Убрать',
      missing: 'В тексте нет секций',
    },
    setlistEditor: {
      name: 'Название сетлиста',
      date: 'Дата и время',
      leader: 'Ведущий',
      status: 'Статус',
      draft: 'Черновик',
      ready: 'Готов',
      done: 'Прошёл',
      noSongs: 'Песен ещё нет',
      addSong: 'Добавить песню из библиотеки',
      searchHint: 'Название, автор или тег',
      notFound: 'Ничего не найдено',
      songMissing: 'Песня удалена или недоступна',
      moveUp: 'Выше',
      moveDown: 'Ниже',
      settings: 'Настройки',
      remove: 'Убрать из списка',
      lastTime: 'Последний раз',
      version: 'Версия',
      key: 'Тональность служения',
      tempo: 'Темп служения',
      asSong: 'Как в песне',
      noKey: 'В песне не указана тональность',
      note: 'Заметка',
      noteHint: 'например, вступление только гитара',
      segue: 'Переход без паузы',
      order: 'Порядок секций',
      media: 'Медиа',
      otherKey: 'не в {key}',
      memberHint: 'Ваши изменения увидит лидер и решит, принимать ли их.',
      needsNetwork: 'Имя загрузится с сетью',
      view_edit: 'Редактирование',
      view_rehearsal: 'Репетиция',
      view_print: 'Печать',
      stage: 'Сцена',
      print: 'Печатать',
      copy: 'Копировать сетлист',
      removeSetlist: 'Удалить сетлист',
      removeConfirm: 'Удалить этот сетлист?',
    },
    stage: {
      song: 'Песня',
      settings: 'Настройки',
      wholeSong: 'Вся песня',
      bySections: 'По секциям',
      transpose: 'Транспонирование',
      capo: 'Каподастр',
      textSize: 'Размер текста',
      metronome: 'Метроном',
      metronomeOn: 'Включить метроном',
      metronomeOff: 'Выключить метроном',
      nextSong: 'Следующая песня',
      segue: 'Без паузы дальше',
      empty: 'В сетлисте ещё нет песен',
      midiConnect: 'Подключить MIDI-педаль',
      midiRelearn: 'Изменить кнопки MIDI-педали',
      midiPressNext: 'Нажмите педаль «вперёд»',
      midiPressPrevious: 'Теперь нажмите педаль «назад»',
      midiFailed: 'MIDI недоступно в этом браузере',
      cancel: 'Отменить',
      exit: 'К сетлистам',
      offline: 'Без сети',
      loading: 'Загрузка…',
      linkGone: 'Ссылка больше не действует. Попросите у лидера новую.',
      linkFailed: 'Не удалось загрузить. Попробуем ещё раз, как только появится сеть.',
    },
    setlistShare: {
      title: 'Просмотр по QR-коду',
      hint: 'У кого есть эта ссылка, видит сетлист с текстами и заметками без входа, только для просмотра.',
      days: 'Действует, дней',
      create: 'Создать ссылку',
      replace: 'Заменить ссылку',
      revoke: 'Отозвать',
      copy: 'Копировать ссылку',
      copied: 'Скопировано',
      until: 'Действует до',
      expired: 'Срок ссылки истёк',
      needsNetwork: 'Чтобы управлять ссылкой, нужен интернет',
      confirmReplace: 'Старый QR-код перестанет работать. Заменить?',
      confirmRevoke: 'Гости потеряют доступ к сетлисту. Отозвать?',
    },
    songView: {
      key: 'Тональность',
      tempo: 'Темп',
      timeSignature: 'Размер',
      capo: 'Каподастр',
      chordShapes: 'аппликатура',
      semitoneDown: 'На полтона ниже',
      semitoneUp: 'На полтона выше',
      textSmaller: 'Мельче текст',
      textLarger: 'Крупнее текст',
      previousSection: 'Предыдущая секция',
      nextSection: 'Следующая секция',
      next: 'Далее',
      verse: 'Куплет',
      chorus: 'Припев',
      bridge: 'Бридж',
      intro: 'Вступление',
      interlude: 'Проигрыш',
      outro: 'Концовка',
    },
    songProposals: {
      title: 'Предложенные правки',
      empty: 'Нет правок, ожидающих решения',
      accept: 'Принять',
      reject: 'Отклонить',
      memberEdit: 'Предложение участника',
      offlineConflict: 'Расхождение после работы без сети',
      newRecord: 'Новая запись',
      waiting: 'Ждёт решения лидера',
      before: 'Было',
      after: 'Станет',
      needsNetwork: 'Чтобы принять или отклонить, нужен интернет',
    },
    library: {
      title: 'Библиотека',
      searchPlaceholder: 'Поиск песен по названию или исполнителю...',
      searchButton: 'Поиск',
      searchResults: 'Результаты поиска',
      noResults: 'Ничего не найдено',
      addToLibrary: 'Добавить',
      added: 'Уже есть',
      adding: 'Добавляю...',
      remove: 'Удалить',
      removing: 'Удаляю...',
      addFailed: 'Не удалось добавить песню',
      removeFailed: 'Не удалось удалить песню',
      myLibrary: 'Моя библиотека',
      empty: 'Библиотека пустая',
      emptyHint: 'Добавьте песни через поиск выше.',
      songKey: 'Тональность',
      songBpm: 'BPM',
    },
    profile: {
      title: 'Профиль',
      subtitle: 'Редактируйте вашу основную информацию и настройки интерфейса.',
      email: 'Email',
      bio: 'О себе',
      interfaceSettings: 'Настройки интерфейса',
      theme: 'Тема',
      themeSystem: 'Система',
      themeLight: 'Светлая',
      themeDark: 'Тёмная',
      compactView: 'Компактный вид',
      showTimestamps: 'Показывать отметки времени',
      save: 'Сохранить',
      saving: 'Сохранение...',
      saved: 'Сохранено',
      loading: 'Загрузка...',
    },
    groups: {
      title: 'Группы',
      create: '+ Создать',
      noGroups: 'У тебя ещё нет групп',
      createFirst: 'Создать первую группу',
      back: 'Назад',
      newTitle: 'Новая группа',
      groupName: 'Название группы',
      groupNamePlaceholder: 'Название твоей группы',
      creating: 'Создаю...',
      createSubmit: 'Создать группу',
      members: 'Участники',
      membersCount: (n) => `${n} участников`,
      unknownUser: 'Неизвестный',
      inviteTitle: 'Пригласить',
      pendingTitle: 'Ожидают ответа',
      roles: {
        leader: 'Лидер',
        deputy: 'Заместитель',
        switcher: 'Переключатель',
        member: 'Участник',
      },
      invite: {
        searchPlaceholder: 'Начните вводить имя или email',
        noName: 'Без имени',
        noUsersFound: 'Пользователи не найдены',
        chooseUser: 'Выберите пользователя из списка',
        sent: 'Приглашение отправлено!',
        sending: 'Отправляю...',
        send: 'Отправить приглашение',
        cancel: 'Отменить',
        cancelling: 'Отменяю...',
        cancelConfirm:
          'Отменить это приглашение? После этого человек не сможет присоединиться по нему.',
      },
    },
    auth: {
      subtitle: 'OPEN. PLAY. SHINE.',
      updatePasswordTitle: 'Обновление пароля',
      newPassword: 'Новый пароль',
      confirmPassword: 'Подтвердите пароль',
      savePassword: 'Сохранить пароль',
      savingPassword: 'Сохраняю...',
      passwordTooShort: 'Пароль должен быть не менее 6 символов',
      passwordsDoNotMatch: 'Пароли не совпадают',
      loginTitle: 'Вход',
      passwordUpdated: 'Пароль успешно обновлён. Теперь войдите с новым паролем.',
      invalidLink: 'Ссылка недействительна или истекла. Запросите новое письмо.',
      accountBlocked: 'Ваш аккаунт заблокирован. Обратитесь к администратору.',
      passwordLabel: 'Пароль',
      forgotPassword: 'Забыли пароль?',
      loginSubmitting: 'Вхожу...',
      loginSubmit: 'Войти',
      noAccount: 'Еще нет аккаунта?',
      registerLink: 'Зарегистрироваться',
      registerTitle: 'Регистрация',
      nameLabel: 'Имя',
      namePlaceholder: 'Алексей',
      passwordPlaceholder: 'минимум 6 символов',
      registerSubmitting: 'Регистрирую...',
      registerSubmit: 'Создать аккаунт',
      registerDuplicateEmail:
        'Этот email уже зарегистрирован. Если это ваш аккаунт, попробуйте войти или восстановить пароль.',
      hasAccount: 'Уже есть аккаунт?',
      loginLink: 'Войти',
      forgotTitle: 'Восстановление пароля',
      forgotDescription: 'Введите email, и мы отправим ссылку для установки нового пароля.',
      forgotSent: 'Письмо отправлено. Проверьте почту и перейдите по ссылке.',
      forgotSubmitting: 'Отправляю...',
      forgotSubmit: 'Отправить ссылку',
      backToLogin: 'Вернуться ко входу',
      checkEmailTitle: 'Проверьте почту',
      checkEmailDescription:
        'Мы отправили ссылку для подтверждения на ваш email. Нажмите на нее, чтобы активировать аккаунт.',
      checkEmailConfirmed: 'Уже подтвердили?',
      resetTitle: 'Новый пароль',
      resetDescription: 'Введите новый пароль для вашего аккаунта.',
      resetPlaceholder: 'минимум 6 символов',
      resetConfirmLabel: 'Подтвердите пароль',
      resetConfirmPlaceholder: 'повторите пароль',
      resetSubmitting: 'Сохраняю...',
      resetSubmit: 'Обновить пароль',
    },
    errors: {
      appLoadFailed: 'Не удалось загрузить страницу',
      appRetry: 'Попробовать снова',
      authFailed: 'Ошибка авторизации',
      authRetry: 'Попробовать еще раз',
      adminFailed: 'Ошибка в админ-панели',
      adminRefresh: 'Обновить',
    },
    admin: {
      layout: {
        panelTitle: 'Админ-панель',
        signedInAs: 'Вход',
        defaultActorName: 'Администратор',
      },
      users: {
        tableUser: 'Пользователь',
        tableRole: 'Роль',
        tableStatus: 'Статус',
        tableActions: 'Действия',
        noName: 'Без имени',
        noEmail: 'email не указан',
        roleRootAdmin: 'Главный администратор',
        roleAdmin: 'Администратор',
        roleUser: 'Пользователь',
        statusBlacklisted: 'Черный список',
        statusBlocked: 'Заблокирован',
        statusActive: 'Активный',
        open: 'Открыть',
        back: '← Назад',
        backToUsers: '← Назад к пользователям',
        notFound: 'Пользователь не найден',
        blockedReason: 'Причина блокировки',
        blacklistedReason: 'Причина черного списка',
      },
      verifyDevice: {
        title: 'Подтверждение входа администратора',
        description:
          'Это второй шаг авторизации. Введите код безопасности, после чего устройство будет сохранено как доверенное.',
        codePlaceholder: 'Код второго шага',
        submit: 'Подтвердить устройство',
        errors: {
          invalidCode: 'Неверный код второго шага. Попробуйте еще раз.',
          config: 'Код второго шага не настроен на сервере. Обратитесь к администратору системы.',
          deviceSaveFailed: 'Не удалось подтвердить устройство. Попробуйте еще раз позже.',
          fallback: 'Произошла ошибка. Попробуйте еще раз.',
        },
      },
      createAdmin: {
        title: 'Создать администратора',
        namePlaceholder: 'Имя',
        passwordPlaceholder: 'Сложный пароль',
        submit: 'Создать',
        submitting: 'Создаю...',
        success: 'Администратор создан',
        unknownError: 'Произошла ошибка при выполнении действия',
      },
      userActions: {
        unknownError: 'Произошла ошибка при выполнении действия',
        blockReason: 'Причина блокировки',
        block: 'Заблокировать',
        unblock: 'Разблокировать',
        blacklistReason: 'Причина черного списка',
        blacklist: 'В черный список',
        hardDelete: 'Полное удаление',
        removeAdmin: 'Снять права администратора',
        blocked: 'Пользователь заблокирован',
        unblocked: 'Пользователь разблокирован',
        blacklisted: 'Пользователь внесен в черный список',
        deleted: 'Пользователь удален',
        adminRemoved: 'Права администратора сняты',
      },
      userGroups: {
        createdGroups: 'Созданные группы',
        noCreatedGroups: 'Нет созданных групп',
        memberGroups: 'Группы участия',
        noMemberGroups: 'Не участвует в группах',
        leader: 'Лидер',
        rolePrefix: 'Роль',
        openAsApp: 'Открыть как в приложении',
        noName: 'Без имени',
        noEmail: 'email не указан',
      },
      i18n: {
        pageTitle: 'Языки и переводы',
        pageDescription:
          'Формат: одна переменная (`app.nav.users`) и множество переводов по языкам. Можно добавлять, отключать и удалять языки, переменные и отдельные переводы.',
        fallbackSuccess: 'Операция выполнена',
        fallbackError: 'Произошла ошибка',
        loadingLanguages: 'Загрузка языков...',
        loadingMatrix: 'Загрузка матрицы переводов...',
        loadingAudit: 'Загрузка аудита...',
        importExportTitle: 'Импорт / Экспорт',
        exportJson: 'Экспорт JSON',
        importJson: 'Импортировать JSON',
        auditTitle: 'Аудит изменений переводов',
        noAudit: 'Записей пока нет',
        addLanguage: 'Добавить язык',
        saveLanguage: 'Сохранить язык',
        noLanguages: 'Языков пока нет',
        enabled: 'включен',
        disabled: 'отключен',
        defaultLanguage: 'default',
        systemLanguage: 'system',
        disable: 'Отключить',
        enable: 'Включить',
        delete: 'Удалить',
        bootstrapCatalog: 'Синхронизировать built-in каталог',
        coverageLabel: 'Покрытие',
        generateDrafts: 'Произвести перевод',
        selectAll: 'Выбрать все',
        selectedRows: 'Выбрано строк',
        targetLanguage: 'Целевой язык',
        disableSelected: 'Отключить переводы',
        deleteSelected: 'Удалить переводы',
        englishShort: 'Анг',
        ukrainianShort: 'Укр',
        russianShort: 'Рус',
        addVariable: 'Добавить переменную перевода',
        variableDescriptionPlaceholder: 'Пункт меню «Языки и переводы»',
        sourceTextPlaceholder: 'Source text in English',
        saveVariable: 'Сохранить переменную',
        saveSource: 'Сохранить source',
        matrixTitle: 'Матрица переводов',
        noVariables: 'Переменных пока нет',
        noDescription: 'Без описания',
        variableEnabled: 'переменная включена',
        variableDisabled: 'переменная отключена',
        translationEnabled: 'перевод включен',
        translationDisabled: 'перевод отключен',
        translationMissing: 'перевод еще не задан',
        enterTranslation: 'Введите перевод',
        save: 'Сохранить',
        statusDraft: 'Черновик',
        statusNeedsReview: 'Нужна проверка',
        statusPublished: 'Опубликовано',
        providerLabel: 'Провайдер',
        disableTranslation: 'Отключить перевод',
        enableTranslation: 'Включить перевод',
        deleteTranslation: 'Удалить перевод',
      },
      languages: {
        title: 'Языки и переводы',
        searchPlaceholder: 'Поиск языка для добавления...',
        addBtn: '+ Добавить',
        selected: 'Выбрано',
        translate: 'Перевести',
        enable: 'Включить',
        disable: 'Отключить',
        delete: 'Удалить',
        translateTitle: 'Перевести язык',
        emptyOnly: 'Только пустые значения',
        emptyOnlyHint: 'Перевести только те ключи, где перевод отсутствует',
        allValues: 'Весь язык',
        allValuesHint: 'Заменить все существующие переводы новыми',
        cancel: 'Отмена',
        source: 'source',
        system: 'System',
        enabled: '✓ Включено',
        disabled: 'Отключено',
        matrixTitle: 'Матрица переводов',
        notFilled: 'не заполнено',
        filterAll: 'Все',
        filterEmpty: 'Пустые',
        columnLanguage: 'Язык',
        columnCode: 'Код',
        columnStatus: 'Статус',
        columnCoverage: 'Покрытие',
        columnKey: 'Ключ',
        columnEnglish: 'English',
      },
      settings: {
        title: 'Настройки сайта',
        description:
          'Управляйте глобальными параметрами проекта, которые отображаются на всём сайте.',
        menuSite: 'Site',
        menuAccess: 'Access',
        menuIntegrations: 'Integrations',
        general: 'General',
        contacts: 'Contacts',
        registration: 'Registration',
        maintenance: 'Maintenance',
        aiTranslation: 'AI Translation',
        appName: 'Название сайта',
        appSlogan: 'Слоган',
        contactEmail: 'Support email',
        privacyUrl: 'Privacy Policy URL',
        termsUrl: 'Terms of Service URL',
        allowRegistration: 'Разрешить новые регистрации',
        allowRegistrationHint: 'Если отключено, новые пользователи не смогут зарегистрироваться',
        enableMaintenance: 'Включить maintenance mode',
        enableMaintenanceHint: 'Пока режим включен, пользователи будут видеть техническую страницу',
        maintenanceWarning: '⚠ Maintenance mode is ON — visitors cannot access the site',
        maintenanceTitle: 'Title',
        maintenanceMessage: 'Message',
        maintenanceEta: 'Expected completion time',
        maintenanceEtaPlaceholder: 'e.g. 15:00, March 16 2026',
        preview: 'Preview',
        aiProvider: 'Provider',
        aiApiKey: 'API Key',
        providerAnthropic: 'Anthropic (Claude)',
        providerOpenai: 'OpenAI (GPT)',
        aiHint: 'Used for automatic translation of interface variables from English',
        verify: 'Verify',
        verifyValid: '✓ Valid',
        verifyInvalid: '✗ Invalid',
        show: 'Показать',
        hide: 'Скрыть',
        currentKey: 'Текущий ключ',
        save: 'Сохранить',
        saved: 'Сохранено',
      },
      plans: {
        title: 'Тарифные планы',
        description: 'Управление тарифами и лицензиями',
        navLabel: 'Планы',
        tableSort: 'Порядок',
        tableName: 'Название',
        tablePrice: 'Цена в месяц',
        tableYearlyPrice: 'Цена в год',
        tableFree: 'Бесплатный',
        tableActive: 'Активный',
        tableTrialDays: 'Пробные дни',
        tableActions: 'Действия',
        limitsSectionTitle: 'Ограничения',
        featuresSectionTitle: 'Функции',
        createTitle: 'Новый план',
        editTitle: 'Редактировать план',
        fieldName: 'Название',
        fieldDescription: 'Описание',
        fieldPriceMonthly: 'Цена в месяц',
        fieldPriceYearly: 'Цена в год',
        fieldFirstMonthPrice: 'Цена первого месяца',
        fieldTrialDays: 'Пробные дни',
        fieldSortOrder: 'Порядок сортировки',
        fieldIsActive: 'Активный',
        fieldIsFreePlan: 'Бесплатный план',
        limitInfinite: 'Без ограничений',
        save: 'Сохранить',
        saving: 'Сохранение...',
        create: 'Создать план',
        creating: 'Создание плана...',
        delete: 'Удалить',
        deleteConfirm: 'Удалить план?',
        successCreated: 'План создан',
        successUpdated: 'План обновлен',
        successDeleted: 'План удален',
        errorLoad: 'Не удалось загрузить планы',
        cannotDeleteFree: 'Бесплатный план невозможно удалить',
        cannotDeleteHasUsers: 'Невозможно удалить план — есть активные пользователи',
        valueInfiniteHint: 'Пусто или -1 = без ограничений',
        unknownError: 'Произошла ошибка',
      },
    },
  },
  en: {
    app: {
      menu: 'Menu',
      account: 'Account',
      main: 'Main',
      administration: 'Administration',
      logout: 'Sign out',
      verifyDevice: 'Verify device',
      setlistsongAdmin: 'BandSheet Admin',
      nav: {
        overview: 'Overview',
        groups: 'Groups',
        library: 'Library',
        setlists: 'Setlists',
        events: 'Events',
        profile: 'Profile',
        settings: 'Site settings',
        users: 'Users',
        plans: 'Plans',
        languages: 'Languages & Translations',
        logs: 'Logs',
        adminPanel: 'Admin panel',
      },
      openMenu: 'Open menu',
      closeMenu: 'Close menu',
      close: 'Close',
    },
    lang: {
      label: 'Language',
      uk: 'Ukrainian',
      ru: 'Russian',
      en: 'English',
    },
    dashboard: {
      greeting: 'Hello,',
      myGroups: 'My groups',
      library: 'Library',
      mySongs: 'My songs',
      libraryPreparing:
        'Library tools are being prepared. You can already manage groups and events.',
      events: 'Events',
      concerts: 'Concerts',
      profile: 'Profile',
      settings: 'Settings',
      upcomingEvents: 'Upcoming setlists',
      noEvents: 'No active events yet',
      createGroup: 'Create a group →',
      active: 'Active',
      groups: (n) => `${n} groups`,
    },
    events: {
      back: '← Events',
      noSetlist: 'No setlist created for this event',
      setlist: 'Setlist',
      statusDraft: 'Draft',
      statusActive: 'Active',
      statusArchived: 'Archived',
      key: 'Key',
      noDate: 'Date not set',
      noVenue: 'Venue not set',
    },
    songCore: {
      signIn: 'Please sign in first.',
      loading: 'Loading…',
      syncing: 'Syncing…',
      synced: 'Synced',
      offline: 'Offline, changes are kept on this device',
      error: 'Sync failed, will retry',
      waiting: 'Waiting to be sent',
      rejected: 'The server rejected a change',
      hide: 'Hide',
    },
    songLibrary: {
      title: 'Songs',
      search: 'Search',
      show: 'Show',
      all: 'All songs',
      personal: 'Personal',
      public: 'Shared library',
      archived: 'Archive',
      empty: 'No songs yet. Create the first one or import some.',
      notFound: 'Nothing found',
      more: 'Show more',
      newSong: 'New song',
      name: 'Song title',
      saveTo: 'Save to',
      create: 'Create',
      importSongs: 'Import songs',
      proposals: 'Has suggestions',
      otherProposals: 'Suggestions for new and deleted songs',
      back: 'Back to songs',
      missing: 'This song was deleted or is not available',
      view: 'View',
      edit: 'Edit',
      print: 'Print',
      printNow: 'Print now',
      stage: 'Stage',
      exitStage: 'Exit',
      version: 'Version',
      capo: 'Capo',
      asVersion: 'as in the version',
      chords: 'Chords',
      remove: 'Delete song',
      removeConfirm: 'Delete “{title}”?',
      oldLibrary: 'My songs from the old library',
    },
    setlistsPage: {
      title: 'Setlists',
      group: 'Group',
      newSetlist: 'New setlist',
      placeholder: 'Service or rehearsal',
      create: 'Create',
      upcoming: 'Upcoming',
      past: 'History',
      empty: 'No upcoming setlists',
      noGroups: 'Setlists belong to a group. Create a group or accept an invitation first.',
      back: 'Back to all setlists',
      missing: 'This setlist was deleted or is not available',
      oldEvents: 'Earlier events',
    },
    songEditor: {
      key: 'Key',
      tempo: 'Tempo',
      timeSignature: 'Time signature',
      capo: 'Capo',
      required: 'required',
      capoHint: 'enter the fret, 0 for no capo',
      publish: 'Publish',
      saveChanges: 'Save changes',
      saveDraft: 'Save draft',
      suggest: 'Suggest edit',
      statusDraft: 'Draft',
      statusPublished: 'Published',
      statusArchived: 'Archived',
      errors: 'Fix before publishing',
      warnings: 'Worth checking',
      notPublished: 'The server kept the song as a draft',
      dismiss: 'Got it',
      missing_key: 'Enter a key, for example D or F#m',
      missing_tempo: 'Enter a tempo from 20 to 300',
      missing_time_signature: 'Enter a time signature, for example 4/4',
      unknown_chord: 'Unknown chord',
      empty_section: 'Empty section',
      arrangement_missing_section: 'The arrangement has a section missing from the text',
      empty_body: 'Add the song text',
    },
    songUrlImport: {
      link: 'Link to the song page',
      load: 'Load',
      loading: 'Loading…',
      unauthorized: 'Sign in first',
      plan: 'Import by link is available on paid plans. You can paste the song text above for free.',
      unsupported_site: 'Only song pages from these sites are supported: {sites}',
      not_found: 'This page does not exist',
      unavailable: 'The site did not respond. Try later or paste the song text above.',
      too_large: 'The page is too large',
      no_song: 'No text with chords was found on the page. Copy it and paste it above.',
    },
    songImport: {
      paste: 'Paste the song text',
      pasteHint: 'Chords over lyrics or ChordPro',
      addText: 'Read text',
      files: '.docx, .cho, .txt or .zip files',
      group: 'Save to',
      personal: 'Personal songs',
      title: 'Title',
      authors: 'Authors',
      language: 'Language',
      key: 'Key',
      confirmKey: 'Confirm key {key}',
      keyUnconfirmed: 'The key is not confirmed; you can set it later',
      flatB: 'B in this file means B flat (German notation)',
      capoShapes: 'Chords are written for capo {capo}; convert them to sounding pitch',
      timeConflict: 'Two time signatures are given. Which one is right?',
      unknown: 'Unknown chords',
      text: 'ChordPro text',
      duplicateTitle: 'A song with this title already exists: “{title}”',
      duplicateLine: 'The first line matches the song “{title}”',
      identical: 'The text is identical',
      asVersion: 'Add as a new version',
      asSong: 'Save as a separate song',
      remove: 'Remove from the list',
      save: 'Save drafts ({count})',
      undecided: 'Decide what to do with duplicates: {count}',
      needTitle: 'Enter a title',
      saved: 'Saved: {count}',
      failed: 'Could not save',
      versionKey: 'Without a key, the version is assumed to be written in the key of the song',
      unsupported: 'this format is not supported',
      damaged: 'the file could not be read',
      too_large: 'the file is too large',
      empty: 'there is no song text',
    },
    songVersions: {
      versions: 'Song versions',
      original: 'Original',
      translation: 'Translation',
      arrangement: 'Arrangement',
      language: 'Language',
      kind: 'Type',
      label: 'Version name',
      labelHint: 'for example, acoustic',
      key: 'Key of the text',
      createFromCurrent: 'Create a version from this one',
      create: 'Create',
      attachSong: 'Attach another song',
      attachHint:
        'The versions of the chosen song are added here and the song itself is archived. Setlists that contain it do not change.',
      attach: 'Attach',
      song: 'Song',
      showOriginal: 'Show the original alongside',
      missingSections: 'Sections missing compared with the original',
      saveInKey: 'Save as a new version in {key}',
      remove: 'Delete version',
      removeConfirm: 'Delete this version?',
    },
    songMedia: {
      title: 'Media',
      empty: 'No files or links yet',
      add: 'Add media',
      suggest: 'Suggest',
      save: 'Save',
      edit: 'Edit',
      cancel: 'Cancel',
      remove: 'Delete',
      removeConfirm: 'Delete “{title}”?',
      open: 'Open',
      kind: 'Type',
      name: 'Title',
      link: 'Link',
      folder: 'Link or folder path',
      file: 'File',
      version: 'Version',
      allVersions: 'for all versions',
      key: 'Key of the file',
      tempo: 'Tempo of the file',
      asSong: 'same as the song',
      stems: 'Stems',
      stemsHint: 'drums, bass, click, cues',
      megabytes: 'MB',
      uploading: 'Uploading…',
      needsNetwork: 'network required',
      otherKey: 'The file is in {file}, the song is in {song}',
      otherTempo: 'The file tempo is {file}, the song tempo is {song}',
      badLink: 'Enter a link that starts with https://',
      needSource: 'Choose a file or enter a link that starts with https://',
      badKey: 'Enter a key, for example D or F#m',
      badTempo: 'Enter a tempo from 20 to 300',
      file_type: 'This file does not fit the chosen type',
      file_size: 'The file is larger than 50 MB',
      file_empty: 'The file is empty',
      reference: 'Reference',
      audio: 'Audio',
      video: 'Video',
      multitrack: 'Multitrack',
      sheet: 'Sheet music and charts',
      click: 'Click and cues',
    },
    arrangement: {
      title: 'Playing order',
      asText: 'As in the text',
      add: 'Add section',
      earlier: 'Earlier',
      later: 'Later',
      remove: 'Remove',
      missing: 'Sections missing from the text',
    },
    setlistEditor: {
      name: 'Setlist name',
      date: 'Date and time',
      leader: 'Service leader',
      status: 'Status',
      draft: 'Draft',
      ready: 'Ready',
      done: 'Past',
      noSongs: 'No songs yet',
      addSong: 'Add a song from the library',
      searchHint: 'Title, author or tag',
      notFound: 'Nothing found',
      songMissing: 'The song was deleted or is not available',
      moveUp: 'Move up',
      moveDown: 'Move down',
      settings: 'Settings',
      remove: 'Remove from the list',
      lastTime: 'Last time',
      version: 'Version',
      key: 'Key for this service',
      tempo: 'Tempo for this service',
      asSong: 'Same as the song',
      noKey: 'The song has no key',
      note: 'Note',
      noteHint: 'for example, guitar only intro',
      segue: 'No pause before the next song',
      order: 'Section order',
      media: 'Media',
      otherKey: 'not in {key}',
      memberHint: 'The leader will see your changes and decide whether to accept them.',
      needsNetwork: 'The name loads when online',
      view_edit: 'Edit',
      view_rehearsal: 'Rehearsal',
      view_print: 'Print',
      stage: 'Stage',
      print: 'Print',
      copy: 'Copy setlist',
      removeSetlist: 'Delete setlist',
      removeConfirm: 'Delete this setlist?',
    },
    stage: {
      song: 'Song',
      settings: 'Settings',
      wholeSong: 'Whole song',
      bySections: 'By sections',
      transpose: 'Transpose',
      capo: 'Capo',
      textSize: 'Text size',
      metronome: 'Metronome',
      metronomeOn: 'Start metronome',
      metronomeOff: 'Stop metronome',
      nextSong: 'Next song',
      segue: 'Straight into',
      empty: 'The setlist has no songs yet',
      midiConnect: 'Connect a MIDI pedal',
      midiRelearn: 'Change MIDI pedal buttons',
      midiPressNext: 'Press the “forward” pedal',
      midiPressPrevious: 'Now press the “back” pedal',
      midiFailed: 'MIDI is not available in this browser',
      cancel: 'Cancel',
      exit: 'To setlists',
      offline: 'Offline',
      loading: 'Loading…',
      linkGone: 'This link no longer works. Ask the leader for a new one.',
      linkFailed: 'Could not load. We will try again when you are back online.',
    },
    setlistShare: {
      title: 'View by QR code',
      hint: 'Anyone with this link can view the setlist with lyrics and notes without signing in.',
      days: 'Valid, days',
      create: 'Create link',
      replace: 'Replace link',
      revoke: 'Revoke',
      copy: 'Copy link',
      copied: 'Copied',
      until: 'Valid until',
      expired: 'The link has expired',
      needsNetwork: 'Managing the link needs an internet connection',
      confirmReplace: 'The old QR code will stop working. Replace it?',
      confirmRevoke: 'Guests will lose access to the setlist. Revoke?',
    },
    songView: {
      key: 'Key',
      tempo: 'Tempo',
      timeSignature: 'Time signature',
      capo: 'Capo',
      chordShapes: 'shapes',
      semitoneDown: 'Semitone down',
      semitoneUp: 'Semitone up',
      textSmaller: 'Smaller text',
      textLarger: 'Larger text',
      previousSection: 'Previous section',
      nextSection: 'Next section',
      next: 'Next',
      verse: 'Verse',
      chorus: 'Chorus',
      bridge: 'Bridge',
      intro: 'Intro',
      interlude: 'Interlude',
      outro: 'Outro',
    },
    songProposals: {
      title: 'Suggested edits',
      empty: 'No edits waiting for a decision',
      accept: 'Accept',
      reject: 'Reject',
      memberEdit: 'Suggested by a member',
      offlineConflict: 'Conflict after working offline',
      newRecord: 'New record',
      waiting: 'Waiting for the leader',
      before: 'Before',
      after: 'After',
      needsNetwork: 'You need to be online to accept or reject',
    },
    library: {
      title: 'Library',
      searchPlaceholder: 'Search songs by title or artist...',
      searchButton: 'Search',
      searchResults: 'Search results',
      noResults: 'No results found',
      addToLibrary: 'Add',
      added: 'Added',
      adding: 'Adding...',
      remove: 'Remove',
      removing: 'Removing...',
      addFailed: 'Failed to add song',
      removeFailed: 'Failed to remove song',
      myLibrary: 'My library',
      empty: 'Library is empty',
      emptyHint: 'Add songs using search above.',
      songKey: 'Key',
      songBpm: 'BPM',
    },
    profile: {
      title: 'Profile',
      subtitle: 'Edit your basic information and interface settings.',
      email: 'Email',
      bio: 'About me',
      interfaceSettings: 'Interface settings',
      theme: 'Theme',
      themeSystem: 'System',
      themeLight: 'Light',
      themeDark: 'Dark',
      compactView: 'Compact view',
      showTimestamps: 'Show timestamps',
      save: 'Save',
      saving: 'Saving...',
      saved: 'Saved',
      loading: 'Loading...',
    },
    groups: {
      title: 'Groups',
      create: '+ Create',
      noGroups: "You don't have any groups yet",
      createFirst: 'Create your first group',
      back: 'Back',
      newTitle: 'New group',
      groupName: 'Group name',
      groupNamePlaceholder: 'Your group name',
      creating: 'Creating...',
      createSubmit: 'Create group',
      members: 'Members',
      membersCount: (n) => `${n} members`,
      unknownUser: 'Unknown',
      inviteTitle: 'Invite',
      pendingTitle: 'Pending responses',
      roles: {
        leader: 'Leader',
        deputy: 'Deputy',
        switcher: 'Switcher',
        member: 'Member',
      },
      invite: {
        searchPlaceholder: 'Start typing name or email',
        noName: 'No name',
        noUsersFound: 'No users found',
        chooseUser: 'Select a user from the list',
        sent: 'Invitation sent!',
        sending: 'Sending...',
        send: 'Send invitation',
        cancel: 'Cancel',
        cancelling: 'Cancelling...',
        cancelConfirm:
          'Cancel this invitation? After that, the person will not be able to join with it.',
      },
    },
    auth: {
      subtitle: 'OPEN. PLAY. SHINE.',
      updatePasswordTitle: 'Update password',
      newPassword: 'New password',
      confirmPassword: 'Confirm password',
      savePassword: 'Save password',
      savingPassword: 'Saving...',
      passwordTooShort: 'Password must be at least 6 characters',
      passwordsDoNotMatch: 'Passwords do not match',
      loginTitle: 'Sign in',
      passwordUpdated: 'Password updated successfully. You can now sign in with your new password.',
      invalidLink: 'The link is invalid or has expired. Request a new email.',
      accountBlocked: 'Your account has been blocked. Contact an administrator.',
      passwordLabel: 'Password',
      forgotPassword: 'Forgot password?',
      loginSubmitting: 'Signing in...',
      loginSubmit: 'Sign in',
      noAccount: "Don't have an account yet?",
      registerLink: 'Sign up',
      registerTitle: 'Sign up',
      nameLabel: 'Name',
      namePlaceholder: 'Alex',
      passwordPlaceholder: 'at least 6 characters',
      registerSubmitting: 'Signing up...',
      registerSubmit: 'Create account',
      registerDuplicateEmail:
        'This email is already registered. If this is your account, try signing in or resetting your password.',
      hasAccount: 'Already have an account?',
      loginLink: 'Sign in',
      forgotTitle: 'Password recovery',
      forgotDescription: 'Enter your email and we will send a link to set a new password.',
      forgotSent: 'Email sent. Check your inbox and follow the link.',
      forgotSubmitting: 'Sending...',
      forgotSubmit: 'Send link',
      backToLogin: 'Back to sign in',
      checkEmailTitle: 'Check your email',
      checkEmailDescription:
        'We sent a confirmation link to your email. Click it to activate your account.',
      checkEmailConfirmed: 'Already confirmed?',
      resetTitle: 'New password',
      resetDescription: 'Enter a new password for your account.',
      resetPlaceholder: 'at least 6 characters',
      resetConfirmLabel: 'Confirm password',
      resetConfirmPlaceholder: 'repeat password',
      resetSubmitting: 'Saving...',
      resetSubmit: 'Update password',
    },
    errors: {
      appLoadFailed: 'Failed to load page',
      appRetry: 'Try again',
      authFailed: 'Authorization error',
      authRetry: 'Try again',
      adminFailed: 'Admin panel error',
      adminRefresh: 'Refresh',
    },
    admin: {
      layout: {
        panelTitle: 'Admin panel',
        signedInAs: 'Signed in',
        defaultActorName: 'Administrator',
      },
      users: {
        tableUser: 'User',
        tableRole: 'Role',
        tableStatus: 'Status',
        tableActions: 'Actions',
        noName: 'No name',
        noEmail: 'email not specified',
        roleRootAdmin: 'Root administrator',
        roleAdmin: 'Administrator',
        roleUser: 'User',
        statusBlacklisted: 'Blacklisted',
        statusBlocked: 'Blocked',
        statusActive: 'Active',
        open: 'Open',
        back: '← Back',
        backToUsers: '← Back to users',
        notFound: 'User not found',
        blockedReason: 'Block reason',
        blacklistedReason: 'Blacklist reason',
      },
      verifyDevice: {
        title: 'Admin sign-in verification',
        description:
          'This is the second authorization step. Enter the security code, then this device will be saved as trusted.',
        codePlaceholder: 'Second-step code',
        submit: 'Verify device',
        errors: {
          invalidCode: 'Invalid second-step code. Please try again.',
          config:
            'Second-step code is not configured on the server. Contact your system administrator.',
          deviceSaveFailed: 'Failed to verify the device. Please try again later.',
          fallback: 'Something went wrong. Please try again.',
        },
      },
      createAdmin: {
        title: 'Create administrator',
        namePlaceholder: 'Name',
        passwordPlaceholder: 'Strong password',
        submit: 'Create',
        submitting: 'Creating...',
        success: 'Administrator created',
        unknownError: 'An error occurred while performing this action',
      },
      userActions: {
        unknownError: 'An error occurred while performing this action',
        blockReason: 'Block reason',
        block: 'Block',
        unblock: 'Unblock',
        blacklistReason: 'Blacklist reason',
        blacklist: 'Blacklist',
        hardDelete: 'Hard delete',
        removeAdmin: 'Remove admin rights',
        blocked: 'User has been blocked',
        unblocked: 'User has been unblocked',
        blacklisted: 'User has been blacklisted',
        deleted: 'User has been deleted',
        adminRemoved: 'Admin rights removed',
      },
      userGroups: {
        createdGroups: 'Created groups',
        noCreatedGroups: 'No created groups',
        memberGroups: 'Membership groups',
        noMemberGroups: 'Not a member of any groups',
        leader: 'Leader',
        rolePrefix: 'Role',
        openAsApp: 'Open in app view',
        noName: 'No name',
        noEmail: 'email not specified',
      },
      i18n: {
        pageTitle: 'Languages & Translations',
        pageDescription:
          'Format: one variable (`app.nav.users`) and many translations by language. You can add, disable, and delete languages, variables, and individual translations.',
        fallbackSuccess: 'Operation completed',
        fallbackError: 'Something went wrong',
        loadingLanguages: 'Loading languages...',
        loadingMatrix: 'Loading translation matrix...',
        loadingAudit: 'Loading audit...',
        importExportTitle: 'Import / Export',
        exportJson: 'Export JSON',
        importJson: 'Import JSON',
        auditTitle: 'Translation changes audit',
        noAudit: 'No records yet',
        addLanguage: 'Add language',
        saveLanguage: 'Save language',
        noLanguages: 'No languages yet',
        enabled: 'enabled',
        disabled: 'disabled',
        defaultLanguage: 'default',
        systemLanguage: 'system',
        disable: 'Disable',
        enable: 'Enable',
        delete: 'Delete',
        bootstrapCatalog: 'Sync built-in catalog',
        coverageLabel: 'Coverage',
        generateDrafts: 'Produce translation',
        selectAll: 'Select all',
        selectedRows: 'Selected rows',
        targetLanguage: 'Target language',
        disableSelected: 'Disable translations',
        deleteSelected: 'Delete translations',
        englishShort: 'Eng',
        ukrainianShort: 'Ukr',
        russianShort: 'Rus',
        addVariable: 'Add translation variable',
        variableDescriptionPlaceholder: 'Menu item "Languages & Translations"',
        sourceTextPlaceholder: 'Source text in English',
        saveVariable: 'Save variable',
        saveSource: 'Save source',
        matrixTitle: 'Translation matrix',
        noVariables: 'No variables yet',
        noDescription: 'No description',
        variableEnabled: 'variable enabled',
        variableDisabled: 'variable disabled',
        translationEnabled: 'translation enabled',
        translationDisabled: 'translation disabled',
        translationMissing: 'translation not set yet',
        enterTranslation: 'Enter translation',
        save: 'Save',
        statusDraft: 'Draft',
        statusNeedsReview: 'Needs review',
        statusPublished: 'Published',
        providerLabel: 'Provider',
        disableTranslation: 'Disable translation',
        enableTranslation: 'Enable translation',
        deleteTranslation: 'Delete translation',
      },
      languages: {
        title: 'Languages & Translations',
        searchPlaceholder: 'Search language to add...',
        addBtn: '+ Add',
        selected: 'Selected',
        translate: 'Translate',
        enable: 'Enable',
        disable: 'Disable',
        delete: 'Delete',
        translateTitle: 'Translate language',
        emptyOnly: 'Only empty values',
        emptyOnlyHint: 'Translate only keys where translation is missing',
        allValues: 'Whole language',
        allValuesHint: 'Replace all existing translations with new ones',
        cancel: 'Cancel',
        source: 'source',
        system: 'System',
        enabled: '✓ Enabled',
        disabled: 'Disabled',
        matrixTitle: 'Translation matrix',
        notFilled: 'not filled',
        filterAll: 'All',
        filterEmpty: 'Empty',
        columnLanguage: 'Language',
        columnCode: 'Code',
        columnStatus: 'Status',
        columnCoverage: 'Coverage',
        columnKey: 'Key',
        columnEnglish: 'English',
      },
      settings: {
        title: 'Site settings',
        description: 'Manage global project values that are shown across the whole site.',
        menuSite: 'Site',
        menuAccess: 'Access',
        menuIntegrations: 'Integrations',
        general: 'General',
        contacts: 'Contacts',
        registration: 'Registration',
        maintenance: 'Maintenance',
        aiTranslation: 'AI Translation',
        appName: 'Site name',
        appSlogan: 'Slogan',
        contactEmail: 'Support email',
        privacyUrl: 'Privacy Policy URL',
        termsUrl: 'Terms of Service URL',
        allowRegistration: 'Allow new registrations',
        allowRegistrationHint: 'If disabled, new users cannot sign up',
        enableMaintenance: 'Enable maintenance mode',
        enableMaintenanceHint: 'When enabled, visitors are redirected to the maintenance page',
        maintenanceWarning: '⚠ Maintenance mode is ON — visitors cannot access the site',
        maintenanceTitle: 'Title',
        maintenanceMessage: 'Message',
        maintenanceEta: 'Expected completion time',
        maintenanceEtaPlaceholder: 'e.g. 15:00, March 16 2026',
        preview: 'Preview',
        aiProvider: 'Provider',
        aiApiKey: 'API Key',
        providerAnthropic: 'Anthropic (Claude)',
        providerOpenai: 'OpenAI (GPT)',
        aiHint: 'Used for automatic translation of interface variables from English',
        verify: 'Verify',
        verifyValid: '✓ Valid',
        verifyInvalid: '✗ Invalid',
        show: 'Show',
        hide: 'Hide',
        currentKey: 'Current key',
        save: 'Save',
        saved: 'Saved',
      },
      plans: {
        title: 'Billing Plans',
        description: 'Manage tiers and licensing',
        navLabel: 'Plans',
        tableSort: 'Sort order',
        tableName: 'Name',
        tablePrice: 'Monthly price',
        tableYearlyPrice: 'Yearly price',
        tableFree: 'Free',
        tableActive: 'Active',
        tableTrialDays: 'Trial days',
        tableActions: 'Actions',
        limitsSectionTitle: 'Limits',
        featuresSectionTitle: 'Features',
        createTitle: 'New plan',
        editTitle: 'Edit plan',
        fieldName: 'Name',
        fieldDescription: 'Description',
        fieldPriceMonthly: 'Monthly price',
        fieldPriceYearly: 'Yearly price',
        fieldFirstMonthPrice: 'First month price',
        fieldTrialDays: 'Trial days',
        fieldSortOrder: 'Sort order',
        fieldIsActive: 'Active',
        fieldIsFreePlan: 'Free plan',
        limitInfinite: 'Unlimited',
        save: 'Save',
        saving: 'Saving...',
        create: 'Create plan',
        creating: 'Creating plan...',
        delete: 'Delete',
        deleteConfirm: 'Delete plan?',
        successCreated: 'Plan created',
        successUpdated: 'Plan updated',
        successDeleted: 'Plan deleted',
        errorLoad: 'Failed to load plans',
        cannotDeleteFree: 'Cannot delete free plan',
        cannotDeleteHasUsers: 'Cannot delete plan — active users exist',
        valueInfiniteHint: 'Leave empty or -1 for unlimited',
        unknownError: 'An error occurred',
      },
    },
  },
}

export const defaultLocale: StaticLocale = 'en'

export function isLocale(value: unknown): value is StaticLocale {
  return typeof value === 'string' && locales.includes(value as StaticLocale)
}

export function normalizeLocale(value: unknown): Locale {
  if (typeof value !== 'string') return defaultLocale
  const cleaned = value.trim().toLowerCase()
  return cleaned || defaultLocale
}

export function getBaseTranslations(locale: Locale): TranslationTree {
  return isLocale(locale) ? translations[locale] : translations[defaultLocale]
}
