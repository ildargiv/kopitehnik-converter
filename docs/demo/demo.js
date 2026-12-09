/* KopiTehnik Converter — browser demo.
 *
 * RAW is decoded by LibRaw compiled to WebAssembly (libraw-wasm-nothread,
 * ISC licence, vendored in vendor/libraw). The development math below is a
 * JavaScript port of core/raw.py: percentiles decide the exposure, an ACES
 * shoulder protects the highlights, channel medians neutralise a colour cast,
 * and the strength slider blends the automatic look with the plain decode.
 *
 * Everything runs in this tab. No file leaves the machine.
 */

const RAW_RE = /\.(3fr|ari|arw|bay|cap|cr2|cr3|crw|dcr|dcs|dng|drf|eip|erf|fff|gpr|iiq|k25|kdc|mdc|mef|mos|mrw|nef|nrw|obm|orf|pef|ptx|pxn|r3d|raf|raw|rw2|rwl|rwz|sr2|srf|srw|x3f)$/i;
const IMAGE_RE = /\.(jpe?g|png|webp|tiff?|bmp|avif|heic|heif)$/i;
const LOCKED_RE = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|rtf|heic|heif|psd|svg|zip)$/i;
const RAW_SETTINGS = {
  useCameraWb: true,
  noAutoBright: true,
  outputBps: 16,
  outputColor: 1,
  gamm: [1, 1],
  highlight: 2,      // Blend
  userQual: 3,
  useCameraMatrix: 1,
};
const MAX_FILES = 8;
const MAX_SIDE = 5000;
const PREVIEW_SIDE = 1600;
const MAX_FULL_PIXELS = 32e6;   // above this LibRaw decodes at half size

/* The wasm build of LibRaw ignores the `gamm` setting and returns the picture
 * with a fixed ~1.8 display gamma (the ProPhoto curve). The desktop pipeline
 * works in linear light, so the decode is linearised first; without this the
 * automatic exposure would see a bright, low-contrast frame and produce a dull
 * result. The exponent was measured against rawpy on the same files. */
const WASM_GAMMA = 1.8;

/* ------------------------------------------------------------------ text */

const I18N = {
  en: {
    title: "Try KopiTehnik Converter in the browser",
    h1: "Develop RAW and build a print sheet here",
    lead: "Camera RAW development and print sheets, with the same math as the Windows program — no installation needed.",
    privacy: "Photos are not uploaded: everything is computed in this tab.",
    dropTitle: "Drop photos or camera RAW",
    dropHint: "or click to choose files",
    dropFormats: "DNG/Ultra RAW, CR2/CR3, NEF, ARW, RAF, ORF, RW2, JPG, PNG, WebP, TIFF — up to 8 files",
    busy: "Developing…",
    loadingLibraw: "Loading LibRaw (1.4 MB)…",
    reading: "Reading the file…",
    decoding: "Developing the RAW…",
    compare: "Before",
    compareBack: "After",
    controlsH: "Development",
    controlsNote: "The same automatic development as in the program: exposure from the frame, soft highlights, colour balance, vibrance and sharpening.",
    strength: "Auto development",
    sharpen: "Sharpening",
    brightness: "Brightness",
    contrast: "Contrast",
    saturation: "Saturation",
    reset: "Reset",
    sheetH: "Print sheet",
    previewH: "Sheet preview",
    preset: "Layout",
    preset10: "10×15 on A4",
    preset9: "9×12 on A4",
    presetContact: "Contact sheet 4×5",
    captions: "Captions under photos",
    format: "Format",
    saveSheet: "Download sheet",
    savePhoto: "Download photo",
    print: "Print in browser",
    sheetNote: "The sheet is built at 300 dpi; the browser prints it through the system dialog.",
    lockedH: "Only in the Windows program",
    lockedLead: "These parts need a desktop. Install the program and they work.",
    badge: "Requires installation",
    install: "Install the program",
    ctaH: "Need the full set?",
    ctaP: "The program is free for Windows 10 and 11, needs no administrator rights and speaks nine languages.",
    footNote: "Browser demo: camera RAW, colour and print sheets. The desktop program adds PDF, Office, OCR, folders and the MCP server for AI agents.",
    errDecode: "This RAW could not be decoded in the browser. The desktop program has a LightCraft fallback for such cameras.",
    errImage: "The browser cannot open this image. Try JPG, PNG, WebP or TIFF.",
    errTooBig: "The file is larger than 400 MB.",
    lockedDrop: "This format works only in the desktop program. Install it and the file will open.",
    maxFiles: "The demo takes up to 8 files at a time.",
    noFiles: "Choose at least one photo.",
    sheetReady: "Sheet ready.",
  stopped: "Stopped.",
    photoReady: "Photo ready.",
    printBlocked: "The browser blocked the print window. Allow pop-ups for this page.",
    metaSize: "size",
    metaShot: "shot",
  },
  ru: {
    title: "Попробуйте KopiTehnik Converter в браузере",
    h1: "Проявите RAW и соберите лист прямо здесь",
    lead: "Проявка RAW с камер и листы для печати — по той же математике, что в программе для Windows, без установки.",
    privacy: "Фотографии никуда не отправляются: всё считается в этой вкладке.",
    dropTitle: "Перетащите фотографии или RAW с камеры",
    dropHint: "или нажмите, чтобы выбрать файлы",
    dropFormats: "DNG/Ultra RAW, CR2/CR3, NEF, ARW, RAF, ORF, RW2, JPG, PNG, WebP, TIFF — до 8 файлов",
    busy: "Проявляю…",
    loadingLibraw: "Загружаю LibRaw (1,4 МБ)…",
    reading: "Читаю файл…",
    decoding: "Проявляю RAW…",
    compare: "До",
    compareBack: "После",
    controlsH: "Проявка",
    controlsNote: "Та же автопроявка, что в программе: экспозиция по кадру, мягкая светотень, баланс цвета, насыщенность и резкость.",
    strength: "Автопроявка",
    sharpen: "Резкость",
    brightness: "Яркость",
    contrast: "Контраст",
    saturation: "Насыщенность",
    reset: "Сбросить",
    sheetH: "Лист для печати",
    previewH: "Предпросмотр листа",
    preset: "Раскладка",
    preset10: "10×15 на A4",
    preset9: "9×12 на A4",
    presetContact: "Контактный лист 4×5",
    captions: "Подписи под фото",
    format: "Формат",
    saveSheet: "Скачать лист",
    savePhoto: "Скачать фото",
    print: "Печать в браузере",
    sheetNote: "Лист собирается в 300 dpi; браузер печатает его через системный диалог.",
    lockedH: "Только в программе для Windows",
    lockedLead: "Эти части требуют настольной системы. Установите программу — и они заработают.",
    badge: "Нужна установка",
    install: "Установить программу",
    ctaH: "Нужен полный набор?",
    ctaP: "Программа бесплатна для Windows 10 и 11, не требует прав администратора и говорит на девяти языках.",
    footNote: "Демо в браузере: RAW с камер, цвет и листы для печати. В настольной программе ещё PDF, Office, распознавание сканов, папки и MCP-сервер для ИИ-агентов.",
    errDecode: "Этот RAW не удалось проявить в браузере. В настольной программе для таких камер есть запасной движок LightCraft.",
    errImage: "Браузер не открыл это изображение. Попробуйте JPG, PNG, WebP или TIFF.",
    errTooBig: "Файл больше 400 МБ.",
    lockedDrop: "Этот формат работает только в настольной программе. Установите её — и файл откроется.",
    maxFiles: "Демо принимает до 8 файлов за раз.",
    noFiles: "Выберите хотя бы одну фотографию.",
    sheetReady: "Лист готов.",
  stopped: "Остановлено.",
    photoReady: "Фото готово.",
    printBlocked: "Браузер заблокировал окно печати. Разрешите всплывающие окна для этой страницы.",
    metaSize: "размер",
    metaShot: "съёмка",
  },
};

const LOCKED = [
  { key: "pdf", title: {
      en: "PDF editor and scan recognition",
      ru: "Редактор PDF и распознавание сканов",
    }, text: {
      en: "Insert and move text, erase areas, recognise scans locally without a cloud, save to Word or Excel.",
      ru: "Вставлять и двигать текст, стирать области, распознавать сканы локально, без облака, сохранять в Word или Excel.",
    } },
  { key: "office", title: {
      en: "Word, PowerPoint, Excel",
      ru: "Word, PowerPoint, Excel",
    }, text: {
      en: "Import Office documents and turn them into PDF or images.",
      ru: "Импортировать документы Office и превращать их в PDF или изображения.",
    } },
  { key: "heic", title: { en: "HEIC and HEIF", ru: "HEIC и HEIF" }, text: {
      en: "Always supported in the program. A browser opens HEIC only when the browser itself knows the format.",
      ru: "В программе поддерживаются всегда. Браузер открывает HEIC, только если сам знает этот формат.",
    } },
  { key: "batch", title: {
      en: "Folders, batches, command line",
      ru: "Папки, пакеты, командная строка",
    }, text: {
      en: "Whole folders with multi-threading, scripts, and an MCP server so AI agents can run the workflow.",
      ru: "Целые папки с многопоточностью, скрипты и MCP-сервер, чтобы процессом управлял ИИ-агент.",
    } },
  { key: "icc", title: { en: "ICC profiles and EXIF", ru: "ICC-профили и EXIF" }, text: {
      en: "Embedded profiles converted to sRGB, shooting data written into the saved files.",
      ru: "Встроенные профили с приводом к sRGB, данные съёмки записываются в сохранённые файлы.",
    } },
  { key: "print", title: {
      en: "Printing with paper settings",
      ru: "Печать с настройками бумаги",
    }, text: {
      en: "Printer choice, paper sizes, margins, copies, colour or B/W — instead of the browser print dialog.",
      ru: "Выбор принтера, форматы бумаги, поля, копии, цвет или ч/б — вместо диалога печати браузера.",
    } },
];

/* ---------------- app-matching strings (same keys as the desktop app) ---------------- */

