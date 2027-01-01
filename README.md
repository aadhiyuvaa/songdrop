# SongDrop — new version

A responsive static music organiser for GitHub Pages.

## What works now
- Save YouTube video and playlist links to a local library.
- Open saved links on YouTube.
- Create playlists, mark favourites, delete saved links.
- Keep a local activity history.
- Responsive desktop and mobile interface.

## Important limitations
- This version does **not** download or extract audio from YouTube.
- Saved data is stored in the current browser (`localStorage`), so it does not sync between devices yet.
- Audio file upload/ZIP export and cloud login are not wired in this first version.
- Cloud login and cross-device sync require configuring a Supabase project.
- Use official YouTube features or audio sources that explicitly permit downloading.

## Publish on GitHub Pages
1. Replace the old repository files with `index.html`, `style.css`, `app.js`, and `README.md` from this folder.
2. Commit the changes to the `main` branch.
3. Keep GitHub Pages set to `main` and `/(root)`.
4. Open `https://aadhiyuvaa.github.io/songdrop/`.

No build step is required.
