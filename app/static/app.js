const $ = s => document.querySelector(s);
const main = $("#main");
let status = null, facets = null, view = 0, timer = 0;

/* ---------- Einstellungen ---------- */
const UI_LANGUAGES = [["en", "English"], ["de", "Deutsch"], ["ru", "Русский"], ["es", "Español"], ["fr", "Français"], ["zh", "中文"], ["he", "עברית"]];
const PREF_KEY = "zim-preferences";
const LOCALE = { de: "de-DE", en: "en-US", ru: "ru-RU", es: "es-ES", fr: "fr-FR", zh: "zh-CN", he: "he-IL" };
const UI_TEXT = {
  "Bibliothek": ["Library", "Библиотека", "Biblioteca", "Bibliothèque", "图书馆"], "Katalog": ["Catalog", "Каталог", "Catálogo", "Catalogue", "目录"],
  "Downloads": ["Downloads", "Загрузки", "Descargas", "Téléchargements", "下载"], "Einstellungen": ["Settings", "Настройки", "Ajustes", "Paramètres", "设置"], "Suche": ["Search", "Поиск", "Buscar", "Recherche", "搜索"],
  "Passe Sprache und Erscheinungsbild der Bibliothek an.": ["Customize the library language and appearance.", "Настройте язык и внешний вид библиотеки.", "Personaliza el idioma y la apariencia de la biblioteca.", "Personnalisez la langue et l’apparence de la bibliothèque.", "自定义图书馆的语言和外观。"],
  "Sprache": ["Language", "Язык", "Idioma", "Langue", "语言"], "Wähle die Sprache der Benutzeroberfläche.": ["Choose the interface language.", "Выберите язык интерфейса.", "Elige el idioma de la interfaz.", "Choisissez la langue de l’interface.", "选择界面语言。"],
  "Darstellung": ["Appearance", "Внешний вид", "Apariencia", "Apparence", "外观"], "Hell, dunkel oder passend zu deinem System.": ["Light, dark, or follow your system.", "Светлая, тёмная или системная тема.", "Claro, oscuro o según tu sistema.", "Clair, sombre ou selon votre système.", "浅色、深色或跟随系统。"],
  "Akzentfarbe": ["Accent color", "Цвет акцента", "Color de énfasis", "Couleur d’accentuation", "强调色"], "Wähle die Farbpalette für Schaltflächen und Hervorhebungen.": ["Choose the palette for buttons and highlights.", "Выберите палитру для кнопок и выделений.", "Elige la paleta de botones y resaltados.", "Choisissez la palette des boutons et surbrillances.", "选择按钮和高亮颜色。"],
  "Die Einstellungen werden nur in diesem Browser gespeichert.": ["Settings are saved in this browser only.", "Настройки сохраняются только в этом браузере.", "Los ajustes se guardan solo en este navegador.", "Les paramètres sont enregistrés uniquement dans ce navigateur.", "设置仅保存在此浏览器中。"],
  "Automatisch (System)": ["Automatic (system)", "Автоматически (система)", "Automático (sistema)", "Automatique (système)", "自动（系统）"], "Hell": ["Light", "Светлая", "Claro", "Clair", "浅色"], "Dunkel": ["Dark", "Тёмная", "Oscuro", "Sombre", "深色"],
  "Waldgrün": ["Forest", "Лесная", "Bosque", "Forêt", "森林绿"], "Ozeanblau": ["Ocean", "Океанская", "Océano", "Océan", "海洋蓝"], "Violett": ["Violet", "Фиолетовая", "Violeta", "Violet", "紫色"], "Bernstein": ["Amber", "Янтарная", "Ámbar", "Ambre", "琥珀色"],
  "Bibliothek öffnen": ["Open library", "Открыть библиотеку", "Abrir biblioteca", "Ouvrir la bibliothèque", "打开图书馆"], "Katalog öffnen": ["Open catalog", "Открыть каталог", "Abrir catálogo", "Ouvrir le catalogue", "打开目录"],
  "Lesen": ["Read", "Читать", "Leer", "Lire", "阅读"], "Herunterladen": ["Download", "Скачать", "Descargar", "Télécharger", "下载"], "Löschen": ["Delete", "Удалить", "Eliminar", "Supprimer", "删除"], "Abbrechen": ["Cancel", "Отмена", "Cancelar", "Annuler", "取消"], "Aktualisieren": ["Update", "Обновить", "Actualizar", "Mettre à jour", "更新"],
  "Jetzt aktualisieren": ["Check for updates", "Проверить обновления", "Buscar actualizaciones", "Vérifier les mises à jour", "检查更新"], "Suchen": ["Search", "Искать", "Buscar", "Rechercher", "搜索"],
  "Datei": ["File", "Файл", "Archivo", "Fichier", "文件"], "Kategorie": ["Category", "Категория", "Categoría", "Catégorie", "类别"], "Sortierung": ["Sort", "Сортировка", "Ordenar", "Trier", "排序"],
  "Zum Inhalt springen": ["Skip to content", "Перейти к содержимому", "Saltar al contenido", "Aller au contenu", "跳到内容"], "Hauptnavigation": ["Main navigation", "Основная навигация", "Navegación principal", "Navigation principale", "主导航"],
  "Alle Sprachen": ["All languages", "Все языки", "Todos los idiomas", "Toutes les langues", "所有语言"], "Alle Kategorien": ["All categories", "Все категории", "Todas las categorías", "Toutes les catégories", "所有类别"],
  "Neueste": ["Newest", "Сначала новые", "Más recientes", "Plus récents", "最新"], "Titel": ["Title", "Название", "Título", "Titre", "标题"], "Kleinste": ["Smallest", "Сначала меньшие", "Más pequeños", "Plus petits", "最小"], "Größte": ["Largest", "Сначала большие", "Más grandes", "Plus grands", "最大"],
  "Keine Downloads. Wähle im Katalog eine Datei aus.": ["No downloads. Choose a file from the catalog.", "Нет загрузок. Выберите файл в каталоге.", "No hay descargas. Elige un archivo del catálogo.", "Aucun téléchargement. Choisissez un fichier dans le catalogue.", "暂无下载。请从目录中选择文件。"],
  "Hier ist noch nichts geladen. Suche dir im Katalog etwas aus; nach dem Download kannst du es hier offline lesen und durchsuchen.": ["Nothing has been downloaded yet. Choose from the catalog to read and search offline.", "Пока ничего не загружено. Выберите материал в каталоге для чтения и поиска офлайн.", "Aún no hay nada descargado. Elige algo del catálogo para leerlo y buscar sin conexión.", "Rien n’a encore été téléchargé. Choisissez un élément du catalogue pour le lire et le rechercher hors ligne.", "尚未下载内容。请从目录中选择，下载后即可离线阅读和搜索。"],
  "Begriff im Text suchen": ["Search text", "Поиск по тексту", "Buscar en el texto", "Rechercher dans le texte", "搜索文本"], "Keine Treffer. Versuche einen anderen Begriff oder eine andere Datei.": ["No results. Try another term or file.", "Ничего не найдено. Попробуйте другой запрос или файл.", "Sin resultados. Prueba otro término o archivo.", "Aucun résultat. Essayez un autre terme ou fichier.", "未找到结果。请尝试其他关键词或文件。"],
  "Weitere Treffer": ["More results", "Показать ещё", "Más resultados", "Plus de résultats", "更多结果"], "Mehr anzeigen": ["Show more", "Показать ещё", "Mostrar más", "Afficher plus", "显示更多"], "Nichts gefunden. Ändere den Suchbegriff oder die Filter.": ["Nothing found. Change your search or filters.", "Ничего не найдено. Измените запрос или фильтры.", "No se encontró nada. Cambia la búsqueda o los filtros.", "Aucun résultat. Modifiez la recherche ou les filtres.", "未找到内容。请更改搜索词或筛选条件。"],
  "Keine Treffer im Volltext, aber passende Artikeltitel": ["No full-text matches, but matching article titles", "Совпадений в тексте нет, но найдены подходящие заголовки", "Sin coincidencias en el texto, pero hay títulos coincidentes", "Aucune correspondance dans le texte, mais des titres correspondent", "全文无匹配，但文章标题有匹配"], "Diese Datei hat keinen Volltextindex. Passende Artikeltitel": ["This file has no full-text index. Matching article titles", "Для этого файла нет полнотекстового индекса. Подходящие заголовки", "Este archivo no tiene índice de texto completo. Títulos coincidentes", "Ce fichier n’a pas d’index plein texte. Titres correspondants", "此文件没有全文索引。匹配的文章标题"],
  "Der Kiwix-Katalog wird geladen …": ["Loading the Kiwix catalog…", "Загрузка каталога Kiwix…", "Cargando el catálogo de Kiwix…", "Chargement du catalogue Kiwix…", "正在加载 Kiwix 目录…"], "Der Katalog wird geladen, sobald eine Verbindung besteht.": ["The catalog will load when a connection is available.", "Каталог загрузится при появлении соединения.", "El catálogo se cargará cuando haya conexión.", "Le catalogue se chargera dès qu’une connexion sera disponible.", "网络连接可用后将加载目录。"],
  "Wartet": ["Queued", "В очереди", "En cola", "En attente", "排队中"], "Lädt": ["Downloading", "Загрузка", "Descargando", "Téléchargement", "正在下载"], "Wird geprüft": ["Verifying", "Проверка", "Verificando", "Vérification", "正在验证"], "Pausiert": ["Paused", "Приостановлено", "En pausa", "En pause", "已暂停"], "Fehler": ["Error", "Ошибка", "Error", "Erreur", "错误"], "Fertig": ["Done", "Готово", "Listo", "Terminé", "完成"],
  "Pause": ["Pause", "Пауза", "Pausar", "Pause", "暂停"], "Fortsetzen": ["Resume", "Продолжить", "Reanudar", "Reprendre", "继续"], "Erneut versuchen": ["Try again", "Повторить", "Reintentar", "Réessayer", "重试"], "Entfernen": ["Remove", "Убрать", "Quitar", "Retirer", "移除"], "Ausblenden": ["Hide", "Скрыть", "Ocultar", "Masquer", "隐藏"],
  "Automatische Updates täglich um {time}. Zuletzt geprüft: {when}.": ["Automatic updates daily at {time}. Last checked: {when}.", "Автоматические обновления ежедневно в {time}. Последняя проверка: {when}.", "Actualizaciones automáticas todos los días a las {time}. Última comprobación: {when}.", "Mises à jour automatiques chaque jour à {time}. Dernière vérification : {when}.", "自动更新每天 {time} 开始。上次检查：{when}。"],
  "Automatische Updates sind ausgeschaltet. Zuletzt geprüft: {when}.": ["Automatic updates are off. Last checked: {when}.", "Автоматические обновления отключены. Последняя проверка: {when}.", "Las actualizaciones automáticas están desactivadas. Última comprobación: {when}.", "Les mises à jour automatiques sont désactivées. Dernière vérification : {when}.", "自动更新已关闭。上次检查：{when}。"],
  "Automatische Updates sind ausgeschaltet.": ["Automatic updates are off.", "Автоматические обновления отключены.", "Las actualizaciones automáticas están desactivadas.", "Les mises à jour automatiques sont désactivées.", "自动更新已关闭。"], "Zuletzt geprüft:": ["Last checked:", "Последняя проверка:", "Última comprobación:", "Dernière vérification :", "上次检查："], "noch nie": ["never", "никогда", "nunca", "jamais", "从未"], "Alles ist aktuell.": ["Everything is up to date.", "Всё обновлено.", "Todo está actualizado.", "Tout est à jour.", "已是最新版本。"],
  "Der Server ist nicht erreichbar.": ["The server is unreachable.", "Сервер недоступен.", "No se puede acceder al servidor.", "Le serveur est inaccessible.", "无法连接服务器。"], "Die Aktion ist fehlgeschlagen.": ["The action failed.", "Не удалось выполнить действие.", "La acción ha fallado.", "L’action a échoué.", "操作失败。"], "Update gestartet.": ["Update started.", "Обновление запущено.", "Actualización iniciada.", "Mise à jour démarrée.", "已开始更新。"], "frei": ["free", "свободно", "libres", "libres", "可用"], "Mehrsprachig": ["Multilingual", "На нескольких языках", "Multilingüe", "Multilingue", "多语言"], "Ohne Kategorie": ["Uncategorized", "Без категории", "Sin categoría", "Sans catégorie", "未分类"], "Sonstiges": ["Other", "Другое", "Otros", "Autres", "其他"], "Bücher": ["Books", "Книги", "Libros", "Livres", "书籍"], "Bildung": ["Education", "Образование", "Educación", "Éducation", "教育"], "Online-Kurse": ["Online courses", "Онлайн-курсы", "Cursos en línea", "Cours en ligne", "在线课程"],
  "Suche läuft …": ["Searching…", "Идёт поиск…", "Buscando…", "Recherche en cours…", "正在搜索…"], "z. B. Wikipedia, Medizin, Python": ["e.g. Wikipedia, medicine, Python", "например, Википедия, медицина, Python", "p. ej., Wikipedia, medicina, Python", "ex. Wikipédia, médecine, Python", "例如：维基百科、医学、Python"], "Nicht lesbar oder unvollständig:": ["Unreadable or incomplete:", "Не читается или повреждено:", "No se puede leer o está incompleto:", "Illisible ou incomplet :", "无法读取或内容不完整："], "Automatische Updates täglich ab": ["Automatic updates daily from", "Автоматические обновления ежедневно с", "Actualizaciones automáticas diarias desde", "Mises à jour automatiques chaque jour à partir de", "每日自动更新，开始时间"], "Automatische Updates sind ausgeschaltet.": ["Automatic updates are off.", "Автоматические обновления отключены.", "Las actualizaciones automáticas están desactivadas.", "Les mises à jour automatiques sont désactivées.", "自动更新已关闭。"],
  "Neue Version vom": ["New version from", "Новая версия от", "Nueva versión del", "Nouvelle version du", "新版本日期"], "verfügbar": ["available", "доступна", "disponible", "disponible", "可用"], "Vollständig": ["Full", "Полная", "Completo", "Complète", "完整"], "Ohne Bilder": ["No images", "Без изображений", "Sin imágenes", "Sans images", "无图片"], "Nur Einleitungen": ["Introductions only", "Только введения", "Solo introducciones", "Introductions uniquement", "仅简介"], "Standard": ["Standard", "Стандарт", "Estándar", "Standard", "标准"], "Update": ["Update", "Обновление", "Actualización", "Mise à jour", "更新"]
};
const CP1252 = {"\u20ac":128,"\u201a":130,"\u0192":131,"\u201e":132,"\u2026":133,"\u2020":134,"\u2021":135,"\u02c6":136,"\u2030":137,"\u0160":138,"\u2039":139,"\u0152":140,"\u017d":142,"\u2018":145,"\u2019":146,"\u201c":147,"\u201d":148,"\u2022":149,"\u2013":150,"\u2014":151,"\u02dc":152,"\u2122":153,"\u0161":154,"\u203a":155,"\u0153":156,"\u017e":158,"\u0178":159};
Object.assign(UI_TEXT, {
  "Website-URL": ["Website URL", "Адрес сайта", "URL del sitio web", "URL du site web", "网站网址"],
  "Webseiten lokal erfassen, verwalten und möglichst originalgetreu wiedergeben.": ["Capture, manage, and replay websites locally as faithfully as possible.", "Локально сохраняйте, управляйте и воспроизводите сайты максимально точно.", "Captura, administra y reproduce sitios web localmente con la mayor fidelidad posible.", "Capturez, gérez et restituez les sites web localement aussi fidèlement que possible.", "在本地采集、管理并尽可能忠实地重现网站。"],
  "Nur öffentliche HTTP- und HTTPS-Adressen; private Netzwerkziele werden blockiert.": ["Only public HTTP and HTTPS addresses; private network targets are blocked.", "Только общедоступные адреса HTTP и HTTPS; частные сетевые адреса блокируются.", "Solo direcciones HTTP y HTTPS públicas; se bloquean los destinos de redes privadas.", "Adresses HTTP et HTTPS publiques uniquement ; les destinations réseau privées sont bloquées.", "仅允许公开的 HTTP 和 HTTPS 地址；私有网络目标会被阻止。"],
  "Archivierungsoptionen": ["Archiving options", "Параметры архивации", "Opciones de archivado", "Options d’archivage", "归档选项"],
  "Website-Inhalte": ["Website content", "Содержимое сайта", "Contenido del sitio web", "Contenu du site web", "网站内容"],
  "HTML und Seitenstruktur": ["HTML and page structure", "HTML и структура страниц", "HTML y estructura de páginas", "HTML et structure des pages", "HTML 和页面结构"],
  "CSS und Stylesheets": ["CSS and stylesheets", "CSS и таблицы стилей", "CSS y hojas de estilo", "CSS et feuilles de style", "CSS 和样式表"],
  "JavaScript-Dateien": ["JavaScript files", "Файлы JavaScript", "Archivos JavaScript", "Fichiers JavaScript", "JavaScript 文件"],
  "Bilder und Grafiken": ["Images and graphics", "Изображения и графика", "Imágenes y gráficos", "Images et graphiques", "图片和图形"],
  "Videos": ["Videos", "Видео", "Vídeos", "Vidéos", "视频"], "Audio-Dateien": ["Audio files", "Аудиофайлы", "Archivos de audio", "Fichiers audio", "音频文件"],
  "Schriftarten und Webfonts": ["Fonts and web fonts", "Шрифты и веб-шрифты", "Fuentes y fuentes web", "Polices et polices web", "字体和网页字体"],
  "SVG-Dateien und Icons": ["SVG files and icons", "Файлы SVG и значки", "Archivos SVG e iconos", "Fichiers SVG et icônes", "SVG 文件和图标"],
  "PDF-Dokumente": ["PDF documents", "Документы PDF", "Documentos PDF", "Documents PDF", "PDF 文档"],
  "Iframes und eingebettete Inhalte": ["Iframes and embedded content", "Iframes и встроенное содержимое", "Iframes y contenido incrustado", "Iframes et contenu intégré", "IFrame 和嵌入内容"],
  "Metadaten und SEO-Informationen": ["Metadata and SEO information", "Метаданные и сведения SEO", "Metadatos e información SEO", "Métadonnées et informations SEO", "元数据和 SEO 信息"],
  "Favicon und Website-Logo": ["Favicon and website logo", "Фавикон и логотип сайта", "Favicon y logotipo del sitio", "Favicon et logo du site", "网站图标和标志"],
  "JavaScript und dynamische Inhalte": ["JavaScript and dynamic content", "JavaScript и динамическое содержимое", "JavaScript y contenido dinámico", "JavaScript et contenu dynamique", "JavaScript 和动态内容"],
  "JavaScript-Modus": ["JavaScript mode", "Режим JavaScript", "Modo de JavaScript", "Mode JavaScript", "JavaScript 模式"],
  "JavaScript deaktiviert": ["JavaScript disabled", "JavaScript отключён", "JavaScript desactivado", "JavaScript désactivé", "禁用 JavaScript"],
  "JavaScript ausführen und Ergebnis archivieren": ["Run JavaScript and archive the rendered result", "Выполнять JavaScript и архивировать результат", "Ejecutar JavaScript y archivar el resultado", "Exécuter JavaScript et archiver le résultat", "运行 JavaScript 并归档渲染结果"],
  "JavaScript ausführen und Quelldateien speichern": ["Run JavaScript and save source files", "Выполнять JavaScript и сохранять исходные файлы", "Ejecutar JavaScript y guardar los archivos fuente", "Exécuter JavaScript et enregistrer les fichiers source", "运行 JavaScript 并保存源文件"],
  "Auf Netzwerkaktivität warten": ["Wait for network activity to settle", "Дождаться завершения сетевой активности", "Esperar a que termine la actividad de red", "Attendre la fin de l’activité réseau", "等待网络活动稳定"],
  "Lazy-Loading-Inhalte erfassen": ["Capture lazy-loaded content", "Захватывать содержимое с отложенной загрузкой", "Capturar contenido de carga diferida", "Capturer le contenu chargé en différé", "抓取延迟加载内容"],
  "Infinite Scrolling erfassen": ["Capture infinite scrolling", "Захватывать бесконечную прокрутку", "Capturar desplazamiento infinito", "Capturer le défilement infini", "抓取无限滚动内容"],
  "Gerenderten Zustand als PNG aufnehmen": ["Save rendered state as PNG", "Сохранить отрисованное состояние в PNG", "Guardar el estado renderizado como PNG", "Enregistrer l’état rendu en PNG", "将渲染状态保存为 PNG"],
  "Archivierungstiefe und Grenzen": ["Crawl depth and limits", "Глубина обхода и ограничения", "Profundidad y límites del rastreo", "Profondeur d’exploration et limites", "抓取深度和限制"],
  "Crawl-Umfang": ["Crawl scope", "Область обхода", "Alcance del rastreo", "Portée de l’exploration", "抓取范围"],
  "Nur URL inklusive Ressourcen": ["URL and its resources only", "Только URL и связанные ресурсы", "Solo la URL y sus recursos", "URL et ressources uniquement", "仅 URL 及其资源"],
  "Nur angegebene URL": ["Specified URL only", "Только указанный URL", "Solo la URL indicada", "URL indiqué uniquement", "仅指定 URL"],
  "Interne Unterseiten": ["Internal pages", "Внутренние страницы", "Páginas internas", "Pages internes", "站内页面"], "Gleiche Domain": ["Same domain", "Тот же домен", "Mismo dominio", "Même domaine", "相同域名"],
  "Domain und ausgewählte Subdomains": ["Domain and selected subdomains", "Домен и выбранные поддомены", "Dominio y subdominios seleccionados", "Domaine et sous-domaines sélectionnés", "域名及所选子域名"],
  "Maximale Crawl-Tiefe": ["Maximum crawl depth", "Максимальная глубина обхода", "Profundidad máxima", "Profondeur maximale", "最大抓取深度"],
  "Maximale Seitenanzahl": ["Maximum number of pages", "Максимальное число страниц", "Número máximo de páginas", "Nombre maximal de pages", "最大页面数"],
  "Max. Dateigröße (MB)": ["Max file size (MB)", "Макс. размер файла (МБ)", "Tamaño máx. de archivo (MB)", "Taille max. du fichier (Mo)", "最大文件大小 (MB)"],
  "Max. Gesamtgröße (MB)": ["Max total size (MB)", "Макс. общий размер (МБ)", "Tamaño total máx. (MB)", "Taille totale max. (Mo)", "最大总大小 (MB)"],
  "Wartezeit (ms)": ["Wait time (ms)", "Время ожидания (мс)", "Tiempo de espera (ms)", "Délai d’attente (ms)", "等待时间 (毫秒)"],
  "Wiederholungsversuche": ["Retry attempts", "Повторные попытки", "Reintentos", "Tentatives", "重试次数"],
  "Erlaubte URL-Pfade (eine pro Zeile)": ["Allowed URL paths (one per line)", "Разрешённые пути URL (по одному в строке)", "Rutas URL permitidas (una por línea)", "Chemins URL autorisés (un par ligne)", "允许的 URL 路径（每行一个）"],
  "Ausgeschlossene URL-Pfade (eine pro Zeile)": ["Excluded URL paths (one per line)", "Исключённые пути URL (по одному в строке)", "Rutas URL excluidas (una por línea)", "Chemins URL exclus (un par ligne)", "排除的 URL 路径（每行一个）"],
  "Ausgeschlossene Dateiendungen (kommagetrennt)": ["Excluded file extensions (comma-separated)", "Исключённые расширения (через запятую)", "Extensiones excluidas (separadas por comas)", "Extensions exclues (séparées par des virgules)", "排除的文件扩展名（逗号分隔）"],
  "Erlaubte Subdomains (kommagetrennt)": ["Allowed subdomains (comma-separated)", "Разрешённые поддомены (через запятую)", "Subdominios permitidos (separados por comas)", "Sous-domaines autorisés (séparés par des virgules)", "允许的子域名（逗号分隔）"],
  "robots.txt respektieren": ["Respect robots.txt", "Соблюдать robots.txt", "Respetar robots.txt", "Respecter robots.txt", "遵守 robots.txt"],
  "Zusätzlichen PDF-Ausdruck erzeugen": ["Generate an additional PDF", "Создать дополнительный PDF", "Generar un PDF adicional", "Générer un PDF supplémentaire", "生成额外的 PDF"],
  "WARC 1.0 exportieren": ["Export WARC 1.0", "Экспортировать WARC 1.0", "Exportar WARC 1.0", "Exporter WARC 1.0", "导出 WARC 1.0"],
  "Kategorie": ["Category", "Категория", "Categoría", "Catégorie", "类别"], "Tags (kommagetrennt)": ["Tags (comma-separated)", "Теги (через запятую)", "Etiquetas (separadas por comas)", "Tags (séparés par des virgules)", "标签（逗号分隔）"],
  "Medien erkennen": ["Detect media", "Найти медиа", "Detectar medios", "Détecter les médias", "检测媒体"],
  "Archivierung starten": ["Start archiving", "Начать архивацию", "Iniciar archivado", "Démarrer l’archivage", "开始归档"],
  "Archivierung wurde eingereiht.": ["Archiving has been queued.", "Архивация добавлена в очередь.", "El archivado se añadió a la cola.", "L’archivage a été mis en file d’attente.", "归档任务已加入队列。"],
  "Seite wird analysiert …": ["Analyzing page …", "Анализ страницы…", "Analizando la página…", "Analyse de la page…", "正在分析页面…"],
  "Größe unbekannt": ["Size unknown", "Размер неизвестен", "Tamaño desconocido", "Taille inconnue", "大小未知"],
  "Archivname, URL oder Tag suchen": ["Search archive name, URL, or tag", "Поиск по названию, URL или тегу", "Buscar nombre, URL o etiqueta", "Rechercher un nom, une URL ou un tag", "搜索归档名称、网址或标签"],
  "Neueste zuerst": ["Newest first", "Сначала новые", "Más recientes", "Plus récents", "最新优先"], "Titel": ["Title", "Название", "Título", "Titre", "标题"], "Größe": ["Size", "Размер", "Tamaño", "Taille", "大小"],
  "Bibliothek durchsuchen": ["Search library", "Поиск в библиотеке", "Buscar en la biblioteca", "Rechercher dans la bibliothèque", "搜索归档库"],
  "Lokale Archivbibliothek": ["Local archive library", "Локальная библиотека архивов", "Biblioteca de archivos local", "Bibliothèque d’archives locale", "本地归档库"],
  "Liste neu laden": ["Refresh list", "Обновить список", "Actualizar lista", "Actualiser la liste", "刷新列表"],
  "Keine passenden Archive gefunden.": ["No matching archives found.", "Подходящие архивы не найдены.", "No se encontraron archivos coincidentes.", "Aucune archive correspondante trouvée.", "未找到匹配的归档。"],
  "Noch keine Webseiten archiviert.": ["No websites archived yet.", "Веб-сайты ещё не архивированы.", "Todavía no hay sitios web archivados.", "Aucun site web archivé pour le moment.", "尚未归档任何网站。"],
  "Pause": ["Pause", "Пауза", "Pausar", "Pause", "暂停"], "Fortsetzen": ["Resume", "Продолжить", "Reanudar", "Reprendre", "继续"], "Abbrechen": ["Cancel", "Отмена", "Cancelar", "Annuler", "取消"],
  "Archiv ansehen": ["View archive", "Просмотреть архив", "Ver archivo", "Voir l’archive", "查看归档"], "Archivpaket herunterladen": ["Download archive package", "Скачать архив", "Descargar paquete del archivo", "Télécharger l’archive", "下载归档包"],
  "Archiv löschen": ["Delete archive", "Удалить архив", "Eliminar archivo", "Supprimer l’archive", "删除归档"],
  "Archivierungsbericht": ["Archiving report", "Отчёт об архивации", "Informe de archivado", "Rapport d’archivage", "归档报告"],
  "Ressourcen gefunden": ["resources found", "ресурсов найдено", "recursos encontrados", "ressources trouvées", "个资源"],
  "Seiten": ["Pages", "Страницы", "Páginas", "Pages", "页面"], "Ressourcen": ["Resources", "Ресурсы", "Recursos", "Ressources", "资源"],
  "JavaScript-Modus:": ["JavaScript mode:", "Режим JavaScript:", "Modo de JavaScript:", "Mode JavaScript :", "JavaScript 模式："],
  "Archiv und alle zugehörigen lokalen Dateien löschen?": ["Delete the archive and all associated local files?", "Удалить архив и все связанные локальные файлы?", "¿Eliminar el archivo y todos los archivos locales asociados?", "Supprimer l’archive et tous les fichiers locaux associés ?", "删除归档及其所有相关本地文件？"],
  "Fehlgeschlagene Seiten": ["Failed pages", "Неудачные страницы", "Páginas fallidas", "Pages en échec", "失败的页面"], "Fehlende Ressourcen": ["Missing resources", "Отсутствующие ресурсы", "Recursos faltantes", "Ressources manquantes", "缺失资源"],
  "Keine Webseiten archiviert.": ["No websites archived.", "Нет архивированных веб-сайтов.", "No hay sitios web archivados.", "Aucun site web archivé.", "没有已归档网站。"],
  "queued": ["Queued", "В очереди", "En cola", "En attente", "排队中"], "running": ["Running", "Выполняется", "En curso", "En cours", "运行中"], "paused": ["Paused", "Приостановлено", "En pausa", "En pause", "已暂停"], "done": ["Completed", "Завершено", "Completado", "Terminé", "已完成"], "error": ["Error", "Ошибка", "Error", "Erreur", "错误"], "cancelled": ["Cancelled", "Отменено", "Cancelado", "Annulé", "已取消"], "interrupted": ["Interrupted", "Прервано", "Interrumpido", "Interrompu", "已中断"],
  "Webseitenarchiv": ["Web archiver", "Веб-архиватор", "Archivador web", "Archiveur web", "网页归档器"],
  "Speicherplatz": ["Storage", "Хранилище", "Almacenamiento", "Stockage", "存储空间"],
  "Belegt": ["Used", "Занято", "Usado", "Utilisé", "已用"],
  "belegt von": ["used of", "занято из", "usado de", "utilisé sur", "已用，共"],
  "Speicherplatz freigeben": ["Free up storage", "Освободить место", "Liberar espacio", "Libérer de l’espace", "释放存储空间"],
  "Dateiname suchen": ["Search file names", "Поиск файлов", "Buscar archivos", "Rechercher des fichiers", "搜索文件名"],
  "Alle angezeigten auswählen": ["Select all shown", "Выбрать все показанные", "Seleccionar todos los mostrados", "Tout sélectionner", "全选当前结果"],
  "Auswahl löschen": ["Delete selected", "Удалить выбранное", "Eliminar selección", "Supprimer la sélection", "删除所选项"],
  "Löschen läuft …": ["Deleting…", "Удаление…", "Eliminando…", "Suppression en cours…", "正在删除…"],
  "Löschung abgeschlossen.": ["Deletion complete.", "Удаление завершено.", "Eliminación completada.", "Suppression terminée.", "删除完成。"],
  "Keine Dateien gefunden.": ["No files found.", "Файлы не найдены.", "No se encontraron archivos.", "Aucun fichier trouvé.", "未找到文件。"],
  "Keine geladenen Dateien vorhanden.": ["There are no downloaded files.", "Нет загруженных файлов.", "No hay archivos descargados.", "Aucun fichier téléchargé.", "没有已下载的文件。"],
  "Schließen": ["Close", "Закрыть", "Cerrar", "Fermer", "关闭"],
  "Datei löschen?": ["Delete file?", "Удалить файл?", "¿Eliminar archivo?", "Supprimer le fichier ?", "删除文件？"],
  "Auswahl löschen?": ["Delete selected files?", "Удалить выбранные файлы?", "¿Eliminar archivos seleccionados?", "Supprimer les fichiers sélectionnés ?", "删除所选文件？"],
  "Diese Dateien werden endgültig vom Speicher entfernt.": ["These files will be permanently removed from storage.", "Эти файлы будут безвозвратно удалены из хранилища.", "Estos archivos se eliminarán definitivamente del almacenamiento.", "Ces fichiers seront définitivement supprimés du stockage.", "这些文件将从存储中永久删除。"],
  "ausgewählt": ["selected", "выбрано", "seleccionados", "sélectionné(s)", "已选择"],
  "Dateien gelöscht.": ["Files deleted.", "Файлы удалены.", "Archivos eliminados.", "Fichiers supprimés.", "文件已删除。"],
  "Speicherinformationen nicht verfügbar.": ["Storage information unavailable.", "Информация о хранилище недоступна.", "Información de almacenamiento no disponible.", "Informations de stockage indisponibles.", "存储信息不可用。"]
});
function repairUtf8(value) {
  const bytes = [];
  for (const char of value) { const cp = char.codePointAt(0), byte = CP1252[char] ?? (cp <= 255 ? cp : null); if (byte == null) return value; bytes.push(byte); }
  try { return new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes)); } catch { return value; }
}
const HEBREW_TEXT = {
  "Bibliothek": "ספרייה", "Katalog": "קטלוג", "Downloads": "הורדות", "Einstellungen": "הגדרות", "Suche": "חיפוש",
  "Passe Sprache und Erscheinungsbild der Bibliothek an.": "התאימו את שפת הספרייה ואת המראה שלה.", "Sprache": "שפה", "Wähle die Sprache der Benutzeroberfläche.": "בחרו את שפת הממשק.",
  "Darstellung": "מראה", "Hell, dunkel oder passend zu deinem System.": "בהיר, כהה או בהתאם להגדרות המערכת.", "Akzentfarbe": "צבע הדגשה", "Wähle die Farbpalette für Schaltflächen und Hervorhebungen.": "בחרו צבע לכפתורים ולהדגשות.",
  "Die Einstellungen werden nur in diesem Browser gespeichert.": "ההגדרות נשמרות בדפדפן זה בלבד.", "Automatisch (System)": "אוטומטי (מערכת)", "Hell": "בהיר", "Dunkel": "כהה",
  "Waldgrün": "ירוק יער", "Ozeanblau": "כחול אוקיינוס", "Violett": "סגול", "Bernstein": "ענבר", "Bibliothek öffnen": "פתיחת הספרייה", "Katalog öffnen": "פתיחת הקטלוג",
  "Lesen": "קריאה", "Herunterladen": "הורדה", "Löschen": "מחיקה", "Abbrechen": "ביטול", "Aktualisieren": "רענון", "Jetzt aktualisieren": "בדיקת עדכונים", "Suchen": "חיפוש",
  "Datei": "קובץ", "Kategorie": "קטגוריה", "Sortierung": "מיון", "Zum Inhalt springen": "דילוג לתוכן", "Hauptnavigation": "ניווט ראשי",
  "Alle Sprachen": "כל השפות", "Alle Kategorien": "כל הקטגוריות", "Neueste": "החדשים ביותר", "Titel": "כותרת", "Kleinste": "הקטנים ביותר", "Größte": "הגדולים ביותר",
  "Keine Downloads. Wähle im Katalog eine Datei aus.": "אין הורדות. בחרו קובץ מהקטלוג.", "Begriff im Text suchen": "חיפוש בטקסט", "Weitere Treffer": "תוצאות נוספות", "Mehr anzeigen": "הצגת פריטים נוספים",
  "Keine Treffer. Versuche einen anderen Begriff oder eine andere Datei.": "לא נמצאו תוצאות. נסו מונח חיפוש אחר או קובץ אחר.", "Nichts gefunden. Ändere den Suchbegriff oder die Filter.": "לא נמצאו תוצאות. שנו את מונח החיפוש או את המסננים.",
  "Webseitenarchiv": "ארכיון אתרים", "Webseiten lokal erfassen, verwalten und möglichst originalgetreu wiedergeben.": "שמרו, נהלו והציגו אתרים מקומית, בנאמנות מרבית למקור.",
  "Website-URL": "כתובת האתר", "Archivierungsoptionen": "אפשרויות ארכוב", "Website-Inhalte": "תוכן האתר", "HTML und Seitenstruktur": "HTML ומבנה הדפים", "CSS und Stylesheets": "CSS וגיליונות סגנון",
  "JavaScript-Dateien": "קובצי JavaScript", "Bilder und Grafiken": "תמונות וגרפיקה", "Videos": "סרטונים", "Audio-Dateien": "קובצי שמע", "Schriftarten und Webfonts": "גופנים וגופני רשת", "SVG-Dateien und Icons": "קובצי SVG וסמלים", "PDF-Dokumente": "מסמכי PDF",
  "Metadaten und SEO-Informationen": "מטא־נתונים ומידע SEO", "JavaScript-Modus": "מצב JavaScript", "JavaScript deaktiviert": "JavaScript מושבת", "Auf Netzwerkaktivität warten": "המתנה לסיום פעילות הרשת", "Lazy-Loading-Inhalte erfassen": "שמירת תוכן בטעינה עצלה",
  "Speicherplatz": "אחסון", "Belegt": "בשימוש", "Speicherplatz freigeben": "פינוי מקום", "Dateiname suchen": "חיפוש שמות קבצים", "Alle angezeigten auswählen": "בחירת כל הפריטים המוצגים", "Auswahl löschen": "מחיקת הפריטים שנבחרו", "Löschen läuft …": "המחיקה מתבצעת…", "Löschung abgeschlossen.": "המחיקה הושלמה.",
  "Keine Dateien gefunden.": "לא נמצאו קבצים.", "Keine geladenen Dateien vorhanden.": "אין קבצים שהורדו.", "Schließen": "סגירה", "Datei löschen?": "למחוק את הקובץ?", "Auswahl löschen?": "למחוק את הקבצים שנבחרו?",
  "Diese Dateien werden endgültig vom Speicher entfernt.": "קבצים אלה יוסרו מהאחסון לצמיתות.", "Dateien gelöscht.": "הקבצים נמחקו.", "queued": "בתור", "running": "פועל", "paused": "מושהה", "done": "הושלם", "error": "שגיאה", "cancelled": "בוטל", "interrupted": "הופסק",
  "Keine Webseiten archiviert.": "לא נשמרו אתרים בארכיון.", "Pause": "השהיה", "Fortsetzen": "המשך", "Erneut versuchen": "ניסיון חוזר", "Entfernen": "הסרה", "Ausblenden": "הסתרה", "Fertig": "הושלם", "Fehler": "שגיאה",
  "In allen Archiven suchen": "חיפוש בכל הארכיונים", "Globale Suche": "חיפוש בכל הארכיונים", "Volltextsuche": "חיפוש בטקסט מלא", "Archiv": "ארכיון", "Sprache": "שפה", "Inhaltstyp": "סוג תוכן", "OCR": "זיהוי טקסט (OCR)", "Ergebnisse": "תוצאות", "Keine Ergebnisse gefunden.": "לא נמצאו תוצאות.",
  "Speicherinformationen nicht verfügbar.": "פרטי האחסון אינם זמינים.", "Automatische Updates sind ausgeschaltet.": "עדכונים אוטומטיים כבויים.",
  "Automatische Updates täglich um {time}. Zuletzt geprüft: {when}.": "עדכונים אוטומטיים מדי יום בשעה {time}. בדיקה אחרונה: {when}.",
  "Automatische Updates sind ausgeschaltet. Zuletzt geprüft: {when}.": "עדכונים אוטומטיים כבויים. בדיקה אחרונה: {when}.",
  "Standard": "ברירת מחדל", "Ohne Bilder": "ללא תמונות", "Nur Einleitungen": "מבואות בלבד", "Vollständig": "מלא",
  "durch ZIM-Dateien belegt": "בשימוש על ידי קובצי ZIM", "ZIM-Speicherinformationen nicht verfügbar.": "פרטי אחסון קובצי ZIM אינם זמינים.", "Anzeigeeinstellungen": "הגדרות תצוגה", "In allen Archiven suchen …": "חיפוש בכל הארכיונים …",
  "Only public HTTP and HTTPS addresses; private network targets are blocked.": "רק כתובות HTTP ו־HTTPS ציבוריות; יעדים ברשת פרטית חסומים.", "Iframes and embedded content": "מסגרות iframe ותוכן מוטמע", "Favicon and website logo": "סמל האתר והלוגו שלו",
  "JavaScript and dynamic content": "JavaScript ותוכן דינמי", "Run JavaScript and archive the rendered result": "הפעלת JavaScript ושמירת התוצאה המרונדרת", "Run JavaScript and save source files": "הפעלת JavaScript ושמירת קובצי המקור",
  "Capture infinite scrolling": "שמירת תוכן בגלילה אינסופית", "Save rendered state as PNG": "שמירת התצוגה המרונדרת כ־PNG", "Crawl depth and limits": "עומק הסריקה ומגבלות", "Crawl scope": "היקף הסריקה",
  "URL and its resources only": "הכתובת והמשאבים שלה בלבד", "Specified URL only": "הכתובת שצוינה בלבד", "Internal pages": "דפים פנימיים", "Same domain": "אותו דומיין", "Domain and selected subdomains": "הדומיין ותתי־דומיינים נבחרים",
  "Maximum crawl depth": "עומק סריקה מרבי", "Maximum number of pages": "מספר דפים מרבי", "Max file size (MB)": "גודל קובץ מרבי (MB)", "Max total size (MB)": "גודל כולל מרבי (MB)", "Wait time (ms)": "זמן המתנה (אלפיות השנייה)", "Retry attempts": "מספר ניסיונות חוזרים",
  "Allowed URL paths (one per line)": "נתיבי כתובות מותרים (אחד בכל שורה)", "Excluded URL paths (one per line)": "נתיבי כתובות מוחרגים (אחד בכל שורה)", "Excluded file extensions (comma-separated)": "סיומות קבצים מוחרגות (מופרדות בפסיקים)", "Allowed subdomains (comma-separated)": "תתי־דומיינים מותרים (מופרדים בפסיקים)",
  "Respect robots.txt": "כיבוד robots.txt", "Generate an additional PDF": "יצירת PDF נוסף", "Export WARC 1.0": "ייצוא WARC 1.0", "Tags (comma-separated)": "תגיות (מופרדות בפסיקים)",
  "Detect media": "איתור מדיה", "Start archiving": "התחלת הארכוב", "Local archive library": "ספריית הארכיונים המקומית", "Refresh list": "רענון הרשימה", "Search library": "חיפוש בספרייה", "Newest first": "החדשים תחילה", "Size": "גודל", "No websites archived yet.": "עדיין לא נשמרו אתרים בארכיון.",
  "Volltext und OCR-Treffer aus allen indexierten ZIM-Archiven.": "חיפוש בטקסט מלא ובתוצאות OCR מכל ארכיוני ZIM שאונדקסו.", "Auffindbare Inhalte aus deinen ZIM-Dateien.": "תוכן שניתן לחיפוש מתוך קובצי ה־ZIM שלך."
};
Object.assign(UI_TEXT, {
  "Globale Suche": ["Global search", "Глобальный поиск", "Búsqueda global", "Recherche globale", "全局搜索"],
  "In allen Archiven suchen": ["Search all archives", "Поиск по всем архивам", "Buscar en todos los archivos", "Rechercher dans toutes les archives", "搜索所有存档"],
  "In allen Archiven suchen …": ["Search all archives …", "Поиск по всем архивам …", "Buscar en todos los archivos …", "Rechercher dans toutes les archives …", "搜索所有存档 …"],
  "Anzeigeeinstellungen": ["Display settings", "Настройки отображения", "Ajustes de visualización", "Paramètres d’affichage", "显示设置"]
});
Object.assign(UI_TEXT, {
  "Automatische ZIM-Updates": ["Automatic ZIM updates", "Автоматические обновления ZIM", "Actualizaciones automáticas de ZIM", "Mises à jour automatiques des ZIM", "ZIM 自动更新"],
  "Prüft den Kiwix-Katalog und lädt verfügbare neuere Versionen deiner installierten Archive.": ["Checks the Kiwix catalog and downloads newer versions of your installed archives when available.", "Проверяет каталог Kiwix и загружает новые версии установленных архивов, если они доступны.", "Comprueba el catálogo de Kiwix y descarga, cuando estén disponibles, versiones más recientes de tus archivos instalados.", "Vérifie le catalogue Kiwix et télécharge les versions plus récentes de vos archives installées lorsqu’elles sont disponibles.", "检查 Kiwix 目录，并在有更新时下载已安装档案的新版本。"],
  "Automatische Archiv-Updates aktivieren": ["Enable automatic archive updates", "Включить автоматические обновления архивов", "Activar las actualizaciones automáticas de archivos", "Activer les mises à jour automatiques des archives", "启用档案自动更新"],
  "Eingeschaltet": ["On", "Включено", "Activadas", "Activées", "已开启"],
  "Ausgeschaltet": ["Off", "Выключено", "Desactivadas", "Désactivées", "已关闭"],
  "Update-Frequenz": ["Update frequency", "Частота обновлений", "Frecuencia de actualización", "Fréquence des mises à jour", "更新频率"],
  "Frequenz": ["Frequency", "Частота", "Frecuencia", "Fréquence", "频率"],
  "Täglich": ["Daily", "Ежедневно", "Diariamente", "Quotidiennement", "每天"],
  "Wöchentlich": ["Weekly", "Еженедельно", "Semanalmente", "Chaque semaine", "每周"],
  "Monatlich": ["Monthly", "Ежемесячно", "Mensualmente", "Mensuellement", "每月"],
  "Update-Einstellungen gespeichert.": ["Update settings saved.", "Настройки обновлений сохранены.", "Ajustes de actualización guardados.", "Paramètres de mise à jour enregistrés.", "更新设置已保存。"],
  "Update-Frequenz gespeichert.": ["Update frequency saved.", "Частота обновлений сохранена.", "Frecuencia de actualización guardada.", "Fréquence des mises à jour enregistrée.", "更新频率已保存。"],
  "Sprache und Darstellung werden nur in diesem Browser gespeichert. Update-Einstellungen gelten für alle Nutzer dieser ZIMidex-Instanz.": ["Language and appearance settings are saved only in this browser. Update settings apply to everyone using this ZIMidex instance.", "Язык и внешний вид сохраняются только в этом браузере. Настройки обновлений действуют для всех пользователей этого экземпляра ZIMidex.", "El idioma y la apariencia solo se guardan en este navegador. Los ajustes de actualización se aplican a todos los usuarios de esta instancia de ZIMidex.", "La langue et l’apparence sont enregistrées uniquement dans ce navigateur. Les paramètres de mise à jour s’appliquent à tous les utilisateurs de cette instance de ZIMidex.", "语言和外观设置仅保存在此浏览器中。更新设置适用于此 ZIMidex 实例的所有用户。"],
  "Automatische Updates täglich. Zuletzt geprüft: {when}.": ["Automatic updates daily. Last checked: {when}.", "Автоматические обновления ежедневно. Последняя проверка: {when}.", "Actualizaciones automáticas diarias. Última comprobación: {when}.", "Mises à jour automatiques quotidiennes. Dernière vérification : {when}.", "自动更新：每天。上次检查：{when}。"],
  "Automatische Updates wöchentlich. Zuletzt geprüft: {when}.": ["Automatic updates weekly. Last checked: {when}.", "Автоматические обновления еженедельно. Последняя проверка: {when}.", "Actualizaciones automáticas semanales. Última comprobación: {when}.", "Mises à jour automatiques hebdomadaires. Dernière vérification : {when}.", "自动更新：每周。上次检查：{when}。"],
  "Automatische Updates monatlich. Zuletzt geprüft: {when}.": ["Automatic updates monthly. Last checked: {when}.", "Автоматические обновления ежемесячно. Последняя проверка: {when}.", "Actualizaciones automáticas mensuales. Última comprobación: {when}.", "Mises à jour automatiques mensuelles. Dernière vérification : {when}.", "自动更新：每月。上次检查：{when}。"]
});
Object.assign(HEBREW_TEXT, {
  "Automatische ZIM-Updates": "עדכוני ZIM אוטומטיים",
  "Prüft den Kiwix-Katalog und lädt verfügbare neuere Versionen deiner installierten Archive.": "בודק את קטלוג Kiwix ומוריד גרסאות חדשות יותר של הארכיונים המותקנים כשיש כאלה.",
  "Automatische Archiv-Updates aktivieren": "הפעלת עדכונים אוטומטיים לארכיונים",
  "Eingeschaltet": "מופעל", "Ausgeschaltet": "כבוי", "Update-Frequenz": "תדירות העדכונים", "Frequenz": "תדירות",
  "Täglich": "יומי", "Wöchentlich": "שבועי", "Monatlich": "חודשי",
  "Update-Einstellungen gespeichert.": "הגדרות העדכון נשמרו.", "Update-Frequenz gespeichert.": "תדירות העדכון נשמרה."
});
Object.assign(HEBREW_TEXT, {
  "Sprache und Darstellung werden nur in diesem Browser gespeichert. Update-Einstellungen gelten für alle Nutzer dieser ZIMidex-Instanz.": "הגדרות השפה והמראה נשמרות בדפדפן זה בלבד. הגדרות העדכון חלות על כל המשתמשים במופע ZIMidex זה.",
  "Automatic updates daily. Last checked: {when}.": "עדכונים אוטומטיים מדי יום. בדיקה אחרונה: {when}.",
  "Automatic updates weekly. Last checked: {when}.": "עדכונים אוטומטיים מדי שבוע. בדיקה אחרונה: {when}.",
  "Automatic updates monthly. Last checked: {when}.": "עדכונים אוטומטיים מדי חודש. בדיקה אחרונה: {when}."
});
function tr(value) {
  if (typeof value !== "string") return value;
  const text = repairUtf8(value), language = getPrefs().language || "en";
  const found = Object.entries(UI_TEXT).find(([key]) => repairUtf8(key) === text);
  if (language === "he") {
    if (HEBREW_TEXT[text]) return HEBREW_TEXT[text];
    if (found && HEBREW_TEXT[repairUtf8(found[1][0])]) return HEBREW_TEXT[repairUtf8(found[1][0])];
    if (found) return repairUtf8(found[1][0]);
    let m;
    if ((m = text.match(/^([0-9.,]+) Dateien von Kiwix$/))) return `${m[1]} קבצים מקטלוג Kiwix`;
    if ((m = text.match(/^Automatische Updates täglich ab ([0-9]+) Uhr\. Zuletzt geprüft: (.+)\.$/))) return `עדכונים אוטומטיים מדי יום החל מהשעה ${m[1]}. בדיקה אחרונה: ${m[2]}.`;
    if ((m = text.match(/^Neue Version vom (.+) verfügbar \((.+)\)$/))) return `גרסה חדשה מ־${m[1]} זמינה (${m[2]})`;
    if ((m = text.match(/^([0-9.,]+) Einträge$/))) return `${m[1]} פריטים`;
    if ((m = text.match(/^([0-9.,]+) Artikel$/))) return `${m[1]} מאמרים`;
    if ((m = text.match(/^([0-9.,]+) Sprachen$/))) return `${m[1]} שפות`;
    if (text.startsWith("Suche läuft")) return "החיפוש מתבצע…";
    if (text.startsWith("Zuletzt geprüft:")) return "נבדק לאחרונה:" + text.slice("Zuletzt geprüft:".length);
    return text;
  }
  const index = { en: 0, ru: 1, es: 2, fr: 3, zh: 4 }[language];
  if (index == null) return text;
  if (found) return repairUtf8(found[1][index] ?? found[1][0]);
  const words = {
    free: ["free", "\u0441\u0432\u043e\u0431\u043e\u0434\u043d\u043e", "libres", "libres", "\u53ef\u7528"],
    entries: ["entries", "\u0437\u0430\u043f\u0438\u0441\u0435\u0439", "entradas", "entr\u00e9es", "\u6761\u76ee"],
    articles: ["articles", "\u0441\u0442\u0430\u0442\u0435\u0439", "art\u00edculos", "articles", "\u7bc7\u6587\u7ae0"],
    languages: ["languages", "\u044f\u0437\u044b\u043a\u043e\u0432", "idiomas", "langues", "\u79cd\u8bed\u8a00"],
    of: ["of", "\u0438\u0437", "de", "sur", "\u5171"]
  };
  let m;
  if ((m = text.match(/^([0-9.,]+) Eintr\u00e4ge$/))) return `${m[1]} ${words.entries[index]}`;
  if ((m = text.match(/^([0-9.,]+) Treffer im Volltext$/))) return `${m[1]} ${["full-text results", "\u0440\u0435\u0437\u0443\u043b\u044c\u0442\u0430\u0442\u043e\u0432 \u0432 \u0442\u0435\u043a\u0441\u0442\u0435", "resultados en el texto", "r\u00e9sultats en texte int\u00e9gral", "\u0440\u0435\u0437\u0443\u043b\u044c\u0442\u0430\u0442\u043e\u0432"][index]}`;
  if ((m = text.match(/^([0-9.,]+) Dateien von Kiwix$/))) return `${m[1]} ${["files from Kiwix", "\u0444\u0430\u0439\u043b\u043e\u0432 Kiwix", "archivos de Kiwix", "fichiers de Kiwix", "\u0444\u0430\u0439\u043b\u043e\u0432 Kiwix"][index]}`;
  if ((m = text.match(/^L\u00e4dt, ([0-9]+) %$/))) return `${["Downloading", "\u0417\u0430\u0433\u0440\u0443\u0437\u043a\u0430", "Descargando", "T\u00e9l\u00e9chargement", "\u6b63\u5728\u4e0b\u8f7d"][index]}, ${m[1]} %`;
  if ((m = text.match(/^Neue Version vom (.+) verf\u00fcgbar \((.+)\)$/))) return `${["New version from", "\u041d\u043e\u0432\u0430\u044f \u0432\u0435\u0440\u0441\u0438\u044f \u043e\u0442", "Nueva versi\u00f3n del", "Nouvelle version du", "\u65b0\u7248\u672c\u65e5\u671f"][index]} ${m[1]} ${["available", "\u0434\u043e\u0441\u0442\u0443\u043f\u043d\u0430", "disponible", "disponible", "\u53ef\u7528"][index]} (${m[2]})`;
  if ((m = text.match(/^Nicht lesbar oder unvollst\u00e4ndig: (.+)$/))) return `${["Unreadable or incomplete:", "\u041d\u0435 \u0447\u0438\u0442\u0430\u0435\u0442\u0441\u044f \u0438\u043b\u0438 \u043f\u043e\u0432\u0440\u0435\u0436\u0434\u0435\u043d\u043e:", "No se puede leer o est\u00e1 incompleto:", "Illisible ou incomplet :", "\u65e0\u6cd5\u8bfb\u53d6\u6216\u5185\u5bb9\u4e0d\u5b8c\u6574："][index]} ${m[1]}`;
  if ((m = text.match(/^(.+) l\u00e4dt, (.+)$/))) return `${m[1]}: ${["downloading", "\u0437\u0430\u0433\u0440\u0443\u0437\u043a\u0430", "descargando", "t\u00e9l\u00e9chargement", "\u6b63\u5728\u4e0b\u8f7d"][index]}, ${m[2]}`;
  if ((m = text.match(/^(.+) laden, (.+)$/))) return `${["Download", "\u0421\u043a\u0430\u0447\u0430\u0442\u044c", "Descargar", "T\u00e9l\u00e9charger", "\u4e0b\u8f7d"][index]} ${m[1]}, ${m[2]}`;
  if ((m = text.match(/^Automatische Updates t\u00e4glich ab ([0-9]+) Uhr\. Zuletzt gepr\u00fcft: (.+)\.$/))) return `${["Automatic updates daily from", "\u0410\u0432\u0442\u043e\u043e\u0431\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u0435\u0436\u0435\u0434\u043d\u0435\u0432\u043d\u043e \u0441", "Actualizaciones autom\u00e1ticas diarias desde", "Mises \u00e0 jour automatiques chaque jour \u00e0 partir de", "\u6bcf\u65e5\u81ea\u52a8\u66f4\u65b0\uff0c\u5f00\u59cb\u65f6\u95f4"][index]} ${m[1]} ${[". Last checked:", ". \u041f\u043e\u0441\u043b\u0435\u0434\u043d\u044f\u044f \u043f\u0440\u043e\u0432\u0435\u0440\u043a\u0430:", ". \u00daltima comprobaci\u00f3n:", ". Derni\u00e8re v\u00e9rification :", "\u3002\u4e0a\u6b21\u68c0\u67e5\uff1a"][index]} ${m[2]}.`;
  if ((m = text.match(/^(.+) frei$/))) return `${m[1]} ${words.free[index]}`;
  if ((m = text.match(/^(.+) von (.+)$/))) return `${m[1]} ${words.of[index]} ${m[2]}`;
  if ((m = text.match(/^([0-9.,]+) Artikel$/))) return `${m[1]} ${words.articles[index]}`;
  if ((m = text.match(/^([0-9.,]+) Sprachen$/))) return `${m[1]} ${words.languages[index]}`;
  if ((m = text.match(/^Fortschritt (.+)$/))) return `${["Progress", "\u041f\u0440\u043e\u0433\u0440\u0435\u0441\u0441", "Progreso", "Progression", "\u8fdb\u5ea6"][index]} ${m[1]}`;
  if ((m = text.match(/^Variante von (.+)$/))) return `${["Variant of", "\u0412\u0430\u0440\u0438\u0430\u043d\u0442", "Variante de", "Variante de", "\u53d8\u4f53\uff1a"][index]} ${m[1]}`;
  if ((m = text.match(/^([0-9.,]+) (Update wird|Updates werden) geladen\.$/))) return `${m[1]} ${["update(s) loading", "обновлений загружается", "actualización(es) cargándose", "mise(s) à jour en cours", "个更新正在下载"][index]}.`;
  if (text === "Datei gelöscht.") return ["File deleted.", "Файл удалён.", "Archivo eliminado.", "Fichier supprimé.", "文件已删除。"][index];
  if (text.startsWith("Suche l\u00e4uft")) return ["Searching…", "\u0418\u0434\u0451\u0442 \u043f\u043e\u0438\u0441\u043a…", "Buscando…", "Recherche en cours…", "\u6b63\u5728\u641c\u7d22…"][index];
  if (text.startsWith("Zuletzt gepr\u00fcft:")) return ["Last checked:", "\u041f\u043e\u0441\u043b\u0435\u0434\u043d\u044f\u044f \u043f\u0440\u043e\u0432\u0435\u0440\u043a\u0430:", "\u00daltima comprobaci\u00f3n:", "Derni\u00e8re v\u00e9rification :", "\u4e0a\u6b21\u68c0\u67e5："][index] + text.slice("Zuletzt gepr\u00fcft:".length);
  return text;
}
const getPrefs = () => {
  try { const prefs = { language: "en", theme: "system", palette: "forest", ...JSON.parse(localStorage.getItem(PREF_KEY) || "{}") }; if (!UI_LANGUAGES.some(([code]) => code === prefs.language)) prefs.language = "en"; return prefs; }
  catch { return { language: "en", theme: "system", palette: "forest" }; }
};
const savePrefs = prefs => { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); applyPrefs(prefs); route(); };
function applyPrefs(prefs = getPrefs()) {
  document.documentElement.lang = LOCALE[prefs.language] || "en-US";
  document.documentElement.dir = prefs.language === "he" ? "rtl" : "ltr";
  document.documentElement.dataset.theme = prefs.theme || "system";
  document.documentElement.dataset.palette = prefs.palette || "forest";
  document.querySelectorAll("[data-nav]").forEach(a => { a.firstChild.textContent = tr(({ bibliothek: "Bibliothek", katalog: "Katalog", downloads: "Downloads", archiver: "Webseitenarchiv", einstellungen: "Einstellungen" })[a.dataset.nav]); });
  const skip = document.querySelector(".skip"); if (skip) skip.textContent = tr("Zum Inhalt springen");
  const nav = document.querySelector("nav[aria-label]"); if (nav) nav.setAttribute("aria-label", tr("Hauptnavigation"));
  const searchForm = document.querySelector("#header-search"); if (searchForm) searchForm.setAttribute("aria-label", tr("Globale Suche"));
  const searchLabel = document.querySelector("#header-search label"); if (searchLabel) searchLabel.textContent = tr("In allen Archiven suchen");
  const searchInput = document.querySelector("#header-search input"); if (searchInput) searchInput.placeholder = tr("In allen Archiven suchen …");
  const searchButton = document.querySelector("#header-search button"); if (searchButton) searchButton.textContent = tr("Suchen");
  document.querySelector('#dialog [value="no"]')?.replaceChildren(tr("Abbrechen"));
  document.querySelector('#dialog [value="yes"]')?.replaceChildren(tr("Löschen"));
}
applyPrefs();
function showSettings() {
  const prefs = getPrefs();
  const languages = UI_LANGUAGES.map(([code, name]) =>
    el("option", { value: code, selected: prefs.language === code }, name));
  const language = el("select", { id: "pref-language", onchange: e => { prefs.language = e.target.value; savePrefs(prefs); } }, languages);
  const theme = el("select", { id: "pref-theme", onchange: e => { prefs.theme = e.target.value; savePrefs(prefs); } }, [
    ["system", "Automatisch (System)"], ["light", "Hell"], ["dark", "Dunkel"]].map(([value, name]) => el("option", { value, selected: prefs.theme === value }, name)));
  const palette = el("select", { id: "pref-palette", onchange: e => { prefs.palette = e.target.value; savePrefs(prefs); } }, [
    ["forest", "Waldgrün"], ["ocean", "Ozeanblau"], ["violet", "Violett"], ["amber", "Bernstein"]]
    .map(([value, name]) => el("option", { value, selected: prefs.palette === value }, name)));
  main.replaceChildren(head("Einstellungen", "Passe Sprache und Erscheinungsbild der Bibliothek an."),
    el("section", { className: "settings-grid", "aria-label": tr("Anzeigeeinstellungen") },
      settingCard("Sprache", "Wähle die Sprache der Benutzeroberfläche.", language, "language"),
      settingCard("Darstellung", "Hell, dunkel oder passend zu deinem System.", theme, "theme"),
      settingCard("Akzentfarbe", "Wähle die Farbpalette für Schaltflächen und Hervorhebungen.", palette, "palette"),
      updateSettingsCard()),
    el("p", { className: "settings-note" }, "Sprache und Darstellung werden nur in diesem Browser gespeichert. Update-Einstellungen gelten für alle Nutzer dieser ZIMidex-Instanz."));
  main.querySelector(".settings-grid").append(storageCard());
}
function updateSettingsCard() {
  const enabled = el("input", { type: "checkbox", checked: !!status?.auto_update, "aria-label": tr("Automatische Archiv-Updates aktivieren"), onchange: async e => {
    try { await api("settings/updates", "POST", { enabled: e.target.checked, frequency: frequency.value }); await poll(); route(); toast(tr("Update-Einstellungen gespeichert.")); }
    catch (error) { e.target.checked = !e.target.checked; toast(error.message); }
  } });
  const toggle = el("label", { className: "update-toggle" }, enabled, el("span", {}, tr(status?.auto_update ? "Eingeschaltet" : "Ausgeschaltet")));
  const frequency = el("select", { "aria-label": tr("Update-Frequenz"), disabled: !status?.auto_update, onchange: async e => {
    try { await api("settings/updates", "POST", { enabled: !!status?.auto_update, frequency: e.target.value }); await poll(); route(); toast(tr("Update-Frequenz gespeichert.")); }
    catch (error) { toast(error.message); }
  } }, [["daily", "Täglich"], ["weekly", "Wöchentlich"], ["monthly", "Monatlich"]]
    .map(([value, name]) => el("option", { value, selected: (status?.update_frequency || "daily") === value }, tr(name))));
  const controls = el("div", { className: "update-controls" }, toggle, el("label", {}, tr("Frequenz"), frequency));
  return settingCard(tr("Automatische ZIM-Updates"), tr("Prüft den Kiwix-Katalog und lädt verfügbare neuere Versionen deiner installierten Archive."), controls, "updates");
}
function storageCard() {
  const zimBytes = status?.zim_bytes;

  return el("section", { className: "setting-card storage-card" },
    el("div", { className: "setting-icon", "aria-hidden": "true" }, "◫"),
    el("div", { className: "setting-copy" }, el("h2", {}, "Speicherplatz"),
      zimBytes != null ? el("p", { className: "sub" }, `${size(zimBytes)} ${getPrefs().language === "he" ? HEBREW_TEXT["durch ZIM-Dateien belegt"] : "used by ZIM files"}.`) : el("p", { className: "sub" }, getPrefs().language === "he" ? HEBREW_TEXT["ZIM-Speicherinformationen nicht verfügbar."] : "ZIM storage information unavailable.")),
    el("button", { className: "btn", type: "button", onclick: openStorageDialog }, "Speicherplatz freigeben"));
}
async function openStorageDialog() {
  let books;
  try { ({ books } = await api("library")); } catch (error) { toast(error.message); return; }
  books = books.filter(book => book.managed);
  const dialog = el("dialog", { className: "storage-dialog" });
  const selected = new Set();
  const search = el("input", { type: "search", placeholder: "Dateiname suchen", autocomplete: "off" });
  const list = el("ul", { className: "storage-list" });
  const feedback = el("p", { className: "storage-feedback sub", role: "status", "aria-live": "polite" });
  const showFeedback = (text, isError = false) => {
    feedback.textContent = isError ? text : tr(text);
    feedback.classList.toggle("err", isError);
  };
  const count = el("p", { className: "sub", "aria-live": "polite" }, "0 ausgewählt");
  const selectAll = el("input", { type: "checkbox", onchange: () => {
    visibleBooks().forEach(book => selectAll.checked ? selected.add(book.id) : selected.delete(book.id));
    renderRows();
  } });
  const bulkButton = el("button", { className: "btn danger", type: "button", disabled: true, onclick: async e => {
    const button = e.currentTarget;
    const targets = books.filter(book => selected.has(book.id));
    if (!targets.length || !await confirmStorageDelete(targets)) return;
    button.disabled = true;
    showFeedback("Löschen läuft …");
    try { await deleteStorageBooks(targets); books = books.filter(book => !selected.has(book.id)); selected.clear(); await route(); renderRows(); showFeedback("Löschung abgeschlossen."); }
    catch (error) { showFeedback(error.message, true); button.disabled = false; }
  } }, "Auswahl löschen");
  const visibleBooks = () => {
    const locale = LOCALE[getPrefs().language] || "de-DE", query = search.value.trim().toLocaleLowerCase(locale);
    return books.filter(book => (book.title || book.file || "").toLocaleLowerCase(locale).includes(query));
  };
  function updateActions() {
    const visible = visibleBooks();
    selectAll.checked = visible.length > 0 && visible.every(book => selected.has(book.id));
    selectAll.indeterminate = visible.some(book => selected.has(book.id)) && !selectAll.checked;
    bulkButton.disabled = selected.size === 0;
    count.textContent = `${selected.size} ${tr("ausgewählt")}`;
  }
  function renderRows() {
    const visible = visibleBooks();
    list.replaceChildren(...(visible.length ? visible.map(book => el("li", { className: "storage-row" },
      el("input", { type: "checkbox", checked: selected.has(book.id), "aria-label": book.title, onchange: e => {
        e.target.checked ? selected.add(book.id) : selected.delete(book.id); updateActions();
      } }),
      el("span", { className: "storage-row-title" }, book.title || book.file, el("span", { className: "storage-row-size" }, size(book.size))),
      el("button", { className: "btn plain danger", type: "button", onclick: async e => {
        const button = e.currentTarget;
        if (!await confirmStorageDelete([book])) return;
        button.disabled = true;
        showFeedback("Löschen läuft …");
        try { await deleteStorageBooks([book]); books = books.filter(item => item.id !== book.id); selected.delete(book.id); await route(); renderRows(); showFeedback("Löschung abgeschlossen."); }
        catch (error) { showFeedback(error.message, true); button.disabled = false; }
      } }, "Löschen"))) : [el("li", { className: "storage-row" }, el("p", { className: "sub" }, books.length ? "Keine Dateien gefunden." : "Keine geladenen Dateien vorhanden."))]));
    updateActions();
  }
  search.addEventListener("input", renderRows);
  const close = el("button", { className: "btn plain", type: "button", onclick: () => dialog.close() }, "Schließen");
  dialog.append(el("div", { className: "storage-dialog-head" }, el("h2", {}, "Speicherplatz freigeben"), close),
    el("label", { className: "storage-search" }, "Suche", search),
    el("label", { className: "storage-select-all" }, selectAll, "Alle angezeigten auswählen"), list, feedback,
    el("div", { className: "storage-dialog-actions" }, count, bulkButton));
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  renderRows(); document.body.append(dialog); dialog.showModal();
}
async function confirmStorageDelete(books) {
  const dialog = $("#dialog");
  $("#dialog-title").textContent = tr(books.length === 1 ? "Datei löschen?" : "Auswahl löschen?");
  $("#dialog-text").textContent = `${tr("Diese Dateien werden endgültig vom Speicher entfernt.")} ${books.map(book => book.title || book.file).join(", ")}`;
  dialog.returnValue = "no";
  return new Promise(resolve => { dialog.onclose = () => resolve(dialog.returnValue === "yes"); dialog.showModal(); });
}
async function deleteStorageBooks(books) {
  for (const book of books) await api(`library/${book.id}`, "DELETE");
  await poll();
}
function settingCard(title, description, control, icon) {
  return el("section", { className: "setting-card" }, el("div", { className: "setting-icon", "aria-hidden": "true" }, { language: "文", theme: "◐", palette: "◈", updates: "↻" }[icon]),
    el("div", { className: "setting-copy" }, el("h2", {}, title), el("p", { className: "sub" }, description)), control);
}

