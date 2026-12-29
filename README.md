# CodeDrop

**Drop. Copy. Code.** A lightweight, read-only classroom code-sharing site by xdweb. Students can view and copy the latest lesson code; only people with write access to this GitHub repository can publish changes.

## Publish the student website

1. In the repository, open **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select the `main` branch and the `/ (root)` folder, then click **Save**.
4. When the deployment finishes, open the URL shown on the Pages settings page. For this repository, it is typically `https://xdweeb.github.io/codedrop/`.

The site uses relative paths for its local files and works from a GitHub Pages repository subdirectory.

## Publish lesson code

1. Open [`code.txt`](https://github.com/xDweeb/codedrop/edit/main/code.txt) on GitHub and edit its contents.
2. Commit the change to `main`.
3. Students can copy the latest version from the student website.

GitHub enforces repository authentication and write permissions. Students do not need accounts and the website has no controls that can modify the published file. Do not add passwords, tokens, or other sensitive information to this public repository.

## Change the lesson title or language

Edit `config.json`:

```json
{
  "title": "Player Movement",
  "language": "JavaScript"
}
```

Both values are optional. The site uses its built-in defaults if the file cannot be loaded or a value is empty. The language value is displayed as provided and is also used to select syntax-highlighting keywords for JavaScript, Python, HTML, or CSS; other values receive basic highlighting.

## Automatic synchronization

While the page is visible, it checks `code.txt` and `config.json` on `main` every five seconds. Requests bypass the browser cache and use a unique query parameter to reduce intermediary caching. Polling pauses while the tab is hidden, resumes immediately when it becomes active, and checks immediately when connectivity returns. Only one check runs at a time; a newer manual request cancels an older one. Failed code requests keep the last successfully loaded code on screen and retry with backoff, up to once per minute.

The **Refresh** button requests the latest available code immediately and reports whether the code changed, was already current, or could not be fetched. A successful check updates the last-sync time even when the code is unchanged. When the raw file source is unavailable, the page makes a GitHub API request for the `main` commit and tries the file at that immutable commit SHA. This fallback is limited to once per 15 minutes per browser and shared across same-origin tabs when local storage is available; normal five-second polling does not consume GitHub API requests.

GitHub Pages, `raw.githubusercontent.com`, and other CDN/browser layers may cache content, so a commit is not guaranteed to appear instantly, even after a manual refresh. A raw-file response observed during development advertised a five-minute cache lifetime; unique query parameters reduce cache reuse but cannot control every CDN layer. The API fallback is also subject to GitHub's unauthenticated rate limits and may not be available during an outage or rate limiting. The site has no credentials and does not promise instantaneous synchronization. The theme preference is saved locally when browser storage is available.

## Customize branding or repository

Replace `assets/logo.svg` and `assets/favicon.svg` to change the icon, and update the name, tagline, and colors in `index.html` and `style.css` as desired. The teacher shortcut and raw code URL are configured in `app.js`; if you fork this project, update `REPOSITORY` and `BRANCH` there to match your repository and its default branch.

The page is built with plain HTML, CSS, and JavaScript. It has no backend, build step, accounts, or external runtime dependencies, and it never executes the shared code.