Object.assign(I18N.en, {
  app_title: "KopiTehnik Converter",
  appSubtitle: "Photos and documents to JPG, PNG, TIFF or PDF with colour correction",
  title: "KopiTehnik Converter — in the browser",
  programs: "Programs",
  about: "About",
  theme_toggle: "Light or dark theme",
  card_source: "Source",
  card_output: "Output",
  card_frame: "Frame",
  card_color: "Colour",
  card_raw: "RAW",
  add_files: "Add files",
  clear_files: "Back to the folder",
  rescan: "Refresh list",
  input_placeholder: "Folder with source files",
  output_placeholder: "Folder for converted files",
  browse: "Choose folder",
  open_output: "Open output folder",
  keep_structure: "Keep sub-folders",
  merge_pdf: "Everything in one PDF",
  pdf_hint: "Every file becomes one PDF with all its pages. Word, PowerPoint, Excel and PDF files without colour changes or rotation keep real text instead of a picture.",
  sheet_enable: "Several photos on one sheet",
  sheet_preset: "Ready layout",
  sheet_paper: "Paper",
  sheet_grid: "Columns × rows",
  sheet_fixed: "Photo size, cm",
  sheet_copies: "Copies of each photo",
  sheet_margin: "Margin, mm",
  sheet_gap: "Gap between photos, mm",
  sheet_landscape: "Landscape sheet",
  sheet_fill: "Fill the cell (crops the photo)",
  sheet_rotate: "Turn photos to fit the cell",
  sheet_marks: "Cut marks in the margins",
  sheet_captions: "Caption with the file name",
  sheet_hint: "The working browser layouts: 10×15 photos on A4, 9×12 photos on A4, contact sheet 4×5. The desktop program has ready layouts for passport and document photos.",
  sheet_view: "Sheet",
  ratio: "Crop format",
  ratio_original: "No crop",
  size_preset: "Preset size",
  fill_color: "Margin colour",
  fill_white: "White",
  fit_crop: "Crop",
  fit_fit: "Fit whole photo",
  orient_auto: "Like photo",
  orient_landscape: "Landscape",
  orient_portrait: "Portrait",
  rotate: "Rotation",
  rotate_left: "Rotate left",
  rotate_right: "Rotate right",
  mirror_h: "Flip horizontally",
  mirror_v: "Flip vertically",
  tilt: "Tilt",
  undo_action: "↶ Undo",
  redo_action: "↷ Redo",
  crop_big: "Precise frame, full screen",
  frame_edit: "Crop",
  frame_hint: "Drag across the photo to draw a frame; drag its corners, sides or the whole frame. Arrows move it by 1 pixel (Shift: 10), Ctrl+arrows resize it. When the frame is exact press Crop. Double-click inside the frame crops, on the finished crop brings the frame back, outside the frame removes it (right-click: menu). Ctrl+Z undoes, Ctrl+Y redoes. Documents are never cropped.",
  reset: "Reset",
  apply_to_all: "Apply to all",
  reset_this: "Reset for this one",
  scope_all: "All photos",
  scope_one: "This one only",
  scope_hint: "Settings apply to every photo.",
  pipette: "Picker",
  wb_reset: "Reset",
  wb_hint: "White balance not changed",
  preset_auto: "Auto",
  preset_super: "Super",
  preset_bw: "B&W",
  preset_vivid: "Vivid",
  auto: "Auto correction",
  brightness: "Brightness",
  contrast: "Contrast",
  saturation: "Saturation",
  gamma: "Midtones",
  red: "Red",
  green: "Green",
  blue: "Blue",
  cyan: "Cyan",
  magenta: "Magenta",
  yellow: "Yellow",
  color_hint: "Double-click a slider to reset it.",
  raw_auto_on: "Auto-improve RAW",
  raw_hint: "Exposure, shadows, colour balance and vibrance are chosen from the frame itself. DNG/Ultra RAW, CR2/CR3, NEF, ARW, RAF, ORF, RW2, PEF and more. The preview updates at once; the full frame is developed on conversion.",
  raw_auto: "Auto strength",
  raw_sharpen: "Sharpening",
  raw_denoise: "Colour noise",
  raw_engine: "Engine",
  raw_engine_native: "LibRaw (built-in)",
  raw_engine_lightcraft: "LightCraft",
  raw_engine_embedded: "Camera render (embedded JPEG)",
  tab_files: "Files",
  tab_log: "Log",
  show_original: "Original",
  compare: "Original",
  compareBack: "After",
  convert: "Convert",
  print: "Print",
  stop: "Stop",
  open_result: "Open output",
  ready: "Ready",
  quality: "JPG quality",
  doc_dpi: "Resolution (dpi)",
  format: "Output format",
  format_jpeg: "JPEG",
  format_png: "PNG",
  format_tiff: "TIFF",
  format_pdf: "PDF",
  found_label: "Files: {n}",
  found_label_empty: "Files: 0",
  foundN: "Files: {n}",
  preset10: "10×15 photos on A4, with cut marks",
  preset9: "9×12 photos on A4, with cut marks",
  presetContact: "A4 contact sheet, 4×5 with captions",
  previewH: "Sheet preview",
  saveSheet: "Download sheet",
  savePhoto: "Download photo",
  close: "Close",
  badge: "Requires installation",
  lockedMsg: "This part works only in the desktop program. Install it and it will work.",
  lockedH: "Only in the Windows program",
  lockedLead: "These parts need a desktop. Install the program and they work.",
  install: "Install the program",
  dropTitle: "Drop files or a folder here, or choose a folder on the left",
  dropHint: "Drop photos or camera RAW here, or click to choose files",
  dropFormats: "DNG/Ultra RAW, CR2/CR3, NEF, ARW, RAF, ORF, RW2, JPG, PNG, WebP, TIFF",
});

Object.assign(I18N.ru, {
  app_title: "КопиТехник - конвертор",
  appSubtitle: "Фото и документы в JPG, PNG, TIFF или PDF с коррекцией цвета",
  title: "КопиТехник Converter — в браузере",
  programs: "Программы",
  about: "О программе",
  theme_toggle: "Светлая или тёмная тема",
  card_source: "Источник",
  card_output: "Результат",
  card_frame: "Кадр",
  card_color: "Цвет",
  card_raw: "RAW",
  add_files: "Добавить файлы",
  clear_files: "Вернуть папку",
  rescan: "Обновить список",
  input_placeholder: "Папка с исходными файлами",
  output_placeholder: "Папка для готовых файлов",
  browse: "Выбрать папку",
  open_output: "Открыть папку результата",
  keep_structure: "Сохранять вложенные папки",
  merge_pdf: "Всё в один PDF",
  pdf_hint: "Каждый файл станет одним PDF со всеми страницами. Документы Word, PowerPoint, Excel и PDF без коррекции цвета и поворота сохраняются с настоящим текстом, а не картинкой.",
  sheet_enable: "Несколько фото на одном листе",
  sheet_preset: "Готовая раскладка",
  sheet_paper: "Бумага",
  sheet_grid: "Столбцов × строк",
  sheet_fixed: "Размер фото, см",
  sheet_copies: "Копий каждого фото",
  sheet_margin: "Поля, мм",
  sheet_gap: "Зазор между фото, мм",
  sheet_landscape: "Альбомный лист",
  sheet_fill: "Заполнять ячейку (с обрезкой)",
  sheet_rotate: "Поворачивать фото под ячейку",
  sheet_marks: "Метки реза на полях",
  sheet_captions: "Подписывать именем файла",
  sheet_hint: "Рабочие раскладки в браузере: фото 10×15 на A4, фото 9×12 на A4, контактный лист 4×5. В настольной программе есть готовые раскладки на документы и паспорт.",
  sheet_view: "Лист",
  ratio: "Формат обрезки",
  ratio_original: "Без обрезки",
  size_preset: "Готовый размер",
  fill_color: "Цвет полей",
  fill_white: "Белый",
  fit_crop: "Обрезать",
  fit_fit: "Вписать целиком",
  orient_auto: "Как у фото",
  orient_landscape: "Альбомная",
  orient_portrait: "Книжная",
  rotate: "Поворот",
  rotate_left: "Повернуть влево",
  rotate_right: "Повернуть вправо",
  mirror_h: "Отразить по горизонтали",
  mirror_v: "Отразить по вертикали",
  tilt: "Наклон",
  undo_action: "↶ Отменить",
  redo_action: "↷ Вернуть",
  crop_big: "Точная рамка на весь экран",
  frame_edit: "Кадрировать",
  frame_hint: "Проведите мышью по фото, чтобы нарисовать рамку; тяните её углы, стороны или всю рамку. Стрелки двигают её на 1 пиксель (Shift: на 10), Ctrl+стрелки меняют размер. Когда рамка точная, нажмите «Кадрировать». Двойной щелчок внутри рамки кадрирует, по готовому кадру возвращает рамку, вне рамки убирает её (правая кнопка мыши: меню). Ctrl+Z отменяет, Ctrl+Y возвращает. Документы не обрезаются.",
  reset: "Сбросить",
  apply_to_all: "Применить ко всем",
  reset_this: "Сбросить для этого",
  scope_all: "Всем фото",
  scope_one: "Только этому",
  scope_hint: "Настройки применяются ко всем фото.",
  pipette: "Пипетка",
  wb_reset: "Сбросить",
  wb_hint: "Баланс белого не изменён",
  preset_auto: "Авто",
  preset_super: "Супер",
  preset_bw: "Ч/Б",
  preset_vivid: "Ярко",
  auto: "Автокоррекция",
  brightness: "Яркость",
  contrast: "Контраст",
  saturation: "Насыщенность",
  gamma: "Средние тона",
  red: "Красный",
  green: "Зелёный",
  blue: "Синий",
  cyan: "Голубой",
  magenta: "Пурпурный",
  yellow: "Жёлтый",
  color_hint: "Двойной щелчок по ползунку сбрасывает его.",
  raw_auto_on: "Автоулучшение RAW",
  raw_hint: "Экспозиция, светотень, баланс и насыщенность подбираются по самому кадру. DNG/Ultra RAW, CR2/CR3, NEF, ARW, RAF, ORF, RW2, PEF и другие. Превью обновляется сразу, полный кадр разрабатывается при конвертации.",
  raw_auto: "Автосила",
  raw_sharpen: "Резкость",
  raw_denoise: "Цветовой шум",
  raw_engine: "Движок",
  raw_engine_native: "LibRaw (встроенный)",
  raw_engine_lightcraft: "LightCraft",
  raw_engine_embedded: "Рендер камеры (встроенный JPEG)",
  tab_files: "Файлы",
  tab_log: "Журнал",
  show_original: "Оригинал",
  compare: "До",
  compareBack: "После",
  convert: "Конвертировать",
  print: "Печать",
  stop: "Стоп",
  open_result: "Открыть результат",
  ready: "Готово",
  quality: "Качество JPG",
  doc_dpi: "Разрешение (dpi)",
  format: "Формат вывода",
  format_jpeg: "JPEG",
  format_png: "PNG",
  format_tiff: "TIFF",
  format_pdf: "PDF",
  found_label: "Файлов: {n}",
  found_label_empty: "Файлов: 0",
  foundN: "Файлов: {n}",
  preset10: "Фото 10×15 на A4, с метками реза",
  preset9: "Фото 9×12 на A4, с метками реза",
  presetContact: "Контрольный лист A4, 4×5 с подписями",
  previewH: "Предпросмотр листа",
  saveSheet: "Скачать лист",
  savePhoto: "Скачать фото",
  close: "Закрыть",
  badge: "Нужна установка",
  lockedMsg: "Это работает только в настольной программе. Установите программу — и будет работать.",
  lockedH: "Только в программе для Windows",
  lockedLead: "Эти части требуют настольной системы. Установите программу — и они заработают.",
  install: "Установить программу",
  dropTitle: "Перетащите файлы или папку, или выберите папку слева",
  dropHint: "Перетащите фото или RAW с камеры сюда, или нажмите, чтобы выбрать файлы",
  dropFormats: "DNG/Ultra RAW, CR2/CR3, NEF, ARW, RAF, ORF, RW2, JPG, PNG, WebP, TIFF",
});

