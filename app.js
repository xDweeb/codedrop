(() => {
  "use strict";

  const REPOSITORY = "xDweeb/codedrop";
  const BRANCH = "main";
  const CHECK_INTERVAL = 5000;
  const codeUrl = `https://raw.githubusercontent.com/${REPOSITORY}/${BRANCH}/code.txt`;
  const configUrl = new URL("config.json", window.location.href);
  const codeLines = document.getElementById("code-lines");
  const connection = document.getElementById("connection");
  const connectionText = document.getElementById("connection-text");
  const updatedText = document.getElementById("updated-text");
  const copyButton = document.getElementById("copy-button");
  const copyLabel = document.getElementById("copy-label");
  const themeButton = document.getElementById("theme-button");
  const notice = document.getElementById("update-notice");
  let currentCode = null;
  let language = "JavaScript";
  let noticeTimeout;
  let copyTimeout;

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
    return `Updated ${new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit"
    }).format(date)}`;
  }

  async function loadConfig() {
    try {
      const response = await fetch(`${configUrl.href}?_=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) return;
      const config = await response.json();
      const title = typeof config.title === "string" && config.title.trim();
      const configuredLanguage = typeof config.language === "string" && config.language.trim();
      if (title) document.getElementById("lesson-title").textContent = config.title.trim();
      if (configuredLanguage) {
        language = config.language.trim();
        document.getElementById("language-label").textContent = language;
        if (currentCode !== null) renderCode(currentCode);
      }
    } catch {
      // Keep the built-in lesson title and language when configuration is unavailable.
    }
  }

  async function checkForCode() {
    const url = `${codeUrl}?_=${Date.now()}`;
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error(`Code request returned ${response.status}`);
      const nextCode = await response.text();
      setConnection("connected", "Connected");
      if (nextCode !== currentCode) {
        const hadCode = currentCode !== null;
        currentCode = nextCode;
        renderCode(currentCode);
        updatedText.textContent = formatTimestamp(new Date());
        if (hadCode) showUpdateNotice();
      }
    } catch {
      setConnection("error", currentCode === null ? "Unable to connect" : "Offline · showing saved code");
      if (currentCode === null) {
        codeLines.replaceChildren();
        const placeholder = document.createElement("span");
        placeholder.className = "placeholder";
        placeholder.textContent = "Couldn’t load code. Retrying automatically…";
        codeLines.append(placeholder);
      }
    } finally {
      window.setTimeout(checkForCode, CHECK_INTERVAL);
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
  themeButton.addEventListener("click", () => {
    const lightMode = document.body.classList.toggle("light-theme");
    themeButton.setAttribute("aria-pressed", String(lightMode));
    themeButton.setAttribute("aria-label", `Switch to ${lightMode ? "dark" : "light"} mode`);
  });
  loadConfig();
  checkForCode();
})();
