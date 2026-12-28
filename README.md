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

The page checks the repository's `main` branch `code.txt` every five seconds. It adds a cache-busting query parameter to each request and only redraws the code when the file contents have changed. A failed request leaves the last successfully loaded code on screen. An empty `code.txt` is a valid update.

Synchronization is not guaranteed to be instant: GitHub and browser caching can delay when a commit becomes visible. The page reports connection status and the time the currently displayed version was fetched.

## Customize branding or repository

Replace `assets/logo.svg` and `assets/favicon.svg` to change the icon, and update the name, tagline, and colors in `index.html` and `style.css` as desired. The teacher shortcut and raw code URL are configured in `app.js`; if you fork this project, update `REPOSITORY` and `BRANCH` there to match your repository and its default branch.

The page is built with plain HTML, CSS, and JavaScript. It has no backend, build step, accounts, or external runtime dependencies, and it never executes the shared code.