/* ---------- Hilfen ---------- */
// Baut Elemente ohne innerHTML, damit Katalogtexte nie als HTML ausgeführt werden.
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k in n && typeof v !== "string") n[k] = v;
    else n.setAttribute(k === "className" ? "class" : k, ["placeholder", "aria-label"].includes(k) ? tr(v) : v);
  }
  n.append(...kids.flat().filter(k => k != null && k !== false).map(k => typeof k === "string" ? tr(k) : k));
  return n;
}
async function api(path, method = "GET", body) {
  let r;
  try {
    r = await fetch("/api/" + path, {
      method, headers: { "X-ZIM-App": "1", ...(body && { "Content-Type": "application/json" }) },
      body: body && JSON.stringify(body) });
  } catch { throw new Error("Der Server ist nicht erreichbar."); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Die Aktion ist fehlgeschlagen.");
  return data;
}
let toastTimer;
function toast(text) {
  $("#toast").replaceChildren(el("p", {}, text));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").replaceChildren(), 5000);
}
async function act(button, fn) {
  button.disabled = true;
  try { await fn(); } catch (e) { toast(e.message); }
  button.disabled = false;
}
function size(b) {
  if (!b) return "0 MB";
  const [v, u] = b >= 1e12 ? [b / 1e12, "TB"] : b >= 1e9 ? [b / 1e9, "GB"] : b >= 1e6 ? [b / 1e6, "MB"] : [b / 1e3, "KB"];
  return v.toLocaleString(LOCALE[getPrefs().language] || "de-DE", { maximumFractionDigits: v < 10 ? 1 : 0 }) + " " + u;
}
const number = n => n.toLocaleString(LOCALE[getPrefs().language] || "de-DE");
const date = s => s ? new Date(s + "T12:00").toLocaleDateString(LOCALE[getPrefs().language] || "de-DE", { month: "short", year: "numeric" }) : "";
function lang(code) {
  if (code === "mul") return "Mehrsprachig";
  try { return new Intl.DisplayNames(LOCALE[getPrefs().language] || "de-DE", { type: "language", fallback: "none" }).of(Intl.getCanonicalLocales(code)[0]) || code; } catch { return code; }
}
const langs = s => { const l = s.split(",").filter(Boolean); return l.length > 2 ? `${l.length} Sprachen` : l.map(lang).join(", "); };
const FLAVOUR = { maxi: "Vollständig", nopic: "Ohne Bilder", mini: "Nur Einleitungen" };
const CATEGORY = { none: "Ohne Kategorie", wikipedia: "Wikipedia", stack_exchange: "Stack Exchange", ted: "TED", wikibooks: "Wikibooks",
  wiktionary: "Wiktionary", wikiquote: "Wikiquote", wikisource: "Wikisource", wikivoyage: "Wikivoyage", wikiversity: "Wikiversity", wikinews: "Wikinews",
  other: "Sonstiges", phet: "PhET-Simulationen", gutenberg: "Project Gutenberg", vikidia: "Vikidia", books: "Bücher", education: "Bildung", mooc: "Online-Kurse", psiram: "Psiram" };
const flavour = f => FLAVOUR[f] || f || "Standard";
const category = c => CATEGORY[c] || c;
const readUrl = (book, path = "") => `/read/viewer#${encodeURIComponent(book)}${path ? "/" + path.split("/").map(encodeURIComponent).join("/") : ""}`;
function image(src) {
  const i = el("img", { src, alt: "", loading: "lazy", decoding: "async", width: 48, height: 48 });
  i.addEventListener("error", () => { i.style.visibility = "hidden"; }, { once: true });
  return i;
}
const head = (title, sub, ...actions) => el("div", { className: "head" },
  el("div", {}, el("h1", {}, title), sub && el("p", { className: "sub" }, sub)), actions.length > 0 && el("div", { className: "row" }, actions));
const running = () => (status?.downloads || []).filter(d => ["queued", "running", "verifying"].includes(d.status));

/* ---------- Status ---------- */
async function poll() {
  clearTimeout(timer);
  const before = status;
  try {
    status = await api("status");
    const archiverLink = document.querySelector('[data-nav="archiver"]');
    if (archiverLink) archiverLink.hidden = !status.archiver_enabled;
    const n = running().length;
    $("#badge").textContent = n; $("#badge").hidden = !n;
    const msg = status.storage_error || status.catalog.error;
    $("#notice").textContent = tr(msg || ""); $("#notice").hidden = !msg;
    if (before) dispatchEvent(new CustomEvent("status", { detail: before }));
  } catch (e) {
    $("#notice").textContent = tr(e.message); $("#notice").hidden = false;
  }
  const busy = running().length || !status?.catalog.count || status.catalog.loading;
  timer = setTimeout(poll, document.hidden ? 15000 : busy ? 1200 : 8000);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });
const changed = before => Object.keys(before.installed).join() !== Object.keys(status.installed).join();

/* ---------- Bibliothek ---------- */
function searchForm(books, book, q) {
  const select = el("select", { name: "book" }, books.map(b =>
    el("option", { value: b.content, selected: b.content === book }, b.title + (b.flavour ? ` (${flavour(b.flavour)})` : ""))));
  const input = el("input", { name: "q", type: "search", required: true, placeholder: "Begriff im Text suchen", autocomplete: "off" });
  input.value = q || "";
  return el("form", { className: "search", role: "search", onsubmit: e => {
    e.preventDefault();
    location.hash = `#/search?${new URLSearchParams({ book: select.value, q: input.value.trim() })}`;
  } }, el("label", {}, "Datei", select), el("label", {}, "Suche", input), el("button", { className: "btn primary" }, "Suchen"));
}
async function showLibrary(token) {
  const { books, broken } = await api("library");
  if (token !== view) return;
  if (!books.length) {
    main.replaceChildren(head("Bibliothek"), el("div", { className: "empty" },
      el("p", {}, "Hier ist noch nichts geladen. Suche dir im Katalog etwas aus; nach dem Download kannst du es hier offline lesen und durchsuchen."),
      el("a", { className: "btn primary", href: "#/catalog" }, "Katalog öffnen")), brokenNote(broken), system());
    return;
  }
  const total = books.reduce((s, b) => s + b.size, 0);
  main.replaceChildren(
    head("Bibliothek", `${number(books.length)} ${books.length === 1 ? "Datei" : "Dateien"}, ${size(total)}`),
    searchForm(books), el("ul", { className: "grid" }, books.map(b => el("li", { className: "card" },
      el("div", { className: "id" }, image(`/read/catalog/v2/illustration/${b.id}/?size=48`),
        el("div", {}, el("h2", {}, b.title), el("p", { className: "meta" },
          [langs(b.language), b.flavour && flavour(b.flavour), date(b.issued), size(b.size)].filter(Boolean).join(" · ")))),
      el("p", { className: "desc" }, b.summary),
      b.update && el("p", { className: "meta" }, `Neue Version vom ${date(b.update.issued)} verfügbar (${size(b.update.size)})`),
      el("div", { className: "foot" }, el("a", { className: "btn primary", href: readUrl(b.content) }, "Lesen"),
        b.update && !status?.downloads.some(d => d.id === b.update.id && d.status !== "error") && el("button", { className: "btn", onclick: e => act(e.target, async () => {
          await api("downloads", "POST", { id: b.update.id }); toast("Update gestartet."); await poll(); route(); }) }, "Aktualisieren"),
      b.managed && el("button", { className: "btn plain danger", "aria-label": `${b.title} löschen`, onclick: e => remove(e.target, b) }, "Löschen"))))),
    brokenNote(broken) || "", system());
}
const brokenNote = files => files.length ? el("p", { className: "err", style: "margin-top:1.5rem" },
  `Nicht lesbar oder unvollständig: ${files.join(", ")}`) : "";