/* ------------------------------------------------------------------ state */

const state = {
  files: [],
  current: 0,
  compare: false,
  strength: 85,
  sharpen: 25,
  denoise: 0,
  stopRequested: false,
  scope: "all",
  keepStructure: false,
  sourceDir: null,
  outputDir: null,
  dpi: 300,
  mergePdf: false,
  quality: 95,
  wb: [1, 1, 1],
  auto: 0,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  gamma: 0,
  red: 0,
  green: 0,
  blue: 0,
  cyan: 0,
  magenta: 0,
  yellow: 0,
  preset: "10x15",
  captions: false,
  format: "jpeg",
};

const $ = (id) => document.getElementById(id);
const canvas = document.createElement("canvas");

const COLOR_KEYS = ["auto", "brightness", "contrast", "saturation", "gamma", "red", "green", "blue", "cyan", "magenta", "yellow"];
const COLOR_PRESETS = {
  auto: { auto: 100 },
  super: { auto: 100, contrast: 15, saturation: 25, gamma: 8 },
  bw: { auto: 60, contrast: 15, saturation: -100 },
  vivid: { contrast: 10, saturation: 40 },
};

function blankColor() {
  const c = { wb: [1, 1, 1] };
  COLOR_KEYS.forEach((k) => { c[k] = 0; });
  return c;
}

let lang = "en";
let LibRawCtor = null;
let renderTimer = 0;
let requestSeq = 0;

function t(key) {
  return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;
}

/* ------------------------------------------------------------------ ui */

function renderBrand() {
  const title = t("app_title");
  let brand = title;
  let tail = "";
  if (title.includes(" - ")) {
    const i = title.indexOf(" - ");
    brand = title.slice(0, i).trim();
    tail = title.slice(i + 3).trim();
  } else {
    const i = title.indexOf(" ");
    if (i > 0) {
      brand = title.slice(0, i);
      tail = title.slice(i + 1);
    }
  }
  $("appBrand").textContent = brand;
  $("appTail").textContent = tail || "";
  $("appTail").style.display = tail ? "" : "none";
}

function applyLang() {
  document.documentElement.lang = lang;
  document.title = t("title");
  document.querySelectorAll("[data-i]").forEach((el) => {
    const value = t(el.dataset.i);
    const attr = el.dataset.iAttr;
    if (attr) el.setAttribute(attr, value);
    else el.textContent = value;
  });
  document.querySelectorAll("[data-i-opt]").forEach((el) => {
    el.textContent = t(el.dataset.iOpt);
  });
  renderBrand();
  const drop = $("dropHint");
  if (drop) drop.textContent = `${t("dropTitle")}\n${t("dropHint")}`;
  $("compare").textContent = state.compare ? t("compareBack") : t("compare");
  $("compare").classList.toggle("checked", state.compare);
  $("lang").value = lang;
  renderLocked();
  renderStatus();
  renderFiles();
  if (state.files.length) renderMeta();
  else {
    $("fileName").textContent = "";
    $("counterLabel").textContent = "";
    $("meta").textContent = "";
  }
}

function renderStatus() {
  if (!$("foundLabel")) return;
  if (state.files.length) $("foundLabel").textContent = t("found_label").replace("{n}", String(state.files.length));
  else $("foundLabel").textContent = t("found_label_empty");
}

function renderLocked() {
  const box = $("locked");
  box.textContent = "";
  LOCKED.forEach((item) => {
    const card = document.createElement("div");
    card.className = "card locked";
    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = t("badge");
    const h = document.createElement("h3");
    h.textContent = item.title[lang] || item.title.en;
    const p = document.createElement("p");
    p.textContent = item.text[lang] || item.text.en;
    const a = document.createElement("a");
    a.href = "https://github.com/ildargiv/kopitehnik-converter/releases/latest";
    a.textContent = t("install");
    card.append(badge, h, p, a);
    box.appendChild(card);
  });
}

function setStatus(text, bad = false, linkHref = "", linkText = "") {
  const box = $("status");
  box.hidden = false;
  box.classList.toggle("bad", bad);
  box.textContent = text;
  if (linkHref) {
    box.append(" ");
    const a = document.createElement("a");
    a.href = linkHref;
    a.textContent = linkText;
    box.appendChild(a);
  }
}

function clearStatus() {
  $("status").hidden = true;
  $("status").textContent = "";
}

class StopRequested extends Error {
  constructor() { super("stop"); this.name = "StopRequested"; }
}

function checkStop() {
  if (state.stopRequested) throw new StopRequested();
}

function busy(text) {
  const el = $("busy");
  if (!text) {
    el.hidden = true;
  } else {
    el.textContent = text;
    el.hidden = false;
  }
  if ($("stop")) $("stop").hidden = !text;
  if ($("progress")) $("progress").classList.toggle("busy", Boolean(text));
}

function lockHref() {
  return "https://github.com/ildargiv/kopitehnik-converter/releases/latest";
}

function fmtShutter(seconds) {
  if (!seconds || seconds <= 0) return "";
  if (seconds >= 0.5) return `${seconds.toFixed(1)} s`;
  return `1/${Math.round(1 / seconds)} s`;
}

function renderFiles() {
  const box = $("files");
  box.textContent = "";
  state.files.forEach((item, i) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip" + (i === state.current ? " active" : "");
    chip.textContent = item.name;
    chip.title = item.name;
    chip.addEventListener("click", () => {
      state.current = i;
      state.compare = false;
      $("compare").textContent = t("compare");
      $("compare").classList.remove("checked");
      renderFiles();
      renderMeta();
      scheduleRender();
    });
    box.appendChild(chip);
  });
  renderStatus();
  syncColorControls();
  const has = state.files.length > 0;
  const view = $("view");
  if (view) view.hidden = !has;
  const placeholder = $("placeholder");
  if (placeholder) placeholder.hidden = has;
  const workspace = $("workspace");
  if (workspace) workspace.hidden = false;
  const workspaceMain = $("workspaceMain");
  if (workspaceMain) workspaceMain.hidden = false;
}

function renderMeta() {
  const item = currentItem();
  if (!item) {
    $("meta").textContent = "";
    $("fileName").textContent = "";
    $("counterLabel").textContent = "";
    if ($("sizeLabel")) $("sizeLabel").textContent = "";
    return;
  }
  const parts = [];
  const m = item.meta || {};
  const camera = [m.make, m.model].filter(Boolean).join(" ");
  if (camera) parts.push(camera);
  if (m.shutter) parts.push(fmtShutter(m.shutter));
  if (m.aperture) parts.push(`f/${Number(m.aperture).toFixed(1)}`);
  if (m.iso) parts.push(`ISO ${m.iso}`);
  if (m.focal) parts.push(`${Math.round(m.focal)} mm`);
  $("meta").textContent = parts.join("  ·  ");
  $("fileName").textContent = item.name;
  $("counterLabel").textContent = `${state.current + 1} / ${state.files.length}`;
  if ($("sizeLabel")) $("sizeLabel").textContent = `${item.width}×${item.height}`;
}

/* ------------------------------------------------------------------ raw decode */

async function ensureLibRaw() {
  if (LibRawCtor) return LibRawCtor;
  busy(t("loadingLibraw"));
  const mod = await import("./vendor/libraw/index.js");
  LibRawCtor = mod.default;
  return LibRawCtor;
}

async function openRaw(buf, settings) {
  const LibRaw = await ensureLibRaw();
  const raw = new LibRaw();
  try {
    await raw.open(buf, settings);
    const meta = await raw.metadata(true).catch(() => null);
    return { raw, meta };
  } catch (err) {
    raw.dispose();
    throw err;
  }
}

async function decodeRaw(file) {
  busy(t("decoding"));
  const buf = new Uint8Array(await file.arrayBuffer());
  let handle = await openRaw(buf, RAW_SETTINGS);
  try {
    const meta = handle.meta || {};
    const pixels = (meta.width || 0) * (meta.height || 0);
    if (pixels > MAX_FULL_PIXELS) {
      handle.raw.dispose();
      handle = await openRaw(buf, { ...RAW_SETTINGS, halfSize: true });
    }
    const img = await handle.raw.imageData();
    const width = img.width;
    const height = img.height;
    let data = img.data;
    if (!(data instanceof Uint16Array)) {
      const lin = new Uint16Array(width * height * 3);
      for (let i = 0; i < lin.length; i++) {
        lin[i] = Math.round((data[i] / 255) ** WASM_GAMMA * 65535);
      }
      data = lin;
    } else {
      // in place: the buffer is ours and no longer needed in encoded form
      const lut = encodedToLinear();
      for (let i = 0; i < data.length; i++) data[i] = lut[data[i]];
    }
    const m = handle.meta || {};
    return {
      kind: "raw",
      name: file.name,
      width,
      height,
      data,
      desc: "LibRaw",
      meta: {
        make: m.camera_make || "",
        model: m.camera_model || "",
        iso: m.iso_speed || 0,
        shutter: m.shutter || 0,
        aperture: m.aperture || 0,
        focal: m.focal_len || 0,
      },
    };
  } finally {
    handle.raw.dispose();
  }
}

async function decodeImage(file) {
  busy(t("reading"));
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch (err) {
    throw new Error("image");
  }
  const k = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * k));
  const height = Math.max(1, Math.round(bitmap.height * k));
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const lin = new Uint16Array(width * height * 3);
  for (let i = 0, j = 0; i < pixels.length; i += 4, j += 3) {
    lin[j] = SRGB_TO_LIN[pixels[i]];
    lin[j + 1] = SRGB_TO_LIN[pixels[i + 1]];
    lin[j + 2] = SRGB_TO_LIN[pixels[i + 2]];
  }
  return { kind: "image", name: file.name, width, height, data: lin, meta: {} };
}

/* ------------------------------------------------------------------ development */

const SRGB_TO_LIN = (() => {
  const table = new Uint16Array(256);
  for (let v = 0; v < 256; v++) {
    const c = v / 255;
    const lin = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    table[v] = Math.round(lin * 65535);
  }
  return table;
})();

let ENCODED_TO_LIN = null;
function encodedToLinear() {
  if (ENCODED_TO_LIN) return ENCODED_TO_LIN;
  const table = new Uint16Array(65536);
  for (let v = 0; v < 65536; v++) {
    table[v] = Math.round((v / 65535) ** WASM_GAMMA * 65535);
  }
  ENCODED_TO_LIN = table;
  return table;
}

function percentile(sorted, q) {
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))));
  return sorted[i];
}

