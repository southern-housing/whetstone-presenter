# Putting the presenter out

Three accounts are involved and only Karlton can open two of them. Everything else is built and tested by this repository.

## Once: the Mac certificate (about 5 minutes)

1. On the iMac, open **developer.apple.com/account** and sign in.
2. **Certificates, Identifiers & Profiles** → **Certificates** → the **+**.
3. Choose **Developer ID Application**, then Continue. If it asks for a profile type, pick **G2 Sub-CA**.
4. Choose the file **Whetstone-Presenter.certSigningRequest** from the Desktop, then Continue.
5. **Download**, then double-click the file it gives you. It goes into the login keychain, where its key already is.

Check: `security find-identity -v -p codesigning` lists "Developer ID Application".

## Once: the Microsoft Store account (free)

1. Open **storedeveloper.microsoft.com** and press **Get started**. Start here and nowhere else; it's the free way in.
2. Choose **Company account**, sign in, and give the company's **D-U-N-S number** and a work e-mail on the company's own domain.
3. When it's verified, open **Apps & games** → **New product** → **MSIX or PWA app**, and reserve the name **Whetstone Presenter**.
4. Open the product's **Product identity** page. Three values from it go into this repository, under
   Settings → Secrets and variables → Actions → **Variables**:

   | Variable | Partner Center calls it |
   |---|---|
   | `STORE_IDENTITY_NAME` | Package/Identity/Name |
   | `STORE_PUBLISHER` | Package/Identity/Publisher (starts with `CN=`) |
   | `STORE_PUBLISHER_NAME` | Package/Properties/PublisherDisplayName |

## Each release

1. The website goes first. The program opens whetstonebible.com/present, so that page has to be live.
2. Raise `version` in `package.json` and push. The **Build** workflow makes the Windows, Store and Linux files, and installs and opens the Windows ones on a real Windows computer.
3. On the iMac: `npx electron-builder --mac --publish never`, signed and notarized (see below). Leave the Mac files out of a release until they are.
4. Push a tag `v<version>`. The same workflow builds and opens everything again, then puts the Windows and Linux files in a **draft** release. Check it, write what's new, add the Mac files once there are signed ones, and publish it. It has to be published for the download buttons and the Mac program's updates to work. The files:
   `Whetstone-Presenter-win.exe`, `latest.yml`, `Whetstone-Presenter-mac.dmg`, `Whetstone-Presenter-mac.zip`, `latest-mac.yml`, `Whetstone-Presenter-linux.deb`, `Whetstone-Presenter-linux.AppImage`, `latest-linux.yml`, and the `.blockmap` files.
5. Upload `Whetstone-Presenter-store.appx` to the Microsoft Store. Microsoft signs it.
6. In the app's repository, `INSTALLERS` in `src/lib/present/open.ts` lists the systems the download page offers. Add `'mac'` only once the signed and notarized file is in the release. When the Store listing is live, point the Windows button at it.

Only the Mac program updates itself, because a Mac checks that the new version carries the same signature. Windows updates come through the Store. The page inside, which is nearly all of the presenter, updates everywhere on its own.

Without the Store, `Whetstone-Presenter-win.exe` still works, but Windows shows "Windows protected your PC" and people have to press **More info**, then **Run anyway**.

### Signing the Mac one

`mac.notarize` uses the App Store Connect key already on the iMac, through `APPLE_API_KEY`, `APPLE_API_KEY_ID` and `APPLE_API_ISSUER`. Afterwards:

    spctl -a -vv -t install dist/Whetstone-Presenter-mac.dmg     # "source=Notarized Developer ID"
    xcrun stapler validate dist/Whetstone-Presenter-mac.dmg

## Microsoft Store listing

**Description.** Whetstone Presenter puts Bible verses, announcements and sermon notes on your church's screens. Type "jn 3 16-18" and the passage is ready. Give it the sound from your sound board and it finds the verses your pastor names, then shows them or waits for your click. One screen for the congregation, one for notes, and one for the pastor. It works without internet after the first start, and it's free, with no ads and no account.

**Why it needs full trust** (asked because every program made this way declares it): It's a desktop program built with Electron. It places windows on the church's projector and keeps the computer awake during a service.

**Why it needs the microphone:** Only when someone presses Listen, to find Bible verses during the sermon. The sound is read on the computer and isn't recorded, saved or sent.

**Privacy policy:** https://whetstonebible.com/privacy · **Website:** https://whetstonebible.com/presenter · **Support:** karl@whetstonebible.com
