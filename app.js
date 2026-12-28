(() => {
  "use strict";

  const REPOSITORY = "xDweeb/codedrop";
  const BRANCH = "main";
  const CHECK_INTERVAL = 5000;
  const MAX_RETRY_INTERVAL = 60000;
  const API_FALLBACK_COOLDOWN = 15 * 60 * 1000;
  const API_FALLBACK_KEY = "codedrop-api-fallback-until";
  const codeUrl = `https://raw.githubusercontent.com/${REPOSITORY}/${BRANCH}/code.txt`;
  const apiUrl = `https://api.github.com/repos/${REPOSITORY}`;
  const configUrl = new URL("config.json", window.location.href);
  const codeLines = document.getElementById("code-lines");
  const connection = document.getElementById("connection");
  const connectionText = document.getElementById("connection-text");
  const updatedText = document.getElementById("updated-text");
  const copyButton = document.getElementById("copy-button");
  const copyLabel = document.getElementById("copy-label");
  const refreshButton = document.getElementById("refresh-button");
  const refreshResult = document.getElementById("refresh-result");
  const themeButton = document.getElementById("theme-button");
  const notice = document.getElementById("update-notice");
  let currentCode = null;
  let language = "JavaScript";
  let noticeTimeout;
  let copyTimeout;
  let requestId = 0;
  let inFlight = null;
  let pollTimeout;
  let failureCount = 0;
  let nextApiFallbackAt = (() => {
    try {
      const savedTime = Number(localStorage.getItem(API_FALLBACK_KEY));
      return Number.isFinite(savedTime) ? savedTime : 0;
    } catch {
      return 0;
    }
  })();

  const keywords = {
    javascript: /\b(?:async|await|break|case|catch|class|const|continue|debugger|default|delete|do|else|export|extends|false|finally|for|from|function|if|import|in|instanceof|let|new|null|of|return|static|super|switch|this|throw|true|try|typeof|undefined|var|void|while|yield)\b/g,
    python: /\b(?:and|as|assert|async|await|break|class|continue|def|del|elif|else|except|False|finally|for|from|global|if|import|in|is|lambda|None|nonlocal|not|or|pass|raise|return|True|try|while|with|yield)\b/g
  };

  function escapeHtml(value) {
    return value.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function highlight(source) {
    const escaped = escapeHtml(source);
    const normalizedLanguage = language.trim().toLowerCase();

    if (normalizedLanguage === "html" || normalizedLanguage === "xml") {
      return escaped
        .replace(/(&lt;\/?)([\w:-]+)/g, '$1<span class="token-tag">$2</span>')
        .replace(/([\w:-]+)(=)(&quot;.*?&quot;)/g, '<span class="token-attribute">$1</span>$2<span class="token-string">$3</span>');
    }

    if (normalizedLanguage === "css") {
      return escaped
        .replace(/([.#][\w-]+)(?=\s*\{)/g, '<span class="token-selector">$1</span>')
        .replace(/(:\s*)([^;{}]+)/g, '$1<span class="token-string">$2</span>');
    }

    const python = normalizedLanguage === "python" || normalizedLanguage === "py";
    const keywordPattern = python ? keywords.python : keywords.javascript;
    const commentPattern = python ? /#.*$/ : /\/\/.*$/;
    const parts = source.split(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\/.*$|#.*$|\b\d+(?:\.\d+)?\b)/g);

    return parts.map((part) => {
      if (/^(?:"|'|`)/.test(part)) {
        return `<span class="token-string">${escapeHtml(part)}</span>`;
      }
      if (commentPattern.test(part)) {
        return `<span class="token-comment">${escapeHtml(part)}</span>`;
      }
      if (/^\d/.test(part)) {
        return `<span class="token-number">${escapeHtml(part)}</span>`;
      }
      const match = part.match(keywordPattern);
      if (!match) {
        return escapeHtml(part);
      }
      const pattern = new RegExp(keywordPattern.source, "g");
      let lastIndex = 0;
      let highlighted = "";
      for (const keyword of part.matchAll(pattern)) {
        highlighted += escapeHtml(part.slice(lastIndex, keyword.index));
        highlighted += `<span class="token-keyword">${escapeHtml(keyword[0])}</span>`;
        lastIndex = keyword.index + keyword[0].length;
      }
      return highlighted + escapeHtml(part.slice(lastIndex));
    }).join("");
  }

  function renderCode(code) {
    const codeScroll = document.getElementById("code-scroll");
    const scrollTop = codeScroll.scrollTop;
    const fragment = document.createDocumentFragment();
    const lines = code.split("\n");
    lines.forEach((line, index) => {
      const row = document.createElement("span");
      row.className = "code-line";
      const number = document.createElement("span");
      number.className = "line-number";
      number.setAttribute("aria-hidden", "true");
      number.textContent = String(index + 1);
      const source = document.createElement("span");
      source.className = "line-source";
      source.innerHTML = highlight(line);
      row.append(number, source);
      fragment.append(row);
    });
    codeLines.replaceChildren(fragment);
    codeScroll.scrollTop = scrollTop;
  }

  function setConnection(state, text) {
    connection.dataset.state = state;
    connectionText.textContent = text;
  }

  function showUpdateNotice() {
    notice.classList.add("is-visible");
    window.clearTimeout(noticeTimeout);
    noticeTimeout = window.setTimeout(() => notice.classList.remove("is-visible"), 3500);
  }

  function formatTimestamp(date) {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit"
    }).format(date);
  }

  function cacheBustedUrl(url) {
    const result = new URL(url);
    result.searchParams.set("_", `${Date.now()}-${Math.random().toString(36).slice(2)}`);
    return result.href;
  }

  function fetchOptions(signal) {
    return { cache: "no-store", signal };
  }

  async function fetchLatestCode(signal) {
    try {
      const response = await fetch(cacheBustedUrl(codeUrl), fetchOptions(signal));
      if (!response.ok) throw new Error(`Code request returned ${response.status}`);
      return await response.text();
    } catch (error) {
      if (signal.aborted || Date.now() < nextApiFallbackAt) throw error;

      nextApiFallbackAt = Date.now() + API_FALLBACK_COOLDOWN;
      try {
        localStorage.setItem(API_FALLBACK_KEY, String(nextApiFallbackAt));
      } catch {
        // The in-memory cooldown still applies when storage is unavailable.
      }
      const commitResponse = await fetch(
        `${apiUrl}/commits/${BRANCH}`,
        fetchOptions(signal)
      );
      if (!commitResponse.ok) {
        throw new Error(`GitHub API fallback returned ${commitResponse.status}`);
      }
      const commit = await commitResponse.json();
      if (typeof commit.sha !== "string" || !/^[a-f0-9]{40}$/i.test(commit.sha)) {
        throw new Error("GitHub API fallback returned an invalid commit SHA");
      }

      const immutableUrl = `https://raw.githubusercontent.com/${REPOSITORY}/${commit.sha}/code.txt`;
      const immutableResponse = await fetch(immutableUrl, fetchOptions(signal));
      if (!immutableResponse.ok) {
        throw new Error(`Immutable code request returned ${immutableResponse.status}`);
      }
      return await immutableResponse.text();
    }
  }

  async function loadConfig(signal, activeRequestId) {
    try {
      const response = await fetch(cacheBustedUrl(configUrl.href), fetchOptions(signal));
      if (!response.ok) throw new Error(`Configuration request returned ${response.status}`);
      const config = await response.json();
      if (activeRequestId !== requestId) return;
      const title = typeof config.title === "string" && config.title.trim();
      const configuredLanguage = typeof config.language === "string" && config.language.trim();
      if (title) document.getElementById("lesson-title").textContent = config.title.trim();
      if (configuredLanguage) {
        language = config.language.trim();
        document.getElementById("language-label").textContent = language;
        if (currentCode !== null) renderCode(currentCode);
      }
    } catch {
      if (signal.aborted) return;
    }
  }

  function scheduleCheck(delay) {
    window.clearTimeout(pollTimeout);
    if (document.visibilityState === "hidden") return;
    pollTimeout = window.setTimeout(() => checkForCode(), delay);
  }

  function showInitialLoadError() {
    if (currentCode !== null) return;
    const placeholder = document.createElement("span");
    placeholder.className = "placeholder";
    placeholder.textContent = "Couldn’t load code. Retrying automatically…";
    codeLines.replaceChildren(placeholder);
  }

  async function checkForCode(manual = false) {
    if (document.visibilityState === "hidden") return;
    if (inFlight && !manual) return;
    if (inFlight) inFlight.controller.abort();

    window.clearTimeout(pollTimeout);
    const activeRequestId = ++requestId;
    const controller = new AbortController();
    inFlight = { controller };
    if (manual) {
      refreshButton.disabled = true;
      refreshButton.setAttribute("aria-busy", "true");
      refreshResult.textContent = "Refreshing…";
      refreshResult.dataset.state = "loading";
    }

    try {
      const [codeResult] = await Promise.allSettled([
        fetchLatestCode(controller.signal),
        loadConfig(controller.signal, activeRequestId)
      ]);
      if (activeRequestId !== requestId) return;
      if (codeResult.status === "rejected") throw codeResult.reason;

      const nextCode = codeResult.value;
      const changed = nextCode !== currentCode;
      setConnection("connected", "Connected");
      updatedText.textContent = `Last synced ${formatTimestamp(new Date())}`;
      if (changed) {
        const hadCode = currentCode !== null;
        currentCode = nextCode;
        renderCode(currentCode);
        if (hadCode) showUpdateNotice();
      }
      failureCount = 0;
      if (manual) {
        const result = changed ? "Code updated" : "Already up to date";
        refreshResult.textContent = result;
        refreshResult.dataset.state = changed ? "updated" : "current";
      }
      scheduleCheck(CHECK_INTERVAL);
    } catch {
      if (activeRequestId !== requestId || controller.signal.aborted) return;
      setConnection("error", currentCode === null ? "Unable to connect" : "Offline · showing saved code");
      showInitialLoadError();
      if (manual) {
        refreshResult.textContent = "Connection error";
        refreshResult.dataset.state = "error";
      }
      const retryDelay = Math.min(CHECK_INTERVAL * (2 ** failureCount), MAX_RETRY_INTERVAL);
      failureCount += 1;
      scheduleCheck(retryDelay);
    } finally {
      if (activeRequestId === requestId) inFlight = null;
      if (manual && activeRequestId === requestId) {
        refreshButton.disabled = false;
        refreshButton.removeAttribute("aria-busy");
      }
    }
  }

  async function copyCode() {
    if (currentCode === null) return;
    try {
      await navigator.clipboard.writeText(currentCode);
    } catch {
      const temporary = document.createElement("textarea");
      temporary.value = currentCode;
      temporary.setAttribute("readonly", "");
      temporary.style.position = "fixed";
      temporary.style.opacity = "0";
      document.body.append(temporary);
      temporary.select();
      const copied = document.execCommand("copy");
      temporary.remove();
      if (!copied) {
        copyLabel.textContent = "Copy failed";
        window.clearTimeout(copyTimeout);
        copyTimeout = window.setTimeout(() => {
          copyLabel.textContent = "Copy Code";
          copyButton.classList.remove("is-copied");
        }, 1800);
        return;
      }
    }
    copyButton.classList.add("is-copied");
    copyLabel.textContent = "Copied!";
    window.clearTimeout(copyTimeout);
    copyTimeout = window.setTimeout(() => {
      copyButton.classList.remove("is-copied");
      copyLabel.textContent = "Copy Code";
    }, 1800);
  }

  copyButton.addEventListener("click", copyCode);
  refreshButton.addEventListener("click", () => checkForCode(true));
  themeButton.addEventListener("click", () => {
    const lightMode = document.body.classList.toggle("light-theme");
    themeButton.setAttribute("aria-pressed", String(lightMode));
    themeButton.setAttribute("aria-label", `Switch to ${lightMode ? "dark" : "light"} mode`);
    try {
      localStorage.setItem("codedrop-theme", lightMode ? "light" : "dark");
    } catch {
      // Theme switching still works when storage is unavailable.
    }
  });
  try {
    const savedTheme = localStorage.getItem("codedrop-theme");
    if (savedTheme === "light") {
      document.body.classList.add("light-theme");
      themeButton.setAttribute("aria-pressed", "true");
      themeButton.setAttribute("aria-label", "Switch to dark mode");
    }
  } catch {
    // The default theme remains available when storage is unavailable.
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      window.clearTimeout(pollTimeout);
      if (inFlight) {
        inFlight.controller.abort();
        inFlight = null;
        requestId += 1;
      }
      if (refreshButton.disabled) {
        refreshResult.textContent = "";
        delete refreshResult.dataset.state;
      }
      refreshButton.disabled = false;
      refreshButton.removeAttribute("aria-busy");
      return;
    }
    failureCount = 0;
    checkForCode();
  });
  window.addEventListener("online", () => {
    failureCount = 0;
    setConnection("loading", "Checking connection…");
    checkForCode();
  });
  window.addEventListener("offline", () => {
    window.clearTimeout(pollTimeout);
    if (inFlight) {
      inFlight.controller.abort();
      inFlight = null;
      requestId += 1;
    }
    if (refreshButton.disabled) {
      refreshButton.disabled = false;
      refreshButton.removeAttribute("aria-busy");
      refreshResult.textContent = "Connection error";
      refreshResult.dataset.state = "error";
    }
    setConnection("error", currentCode === null ? "Offline" : "Offline · showing saved code");
  });

  checkForCode();
})();