function buildLook(lin, w, h, strength) {
  const n = w * h;
  const tStrength = Math.max(0, Math.min(100, strength)) / 100;
  const step = Math.max(1, Math.floor(n / 150000));
  const count = Math.ceil(n / step);
  const lums = new Float32Array(count);
  const chans = [new Float32Array(count), new Float32Array(count), new Float32Array(count)];
  let j = 0;
  for (let p = 0; p < n; p += step) {
    const i = p * 3;
    const r = lin[i] / 65535;
    const g = lin[i + 1] / 65535;
    const b = lin[i + 2] / 65535;
    lums[j] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    chans[0][j] = r;
    chans[1][j] = g;
    chans[2][j] = b;
    j++;
  }
  const lum = lums.subarray(0, j).slice().sort();
  const pLow = percentile(lum, 0.003);
  const pHigh = percentile(lum, 0.997);
  const median = percentile(lum, 0.5);

  let exposure = pHigh > 1e-6 ? 0.9 / pHigh : 1;
  if (median > 1e-6) exposure = Math.min(exposure, Math.max(0.6, 0.12 / median));
  exposure = Math.max(0.05, Math.min(12, exposure));

  const medians = chans.map((arr) => {
    const sorted = arr.subarray(0, j).slice().sort();
    return Math.max(percentile(sorted, 0.5), 1e-6);
  });
  const mean = (medians[0] + medians[1] + medians[2]) / 3;
  const k = 1 - (1 - tStrength) ** 2;
  const gains = medians.map((m) => 1 + (mean / m - 1) * 0.28 * tStrength);
  return {
    gains,
    exposure: exposure ** k,
    black: pLow * k,
    mix: tStrength,
  };
}

function buildLut(gain, exposure, black, mix) {
  const lut = new Uint8Array(65536);
  for (let v = 0; v < 65536; v++) {
    let x = (v / 65535) * (exposure * gain) - black * exposure;
    if (x < 0) x = 0;
    const aces = Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
    const plain = Math.min(1, x);
    const y = plain * (1 - mix) + aces * mix;
    const s = y <= 0.0031308 ? 12.92 * y : 1.055 * y ** (1 / 2.4) - 0.055;
    lut[v] = Math.round(Math.min(1, Math.max(0, s)) * 255);
  }
  return lut;
}

function unsharp(rgba, w, h, amount) {
  if (amount <= 0) return;
  const blurred = new Uint8ClampedArray(rgba.length);
  // horizontal box blur, radius 1
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      const i = row + x * 4;
      const l = x > 0 ? i - 4 : i;
      const r = x < w - 1 ? i + 4 : i;
      for (let c = 0; c < 3; c++) {
        blurred[i + c] = (rgba[l + c] + rgba[i + c] * 2 + rgba[r + c]) >> 2;
      }
      blurred[i + 3] = 255;
    }
  }
  // vertical pass over the horizontal result, then add the difference
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    const up = y > 0 ? row - w * 4 : row;
    const down = y < h - 1 ? row + w * 4 : row;
    for (let x = 0; x < w; x++) {
      const i = row + x * 4;
      for (let c = 0; c < 3; c++) {
        const blur = (blurred[up + x * 4 + c] + blurred[i + c] * 2 + blurred[down + x * 4 + c]) >> 2;
        const diff = rgba[i + c] - blur;
        if (diff > 3 || diff < -3) {
          rgba[i + c] = rgba[i + c] + amount * diff;
        }
      }
    }
  }
}

function clamp255(v) {
  return Math.max(0, Math.min(255, v));
}

function clampByte(v) {
  return Math.round(clamp255(v));
}

function applyColor(rgba, c) {
  c = c || {};
  const wb = c.wb || [1, 1, 1];
  // Cyan/magenta/yellow are the opposites of red/green/blue (exact app formula).
  const gains = [
    (1 + ((c.red || 0) - (c.cyan || 0)) / 200) * wb[0],
    (1 + ((c.green || 0) - (c.magenta || 0)) / 200) * wb[1],
    (1 + ((c.blue || 0) - (c.yellow || 0)) / 200) * wb[2],
  ];
  const bright = 1 + (c.brightness || 0) / 100;
  const contrast = (c.contrast || 0) < 0 ? 1 + (c.contrast || 0) / 100 : 1 + (c.contrast || 0) / 50;
  const gamma = 2 ** ((c.gamma || 0) / 50);   // -100..100 -> 0.25..4
  const saturation = Math.max(0, 1 + (c.saturation || 0) / 100);
  const luts = [];
  for (let channel = 0; channel < 3; channel++) {
    const lut = new Uint8Array(256);
    for (let x = 0; x < 256; x++) {
      let v = x * gains[channel] * bright;
      v = (v - 127.5) * contrast + 127.5;
      v = clamp255(v);
      if (gamma !== 1) v = 255 * (v / 255) ** (1 / gamma);
      lut[x] = clampByte(v);
    }
    luts.push(lut);
  }

  if (c.auto) autoLevels(rgba, Number(c.auto) || 0);

  const saturated = saturation !== 1;
  for (let i = 0; i < rgba.length; i += 4) {
    let r = luts[0][rgba[i]];
    let g = luts[1][rgba[i + 1]];
    let b = luts[2][rgba[i + 2]];
    if (saturated) {
      const l = 0.299 * r + 0.587 * g + 0.114 * b;   // PIL ImageEnhance.Color / ITU-R 601-2
      r = l + (r - l) * saturation;
      g = l + (g - l) * saturation;
      b = l + (b - l) * saturation;
    }
    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;
  }
}

function autoLevels(rgba, strength) {
  strength = Math.max(0, Math.min(100, strength));
  if (!strength) return;
  const n = rgba.length / 4;
  const total = n * 0.005;   // PIL ImageOps.autocontrast(cutoff=0.5): percent per channel
  const original = new Uint8ClampedArray(rgba);
  const pixels = n;

  for (let channel = 0; channel < 3; channel++) {
    const hist = new Uint32Array(256);
    for (let p = 0; p < pixels; p++) hist[original[p * 4 + channel]]++;

    let lo = 0;
    let acc = 0;
    while (lo < 255 && acc + hist[lo] <= total) acc += hist[lo++];
    let hi = 255;
    acc = 0;
    while (hi > 0 && acc + hist[hi] <= total) acc += hist[hi--];
    if (hi <= lo) continue;
    const scale = 255 / (hi - lo);
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) lut[v] = clampByte((v - lo) * scale);
    const blend = strength / 100;
    for (let p = 0; p < pixels; p++) {
      const i = p * 4 + channel;
      const stretched = lut[original[i]];
      rgba[i] = original[i] + (stretched - original[i]) * blend;   // assignment clamps/rounds
    }
  }
}

// Legacy wrapper (not used by the app renderer, kept for simple checks)
function adjust(rgba, brightness, contrast, saturation) {
  applyColor(rgba, { brightness, contrast, saturation });
}

function enhanceColor(rgba, factor) {
  if (!factor || factor === 1) return;
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;   // PIL ImageEnhance.Color uses ITU-R 601-2 grey
    rgba[i] = l + (r - l) * factor;
    rgba[i + 1] = l + (g - l) * factor;
    rgba[i + 2] = l + (b - l) * factor;
  }
}

function denoiseChroma(rgba, w, h, amount) {
  amount = Math.max(0, Math.min(1, amount));
  if (!amount) return;
  const n = w * h;
  const y = new Float32Array(n);
  const cb = new Float32Array(n);
  const cr = new Float32Array(n);
  const original = new Uint8ClampedArray(rgba);

  for (let p = 0; p < n; p++) {
    const i = p * 4;
    const r = original[i], g = original[i + 1], b = original[i + 2];
    y[p] = 0.299 * r + 0.587 * g + 0.114 * b;
    cb[p] = 128 - 0.168735892 * r - 0.331264108 * g + 0.5 * b;
    cr[p] = 128 + 0.5 * r - 0.418687589 * g - 0.081312411 * b;
  }

  const cbMed = new Float32Array(n);
  const crMed = new Float32Array(n);
  const cbWin = new Float32Array(9);
  const crWin = new Float32Array(9);
  const cmp = (a, b) => a - b;
  for (let yy = 0; yy < h; yy++) {
    for (let x = 0; x < w; x++) {
      const p = yy * w + x;
      let k = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const y2 = Math.max(0, Math.min(h - 1, yy + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const x2 = Math.max(0, Math.min(w - 1, x + dx));
          const q = y2 * w + x2;
          cbWin[k] = cb[q]; crWin[k] = cr[q]; k++;
        }
      }
      cbWin.sort(cmp); crWin.sort(cmp);
      cbMed[p] = cbWin[4]; crMed[p] = crWin[4];
    }
  }

  for (let p = 0; p < n; p++) {
    const i = p * 4;
    const lum = y[p];
    const bCb = cbMed[p] - 128;
    const bCr = crMed[p] - 128;
    const smooth = [
      lum + 1.402 * bCr,
      lum - 0.344136 * bCb - 0.714136 * bCr,
      lum + 1.772 * bCb,
    ];
    for (let c = 0; c < 3; c++) {
      rgba[i + c] = original[i + c] + (smooth[c] - original[i + c]) * amount;
    }
  }
}

function develop(lin, w, h, strength, sharpen, denoise = 0) {
  const look = buildLook(lin, w, h, strength);
  const luts = look.gains.map((g) => buildLut(g, look.exposure, look.black, look.mix));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let p = 0, i = 0, o = 0; p < w * h; p++, i += 3, o += 4) {
    out[o] = luts[0][lin[i]];
    out[o + 1] = luts[1][lin[i + 1]];
    out[o + 2] = luts[2][lin[i + 2]];
    out[o + 3] = 255;
  }
  if (look.mix) enhanceColor(out, 1.0 + 0.08 * look.mix);
  if (denoise > 0) denoiseChroma(out, w, h, denoise / 100);
  unsharp(out, w, h, sharpen / 100);
  return { data: out, width: w, height: h };
}

function downsample(lin, w, h, maxSide) {
  const longest = Math.max(w, h);
  if (longest <= maxSide) return { data: lin, width: w, height: h };
  const k = maxSide / longest;
  const nw = Math.max(1, Math.round(w * k));
  const nh = Math.max(1, Math.round(h * k));
  const out = new Uint16Array(nw * nh * 3);
  for (let y = 0; y < nh; y++) {
    const sy = Math.min(h - 1, Math.round(y / k));
    for (let x = 0; x < nw; x++) {
      const sx = Math.min(w - 1, Math.round(x / k));
      const si = (sy * w + sx) * 3;
      const di = (y * nw + x) * 3;
      out[di] = lin[si];
      out[di + 1] = lin[si + 1];
      out[di + 2] = lin[si + 2];
    }
  }
  return { data: out, width: nw, height: nh };
}

/* ------------------------------------------------------------------ preview */

function currentItem() {
  return state.files[state.current] || null;
}

/* ---------------- colour scope ---------------- */
function globalColor() {
  const c = { wb: state.wb || [1, 1, 1] };
  COLOR_KEYS.forEach((k) => { c[k] = Number(state[k]) || 0; });
  return c;
}

function colorFor(item) {
  return item?.color || globalColor();
}

function editColor() {
  if (state.scope === "one") {
    const item = currentItem();
    if (!item) return blankColor();
    item.color ||= blankColor();
    return item.color;
  }
  return state;
}

