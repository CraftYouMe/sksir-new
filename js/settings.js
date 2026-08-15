(function () {
  var bookmarkRowsKey = "sksir-bookmark-visible-rows";
  var themeKey = "sksir-theme";
  var importFileLimit = 8 * 1024 * 1024;
  var importStorageLimit = 4.5 * 1024 * 1024;
  var actionConfirmState = null;
  var actionConfirmTrigger = null;

  function normalizeBookmarkRows(value) {
    var rows = parseInt(value, 10);
    return rows >= 1 && rows <= 6 ? rows : 6;
  }

  function applyBookmarkRows(value, persist) {
    var rows = normalizeBookmarkRows(value);
    document.documentElement.setAttribute("data-bookmark-rows", String(rows));
    var control = document.getElementById("bookmark-visible-rows");
    if (control) control.value = String(rows);
    if (persist) {
      try {
        localStorage.setItem(bookmarkRowsKey, String(rows));
      } catch (error) {}
    }
  }

  function organize() {
    var dataHost = document.getElementById("settings-data-host");
    if (!dataHost || document.getElementById("settings-data-tools")) return;
    var card = document.createElement("div");
    var version = document.getElementById("app-version");
    card.id = "settings-data-tools";
    card.className = "from_row settings-data-tools";
    card.innerHTML = '<div class="from_row_content">' +
      '<div class="settings-data-summary">数据只在当前浏览器，支持导入和导出。</div>' +
      '<div class="settings-data-actions"><button type="button" id="settings-data-export" class="secondary">导出数据</button>' +
      '<button type="button" id="settings-data-import" class="secondary">导入数据</button>' +
      '<input type="file" id="settings-data-import-file" accept="application/json,.json" hidden></div></div>';
    dataHost.appendChild(card);
    var aboutVersion = document.getElementById("settings-about-version");
    if (aboutVersion) aboutVersion.textContent = version ? version.textContent : "";
  }

  var settingsGroups = {
    search: { pages: ["search", "search-behavior"] },
    appearance: { pages: ["performance", "theme", "background"] },
    navigation: { pages: ["quick-launch", "bookmarks"] },
    reset: { pages: ["reset"] },
    about: { pages: ["about", "data", "changelog"] }
  };

  var changelogLoadPromise = null;
  var bookmarkSettingsLoadPromise = null;
  var changelogTagLabels = {
    fix: "修复",
    new: "新增",
    improve: "改进",
    optimize: "优化"
  };

  function createTextElement(tagName, className, text) {
    var element = document.createElement(tagName);
    if (className) element.className = className;
    element.textContent = text;
    return element;
  }

  function normalizeTheme(value) {
    return value === "light" || value === "system" || value === "dark" ? value : "dark";
  }

  function themeLabel(value) {
    return value === "light" ? "浅色" : value === "system" ? "跟随系统" : "深色";
  }

  function applyTheme(value, persist) {
    var theme = normalizeTheme(value);
    document.documentElement.setAttribute("data-sksir-theme", theme);
    document.documentElement.style.colorScheme = theme === "system" ? "light dark" : theme;
    if (persist) {
      try {
        localStorage.setItem(themeKey, theme);
      } catch (error) {}
    }
    document.querySelectorAll("input[name='sksir-theme']").forEach(function (input) {
      input.checked = input.value === theme;
      var choice = input.closest(".settings-theme-choice");
      if (choice) choice.classList.toggle("is-selected", input.checked);
    });
    var description = document.getElementById("settings-theme-description");
    if (description) description.textContent = "当前使用" + themeLabel(theme) + "主题。";
    var themeColor = document.querySelector("meta[name='theme-color']");
    if (themeColor) {
      var isLight = theme === "light" || (theme === "system" && window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches);
      themeColor.setAttribute("content", isLight ? "#eaf0f4" : "#333333");
    }
  }

  function getActionConfirmDialog() {
    return document.getElementById("settings-action-confirm-dialog");
  }

  function closeActionConfirm() {
    var dialog = getActionConfirmDialog();
    if (!dialog) return;
    dialog.classList.remove("is-visible");
    var trigger = actionConfirmTrigger;
    actionConfirmState = null;
    actionConfirmTrigger = null;
    window.setTimeout(function () {
      if (!dialog.classList.contains("is-visible")) dialog.hidden = true;
    }, 220);
    if (trigger && document.contains(trigger)) trigger.focus({ preventScroll: true });
  }

  function openActionConfirm(options, trigger) {
    var dialog = getActionConfirmDialog();
    if (!dialog) return;
    var kicker = document.getElementById("settings-action-confirm-kicker");
    var title = document.getElementById("settings-action-confirm-title");
    var description = document.getElementById("settings-action-confirm-description");
    var submit = document.getElementById("settings-action-confirm-submit");
    if (kicker) kicker.textContent = options.kicker || "本机数据";
    if (title) title.textContent = options.title || "确认继续？";
    if (description) description.textContent = options.message || "";
    if (submit) {
      submit.textContent = options.confirmLabel || "确认";
      submit.className = options.confirmClass || "danger";
    }
    actionConfirmState = options;
    actionConfirmTrigger = trigger || document.activeElement;
    dialog.hidden = false;
    void dialog.offsetWidth;
    dialog.classList.add("is-visible");
    var sheet = dialog.querySelector(".settings-confirm-sheet");
    if (sheet) sheet.focus({ preventScroll: true });
  }

  function renderChangelog() {
    var host = document.getElementById("settings-changelog");
    var data = window.SKSIR_CHANGELOG;
    if (!host || !data || !Array.isArray(data.entries)) return;

    var grouped = {};
    data.entries.forEach(function (entry) {
      if (!entry || !entry.date) return;
      if (!grouped[entry.date]) grouped[entry.date] = [];
      grouped[entry.date].push(entry);
    });

    var timeline = document.createDocumentFragment();
    Object.keys(grouped).forEach(function (date, dateIndex) {
      var group = document.createElement("section");
      group.className = "changelog-day";
      var dateHead = document.createElement("header");
      dateHead.className = "changelog-date";
      var dateValue = new Date(date + "T00:00:00");
      var formatted = Number.isNaN(dateValue.getTime())
        ? date
        : new Intl.DateTimeFormat("zh-CN", {
          year: "numeric",
          month: "long",
          day: "numeric",
          weekday: "short"
        }).format(dateValue);
      dateHead.appendChild(createTextElement("time", "", formatted));
      dateHead.appendChild(createTextElement("span", "", grouped[date].length + " 项更新"));
      group.appendChild(dateHead);

      grouped[date].forEach(function (entry) {
        var item = document.createElement("article");
        item.className = "changelog-entry";
        var marker = document.createElement("span");
        marker.className = "changelog-marker";
        marker.setAttribute("aria-hidden", "true");
        item.appendChild(marker);

        var card = document.createElement("div");
        card.className = "changelog-card";
        var heading = document.createElement("div");
        heading.className = "changelog-entry-head";
        heading.appendChild(createTextElement("h4", "", entry.summary || "使用体验更新"));
        var tags = document.createElement("div");
        tags.className = "changelog-tags";
        (entry.tags || ["improve"]).forEach(function (tag) {
          if (!changelogTagLabels[tag]) return;
          tags.appendChild(createTextElement("span", "changelog-tag is-" + tag, changelogTagLabels[tag]));
        });
        heading.appendChild(tags);
        card.appendChild(heading);

        if (Array.isArray(entry.details) && entry.details.length) {
          var detailList = document.createElement("ul");
          entry.details.forEach(function (detail) {
            detailList.appendChild(createTextElement("li", "", detail));
          });
          card.appendChild(detailList);
        }
        card.appendChild(createTextElement("span", "changelog-commit", entry.hash || ""));
        item.appendChild(card);
        group.appendChild(item);
      });
      if (dateIndex === 0) group.classList.add("is-latest");
      timeline.appendChild(group);
    });
    host.replaceChildren(timeline);
  }

  function showChangelogError() {
    var host = document.getElementById("settings-changelog");
    if (!host) return;
    var error = createTextElement("div", "changelog-error", "更新日志暂时无法加载，请稍后再试。");
    host.replaceChildren(error);
  }

  function loadChangelog() {
    if (window.SKSIR_CHANGELOG) {
      renderChangelog();
      return Promise.resolve();
    }
    if (changelogLoadPromise) return changelogLoadPromise;
    changelogLoadPromise = new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      var appVersion = document.getElementById("app-version");
      var version = appVersion && appVersion.getAttribute("data-version");
      var changelogBase = window.sksirAssetBase || "./";
      script.src = changelogBase + "data/changelog.js" + (version ? "?v=" + encodeURIComponent(version) : "");
      script.async = true;
      script.onload = function () {
        if (!window.SKSIR_CHANGELOG) {
          reject(new Error("Changelog data is unavailable"));
          return;
        }
        renderChangelog();
        resolve();
      };
      script.onerror = reject;
      document.head.appendChild(script);
    }).catch(function () {
      changelogLoadPromise = null;
      showChangelogError();
    });
    return changelogLoadPromise;
  }

  function prepareBookmarkSettings() {
    var controls = document.querySelectorAll(
      "#bookmark-card-sort-enabled, #bookmark-tab-sort-enabled, #bookmark-center-reset"
    );
    controls.forEach(function (control) {
      control.disabled = true;
    });
    if (!bookmarkSettingsLoadPromise) {
      bookmarkSettingsLoadPromise = typeof window.ensureNavSitesLoaded === "function"
        ? window.ensureNavSitesLoaded()
        : Promise.resolve();
    }
    bookmarkSettingsLoadPromise.then(function () {
      controls.forEach(function (control) {
        control.disabled = false;
      });
    }).catch(function () {
      bookmarkSettingsLoadPromise = null;
      controls.forEach(function (control) {
        control.disabled = false;
      });
      if (window.iziToast) {
        iziToast.show({
          class: "setting-toast",
          title: "收藏中心",
          message: "收藏设置暂时无法加载"
        });
      }
    });
  }

  function prepareWallpaperSettings() {
    var loadWallpaper = typeof window.ensureWallpaperSettingsLoaded === "function"
      ? window.ensureWallpaperSettingsLoaded()
      : Promise.resolve();
    loadWallpaper.then(function () {
      if (typeof window.initWallpaperPicker === "function") window.initWallpaperPicker();
    }).catch(function () {
      if (window.iziToast) {
        iziToast.show({
          class: "setting-toast",
          title: "壁纸设置",
          message: "壁纸管理暂时无法加载"
        });
      }
    });
  }

  function showSettingsGroup(group) {
    var config = settingsGroups[group];
    if (!config) return;
    document.querySelectorAll("[data-settings-group]").forEach(function (item) {
      var active = item.getAttribute("data-settings-group") === group;
      item.classList.toggle("is-active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
    var pages = config.pages;
    document.querySelectorAll("[data-settings-panel]").forEach(function (panel) {
      var selected = pages.indexOf(panel.getAttribute("data-settings-panel")) !== -1;
      panel.classList.toggle("selected", selected);
      panel.style.display = selected ? "flex" : "none";
    });
    var content = document.querySelector(".set .productss");
    if (content) content.scrollTop = 0;
    pages.forEach(function (page) {
      if (page === "changelog") loadChangelog();
      if (page === "bookmarks") prepareBookmarkSettings();
      if (page === "background") prepareWallpaperSettings();
    });
  }

  function exportData() {
    var storage = {};
    var versionElement = document.getElementById("app-version");
    for (var index = 0; index < localStorage.length; index += 1) {
      var key = localStorage.key(index);
      if (key && (key.indexOf("sksir-") === 0 || key === "bg_img_last_src")) {
        storage[key] = localStorage.getItem(key);
      }
    }
    var payload = {
      format: "sksir-settings",
      schemaVersion: 1,
      appVersion: versionElement ? versionElement.getAttribute("data-version") || "" : "",
      exportedAt: new Date().toISOString(),
      localStorage: storage,
      cookies: {
        se_list: Cookies.get("se_list") || "",
        se_default: Cookies.get("se_default") || "",
        bg_img: Cookies.get("bg_img") || ""
      }
    };
    var link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    link.download = "sksir-settings.json";
    link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 0);
  }

  function resetData() {
    openActionConfirm({
      kicker: "本机数据",
      title: "重置本机数据？",
      message: "将清除当前浏览器保存的搜索、壁纸、快捷入口和收藏设置，并重新加载页面。此操作不能恢复。",
      confirmLabel: "确认重置",
      onConfirm: function () {
        Object.keys(localStorage).forEach(function (key) {
          if (key.indexOf("sksir-") === 0 || key === "bg_img_last_src") localStorage.removeItem(key);
        });
        ["se_list", "se_default", "bg_img"].forEach(function (key) { Cookies.remove(key); });
        window.location.reload();
      }
    });
  }

  function readFileText(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || "")); };
      reader.onerror = function () { reject(new Error("文件读取失败")); };
      reader.readAsText(file);
    });
  }

  function byteLength(value) {
    return new Blob([String(value == null ? "" : value)]).size;
  }

  function storageBytes() {
    var total = 0;
    for (var index = 0; index < localStorage.length; index += 1) {
      var key = localStorage.key(index);
      total += byteLength(key) + byteLength(localStorage.getItem(key));
    }
    return total;
  }

  function isValidAppVersion(value) {
    return /^\d{4}\.\d{2}\.\d{2}\.\d+$/.test(String(value || ""));
  }

  function compareAppVersions(left, right) {
    var a = String(left).split(".").map(Number);
    var b = String(right).split(".").map(Number);
    for (var index = 0; index < Math.max(a.length, b.length); index += 1) {
      if ((a[index] || 0) !== (b[index] || 0)) return (a[index] || 0) - (b[index] || 0);
    }
    return 0;
  }

  async function validateImport(file) {
    if (!file || !file.size) throw new Error("配置文件为空");
    if (file.size > importFileLimit) throw new Error("配置文件超过 8 MB，无法导入");
    var payload;
    try {
      payload = JSON.parse(await readFileText(file));
    } catch (error) {
      throw new Error("无法读取此配置文件");
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("配置文件格式不正确");
    }
    var isLegacy = !Object.prototype.hasOwnProperty.call(payload, "format");
    if (!isLegacy && (payload.format !== "sksir-settings" || payload.schemaVersion !== 1)) {
      throw new Error("配置文件版本不受支持");
    }
    if (!isLegacy && !isValidAppVersion(payload.appVersion)) {
      throw new Error("配置文件缺少有效版本信息");
    }
    var versionElement = document.getElementById("app-version");
    var currentVersion = versionElement ? versionElement.getAttribute("data-version") || "" : "";
    if (!isLegacy && isValidAppVersion(currentVersion) && compareAppVersions(payload.appVersion, currentVersion) > 0) {
      throw new Error("配置文件来自更新的版本，请先升级当前页面");
    }
    if (!payload.localStorage || typeof payload.localStorage !== "object" || Array.isArray(payload.localStorage) ||
        !payload.cookies || typeof payload.cookies !== "object" || Array.isArray(payload.cookies)) {
      throw new Error("配置文件缺少本机数据或 Cookie 数据");
    }
    var incomingBytes = 0;
    var replacementBytes = 0;
    Object.keys(payload.localStorage).forEach(function (key) {
      var value = payload.localStorage[key];
      if (!(key.indexOf("sksir-") === 0 || key === "bg_img_last_src")) throw new Error("配置文件包含不支持的数据项");
      if (value !== null && !["string", "number", "boolean"].includes(typeof value)) {
        throw new Error("配置文件中的数据类型不正确");
      }
      incomingBytes += byteLength(key) + byteLength(value);
      if (localStorage.getItem(key) !== null) replacementBytes += byteLength(key) + byteLength(localStorage.getItem(key));
    });
    ["se_list", "se_default", "bg_img"].forEach(function (key) {
      if (payload.cookies[key] !== undefined && typeof payload.cookies[key] !== "string") {
        throw new Error("配置文件中的 Cookie 数据不正确");
      }
    });
    var projectedBytes = storageBytes() - replacementBytes + incomingBytes;
    if (projectedBytes > importStorageLimit) throw new Error("导入后本机存储空间不足，请减少壁纸或收藏数据后重试");
    if (navigator.storage && navigator.storage.estimate) {
      var estimate = await navigator.storage.estimate();
      var available = Number(estimate.quota || 0) - Number(estimate.usage || 0) + replacementBytes;
      if (available > 0 && incomingBytes > available) throw new Error("浏览器可用存储空间不足，无法完成导入");
    }
    return { payload: payload, isLegacy: isLegacy, incomingBytes: incomingBytes };
  }

  async function importData(file) {
    if (!file) return;
    var result;
    try {
      result = await validateImport(file);
    } catch (error) {
      iziToast.show({ timeout: 2600, message: error.message || "配置文件校验失败" });
      return;
    }
    var versionLabel = result.isLegacy ? "旧版兼容格式" : "版本 " + result.payload.appVersion;
    openActionConfirm({
      kicker: "本机数据",
      title: "导入本机数据？",
      message: "已通过文件结构、" + versionLabel + "、文件大小和存储空间校验。导入约 " +
        (result.incomingBytes / 1024).toFixed(1) + " KB，并覆盖同名本机设置。",
      confirmLabel: "确认导入",
      confirmClass: "primary",
      onConfirm: function () {
        var payload = result.payload;
        var previous = {};
        Object.keys(payload.localStorage).forEach(function (key) {
          previous[key] = localStorage.getItem(key);
        });
        try {
          Object.keys(payload.localStorage).forEach(function (key) {
            localStorage.setItem(key, String(payload.localStorage[key]));
          });
          ["se_list", "se_default", "bg_img"].forEach(function (key) {
            if (typeof payload.cookies[key] === "string") Cookies.set(key, payload.cookies[key], { expires: 36500 });
          });
          window.location.reload();
        } catch (error) {
          Object.keys(previous).forEach(function (key) {
            if (previous[key] === null) localStorage.removeItem(key);
            else localStorage.setItem(key, previous[key]);
          });
          iziToast.show({ timeout: 2600, message: "导入失败，本机存储空间不足" });
        }
      }
    });
  }

  function engineField(name) {
    return document.querySelector(".se_add_content input[name='" + name + "']");
  }

  function setEngineEditorTitle(text) {
    var title = document.getElementById("search-engine-editor-title");
    if (title) title.textContent = text;
  }

  function showEngineEditor(show) {
    var list = document.querySelector(".se_list");
    var reset = document.querySelector(".settings-engine-reset");
    var dialog = document.getElementById("search-engine-editor-dialog");
    if (list) list.style.display = "";
    if (reset) reset.style.display = "";
    if (!dialog) return;

    if (show) {
      if (!dialog.open) dialog.showModal();
      var firstInput = dialog.querySelector("input[name='title']");
      if (firstInput) {
        window.setTimeout(function () {
          firstInput.focus({ preventScroll: true });
        }, 0);
      }
      return;
    }

    if (dialog.open) dialog.close();
  }

  function confirmToast(message, action, title) {
    openActionConfirm({
      kicker: "搜索设置",
      title: title || "确认继续？",
      message: message,
      confirmLabel: "确认",
      confirmClass: "danger",
      onConfirm: action
    });
  }

  function refreshEngines() {
    setSeInit();
    seList();
  }

  function writeEngine(key, originalKey, engine) {
    var engines = getSeList();
    if (originalKey && originalKey !== key) delete engines[originalKey];
    engines[key] = engine;
    setSeList(engines);
    refreshEngines();
    showEngineEditor(false);
  }

  function nextEngineKey() {
    var maxKey = 0;
    Object.keys(getSeList()).forEach(function (key) {
      var numericKey = parseInt(key, 10);
      if (Number.isFinite(numericKey)) maxKey = Math.max(maxKey, numericKey);
    });
    return String(maxKey + 1);
  }

  function saveEngine() {
    var originalKey = engineField("key_inhere").value;
    var key = originalKey || nextEngineKey();
    var title = engineField("title").value.trim();
    var url = window.SksirSearchEngines.normalizeHttpUrl(engineField("url").value);
    var name = engineField("name").value.trim();
    var engine = {
      title: title,
      url: url,
      name: name,
      icon: "iconfont icon-wangluo"
    };
    if (!/^\+?[1-9][0-9]*$/.test(key)) {
      iziToast.show({ timeout: 2000, message: "序号 " + key + " 不是正整数" });
      return;
    }
    if (!title || !name) {
      iziToast.show({ timeout: 2000, message: "名称和字段名不能为空" });
      return;
    }
    if (!url) {
      iziToast.show({ timeout: 2000, message: "网址请用 http 或 https" });
      return;
    }
    if (getSeList()[key] && key !== originalKey) {
      confirmToast("搜索引擎 " + key + " 已有数据，是否覆盖？", function () {
        writeEngine(key, originalKey, engine);
        iziToast.show({ message: "覆盖成功" });
      });
      return;
    }
    writeEngine(key, originalKey, engine);
    iziToast.show({ timeout: 2000, message: "添加成功" });
  }

  function editEngine(key) {
    var engine = getSeList()[key];
    if (!engine) return;
    setEngineEditorTitle("编辑自定义搜索引擎");
    engineField("key_inhere").value = key;
    engineField("key").value = key;
    engineField("title").value = engine.title;
    engineField("url").value = engine.url;
    engineField("name").value = engine.name;
    showEngineEditor(true);
  }

  window.SksirSettingsOwnsSearchEngines = true;

  document.addEventListener("click", function (event) {
    var primaryItem = event.target.closest("[data-settings-group]");
    if (primaryItem) {
      showSettingsGroup(primaryItem.getAttribute("data-settings-group"));
      return;
    }
    if (event.target.closest("[data-settings-action-close]")) {
      closeActionConfirm();
      return;
    }
    if (event.target.closest("#settings-action-confirm-submit")) {
      var confirmAction = actionConfirmState && actionConfirmState.onConfirm;
      closeActionConfirm();
      if (typeof confirmAction === "function") confirmAction();
      return;
    }
    if (event.target.closest(".settings-open-bookmarks")) {
      closeSet();
      openBox();
      return;
    }
    if (event.target.closest("#settings-data-export")) exportData();
    if (event.target.closest("#settings-data-import")) {
      document.getElementById("settings-data-import-file").click();
    }
    if (event.target.closest("#settings-data-reset")) resetData();
    var bookmarkResetButton = event.target.closest("#bookmark-center-reset");
    if (bookmarkResetButton) {
      event.preventDefault();
      var loadBookmarks = typeof window.ensureNavSitesLoaded === "function"
        ? window.ensureNavSitesLoaded()
        : Promise.resolve();
      loadBookmarks.then(function () {
        if (window.SksirBookmarks) {
          window.SksirBookmarks.openResetDialog(bookmarkResetButton);
        }
      }).catch(function () {
        if (window.iziToast) {
          iziToast.show({
            class: "setting-toast",
            title: "收藏中心",
            message: "收藏数据暂时无法加载"
          });
        }
      });
      return;
    }
    var defaultButton = event.target.closest(".set_se_default");
    if (defaultButton) {
      event.preventDefault();
      if (setDefaultSearchEngine(defaultButton.value)) {
        iziToast.show({
          timeout: 1800,
          class: "setting-toast",
          title: "搜索设置",
          message: "\u5df2\u7acb\u5373\u5207\u6362\u9ed8\u8ba4\u641c\u7d22\u5f15\u64ce"
        });
      }
      return;
    }
    if (event.target.closest(".set_se_list_add")) {
      setEngineEditorTitle("添加自定义搜索引擎");
      document.querySelectorAll(".se_add_content input").forEach(function (input) { input.value = ""; });
      showEngineEditor(true);
      return;
    }
    if (event.target.closest(".settings-dialog-close")) {
      showEngineEditor(false);
      return;
    }
    var engineDialog = event.target.closest("#search-engine-editor-dialog");
    if (engineDialog && event.target === engineDialog) {
      showEngineEditor(false);
      return;
    }
    if (event.target.closest(".se_add_save")) {
      saveEngine();
      return;
    }
    if (event.target.closest(".se_add_cancel")) {
      showEngineEditor(false);
      return;
    }
    var editButton = event.target.closest(".edit_se");
    if (editButton) {
      editEngine(editButton.value);
      return;
    }
    var deleteButton = event.target.closest(".delete_se");
    if (deleteButton) {
      var key = deleteButton.value;
      if (key === getSeDefault()) {
        iziToast.show({ message: "默认搜索引擎不可删除" });
      } else {
        confirmToast("搜索引擎 " + key + " 是否删除？", function () {
          var engines = getSeList();
          delete engines[key];
          setSeList(engines);
          refreshEngines();
          iziToast.show({ message: "删除成功" });
        });
      }
      return;
    }
    if (event.target.closest(".set_se_list_preinstall")) {
      confirmToast("现有搜索引擎数据将被清空", function () {
        localStorage.removeItem("sksir-search-engine-order");
        localStorage.removeItem("sksir-search-engine-hidden");
        setSeList(se_list_preinstall);
        Cookies.set("se_default", 1, { expires: 36500 });
        setSeInit();
        iziToast.show({ message: "重置成功" });
        setTimeout(function () { window.location.reload(); }, 1000);
      });
    }
  });

  document.addEventListener("change", function (event) {
    if (event.target.name === "sksir-theme") {
      applyTheme(event.target.value, true);
      return;
    }
    if (event.target.id === "bookmark-visible-rows") {
      applyBookmarkRows(event.target.value, true);
      return;
    }
    if (event.target.id === "settings-data-import-file") {
      importData(event.target.files && event.target.files[0]);
      event.target.value = "";
    }
  });

  document.addEventListener("keydown", function (event) {
    var dialog = getActionConfirmDialog();
    if (!dialog || dialog.hidden || event.key !== "Escape") return;
    event.preventDefault();
    closeActionConfirm();
  });

  function initializeSettings() {
    organize();
    var storedTheme = "dark";
    try {
      storedTheme = localStorage.getItem(themeKey) || document.documentElement.getAttribute("data-sksir-theme") || "dark";
    } catch (error) {}
    applyTheme(storedTheme, false);
    if (window.matchMedia) {
      var systemThemeMedia = window.matchMedia("(prefers-color-scheme: light)");
      var handleSystemThemeChange = function () {
        if (document.documentElement.getAttribute("data-sksir-theme") === "system") applyTheme("system", false);
      };
      if (systemThemeMedia.addEventListener) systemThemeMedia.addEventListener("change", handleSystemThemeChange);
      else if (systemThemeMedia.addListener) systemThemeMedia.addListener(handleSystemThemeChange);
    }
    var engineDialog = document.getElementById("search-engine-editor-dialog");
    if (engineDialog) {
      engineDialog.addEventListener("close", function () {
        showEngineEditor(false);
      });
    }
    var storedRows = 6;
    try {
      storedRows = localStorage.getItem(bookmarkRowsKey);
    } catch (error) {}
    applyBookmarkRows(storedRows, false);
    showSettingsGroup("search");
    window.SksirSettingsReady = true;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeSettings, { once: true });
  } else {
    initializeSettings();
  }
}());