function system() {
  const s = status;
  if (!s) return "";
  const when = t => t ? new Date(t * 1000).toLocaleString(LOCALE[getPrefs().language] || "en-US", { dateStyle: "medium", timeStyle: "short" }) : tr("noch nie");
  const frequency = { daily: "täglich", weekly: "wöchentlich", monthly: "monatlich" }[s.update_frequency] || "täglich";
  const updateTemplate = s.auto_update
    ? `Automatische Updates ${frequency}. Zuletzt geprüft: {when}.`
    : "Automatische Updates sind ausgeschaltet. Zuletzt geprüft: {when}.";
  const updateStatus = tr(updateTemplate).replace("{when}", when(s.last_update));
  return el("section", { className: "system row" }, el("p", { className: "sub", style: "flex:1 1 18rem" },
    updateStatus),
    el("button", { className: "btn", onclick: e => act(e.target, async () => {
      const { count } = await api("updates", "POST");
      toast(count ? `${count} ${count === 1 ? "Update wird" : "Updates werden"} geladen.` : "Alles ist aktuell."); await poll(); route(); }) }, "Jetzt aktualisieren"));
}
function remove(button, b) {
  const d = $("#dialog");
  $("#dialog-title").textContent = tr(`„${b.title}“ löschen?`);
  $("#dialog-text").textContent = tr(`Die Datei ${b.file} (${size(b.size)}) wird endgültig vom Speicher entfernt.`);
  d.returnValue = "no";
  d.onclose = () => d.returnValue === "yes" && act(button, async () => { await api("library/" + b.id, "DELETE"); toast("Datei gelöscht."); await poll(); route(); });
  d.showModal();
}