function resetColorValues(where) {
  const c = blankColor();
  COLOR_KEYS.forEach((k) => { where[k] = c[k]; });
  where.wb = [1, 1, 1];
}

function syncColorControls() {
  const src = state.scope === "one" ? colorFor(currentItem()) : globalColor();
  COLOR_KEYS.forEach((key) => {
    const el = $(key);
    if (!el) return;
    el.value = String(Number(src[key]) || 0);
    const label = $(`${key}Val`);
    updateSlider(el, label, 0);   // caller re-applies .changed below
    if (label) label.classList.toggle("changed", (Number(src[key]) || 0) !== 0);
    // restore exact numeric display; app prints integers with + / -
    if (label) label.textContent = String(Number(src[key]) || 0);
  });
}

function selectRelative(delta) {
  if (!state.files.length) return;
  state.current = Math.max(0, Math.min(state.files.length - 1, state.current + delta));
  state.compare = false;
  setCompare(false);
  renderFiles();
  renderMeta();
  if ($("rotateValue")) $("rotateValue").textContent = `${currentItem()?.rotate || 0}°`;
  renderPreview();
}

function setScope(scope) {
  state.scope = scope;
  if (scope === "one") {
    const item = currentItem();
    if (item) item.color ||= globalColor();   // start per-photo from current values like the app
  }
  const all = $("scopeAll");
  const one = $("scopeOne");
  if (all) all.classList.toggle("checked", scope === "all");
  if (one) one.classList.toggle("checked", scope === "one");
  syncColorControls();
  scheduleRender();
}

function applyColorPreset(name) {
  const values = COLOR_PRESETS[name] || {};
  const dest = editColor();
  COLOR_KEYS.forEach((k) => { dest[k] = Number(values[k]) || 0; });
  renderPreview();
}

function settingsKey(strength, sharpen, denoise = 0) {
  return `${strength}|${sharpen}|${denoise}`;
}

function baseFor(item, strength, sharpen, denoise = state.denoise || 0) {
  const key = settingsKey(strength, sharpen, denoise);
  if (item.baseKey !== key) {
    item.base = develop(item.preview.data, item.preview.width, item.preview.height, strength, sharpen, denoise);
    item.baseKey = key;
  }
  return item.base;
}

function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(renderPreview, 60);
}

function renderPreview() {
  const item = currentItem();
  if (!item) return;
  const strength = state.compare ? 0 : state.strength;
  const sharpen = state.compare ? 0 : state.sharpen;
  const denoise = state.compare ? 0 : state.denoise;
  const base = baseFor(item, strength, sharpen, denoise);
  const copy = new Uint8ClampedArray(base.data);
  applyColor(copy, colorFor(item));

  const view = $("view");
  view.width = base.width;
  view.height = base.height;
  const ctx = view.getContext("2d");
  ctx.putImageData(new ImageData(copy, base.width, base.height), 0, 0);
  renderSheetPreview();
}

function originalCanvas(item) {
  const base = baseFor(item, state.strength, state.sharpen);
  const c = document.createElement("canvas");
  c.width = base.width;
  c.height = base.height;
  c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(base.data), base.width, base.height), 0, 0);
  return c;
}

function whiteBalanceFromPixel(rgb) {
  const r = Math.max(1, rgb[0] || 0);
  const g = Math.max(1, rgb[1] || 0);
  const b = Math.max(1, rgb[2] || 0);
  const grey = (r + g + b) / 3;
  return [r, g, b].map((v) => Math.round(Math.max(0.4, Math.min(2.5, grey / v)) * 10000) / 10000);
}

function pickWhiteBalance(ev) {
  const item = currentItem();
  if (!item) return;
  const view = $("view");
  const rect = view.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const nx = (ev.clientX - rect.left) / rect.width;
  const ny = (ev.clientY - rect.top) / rect.height;
  if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return;

  const src = originalCanvas(item);
  const w = src.width;
  const h = src.height;
  const x = Math.min(w - 1, Math.max(0, Math.round(nx * w)));
  const y = Math.min(h - 1, Math.max(0, Math.round(ny * h)));
  const r = Math.max(2, Math.floor(Math.min(w, h) / 200));
  const left = Math.max(0, x - r);
  const top = Math.max(0, y - r);
  const sw = Math.max(1, Math.min(w - left, r * 2 + 1));
  const sh = Math.max(1, Math.min(h - top, r * 2 + 1));
  const tmp = document.createElement("canvas");
  tmp.width = 1; tmp.height = 1;
  const ctx = tmp.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(src, left, top, sw, sh, 0, 0, 1, 1);
  const px = ctx.getImageData(0, 0, 1, 1).data;
  editColor().wb = whiteBalanceFromPixel(px);
  state.pipette = false;
  if ($("pipette")) $("pipette").classList.remove("checked");
  view.style.cursor = "";
  renderPreview();
}

function renderSheetPreview() {
  if (!state.files.length) return;
  const el = $("sheetView");
  const sources = state.files.map((item) => previewCanvas(item));
  sources.names = state.files.map((item) => item.name);
  const page = drawSheet(sources, state.preset, 60, state.captions);
  el.width = page.width;
  el.height = page.height;
  el.getContext("2d").drawImage(page, 0, 0);
}

/* ------------------------------------------------------------------ sheet */

const PRESETS = {
  "10x15": { paper: "a4", photo: [10, 15], margin: 3, gap: 2, fill: true, cut: true },
  "9x12": { paper: "a4", photo: [9, 12], margin: 5, gap: 2, fill: true, cut: true },
  contact: { paper: "a4", cols: 4, rows: 5, margin: 10, gap: 3, fill: false, cut: false },
};
const PAPERS = { a4: [21, 29.7] };
const CAPTION_MM = 6;

const mm = (value, dpi) => Math.round((value / 25.4) * dpi);
const cm = (value, dpi) => Math.round((value / 2.54) * dpi);
const count = (avail, size, gap) => (size > 0 ? Math.max(0, Math.floor((avail + gap) / (size + gap))) : 0);

function geometry(preset, dpi, captions) {
  const cfg = PRESETS[preset];
  const [short, long] = PAPERS[cfg.paper] || PAPERS.a4;
  const pageW = cm(short, dpi);
  const pageH = cm(long, dpi);
  const margin = mm(cfg.margin, dpi);
  const gap = mm(cfg.gap, dpi);
  const availW = pageW - margin * 2;
  const availH = pageH - margin * 2;
  const cap = captions ? mm(CAPTION_MM, dpi) : 0;
  let cells;
  let cellW;
  let cellH;

  if (cfg.cols) {
    cellW = Math.max(1, Math.floor((availW - gap * (cfg.cols - 1)) / cfg.cols));
    cellH = Math.max(1, Math.floor((availH - gap * (cfg.rows - 1)) / cfg.rows));
    cells = [];
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        cells.push({ x: margin + c * (cellW + gap), y: margin + r * (cellH + gap), w: cellW, h: cellH });
      }
    }
  } else {
    const pw = cm(cfg.photo[0], dpi);
    const ph = cm(cfg.photo[1], dpi);
    let best = null;
    for (const [w, h] of [[pw, ph], [ph, pw]]) {
      const cols = count(availW, w, gap);
      const rows = count(availH, h + cap, gap);
      if (!best || cols * rows > best.cols * best.rows) best = { cols, rows, w, h };
    }
    let { cols, rows, w, h } = best;
    if (cols * rows === 0) {
      cols = rows = 1;
      w = availW;
      h = availH;
    }
    cellW = w;
    cellH = h + cap;
    const blockW = cols * w + (cols - 1) * gap;
    const blockH = rows * cellH + (rows - 1) * gap;
    const x0 = Math.floor((pageW - blockW) / 2);
    const y0 = Math.floor((pageH - blockH) / 2);
    cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        cells.push({ x: x0 + c * (w + gap), y: y0 + r * (cellH + gap), w, h: cellH });
      }
    }
  }
  return { pageW, pageH, cells, cellW, cellH, cap };
}

