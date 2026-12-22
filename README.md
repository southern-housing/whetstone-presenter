# Whetstone Presenter

The church presenter from whetstonebible.com as a program for Mac, Windows and Linux.
The presenter itself is the website's `/present` page; this only adds what a browser tab
can't do (see the note at the top of `main.cjs`).

- Try it: `npm ci && npm start`. Against a local copy of the site: `WHETSTONE_URL=http://localhost:4199/present npm start`
- Check it: `node --test`, and `node scripts/walk.mjs` (opens the real program; needs a local copy of the site)
- Windows and Linux installers: the Build workflow. Mac: on the iMac, `npx electron-builder --mac` with the Developer ID certificate in the keychain.