/* ---------- Suche ---------- */
async function showSearch(token, params) {
  const { books } = await api("library");
  if (token !== view) return;
  const book = params.get("book"), q = params.get("q") || "";
  const out = el("section", { "aria-live": "polite" }, el("p", { className: "sub" }, "Suche läuft …"));
  main.replaceChildren(head("Suche"), searchForm(books, book, q), out);
  const list = el("ul", { className: "list" });
  async function load(start) {
    const r = await api(`search?${new URLSearchParams({ book, q, start })}`);
    if (token !== view) return;
    list.append(...r.items.map(i => el("li", { className: "hit" }, el("a", { href: readUrl(book, i.path) }, i.title || i.path),
      i.snippet.length ? el("p", {}, i.snippet.map(([t, hit]) => hit ? el("mark", {}, t) : t)) : null)));
    const next = start + r.items.length;
    const info = !r.total ? "Keine Treffer. Versuche einen anderen Begriff oder eine andere Datei."
      : r.mode === "fulltext" ? `${number(r.total)} Treffer im Volltext`
      : (r.fulltext ? "Keine Treffer im Volltext, aber passende Artikeltitel" : "Diese Datei hat keinen Volltextindex. Passende Artikeltitel") + `: ${r.total}`;
    out.replaceChildren(el("p", { className: "sub", style: "margin-bottom:.75rem" }, info), r.total ? list : "",
      r.mode === "fulltext" && r.items.length && next < r.total ? el("div", { className: "more" }, el("button", { className: "btn", onclick: e => act(e.target, () => load(next)) }, "Weitere Treffer")) : "");
  }
  try { await load(0); } catch (e) { if (token === view) out.replaceChildren(el("p", { className: "err" }, e.message)); }
}