function drawCover(ctx, img, x, y, w, h, rotate) {
  const iw = img.width;
  const ih = img.height;
  const drawnW = rotate ? ih : iw;
  const drawnH = rotate ? iw : ih;
  const k = Math.max(w / drawnW, h / drawnH);
  const dw = drawnW * k;
  const dh = drawnH * k;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  if (rotate) ctx.rotate(Math.PI / 2);
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

function drawContain(ctx, img, x, y, w, h) {
  const k = Math.min(w / img.width, h / img.height);
  const dw = img.width * k;
  const dh = img.height * k;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function drawSheet(sources, preset, dpi, captions) {
  const cfg = PRESETS[preset];
  const geo = geometry(preset, dpi, captions);
  const page = document.createElement("canvas");
  page.width = geo.pageW;
  page.height = geo.pageH;
  const ctx = page.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, page.width, page.height);

  geo.cells.forEach((cell, i) => {
    const img = sources[i % sources.length];
    const photoH = cell.h - geo.cap;
    if (cfg.fill) {
      const rotate = img.width > img.height !== cell.w > photoH && img.width !== img.height;
      drawCover(ctx, img, cell.x, cell.y, cell.w, photoH, rotate);
    } else {
      drawContain(ctx, img, cell.x, cell.y, cell.w, photoH);
    }
    if (captions) {
      const size = Math.max(9, mm(CAPTION_MM * 0.6, dpi));
      ctx.fillStyle = "#444444";
      ctx.font = `${size}px system-ui, "Segoe UI", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      let label = sources.names ? sources.names[i % sources.length] : "";
      while (label && ctx.measureText(label).width > cell.w - 4) label = label.slice(0, -1);
      ctx.fillText(label, cell.x + cell.w / 2, cell.y + photoH + geo.cap / 2);
    }
  });

  if (cfg.cut) {
    ctx.strokeStyle = "#8a8f9e";
    ctx.lineWidth = Math.max(1, Math.round(dpi / 600));
    const len = mm(2.5, dpi);
    ctx.beginPath();
    geo.cells.forEach((cell) => {
      const cx = cell.x;
      const cy = cell.y;
      const cx2 = cell.x + cell.w;
      const cy2 = cell.y + cell.h;
      // marks point outwards, into the gap or the margin
      ctx.moveTo(cx - len, cy); ctx.lineTo(cx, cy);
      ctx.moveTo(cx, cy - len); ctx.lineTo(cx, cy);
      ctx.moveTo(cx2, cy); ctx.lineTo(cx2 + len, cy);
      ctx.moveTo(cx2, cy - len); ctx.lineTo(cx2, cy);
      ctx.moveTo(cx - len, cy2); ctx.lineTo(cx, cy2);
      ctx.moveTo(cx, cy2); ctx.lineTo(cx, cy2 + len);
      ctx.moveTo(cx2, cy2); ctx.lineTo(cx2 + len, cy2);
      ctx.moveTo(cx2, cy2); ctx.lineTo(cx2, cy2 + len);
    });
    ctx.stroke();
  }
  return page;
}

/* ------------------------------------------------------------------ export */

function developedCanvas(item, maxSide) {
  const base = develop(item.data, item.width, item.height, state.strength, state.sharpen, state.denoise || 0);
  applyColor(base.data, colorFor(item));
  const c = document.createElement("canvas");
  c.width = base.width;
  c.height = base.height;
  c.getContext("2d").putImageData(new ImageData(base.data, base.width, base.height), 0, 0);
  const longest = Math.max(base.width, base.height);
  if (longest <= maxSide) return c;
  const out = document.createElement("canvas");
  const k = maxSide / longest;
  out.width = Math.round(base.width * k);
  out.height = Math.round(base.height * k);
  const ctx = out.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(c, 0, 0, out.width, out.height);
  return out;
}

function previewCanvas(item) {
  const base = baseFor(item, state.strength, state.sharpen);
  const copy = new Uint8ClampedArray(base.data);
  applyColor(copy, colorFor(item));
  const c = document.createElement("canvas");
  c.width = base.width;
  c.height = base.height;
  c.getContext("2d").putImageData(new ImageData(copy, base.width, base.height), 0, 0);
  return c;
}

/* ---------------- output writing ---------------- */
function safeNameSegment(name) {
  return String(name || "photo").replace(/[<>:"|?*\x00-\x1f]/g, "_").replace(/^\.+$/, "_") || "photo";
}

function outputExt() {
  if (state.format === "png") return "png";
  if (state.format === "tiff") return "tif";
  if (state.format === "pdf") return "pdf";
  return "jpg";
}

function outputRelativeName(item, ext = outputExt()) {
  let source = item.relativePath || item.name || item.name || "photo";
  let stem = source.replace(/\.[^.]+$/, "");
  if (!state.keepStructure || !state.outputDir) stem = stem.split(/[\\/]/).pop();
  const parts = stem.split(/[\\/]/).map(safeNameSegment).filter((x) => x && x !== "." && x !== "..");
  return `${parts.join("/") || baseName(item.name)}-kt.${ext}`;
}

async function writeToOutputDir(blob, name) {
  let parts = name.split("/").map(safeNameSegment).filter((x) => x && x !== "." && x !== "..");
  if (!parts.length) parts = [`kopitehnik.${outputExt()}`];
  const fileName = parts.pop();
  let dir = state.outputDir;
  if (state.keepStructure) {
    for (const part of parts) dir = await dir.getDirectoryHandle(part, { create: true });
  }
  const handle = await dir.getFileHandle(fileName, { create: true });
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
}

async function download(blob, name) {
  name = name.replace(/\\/g, "/");
  if (state.outputDir) {
    await writeToOutputDir(blob, name);
    return;
  }
  const downloadName = safeNameSegment(name.split("/").pop() || `kopitehnik.${outputExt()}`);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = downloadName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}

/* ---------------- TIFF (uncompressed 8-bit RGB) ---------------- */
function canvasToTiff(page) {
  const w = page.width, h = page.height;
  const ctx = page.getContext("2d", { willReadFrequently: true });
  const px = ctx.getImageData(0, 0, w, h).data;
  const rgb = new Uint8Array(w * h * 3);
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) {
    rgb[j] = px[i]; rgb[j + 1] = px[i + 1]; rgb[j + 2] = px[i + 2];
  }

  const tagCount = 14;
  const metaLen = 8 + 2 + tagCount * 12 + 4;
  const bitsOffset = metaLen;
  const xResOffset = bitsOffset + 6;
  const yResOffset = xResOffset + 8;
  const pixelOffset = yResOffset + 8;
  const byteCounts = w * h * 3;
  const dpi = state.dpi || 300;

  const entries = [
    [256, 4, 1, w],             // ImageWidth
    [257, 4, 1, h],             // ImageLength
    [258, 3, 3, bitsOffset],    // BitsPerSample 8,8,8
    [259, 3, 1, 1],             // Compression: none
    [262, 3, 1, 2],             // RGB
    [273, 4, 1, pixelOffset],   // StripOffsets
    [274, 3, 1, 1],             // Orientation
    [277, 3, 1, 3],             // SamplesPerPixel
    [278, 4, 1, h],             // RowsPerStrip
    [279, 4, 1, byteCounts],    // StripByteCounts
    [282, 5, 1, xResOffset],    // XResolution
    [283, 5, 1, yResOffset],    // YResolution
    [284, 3, 1, 1],             // PlanarConfiguration
    [296, 3, 1, 2],             // inches
  ].sort((a, b) => a[0] - b[0]);

  const total = pixelOffset + byteCounts;
  const buf = new ArrayBuffer(total);
  const dv = new DataView(buf);
  dv.setUint16(0, 0x4949, true);   // "II"
  dv.setUint16(2, 42, true);
  dv.setUint32(4, 8, true);
  dv.setUint16(8, tagCount, true);
  let p = 10;
  for (const [tag, type, count, value] of entries) {
    dv.setUint16(p, tag, true); p += 2;
    dv.setUint16(p, type, true); p += 2;
    dv.setUint32(p, count, true); p += 4;
    if (type === 3 && count === 1) { dv.setUint16(p, value, true); p += 4; }
    else { dv.setUint32(p, value, true); p += 4; }
  }
  dv.setUint32(p, 0, true);
  dv.setUint16(bitsOffset, 8, true); dv.setUint16(bitsOffset + 2, 8, true); dv.setUint16(bitsOffset + 4, 8, true);
  dv.setUint32(xResOffset, dpi, true); dv.setUint32(xResOffset + 4, 1, true);
  dv.setUint32(yResOffset, dpi, true); dv.setUint32(yResOffset + 4, 1, true);
  new Uint8Array(buf, pixelOffset).set(rgb);
  return new Blob([buf], { type: "image/tiff" });
}

/* ---------------- PDF (JPEG pages, local encoder) ---------------- */
function pdfNumber(v) {
  return Number(v.toFixed(4)).toString();
}

async function canvasesToPdfBlob(pages, dpi = 300) {
  if (!pages.length) throw new Error("no pages");
  const enc = new TextEncoder();
  const chunks = [];
  let offset = 0;
  const offsets = [];
  function emit(data) {
    const bytes = typeof data === "string" ? enc.encode(data) : data;
    chunks.push(bytes); offset += bytes.length;
  }
  function emitObject(id, body) {
    offsets[id] = offset;
    emit(`${id} 0 obj\n${body}\nendobj\n`);
  }
  function emitStream(id, dict, stream) {
    offsets[id] = offset;
    emit(`${id} 0 obj\n${dict}\nstream\n`);
    emit(stream);
    emit("\nendstream\nendobj\n");
  }

  emit("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

  const pageIds = [];
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  const catalogId = 1, pagesId = 2;
  const reserveCount = 2 + pages.length * 3;
  // We can emit in id order because page ids are known.
  emitObject(catalogId, `<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  emitObject(pagesId, `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const pageId = 3 + i * 3;
    const imageId = pageId + 1;
    const contentId = pageId + 2;
    pageIds.push(pageId);

    const jpegBlob = await new Promise((resolve) => page.toBlob(resolve, "image/jpeg", ((state.quality ?? 95) / 100)));
    const jpeg = new Uint8Array(await jpegBlob.arrayBuffer());
    const wPt = (page.width / dpi) * 72;
    const hPt = (page.height / dpi) * 72;
    const content = `q ${pdfNumber(wPt)} ${pdfNumber(hPt)} 0 0 cm /Im0 Do Q`;

    emitObject(pageId, `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pdfNumber(wPt)} ${pdfNumber(hPt)}] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    emitStream(imageId, `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
    const contentBytes = enc.encode(content);
    emitStream(contentId, `<< /Length ${contentBytes.length} >>`, contentBytes);
  }

  const xrefPos = offset;
  let xref = `xref\n0 ${reserveCount + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= reserveCount; i++) {
    xref += `${String(offsets[i] || 0).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${reserveCount + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  emit(xref);

  const totalLen = offset;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of chunks) { out.set(chunk, pos); pos += chunk.length; }
  return new Blob([out], { type: "application/pdf" });
}

async function toBlob(page) {
  if (state.format === "tiff") return canvasToTiff(page);
  if (state.format === "pdf") return canvasesToPdfBlob([page], state.dpi || 300);
  const png = state.format === "png";
  return new Promise((resolve) => {
    page.toBlob((blob) => resolve(blob), png ? "image/png" : "image/jpeg", (state.quality ?? 95) / 100);
  });
}

function baseName(name) {
  return name.replace(/\.[^.]+$/, "");
}

async function savePhoto() {
  const item = currentItem();
  if (!item) return setStatus(t("noFiles"), true);
  state.stopRequested = false;
  busy(t("busy"));
  await new Promise((r) => setTimeout(r, 30));
  try {
    checkStop();
    const c = developedCanvas(item, MAX_SIDE);
    checkStop();
    const blob = await toBlob(c);
    checkStop();
    await download(blob, outputRelativeName(item, outputExt()));
    setStatus(t("photoReady"));
  } catch (err) {
    if (err instanceof StopRequested) setStatus(t("stopped"));
    else setStatus(t("errDecode"), true, lockHref(), t("install"));
  } finally {
    busy("");
  }
}

async function saveSheet() {
  if (!state.files.length) return setStatus(t("noFiles"), true);
  state.stopRequested = false;
  busy(t("busy"));
  await new Promise((r) => setTimeout(r, 30));
  try {
    const sources = [];
    for (const item of state.files) {
      checkStop();
      sources.push(developedCanvas(item, 2200));
      await new Promise((r) => setTimeout(r, 0));   // let Stop respond between photos
    }
    checkStop();
    sources.names = state.files.map((item) => item.name);
    const dpi = state.dpi || 300;
    const page = drawSheet(sources, state.preset, dpi, state.captions);
    let blob;
    if (state.format === "pdf") {
      // A print sheet is already page-sized at the selected dpi.
      blob = await canvasesToPdfBlob([page], dpi);
    } else {
      blob = await toBlob(page);
    }
    checkStop();
    await download(blob, `kopitehnik-sheet.${outputExt()}`);
    setStatus(t("sheetReady"));
  } catch (err) {
    if (err instanceof StopRequested) setStatus(t("stopped"));
    else setStatus(t("errDecode"), true, lockHref(), t("install"));
  } finally {
    busy("");
  }
}

async function saveAllPdf() {
  if (!state.files.length) return setStatus(t("noFiles"), true);
  state.stopRequested = false;
  busy(t("busy"));
  await new Promise((r) => setTimeout(r, 30));
  try {
    const pages = [];
    for (const item of state.files) {
      checkStop();
      pages.push(developedCanvas(item, MAX_SIDE));
      await new Promise((r) => setTimeout(r, 0));
    }
    checkStop();
    const dpi = state.dpi || 300;
    const blob = await canvasesToPdfBlob(pages, dpi);
    checkStop();
    await download(blob, `${baseName(state.files[0].name)}-kopitehnik-all.pdf`);
    setStatus(t("photoReady"));
  } catch (err) {
    if (err instanceof StopRequested) setStatus(t("stopped"));
    else setStatus(t("errDecode"), true, lockHref(), t("install"));
  } finally { busy(""); }
}

function printPhoto() {
  const item = currentItem();
  if (!item) return setStatus(t("noFiles"), true);
  const canvas = developedCanvas(item, MAX_SIDE);
  const img = canvas.toDataURL("image/jpeg", ((state.quality ?? 95) / 100));
  const win = window.open("", "_blank");
  if (!win) return setStatus(t("printBlocked"), true);
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${baseName(item.name)}</title>
    <style>@page{margin:10mm}html,body{margin:0;padding:0}img{display:block;max-width:100%;height:auto;margin:0 auto}</style>
    </head><body><img id="s" src="${img}" alt=""><script>document.getElementById('s').addEventListener('load',function(){setTimeout(function(){window.print()},150)})<\/script></body></html>`);
  win.document.close();
}

function printSheet() {
  if (!state.files.length) return setStatus(t("noFiles"), true);
  const sources = state.files.map((item) => previewCanvas(item));
  sources.names = state.files.map((item) => item.name);
  const page = drawSheet(sources, state.preset, 150, state.captions);
  const win = window.open("", "_blank");
  if (!win) return setStatus(t("printBlocked"), true);
  const img = page.toDataURL("image/jpeg", 0.95);
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>KopiTehnik sheet</title>
    <style>@page{size:A4;margin:0}html,body{margin:0;padding:0}img{display:block;width:100%;height:auto}</style>
    </head><body><img id="s" src="${img}" alt=""><script>document.getElementById('s').addEventListener('load',function(){setTimeout(function(){window.print()},150)})<\/script></body></html>`);
  win.document.close();
}

/* ------------------------------------------------------------------ files */

/* ---------------- folder source ---------------- */
function supportedName(name) {
  return RAW_RE.test(name) || IMAGE_RE.test(name) || LOCKED_RE.test(name);
}

async function scanDirectory(dir, prefix = "", out = []) {
  for await (const [name, handle] of dir.entries()) {
    if (name.startsWith(".")) continue;
    if (handle.kind === "directory") {
      await scanDirectory(handle, `${prefix}${name}/`, out);
    } else if (handle.kind === "file") {
      // read everything; addFiles decides what is supported. Keep scan lightweight for big trees.
      try {
        const file = await handle.getFile();
        file.ktRelativePath = `${prefix}${name}`;
        out.push(file);
      } catch (_) { /* unreadable entries are reported later or skipped */ }
    }
  }
  return out;
}

async function chooseSourceFolder() {
  if (!window.showDirectoryPicker) return showLocked("source_folder");
  try {
    const dir = await window.showDirectoryPicker({ mode: "read" });
    state.sourceDir = dir;
    if ($("inputPath")) $("inputPath").value = dir.name;
    await rescanSource();
  } catch (err) {
    if (err && err.name === "AbortError") return;
    setStatus(String(err?.message || err), true);
  }
}

async function rescanSource() {
  if (!state.sourceDir) return showLocked("source_folder");
  try {
    const files = await scanDirectory(state.sourceDir);
    clearFiles();
    await addFiles(files);
  } catch (err) {
    if (err && err.name === "AbortError") return;
    setStatus(String(err?.message || err), true);
  }
}

async function chooseOutputFolder() {
  if (!window.showDirectoryPicker) return showLocked("output_folder");
  try {
    const dir = await window.showDirectoryPicker({ mode: "readwrite" });
    const permission = await dir.requestPermission?.({ mode: "readwrite" });
    if (permission && permission !== "granted") throw new Error("read/write permission was not granted");
    state.outputDir = dir;
    if ($("outputPath")) $("outputPath").value = dir.name;
  } catch (err) {
    if (err && err.name === "AbortError") return;
    setStatus(String(err?.message || err), true, lockHref(), t("install"));
  }
}

async function addFiles(list) {
  const files = Array.from(list);
  if (!files.length) return;
  state.stopRequested = false;
  if (state.files.length >= MAX_FILES) return setStatus(t("maxFiles"), true);
  let lastError = null;
  let lastStopped = false;
  busy(t("busy"));

  for (const file of files) {
    try {
      checkStop();
      if (state.files.length >= MAX_FILES) { lastError = t("maxFiles"); break; }
      if (state.files.some((f) => f.name === file.name && f.size === file.size)) continue;
      if (file.size > 400 * 1024 * 1024) { lastError = `${file.name}: ${t("errTooBig")}`; continue; }
      if (!RAW_RE.test(file.name) && !IMAGE_RE.test(file.name)) {
        if (LOCKED_RE.test(file.name)) {
          setStatus(`${file.name} — ${t("lockedDrop")}`, true, lockHref(), t("install"));
        } else {
          setStatus(`${file.name} — ${t("errImage")}`, true);
        }
        continue;
      }
      setStatus(`${file.name} — ${RAW_RE.test(file.name) ? t("decoding") : t("reading")}`);
      const item = RAW_RE.test(file.name) ? await decodeRaw(file) : await decodeImage(file);
      checkStop();
      item.size = file.size;
      item.relativePath = file.ktRelativePath || file.webkitRelativePath || file.name;
      item.preview = downsample(item.data, item.width, item.height, PREVIEW_SIDE);
      state.files.push(item);
      state.current = state.files.length - 1;
      state.compare = false;
    } catch (err) {
      if (err instanceof StopRequested) { lastStopped = true; break; }
      const heic = /\.(heic|heif)$/i.test(file.name);
      lastError = `${file.name} — ${heic ? t("lockedDrop") : (RAW_RE.test(file.name) ? t("errDecode") : t("errImage"))}`;
    }
  }

  busy("");
  renderFiles();
  renderMeta();
  renderPreview();
  $("workspace").hidden = false;
  $("compare").textContent = t("compare");
  $("compare").classList.remove("checked");

  if (lastStopped) return setStatus(t("stopped"));
  if (!state.files.length) return setStatus(lastError || t("noFiles"), true);
  if (lastError) setStatus(lastError, true, lockHref(), t("install"));
  else clearStatus();
}

/* ------------------------------------------------------------------ wiring */

function initLang() {
  const q = new URLSearchParams(location.search).get("lang");
  const saved = localStorage.getItem("kt-lang");
  if (q === "ru" || q === "en") lang = q;
  else if (saved === "ru" || saved === "en") lang = saved;
  else lang = (navigator.languages || [navigator.language || "en"]).some((l) => l.startsWith("ru")) ? "ru" : "en";
  localStorage.setItem("kt-lang", lang);
  $("lang").value = lang;
}

function initTheme() {
  const saved = localStorage.getItem("kt-theme");
  if (saved === "dark" || saved === "light") document.documentElement.dataset.theme = saved;
  $("theme").addEventListener("click", () => {
    const dark = document.documentElement.dataset.theme === "dark"
      || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("kt-theme", next);
  });
}

function initDrop() {
  const drop = $("drop");
  const input = $("file");
  const view = $("view");
  if (view) {
    view.addEventListener("click", (e) => {
      if (!state.pipette) return;
      e.preventDefault();
      e.stopPropagation();
      pickWhiteBalance(e);
    });
  }
  drop.addEventListener("click", () => { if (!state.pipette) input.click(); });
  drop.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      input.click();
    }
  });
  input.addEventListener("change", async () => {
    await addFiles(input.files);
    input.value = "";
  });
  ["dragenter", "dragover"].forEach((name) => drop.addEventListener(name, (e) => {
    e.preventDefault();
    drop.classList.add("drag");
  }));
  ["dragleave", "drop"].forEach((name) => drop.addEventListener(name, (e) => {
    e.preventDefault();
    drop.classList.remove("drag");
  }));
  drop.addEventListener("drop", (e) => {
    if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
  });
}

function syncSlider(id, value, outputId, defaultValue = 0) {
  const el = $(id);
  el.value = String(value);
  updateSlider(el, outputId ? $(outputId) : null, defaultValue);
}

function updateSlider(el, label, defaultValue = 0) {
  const v = Number(el.value);
  const min = Number(el.min);
  const max = Number(el.max);
  const pct = max > min ? ((v - min) / (max - min)) * 100 : 0;
  el.style.setProperty("--fill", `${pct}%`);
  if (label) {
    label.textContent = el.value;
    label.classList.toggle("changed", v !== Number(defaultValue));
  }
}

function setCompare(on) {
  state.compare = on;
  $("compare").textContent = on ? t("compareBack") : t("compare");
  $("compare").classList.toggle("checked", on);
}

function initControls() {
  const sliders = [
    ["strength", "strengthVal", 85],
    ["sharpen", "sharpenVal", 25],
  ];
  COLOR_KEYS.forEach((key) => sliders.push([key, `${key}Val`, 0]));
  sliders.forEach(([id, out, defaultValue]) => {
    const el = $(id);
    const label = $(out);
    if (!el) return;
    updateSlider(el, label, defaultValue);
    el.addEventListener("input", () => {
      const v = Number(el.value);
      if (COLOR_KEYS.includes(id)) editColor()[id] = v;
      else state[id] = v;
      updateSlider(el, label, defaultValue);
      if (id === "strength" && $("rawAutoOn")) $("rawAutoOn").checked = v > 0;
      if (state.compare) setCompare(false);
      scheduleRender();
    });
    // Qt SliderRow: double-click resets to the default
    el.addEventListener("dblclick", () => {
      el.value = String(defaultValue);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  });

  // JPG quality
  if ($("quality")) {
    const q = $("quality");
    const qLabel = $("qualityVal");
    updateSlider(q, qLabel, 95);
    qLabel.textContent = q.value;
    q.addEventListener("input", () => {
      state.quality = Number(q.value);
      updateSlider(q, qLabel, 95);
      qLabel.textContent = q.value;   // Qt prints the raw number
    });
  }

  // colour reset (app _reset_color)
  $("reset").addEventListener("click", () => {
    if (state.scope === "one") {
      const item = currentItem();
      if (item) item.color = blankColor();   // no per-file override == inherit globals, app pops override; we set explicit zeros here
    } else {
      resetColorValues(state);
      state.files.forEach((f) => { delete f.color; });
    }
    state.compare = false;
    syncColorControls();
    setCompare(false);
    renderPreview();
  });
  if ($("resetThis")) {
    $("resetThis").addEventListener("click", () => {
      if (state.scope === "one") {
        const item = currentItem();
        if (item) delete item.color;
      } else state.files.forEach((f) => { delete f.color; });
      syncColorControls();
      scheduleRender();
    });
  }
  if ($("applyToAll")) {
    $("applyToAll").addEventListener("click", () => {
      const src = colorFor(currentItem());
      const snapshot = blankColor();
      COLOR_KEYS.forEach((k) => { snapshot[k] = Number(src[k]) || 0; });
      snapshot.wb = [...(src.wb || [1, 1, 1])];
      COLOR_KEYS.forEach((k) => { state[k] = snapshot[k]; });
      state.wb = [...snapshot.wb];
      state.files.forEach((f) => { delete f.color; });
      syncColorControls();
      scheduleRender();
    });
  }
  if ($("scopeAll")) $("scopeAll").addEventListener("click", () => setScope("all"));
  if ($("scopeOne")) $("scopeOne").addEventListener("click", () => setScope("one"));

  // white balance picker + reset
  if ($("wbReset")) {
    $("wbReset").addEventListener("click", () => {
      const dest = editColor();
      dest.wb = [1, 1, 1];
      renderPreview();
    });
  }
  if ($("pipette")) {
    $("pipette").addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      state.pipette = !state.pipette;
      $("pipette").classList.toggle("checked", state.pipette);
      const view = $("view");
      if (view) view.style.cursor = state.pipette ? "crosshair" : "";
    });
  }

  if ($("prevBtn")) $("prevBtn").addEventListener("click", () => selectRelative(-1));
  if ($("nextBtn")) $("nextBtn").addEventListener("click", () => selectRelative(1));
  if ($("rotateLeft")) $("rotateLeft").addEventListener("click", () => rotateItem("ccw"));
  if ($("rotateRight")) $("rotateRight").addEventListener("click", () => rotateItem("cw"));
  if ($("mirrorH")) $("mirrorH").addEventListener("click", () => mirrorItem(true));
  if ($("mirrorV")) $("mirrorV").addEventListener("click", () => mirrorItem(false));
  // raw denoise
  if ($("raw_denoise")) {
    const el = $("raw_denoise");
    const label = $("raw_denoiseVal");
    updateSlider(el, label, 0);
    el.addEventListener("input", () => {
      state.denoise = Number(el.value);
      updateSlider(el, label, 0);
      scheduleRender();
    });
    el.addEventListener("dblclick", () => { el.value = "0"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  }

  // raw auto
  if ($("rawAutoOn")) {
    $("rawAutoOn").checked = state.strength > 0;
    $("rawAutoOn").addEventListener("change", (e) => {
      if (e.target.checked) {
        if (state.strength === 0) state.strength = 85;
      } else {
        state.strength = 0;
      }
      syncSlider("strength", state.strength, "strengthVal", 85);
      scheduleRender();
    });
  }

  // print sheet
  if ($("sheetCheck")) {
    $("sheetCheck").addEventListener("change", (e) => {
      const on = e.target.checked;
      $("sheetBox").hidden = !on;
      if ($("sheetViewBtn")) $("sheetViewBtn").classList.toggle("checked", on);
      if (on) renderSheetPreview();
    });
  }
  if ($("sheetViewBtn")) {
    $("sheetViewBtn").classList.add("checked");
    $("sheetViewBtn").addEventListener("click", () => {
      $("sheetViewBtn").classList.toggle("checked");
      if ($("sheetViewBtn").classList.contains("checked")) {
        if ($("sheetCheck")) $("sheetCheck").checked = true;
        if ($("sheetBox")) $("sheetBox").hidden = false;
        renderSheetPreview();
      }
    });
  }
  if ($("preset")) {
    $("preset").addEventListener("change", (e) => { state.preset = e.target.value; renderSheetPreview(); });
  }
  if ($("captions")) {
    $("captions").addEventListener("change", (e) => { state.captions = e.target.checked; renderSheetPreview(); });
  }

  // output format: JPEG / PNG / TIFF / PDF; PDF output is not PDF editing
  if ($("formatSeg")) {
    const setFormat = (value) => {
      state.format = value;
      $("format").value = value;
      document.querySelectorAll("#formatSeg button").forEach((b) => b.classList.toggle("checked", b.dataset.value === value));
    };
    document.querySelectorAll("#formatSeg button").forEach((btn) => {
      if (btn.classList.contains("lockedField")) return;   // locked handler covers it
      btn.addEventListener("click", () => setFormat(btn.dataset.value));
    });
    setFormat(state.format);
  }
  // keep hidden format in sync if something sets it
  if ($("format")) {
    $("format").addEventListener?.("change", (e) => { state.format = e.target.value; });
  }

  if ($("presetAuto")) $("presetAuto").addEventListener("click", () => applyColorPreset("auto"));
  if ($("presetSuper")) $("presetSuper").addEventListener("click", () => applyColorPreset("super"));
  if ($("presetBw")) $("presetBw").addEventListener("click", () => applyColorPreset("bw"));
  if ($("presetVivid")) $("presetVivid").addEventListener("click", () => applyColorPreset("vivid"));
  if ($("saveSheet")) $("saveSheet").addEventListener("click", saveSheet);
  if ($("savePhoto")) $("savePhoto").addEventListener("click", savePhoto);
  if ($("printSheet")) {
    $("printSheet").addEventListener("click", () => {
      if ($("sheetCheck")?.checked) printSheet();
      else printPhoto();
    });
  }
  if ($("convert")) {
    $("convert").addEventListener("click", () => {
      if ($("sheetCheck")?.checked) saveSheet();
      else if (state.format === "pdf" && state.mergePdf) saveAllPdf();
      else savePhoto();
    });
  }
  if ($("addFiles")) $("addFiles").addEventListener("click", (e) => { e.stopPropagation(); $("file").click(); });
  if ($("clearFiles")) $("clearFiles").addEventListener("click", clearFiles);
  if ($("stop")) $("stop").addEventListener("click", () => { state.stopRequested = true; setStatus(t("stopped")); });
  if ($("keepStructure")) $("keepStructure").addEventListener("change", (e) => { state.keepStructure = e.target.checked; });
  if ($("mergePdf")) $("mergePdf").addEventListener("change", (e) => { state.mergePdf = e.target.checked; });
  if ($("dpi")) $("dpi").addEventListener("change", (e) => { state.dpi = Number(e.target.value) || 300; });
  if ($("browseInput")) $("browseInput").addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); chooseSourceFolder(); });
  if ($("rescan")) $("rescan").addEventListener("click", rescanSource);
  if ($("browseOutput")) $("browseOutput").addEventListener("click", chooseOutputFolder);
  if ($("programsBtn")) $("programsBtn").addEventListener("click", () => showLocked("programs"));
  if ($("aboutBtn")) $("aboutBtn").addEventListener("click", showLockedDialog);
  if ($("lockedClose")) $("lockedClose").addEventListener("click", () => $("lockedDialog").close());
  if ($("lockedClose2")) $("lockedClose2").addEventListener("click", () => $("lockedDialog").close());

  // tabs
  if ($("tabFiles")) {
    $("tabFiles").addEventListener("click", () => setTab("files"));
    $("tabLog").addEventListener("click", () => setTab("log"));
  }

  // locked features: one capture handler for everything marked .lockedField
  let lastLocked = 0;
  function lockedTarget(e) {
    const el = e.target instanceof Element ? e.target.closest(".lockedField") : null;
    if (!el) return null;
    // don't intercept clicks on our own unlocked children
    return el;
  }
  function onLocked(e) {
    const el = lockedTarget(e);
    if (!el) return;
    const now = Date.now();
    if (e.type === "click" && now - lastLocked < 400) { e.preventDefault(); e.stopPropagation(); return; }
    lastLocked = now;
    e.preventDefault();
    e.stopPropagation();
    showLocked(el.dataset.locked || el.dataset.i || "feature");
  }
  document.addEventListener("pointerdown", onLocked, true);
  document.addEventListener("click", onLocked, true);
  document.addEventListener("mousedown", onLocked, true);

  $("lang").addEventListener("change", (e) => {
    lang = e.target.value;
    localStorage.setItem("kt-lang", lang);
    applyLang();
  });
}

function setTab(which) {
  const files = which === "files";
  $("tabFiles").classList.toggle("checked", files);
  $("tabLog").classList.toggle("checked", !files);
  $("paneFiles").hidden = !files;
  $("paneLog").hidden = files;
}

/* ---------------- frame transforms ---------------- */
function rotateRgb90(data, w, h, direction) {
  const out = new Uint16Array(w * h * 3);
  const nw = h, nh = w;
  const cw = direction === "cw";
  for (let sy = 0; sy < h; sy++) {
    for (let sx = 0; sx < w; sx++) {
      const si = (sy * w + sx) * 3;
      let dx, dy;
      if (cw) { dx = h - 1 - sy; dy = sx; }
      else { dx = sy; dy = w - 1 - sx; }
      const di = (dy * nw + dx) * 3;
      out[di] = data[si]; out[di + 1] = data[si + 1]; out[di + 2] = data[si + 2];
    }
  }
  return { data: out, width: nw, height: nh };
}

function mirrorRgb(data, w, h, horizontal) {
  const out = new Uint16Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 3;
      const dx = horizontal ? w - 1 - x : x;
      const dy = horizontal ? y : h - 1 - y;
      const di = (dy * w + dx) * 3;
      out[di] = data[si]; out[di + 1] = data[si + 1]; out[di + 2] = data[si + 2];
    }
  }
  return out;
}

function refreshItemPixels(item) {
  item.preview = downsample(item.data, item.width, item.height, PREVIEW_SIDE);
  item.baseKey = null;
  item.base = null;
  renderFiles();
  renderMeta();
  renderPreview();
}

function rotateItem(direction) {
  const item = currentItem();
  if (!item) return;
  const rot = rotateRgb90(item.data, item.width, item.height, direction);
  item.data = rot.data; item.width = rot.width; item.height = rot.height;
  item.rotate = ((item.rotate || 0) + (direction === "cw" ? 90 : -90) + 360) % 360;
  if ($("rotateValue")) $("rotateValue").textContent = `${item.rotate}°`;
  refreshItemPixels(item);
}

function mirrorItem(horizontal) {
  const item = currentItem();
  if (!item) return;
  item.data = mirrorRgb(item.data, item.width, item.height, horizontal);
  if (horizontal) item.mirrorH = !item.mirrorH; else item.mirrorV = !item.mirrorV;
  const btn = $(horizontal ? "mirrorH" : "mirrorV");
  if (btn) btn.classList.toggle("checked", horizontal ? item.mirrorH : item.mirrorV);
  refreshItemPixels(item);
}

function clearFiles() {
  state.files = [];
  state.current = 0;
  state.compare = false;
  setCompare(false);
  renderFiles();
  renderMeta();
  renderStatus();
  $("view").hidden = true;
  $("placeholder").hidden = false;
  clearStatus();
}

function appendLog(text) {
  const view = $("logView");
  if (!view) return;
  view.textContent += `${text}\n`;
  view.scrollTop = view.scrollHeight;
}

function showLocked(feature) {
  const key = feature || "feature";
  const label = t(key) === key ? key.replace(/_/g, " ") : t(key);
  const msg = t("lockedMsg").replace("{feature}", label);
  setStatus(msg, true, lockHref(), t("install"));
  appendLog(msg);
}

function showLockedDialog() {
  renderLocked();
  const dlg = $("lockedDialog");
  if (dlg && !dlg.open) dlg.showModal();
}

initLang();
initTheme();
applyLang();
initDrop();
initControls();

// Debug hook used by the smoke tests; harmless in production.
window.__kt = { state, buildLook, develop, applyColor, canvasToTiff, canvasesToPdfBlob, rotateRgb90, mirrorRgb, scanDirectory, writeToOutputDir };
