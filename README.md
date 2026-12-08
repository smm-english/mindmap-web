# Mindloom

Mindloom is an independent, local-first mind-mapping app. Create and arrange topics on a canvas, format individual words with bold, italics, underline, or color, and save maps in your browser without an account.

## Use the desktop app

On Fedora, download `Mindloom-1.0.0.AppImage` from the Releases page, open its file properties, enable **Is executable**, then double-click it. Maps are stored on that computer and are not uploaded or synchronized. Import/export `.smm` files to move maps between devices.

The Android smartboard uses the web version as an installable PWA. It needs to be published to an HTTPS address; an AppImage does not run on Android.

## Development and packaging

The desktop package is built with Electron and electron-builder. Developers can run `npm install` and `npm run desktop:build`; the AppImage is written to `release/`. `npm run desktop:run` launches the built app locally.

## Editing maps

- Click a topic to select it; click it again to edit its text. Select a word or range to use the formatting toolbar.
- Use **Add topic** to create a child of the selected topic, then drag topics to arrange the map.
- Use **Tab** in the canvas to add a child topic, arrow keys to select nearby topics, and **Delete** to remove the selected topic and its descendants.
- The default hierarchy styles the root topic with a colored fill, second-level topics with a colored outline, and deeper topics with an underline. The central topic cannot be deleted.
- Open **Styles** for Classic, Paper, Midnight, Nord, Dracula, Catppuccin, and Solarized palettes; adjust layout, auto-arrange, connector shape/color/weight, arrowheads, and node shape.
- Choose **Present** to focus topics one at a time; use the arrows to step through the map and Escape to exit.
- Pan by dragging the canvas; zoom with the mouse wheel or canvas controls.
- Import SMM, Mindloom JSON, Markdown outlines, FreeMind (`.mm`), OPML, and XMind (`.xmind`) files. Importing replaces the open map only after confirmation; imports from outline formats retain topic hierarchy and text, not their original styling or attachments.
- Maps autosave to this browser. Export SVG, PNG, JPG, PDF, SMM, JSON, Markdown, or a standalone interactive HTML page. Every export carries the footer “IES San Miguel de Meruelo - English Department”; JSON and SMM store it as metadata. The native SMM file is Mindloom's versioned JSON format; JSON and SMM preserve rich text and layout.

## Web version and publishing

Mindloom also builds to static files and can be hosted on any HTTPS static host. Publish the `dist` directory to a static host such as Cloudflare Pages or Netlify. Its service worker caches the app and its built assets for offline use after the first successful load; each device still keeps its own maps in local storage.

On the Android smartboard, open the hosted HTTPS URL in a Chromium-based browser and choose **Install app** or **Add to Home screen**. A pen exposed as a touch pointer can operate the existing UI; freehand annotation is not implemented.

GitHub Actions deploys the PWA to GitHub Pages on every push to `smm-english-build-mindmap-mvp`. After the first successful deployment, open `https://smm-english.github.io/mindmap-web/` on the smartboard and install it from the browser menu.

## Checks

```sh
npm test
npm run lint
npm run build
```