/* ---------- Katalog ---------- */
async function showCatalog(token, params) {
  if (!status) await poll();
  if (!status?.catalog.count) {
    main.replaceChildren(head("Katalog"), el("p", { className: "sub" }, status?.catalog.error ? "Der Katalog wird geladen, sobald eine Verbindung besteht." : "Der Kiwix-Katalog wird geladen …"));
    return;
  }
  facets = await api("facets");
  if (token !== view) return;
  const saved = localStorage.getItem("lang");
  const f = { q: params.get("q") || "", lang: params.get("lang") ?? saved ?? status.default_languages, category: params.get("category") || "", sort: params.get("sort") || "new" };
  const defaults = status.default_languages;
  const option = (v, t, cur) => el("option", { value: v, selected: v === cur }, t);
  const entries = Object.keys(facets.languages).map(c => [c, lang(c)]).sort((a, b) => a[1].localeCompare(b[1], "de"));
  const langOptions = [option("", "Alle Sprachen", f.lang), defaults.includes(",") && option(defaults, defaults.split(",").map(lang).join(" + "), f.lang),
    ...entries.map(([c, n]) => option(c, `${n} (${number(facets.languages[c])})`, f.lang))];
  const cats = Object.entries(facets.categories).sort((a, b) => category(a[0]).localeCompare(category(b[0]), "de"));
  const count = el("p", { className: "sub", "aria-live": "polite", style: "margin-bottom:.75rem" }), grid = el("ul", { className: "grid" }), more = el("div", { className: "more" });
  let run = 0, wait;
  async function load(start = 0) {
    const mine = ++run;
    const r = await api(`catalog?${new URLSearchParams({ ...f, start })}`);
    if (mine !== run || token !== view) return;
    if (!start) grid.replaceChildren();
    grid.append(...r.items.map(catalogCard));
    count.textContent = tr(r.total ? `${number(r.total)} Einträge` : "Nichts gefunden. Ändere den Suchbegriff oder die Filter.");
    const next = start + r.items.length;
    more.replaceChildren(next < r.total ? el("button", { className: "btn", onclick: e => act(e.target, () => load(next)) }, "Mehr anzeigen") : "");
  }
  const change = (key, delay) => e => {
    f[key] = e.target.value;
    if (key === "lang") localStorage.setItem("lang", f.lang);
    clearTimeout(wait);
    wait = setTimeout(() => {
      history.replaceState(null, "", "#/catalog?" + new URLSearchParams(f));
      load().catch(err => toast(err.message));
    }, delay);
  };
  const q = el("input", { type: "search", placeholder: "z. B. Wikipedia, Medizin, Python", oninput: change("q", 250), autocomplete: "off" });
  q.value = f.q;
  main.replaceChildren(head("Katalog", `${number(status.catalog.count)} Dateien von Kiwix`),
    el("div", { className: "filters" }, el("label", {}, "Suche", q),
      el("label", {}, "Sprache", el("select", { onchange: change("lang", 0) }, langOptions)),
      el("label", {}, "Kategorie", el("select", { onchange: change("category", 0) }, option("", "Alle Kategorien", f.category), cats.map(([c, n]) => option(c, `${category(c)} (${number(n)})`, f.category)))),
      el("label", {}, "Sortierung", el("select", { onchange: change("sort", 0) }, [["new", "Neueste"], ["title", "Titel"], ["small", "Kleinste"], ["large", "Größte"]].map(([v, t]) => option(v, t, f.sort))))),
    count, grid, more);
  await load();
}
function catalogCard(variants) {
  let b = variants.find(v => status.installed[v.id]) || variants[0];
  const meta = el("p", { className: "meta" }), action = el("span", { style: "display:contents" });
  const img = image("/api/icon/" + b.id);
  let last;
  function draw(force) {
    const local = status.installed[b.id], d = status.downloads.find(x => x.id === b.id && x.status !== "done");
    const key = [b.id, local, d?.status, d && Math.floor(d.done / (d.size || 1) * 100)].join();
    if (key === last && force !== true) return;
    last = key;
    meta.textContent = tr([langs(b.language), date(b.issued), b.articles && `${number(b.articles)} Artikel`].filter(Boolean).join(" · "));
    action.replaceChildren(local ? el("a", { className: "btn primary", href: readUrl(local) }, "Lesen")
      : d && d.status !== "error" ? el("a", { className: "btn", style: "flex:1", href: "#/downloads" }, d.status === "running" ? `Lädt, ${Math.floor(d.done / (d.size || 1) * 100)} %` : STATUS[d.status])
      : el("button", { className: "btn primary", "aria-label": `${tr("Herunterladen")} ${b.title}, ${size(b.size)}`, onclick: e => act(e.currentTarget, async () => {
          await api("downloads", "POST", { id: b.id }); await poll(); }) }, `${tr("Herunterladen")} · ${size(b.size)}`));
  }
  const card = el("li", { className: "card" }, el("div", { className: "id" }, img, el("div", {}, el("h2", {}, b.title), meta)),
    el("p", { className: "desc", title: b.summary }, b.summary),
    el("div", { className: "foot" }, variants.length > 1 && el("select", { "aria-label": `Variante von ${b.title}`, onchange: e => { b = variants[e.target.selectedIndex]; draw(true); } },
      variants.map(v => el("option", { selected: v === b }, flavour(v.flavour)))), action));
  card.redraw = draw;
  draw(true);
  return card;
}

