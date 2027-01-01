# SongDrop — GitHub Pages starter

A static, responsive music organiser. It can add local audio files or direct audio-file URLs, then export them in a ZIP named after the playlist (the ZIP contains a folder with that name).

## Publish on GitHub Pages

1. Create a new public GitHub repository named `songdrop`.
2. Upload `index.html`, `style.css`, `app.js`, and this README to the repository root.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select `main` and `/ (root)`, then Save.
6. Wait for GitHub Pages to publish. Your site will be at `https://YOUR-USERNAME.github.io/songdrop/`.

## What works

- Open the site from a phone, tablet, or PC.
- Add audio files selected from the current device.
- Add direct HTTP(S) audio URLs.
- Name the playlist and export a ZIP containing a folder with that playlist name.
- Remove tracks or clear the current list.

## Important limitations

- This is a static GitHub Pages site; it has no server, database, or cloud storage.
- Files selected on one device are not automatically available on another device. The list is held in the current browser session.
- URL-based ZIP export requires the audio host to allow browser cross-origin requests (CORS). If it does not, use a permitted direct download link or select the file locally.
- YouTube watch and playlist URLs are not direct audio-file URLs. This project does not extract/rip copyrighted audio from YouTube. Use music you own, have permission to download, or sources that explicitly provide downloads.
- GitHub Pages cannot run a permanent downloader backend or write directly to a device's folders. The user downloads the ZIP and chooses where to save it.

## External dependency

JSZip is loaded from cdnjs. For offline use, vendor JSZip locally and update the script reference in `index.html`.