/* ---------- Downloads ---------- */
const STATUS = { queued: "Wartet", running: "Lädt", verifying: "Wird geprüft", paused: "Pausiert", error: "Fehler", done: "Fertig" };
function eta(d) {
  if (!d.speed) return "";
  const m = (d.size - d.done) / d.speed / 60;
  const i = { de: 0, en: 1, ru: 2, es: 3, fr: 4, zh: 5 }[getPrefs().language] || 0;
  return m < 1 ? ["under 1 min", "under 1 min", "less than 1 min", "menos de 1 min", "moins d une min", "不到 1 分钟"][i]
    : m < 60 ? [`${Math.round(m)} min`, `${Math.round(m)} min left`, `ещё ${Math.round(m)} мин.`, `quedan ${Math.round(m)} min`, `${Math.round(m)} min restantes`, `还需 ${Math.round(m)} 分钟`][i]
    : [`${Math.floor(m / 60)} hr ${Math.round(m % 60)} min`, `${Math.floor(m / 60)} hr ${Math.round(m % 60)} min left`, `ещё ${Math.floor(m / 60)} ч ${Math.round(m % 60)} мин.`, `quedan ${Math.floor(m / 60)} h ${Math.round(m % 60)} min`, `${Math.floor(m / 60)} h ${Math.round(m % 60)} min restantes`, `还需 ${Math.floor(m / 60)} 小时 ${Math.round(m % 60)} 分钟`][i];
}
let rows = new Map();
function drawDownloads() {
  const all = status?.downloads || [];
  if (!all.length) {
    rows.clear();
    main.replaceChildren(head("Downloads"), el("div", { className: "empty" }, el("p", {}, "Keine Downloads. Wähle im Katalog eine Datei aus."), el("a", { className: "btn primary", href: "#/catalog" }, "Katalog öffnen")));
    return;
  }
  let list = main.querySelector("ul.list");
  if (!list) { rows.clear(); list = el("ul", { className: "list" }); main.replaceChildren(head("Downloads"), list); }
  for (const [id, r] of rows) if (!all.some(d => d.id === id)) { r.li.remove(); rows.delete(id); }
  all.forEach((d, i) => {
    let r = rows.get(d.id);
    if (!r) {
      r = { info: el("p", { className: "meta" }), err: el("p", { className: "err" }), bar: el("progress", { max: 1, "aria-label": `Fortschritt ${d.title}` }), acts: el("div", { className: "row" }) };
      r.li = el("li", { className: "dl" }, el("div", {}, el("h2", {}, d.title), r.info, r.err), r.acts, r.bar);
      rows.set(d.id, r);
    }
    if (list.children[i] !== r.li) list.insertBefore(r.li, list.children[i] || null);
    r.info.textContent = [tr(STATUS[d.status]) + (d.replaces ? ` (${tr("Update")})` : ""), d.status === "done" ? size(d.size) : tr(`${size(d.done)} von ${size(d.size)}`),
      d.status === "running" && d.speed && `${size(d.speed)}/s`, d.status === "running" && eta(d)].filter(Boolean).join(" · ");
    r.err.textContent = tr(d.error || ""); r.err.hidden = !d.error;
    r.bar.value = d.done / (d.size || 1); r.bar.hidden = d.status === "done";
    const state = d.status + !!status.installed[d.id];
    if (r.state === state) return;
    r.state = state;
    const b = (label, action, cls = "") => el("button", { className: "btn " + cls, "aria-label": `${label}: ${d.title}`, onclick: e => act(e.target, async () => { await api(`downloads/${d.id}/${action}`, "POST"); await poll(); }) }, label);
    r.acts.replaceChildren(...{
      done: [status.installed[d.id] && el("a", { className: "btn primary", href: readUrl(status.installed[d.id]) }, "Lesen"), b("Ausblenden", "cancel", "plain")],
      paused: [b("Fortsetzen", "resume"), b("Abbrechen", "cancel", "plain danger")], error: [b("Erneut versuchen", "resume"), b("Entfernen", "cancel", "plain danger")],
      verifying: [],
    }[d.status]?.filter(Boolean) || [b("Pause", "pause"), b("Abbrechen", "cancel", "plain danger")]);
  });
}

/* ---------- Website-Archiver ---------- */
let archiveRefreshTimer = 0;
async function showArchiver(token) {
  clearTimeout(archiveRefreshTimer);
  const checks = [
    ["html", "HTML und Seitenstruktur", true], ["css", "CSS und Stylesheets", true], ["javascript", "JavaScript-Dateien", true],
    ["images", "Bilder und Grafiken", true], ["videos", "Videos", true], ["audio", "Audio-Dateien", true],
    ["fonts", "Schriftarten und Webfonts", true], ["svg", "SVG-Dateien und Icons", true], ["pdf", "PDF-Dokumente", true],
    ["iframes", "Iframes und eingebettete Inhalte", true], ["metadata", "Metadaten und SEO-Informationen", true],
    ["favicon_logo", "Favicon und Website-Logo", true]
  ];
  const input = (id, type = "text", value = "") => el("input", { id, type, value, ...(type === "number" ? { min: "0" } : {}) });
  const select = (id, values, selectedValue = values[0][0]) => el("select", { id }, values.map(([value, label]) => el("option", { value, selected: value === selectedValue }, label)));
  const field = (label, control, help = "") => el("label", { className: "archive-field" }, label, control, help && el("small", { className: "sub" }, help));
  const check = (id, label, checked) => el("label", { className: "archive-check" }, el("input", { id, type: "checkbox", checked }), label);
  const url = input("arch-url", "url", ""); url.required = true; url.placeholder = "https://example.org";
  const mediaPreview = el("div", { className: "archive-preview", "aria-live": "polite" });
  const form = el("form", { className: "archive-form", onsubmit: async e => {
    e.preventDefault();
    const options = readArchiveOptions();
    const button = form.querySelector("button[type=submit]"); button.disabled = true;
    try { await api("archiver/archives", "POST", { url: url.value.trim(), options }); toast(tr("Archivierung wurde eingereiht.")); await loadArchives(); }
    catch (error) { toast(error.message); }
    finally { button.disabled = false; }
  } },
    field("Website-URL", url, "Nur öffentliche HTTP- und HTTPS-Adressen; private Netzwerkziele werden blockiert."),
    el("details", { className: "archive-options", open: true }, el("summary", {}, "Archivierungsoptionen"),
      el("fieldset", { className: "archive-option-group" }, el("legend", {}, "Website-Inhalte"), el("div", { className: "archive-checks" }, checks.map(([key, label, checked]) => check(`arch-${key}`, label, checked)))),
      el("fieldset", { className: "archive-option-group" }, el("legend", {}, "JavaScript und dynamische Inhalte"),
        field("JavaScript-Modus", select("arch-js", [["off", "JavaScript deaktiviert"], ["render", "JavaScript ausführen und Ergebnis archivieren"], ["source", "JavaScript ausführen und Quelldateien speichern"]], "render")),
        el("div", { className: "archive-checks" }, [check("arch-network", "Auf Netzwerkaktivität warten", true), check("arch-lazy", "Lazy-Loading-Inhalte erfassen", true),
          check("arch-infinite", "Infinite Scrolling erfassen", false), check("arch-screenshot", "Gerenderten Zustand als PNG aufnehmen", true)])),
      el("fieldset", { className: "archive-option-group" }, el("legend", {}, "Archivierungstiefe und Grenzen"),
        field("Crawl-Umfang", select("arch-depth-mode", [["resources", "Nur URL inklusive Ressourcen"], ["url", "Nur angegebene URL"], ["internal", "Interne Unterseiten"], ["domain", "Gleiche Domain"], ["subdomains", "Domain und ausgewählte Subdomains"]])),
        el("div", { className: "archive-fields-row" }, field("Maximale Crawl-Tiefe", input("arch-depth", "number", "2")), field("Maximale Seitenanzahl", input("arch-pages", "number", "100")),
          field("Max. Dateigröße (MB)", input("arch-file-mb", "number", "25")), field("Max. Gesamtgröße (MB)", input("arch-total-mb", "number", "1024")), field("Wartezeit (ms)", input("arch-wait", "number", "1000")), field("Wiederholungsversuche", input("arch-retries", "number", "2"))),
        field("Erlaubte URL-Pfade (eine pro Zeile)", el("textarea", { id: "arch-allow", rows: 2 })),
        field("Ausgeschlossene URL-Pfade (eine pro Zeile)", el("textarea", { id: "arch-exclude", rows: 2 })),
        field("Ausgeschlossene Dateiendungen (kommagetrennt)", input("arch-exclude-ext")),
        field("Erlaubte Subdomains (kommagetrennt)", input("arch-subdomains")),
        el("div", { className: "archive-checks" }, [check("arch-robots", "robots.txt respektieren", true), check("arch-pdf", "Zusätzlichen PDF-Ausdruck erzeugen", false), check("arch-warc", "WARC 1.0 exportieren", true)])),
      el("fieldset", { className: "archive-option-group" }, el("legend", {}, "Bibliothek"),
        el("div", { className: "archive-fields-row" }, field("Kategorie", input("arch-category")), field("Tags (kommagetrennt)", input("arch-tags"))))),
    el("div", { className: "row" }, el("button", { className: "btn", type: "button", onclick: async e => {
      e.currentTarget.disabled = true; mediaPreview.replaceChildren(el("p", { className: "sub" }, "Seite wird analysiert …"));
      try {
        const found = await api("archiver/inspect", "POST", { url: url.value.trim(), options: readArchiveOptions() });
        mediaPreview.replaceChildren(el("h3", {}, `${found.title || url.value} — ${found.count} ${tr("Ressourcen gefunden")}`),
          el("ul", { className: "archive-media-list" }, found.resources.map(resource => el("li", {}, el("span", {}, resource.type), el("span", {}, resource.url), el("span", { className: "meta" }, resource.bytes ? size(resource.bytes) : "Größe unbekannt")))));
      } catch (error) { mediaPreview.replaceChildren(el("p", { className: "err" }, error.message)); }
      e.currentTarget.disabled = false;
    } }, "Medien erkennen"), el("button", { className: "btn primary", type: "submit" }, "Archivierung starten")), mediaPreview);
  const search = input("archive-search", "search", ""); search.placeholder = "Archivname, URL oder Tag suchen";
  const sort = select("archive-sort", [["new", "Neueste zuerst"], ["title", "Titel"], ["size", "Größe"]]);
  const filters = el("div", { className: "archive-library-controls" }, field("Bibliothek durchsuchen", search), field("Sortierung", sort));
  const items = el("div", { className: "archive-items" });
  main.replaceChildren(head(tr("Webseitenarchiv"), tr("Webseiten lokal erfassen, verwalten und möglichst originalgetreu wiedergeben.")), form,
    el("section", { className: "archive-library" }, el("div", { className: "archive-library-head" }, el("h2", {}, "Lokale Archivbibliothek"),
      el("button", { className: "btn", type: "button", onclick: loadArchives }, "Liste neu laden")), filters, items));
  search.addEventListener("input", loadArchives); sort.addEventListener("change", loadArchives);
  function readArchiveOptions() {
    const get = id => document.getElementById(`arch-${id}`);
    return { include: Object.fromEntries(checks.map(([key]) => [key, get(key).checked])), js_mode: get("js").value,
      depth_mode: get("depth-mode").value, max_depth: Number(get("depth").value), max_pages: Number(get("pages").value),
      max_file_mb: Number(get("file-mb").value), max_total_mb: Number(get("total-mb").value), retry_attempts: Number(get("retries").value), wait_ms: Number(get("wait").value),
      network_idle: get("network").checked, lazy_loading: get("lazy").checked, infinite_scroll: get("infinite").checked,
      screenshot: get("screenshot").checked, pdf_export: get("pdf").checked, warc_export: get("warc").checked,
      respect_robots: get("robots").checked, allow_paths: get("allow").value, exclude_paths: get("exclude").value,
      exclude_extensions: get("exclude-ext").value, subdomains: get("subdomains").value, tags: get("tags").value, category: get("category").value };
  }
  async function loadArchives() {
    try {
      const { archives } = await api("archiver/archives");
      const query = search.value.trim().toLocaleLowerCase(LOCALE[getPrefs().language] || "de-DE");
      const mode = sort.value;
      const visible = archives.filter(item => `${item.title} ${item.url} ${item.tags} ${item.category} ${item.status}`.toLocaleLowerCase().includes(query));
      visible.sort(mode === "title" ? (a, b) => a.title.localeCompare(b.title) : mode === "size" ? (a, b) => (b.bytes || 0) - (a.bytes || 0) : (a, b) => b.created.localeCompare(a.created));
      items.replaceChildren(...(visible.length ? visible.map(archiveCard) : [el("div", { className: "empty" }, el("p", {}, query ? "Keine passenden Archive gefunden." : "Noch keine Webseiten archiviert."))]));
      const active = archives.some(item => ["queued", "running", "paused"].includes(item.status));
      if (active && current === "archiver" && token === view) archiveRefreshTimer = setTimeout(loadArchives, 1800);
    } catch (error) { items.replaceChildren(el("p", { className: "err" }, error.message)); }
  }
  function archiveCard(item) {
    const progress = item.progress || {}, report = item.report || {}, buttons = [];
    if (item.status === "queued" || item.status === "running") buttons.push(el("button", { className: "btn", type: "button", onclick: () => changeArchive(item.id, "pause") }, "Pause"));
    if (item.status === "paused") buttons.push(el("button", { className: "btn", type: "button", onclick: () => changeArchive(item.id, "resume") }, "Fortsetzen"));
    if (["queued", "running", "paused"].includes(item.status)) buttons.push(el("button", { className: "btn plain danger", type: "button", onclick: () => changeArchive(item.id, "cancel") }, "Abbrechen"));
    if (item.status === "done") buttons.push(el("a", { className: "btn primary", href: `/archive/${item.id}`, target: "_blank", rel: "noopener" }, "Archiv ansehen"),
      el("a", { className: "btn", href: `/api/archiver/archives/${item.id}/export` }, "Archivpaket herunterladen"));
    if (!["queued", "running", "paused"].includes(item.status)) buttons.push(el("button", { className: "btn plain danger", type: "button", onclick: () => removeArchive(item.id) }, "Archiv löschen"));
    const details = el("details", { className: "archive-report" }, el("summary", {}, "Archivierungsbericht"),
      el("p", {}, `Seiten: ${report.pages?.length || 0} · Ressourcen: ${report.resources || 0} · ${size(report.bytes || 0)}`),
      report.js_actions?.length && el("p", {}, `${tr("JavaScript-Modus:")} ${report.js_actions.join(", ")}`),
      report.failed?.length && el("div", {}, el("h4", {}, `${tr("Fehlgeschlagene Seiten")} (${report.failed.length})`), el("ul", {}, report.failed.map(entry => el("li", {}, `${entry.url}: ${entry.error}`)))),
      report.missing?.length && el("div", {}, el("h4", {}, `${tr("Fehlende Ressourcen")} (${report.missing.length})`), el("ul", {}, report.missing.slice(0, 20).map(entry => el("li", {}, `${entry.url}: ${entry.reason}`)))),
      report.warnings?.length && el("ul", {}, report.warnings.map(value => el("li", {}, value))));
    const thumb = report.pages?.[0]?.screenshot && el("img", { className: "archive-thumb", src: `/archive-file/${item.id}/${report.pages[0].screenshot}`, alt: `Screenshot: ${item.title || item.url}`, loading: "lazy" });
    return el("article", { className: "archive-card" }, el("div", { className: "archive-card-head" },
      el("div", {}, el("h3", {}, item.title || item.url), el("a", { className: "archive-url", href: item.url, target: "_blank", rel: "noopener" }, item.url)),
      el("span", { className: `archive-status status-${item.status}` }, tr(item.status))),
      thumb,
      el("p", { className: "meta" }, `${item.category ? item.category + " · " : ""}${item.tags || ""} · ${new Date(item.created).toLocaleString(LOCALE[getPrefs().language] || "de-DE")}`),
      ["queued", "running", "paused"].includes(item.status) && el("div", { className: "archive-progress" }, el("progress", { max: progress.pages_total || 1, value: progress.pages_done || 0 }),
        el("p", { className: "meta" }, `${progress.pages_done || 0} Seiten · ${progress.resources || 0} Ressourcen · ${size(progress.bytes || 0)}`)),
      item.error && el("p", { className: "err" }, item.error), el("div", { className: "row" }, buttons), details);
  }
  async function changeArchive(id, action) {
    try { await api(`archiver/archives/${id}/${action}`, "POST"); await loadArchives(); } catch (error) { toast(error.message); }
  }
  async function removeArchive(id) {
    if (!confirm("Archiv und alle zugehörigen lokalen Dateien löschen?")) return;
    try { await api(`archiver/archives/${id}`, "DELETE"); await loadArchives(); } catch (error) { toast(error.message); }
  }
  await loadArchives();
}

/* ---------- Navigation ---------- */
async function showGlobalSearch(token, params) {
  const q = params.get("q") || "";
  const results = el("ul", { className: "list" });
  main.replaceChildren(head("Globale Suche", "Volltext und OCR-Treffer aus allen indexierten ZIM-Archiven."), results);
  if (!q) return;
  try {
    const data = await api(`global-search?${new URLSearchParams({ q, start: params.get("start") || "0" })}`);
    if (token !== view) return;
    results.replaceChildren(...data.items.map(item => {
      const content = status?.installed?.[item.archive_id];
      return el("li", { className: "hit" },
        content ? el("a", { href: readUrl(content, item.entry_path) }, item.title || item.entry_path) : el("strong", {}, item.title || item.entry_path),
        el("p", { className: "meta" }, `${item.archive_id} · ${item.source === "ocr" ? "OCR" : "Text"} · ${item.mime}`),
        el("p", {}, item.snippet));
    }));
    if (!data.total) results.replaceChildren(el("li", { className: "hit" }, "Keine Treffer im bisherigen Index."));
  } catch (error) { results.replaceChildren(el("li", { className: "err" }, error.message)); }
}
let current = "";
async function route() {
  const token = ++view;
  const [path, query] = location.hash.slice(2).split("?");
  const routes = { library: "bibliothek", bibliothek: "bibliothek", catalog: "katalog", katalog: "katalog", downloads: "downloads", search: "suche", suche: "suche", "global-search": "globale-suche", "globale-suche": "globale-suche", settings: "einstellungen", einstellungen: "einstellungen", "web-archiver": "archiver", archiver: "archiver" };
  const canonical = { bibliothek: "library", katalog: "catalog", downloads: "downloads", suche: "search", "globale-suche": "global-search", einstellungen: "settings", archiver: "web-archiver" };
  const page = routes[path] || "bibliothek";
  const canonicalHash = `#/${canonical[page]}${query ? `?${query}` : ""}`;
  if (location.hash !== canonicalHash) history.replaceState(null, "", canonicalHash);
  document.querySelectorAll("[data-nav]").forEach(a => a.dataset.nav === (page === "suche" ? "bibliothek" : page) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  document.title = tr(({ bibliothek: "Bibliothek", katalog: "Katalog", downloads: "Downloads", suche: "Suche", "globale-suche": "Globale Suche", einstellungen: "Einstellungen", archiver: "Webseitenarchiv" })[page]) + " | ZIMidex";
  if (page !== "archiver") clearTimeout(archiveRefreshTimer);
  if (page !== current) { scrollTo(0, 0); main.replaceChildren(); }
  current = page;
  try {
    if (!status) await poll();
    if (token !== view) return;
    const params = new URLSearchParams(query);
    if (page === "globale-suche" && headerSearchInput) headerSearchInput.value = params.get("q") || "";
    if (page === "einstellungen") showSettings();
    else if (page === "archiver") await showArchiver(token);
    else if (page === "katalog") await showCatalog(token, params);
    else if (page === "downloads") drawDownloads();
    else if (page === "suche") await showSearch(token, params);
    else if (page === "globale-suche") await showGlobalSearch(token, params);
    else await showLibrary(token);
  } catch (e) {
    if (token === view) main.replaceChildren(el("div", { className: "empty" }, el("p", {}, e.message), el("button", { className: "btn", onclick: route }, "Erneut versuchen")));
  }
}
addEventListener("hashchange", route);
const headerSearch = document.querySelector("#header-search");
const headerSearchInput = document.querySelector("#header-search-input");
headerSearch?.addEventListener("submit", event => {
  event.preventDefault();
  const q = headerSearchInput.value.trim();
  if (q) location.hash = `#/global-search?${new URLSearchParams({ q })}`;
});
headerSearchInput?.addEventListener("focus", () => {
  const q = new URLSearchParams(location.hash.split("?")[1] || "").get("q");
  if (q) headerSearchInput.value = q;
});
addEventListener("keydown", event => {
  if (event.key === "/" && !event.ctrlKey && !event.metaKey && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
    event.preventDefault(); headerSearchInput?.focus();
  }
});
addEventListener("status", e => {
  if (current === "downloads") drawDownloads();
  else if (current === "bibliothek" && changed(e.detail) && !$("#dialog").open) route();
  else if (current === "katalog") {
    if (!e.detail.catalog.count && status.catalog.count) route();
    else document.querySelectorAll(".card").forEach(c => c.redraw?.());
  }
});
route();
