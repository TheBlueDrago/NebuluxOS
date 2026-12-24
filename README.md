# Nebulux OS

> **Warning: Nebulux OS is experimental.** It is still being built and tested, so things can go wrong. Use it at your own risk.
>
> - **Back up your files first.** Copy everything you want to keep, from the USB drive and from your computer, somewhere safe before you start.
> - **Writing the ISO to a drive with Rufus erases that drive.** Everything on the drive you pick in Rufus is deleted.
> - **Only select your USB drive in Rufus. Do not select your computer's main drive** (the one Windows is on). Check the drive's name and size before you press START.

Nebulux OS is a real operating system that starts from a USB stick. It looks and works like Windows 11, with Nebulux designs. It has:

- a lock screen and sign-in;
- the desktop with Start and the taskbar;
- Settings, Google and the Nebulux Store.

It runs on the computer itself, not inside Windows. It never touches the computer's own drive: take the USB out and restart, and the computer starts the way it always did.

---

## Part 1: Download Nebulux OS

1. Open this repo on GitHub: **TheBlueDrago/NebuluxOS**.
2. On the right side, click **Releases**, then the newest release (it's marked **Latest**).
3. Under **Assets**, click the `.iso` file (for example **`Nebulux-OS-5.0.7.iso`**) to download it. It's about 1.4 GB.
4. *(Optional)* To check that the download isn't damaged, open PowerShell in your Downloads folder and run
   `Get-FileHash .\Nebulux-OS-5.0.7.iso` (with the name of the file you downloaded). The number it shows should match the `SHA-256` on the release page.

## Part 2: Put it on your USB

> **Writing Nebulux OS to a USB erases everything on that USB.** Copy your files off it first.
> The USB needs to be **4 GB or bigger**.

1. **Back up the USB.** Plug it in, open it in File Explorer, and copy everything you want to keep to a folder on your computer.
2. **Get Rufus.** It's a free, well-known USB tool. Download it only from its official site, **rufus.ie** (the "Rufus Portable" one is fine).
3. **Open Rufus** and choose these settings:
   - **Device:** your USB stick, and nothing else. **Do not pick your computer's main drive.** Check the name and size, because whatever you pick here gets erased.
   - **Boot selection:** click **SELECT** and pick the `.iso` file you downloaded.
   - **Persistent partition size:** you can leave it at 0. When Nebulux OS starts for the first time, click **Turn on saving**: it uses the empty room on the USB to **remember your accounts, files, settings and Wi-Fi passwords** between restarts. (Before version 5.1, slide this to about 4 GB or more instead.)
   - **Partition scheme:** **GPT** for most computers from 2013 or later. Pick **MBR** for older ones.
   - Leave everything else as it is.
4. Click **START**.
   - If it asks about **ISOHybrid**, choose **"Write in ISO Image mode (Recommended)"**.
   - If it asks to download extra files, say **Yes**.
   - Confirm the erase warning.
5. When the bar says **READY**, close Rufus and safely remove the USB.

*(Also works:* **balenaEtcher** from etcher.balena.io: Flash from file → pick the USB → Flash. At the first start, click **Turn on saving**, and it remembers your things too.)

## Part 3: Start a computer from the USB

1. Plug the USB into the computer and **turn it on, or restart it**.
2. Right away, tap the **boot menu key** over and over until a list of drives shows up:

   | Computer maker | Boot menu key |
   |---|---|
   | HP | **F9** (or Esc, then F9) |
   | Dell | **F12** |
   | Lenovo | **F12** (or the small Novo button) |
   | Acer, ASUS laptops | **F12** or **Esc** |
   | ASUS desktops, MSI | **F8** or **F11** |
   | Microsoft Surface | hold **Volume down** while pressing Power |

   **From Windows:** click Start → Power, **hold Shift** and click **Restart**. Then choose **Use a device** → your USB.
3. Pick your USB from the list. It may say "UEFI:" and the USB's brand name.
4. Nebulux OS starts by itself: no menu to pick from and no text login. You see the Nebulux logo with a spinner, then the sign-in screen with the password box ready.
5. The first time, **first-time setup** walks you through it, like a new Windows 11 PC:
   1. Make your account: your name and a password.
   2. Your country or region.
   3. Your keyboard layout.
   4. A Wi-Fi network (if the computer isn't online yet).
   5. **Sign in with Google** (optional), so Gmail, YouTube and Drive are ready in the web browser.
   6. Privacy choices.
   7. Your look: dark or light, a color and a background.

   Accounts you add later (Add account on the sign-in screen) get the same questions.

   Then it says hi while it gets ready, and you're on the desktop. Next time, sign in with your name and password.

**To go back to Windows:** use Start → Power → **Shut down**, take the USB out, and turn the computer on. Windows starts like always.

### Trying it in QEMU instead of a real computer

QEMU's virtual computer has **no Wi-Fi, Bluetooth or wireless-display hardware**, so those show as missing there. Its network works through a pretend cable instead. On a real computer they work.

QEMU on Windows is very slow unless it uses Windows' own speed-up. Do this once:
1. Press Start, type **Turn Windows features on or off**, and tick **Windows Hypervisor Platform**.
2. Restart the PC.

Then start Nebulux OS like this (all on one line):

```powershell
& "C:\Program Files\qemu\qemu-system-x86_64.exe" -accel whpx,kernel-irqchip=off -m 4096 -smp 4 -cdrom "$env:USERPROFILE\Downloads\Nebulux-OS-5.0.7.iso" -boot d -vga std -device qemu-xhci -device usb-tablet -nic user,model=virtio-net-pci
```

### If it doesn't start

- **It goes straight to Windows.** You didn't hit the boot menu key in time: restart and tap it as soon as the screen turns on. Or use the Shift + Restart way above.
- **"Secure Boot violation" or a red warning.** Nebulux OS supports Secure Boot, but some computers still refuse. Turn **Secure Boot** off in the computer's setup screen: usually **F2**, **Del** or **F10** at power-on, under Boot or Security. You can turn it back on afterwards.
- **Only a blinking line or a black screen for more than 2 minutes.** Restart once more. If it still happens, note the computer's brand and model, which helps find the cause.
- **Mac computers.** Hold **Option (⌥)** at power-on and choose "EFI Boot". Macs with Apple chips (M1 and newer) can't start other systems from USB.

---

## What's in it

- **New in 5.0.7:** clocks for two more time zones in the calendar; Efficiency mode in Task Manager; the taskbar and Alt + Tab can show windows from every desktop.
- **New in 5.0.6:** Send later and Snooze in Mail; a background slideshow or Picture of the day; Currency in Calculator; pick the folders in Start; Compress to 7z and TAR files; search finds words inside documents and PDFs; Notepad opens and saves UTF-16 and ANSI files; Resize image in Photos; AutoPlay for USB drives; Hide rows and columns in Sheets; more in File Explorer's Preview pane; Gridlines in Paint; Faces in Symbols; Send pictures by email from Photos.
- **New in 5.0.5:** the Authenticator app for sign-in codes; Make a collage in Photos; Highlights, Shadows, Warmth, Vignette and crop shapes in Photos; What keys do (Caps Lock and other keys) in Settings; Hidden items and File name extensions in File Explorer.
- **New in 5.0.4:** a QR code mode in Camera; Document mode in Camera to scan pages and make them PDFs; Read QR code in Photos and in screenshots; Make a PDF in Photos; blur, take out or whiten a picture's background in Photos, and Spot fix; Paint fills a selected part in from around it; text cursor indicator and thickness in Accessibility; rename many files at once with a preview; Stay awake; duplicate files in Cleanup recommendations; Paint's Take out the background works on photos too; USB formatting waits for the stick to come back; the Calendar month view shows its weekday names in full.
- **New in 5.0.3:** restore points for your settings; snap groups on the taskbar; recently added apps in Start; Mobile hotspot, Project and Keyboard layout in Quick Settings; copy progress on the taskbar; Edit in Paint from Photos.
- **New in 5.0.2:** App history in Task Manager and battery use by app in Settings; downloaded AppImages open (and .deb, .rpm, .snap or .flatpakref files point to the same app in the Store); Share a saved Wi-Fi network with its password and a QR code; Resize pictures, Group by date or type, and folder sizes in File Explorer; skip signing in after sleep; low battery warnings at 10% and 5%; keyboard repeat delay and rate; File Explorer check boxes, Compact view and tab menu; Cleanup recommendations in Storage; added apps in Startup apps.
- **New in 5.0.1:** media controls for songs and videos in web windows and Linux apps (Quick Settings, the lock screen, and the keyboard's media keys with a small media box); Sound output and each app's volume from the arrow by the volume in Quick Settings; Pause updates for 1 to 5 weeks and Active hours; End task on the taskbar for apps that stopped answering; notifications wait quietly over full-screen videos and games; notifications show the sender, a bold title and the website's picture.
- **New in 5.0.0:** notifications from websites and Linux apps show as Nebulux OS messages and in the notification center; text suggestions on the on-screen keyboard (learned only on this computer, never from password boxes); microphone choice, input volume, mute and a microphone test in Settings > System > Sound; Sync now for the clock in Settings > Time & language; Energy recommendations in Settings > System > Power; Storage Sense can clean up old files in Downloads; the living background rests when the computer isn't being used; keyboard languages switch more reliably.
- **New in 4.10.1:** Metered connections, DNS (with a family-safe choice) and data usage in Settings > Network & internet; Get Help (F1, or a question in Start); Feedback, to report a problem or an idea; Reset settings in Settings > System > Recovery; Voice access on Nebulux + Ctrl + S; up to four keyboards with Alt + Shift and a taskbar button; Filter keys; Update history; Live captions on Nebulux + Ctrl + L (offline, for anything the computer plays, with swear words hidden); screen resolution, refresh rate and orientation in Settings > System > Display (goes back by itself after 15 seconds); touchpad gestures with three and four fingers and Mouse keys (both come with the 4.10.1 USB); Go back to the version before an update in Settings > Nebulux Update.
- **New in 4.10.0:** Voice typing on Nebulux + H, offline, in every app; VPN (WireGuard and OpenVPN files, in Settings and Quick Settings); Remote Desktop Connection to a Windows PC (full screen, copy and paste, sound, your files); Game Bar on Nebulux + G (capture, volume, CPU, graphics, memory and frames per second, pinned to the corner; App Grid moved to Nebulux + Shift + G); Event Viewer (system, apps, security and hardware events from this start-up or earlier ones, search and save); Disk Management, and Format and Rename for USB drives (FAT32, exFAT, NTFS; the computer's own disk is look-only); Power mode (Best power efficiency, Balanced, Best performance; Battery saver uses Best power efficiency; what closing the lid does); the graphics chip for Nebulux OS itself, tried first and kept only if it looks right; videos play on the graphics chip.
- **New in 4.9.9:** Family: accounts for children with a daily limit for each weekday, the hours the computer can be used, apps a grown-up turns off, and a week of screen time; notes before time ends, then the computer locks, and a grown-up can give more time on the sign-in screen; SafeSearch, YouTube Restricted Mode, grown-up and blocked websites stopped in every window, with a family-safe filter for the whole computer; a grown-up's password for turned-off apps, Store apps, Guest and new accounts.
- **New in 4.9.8:** Nebulux Security: virus scans (quick, full, or a file or folder you pick) with quarantine, a firewall that is on from the start, device security (Secure Boot, TPM) and a protection history; Scan for viruses in File Explorer, and Scan it first before a Windows program opens. Scan: pages from scanners and all-in-one printers (network or USB) or the camera, turned and put in order, saved as pictures or one PDF.
- **New in 4.9.7:** Mail, its own app: add Gmail, Yahoo, iCloud, AOL or any IMAP email; read, write, reply and forward; drafts, attachments, folders, search, flags and archive; pictures from the web stay hidden until you allow them; Send by email in File Explorer, Email in Contacts, and a note when new mail comes in.
- **New in 4.9.6:** Terminal, made new: a real command line in tabs and colors, full-window programs, scrolling back, find, picking and copying, Ctrl + click links, five color sets, text size and cursor choices, and common commands like dir, cls and ipconfig; Easy commands stay as their own tab.
- **New in 4.9.5:** PDF Viewer writes on PDFs (text, a signature, highlighting, pens, check marks, dates, shapes, pictures, white out), puts pages in order, turns them, takes them out, joins files and makes a PDF from pictures; the first file always stays as it was.
- **New in 4.9.5:** Nebulux Clips is now a real video editor (a timeline with videos, photos, words, pictures on top and music, cutting, transitions, looks, your voice over it, saving as one video); Task Manager is made new (apps with what they use, live graphs for every part, details, services, End task that also closes a stuck program); Contacts is made new (photos, several numbers, favorites, groups, birthdays, people who are in twice, a code a phone can scan); Nebulux Notes is made new (headings, tables, checklists, pictures, drawings, tags, links between notes, earlier versions, files in and out); Notepad is made new (menus, line numbers, marked matches, text next to its preview, sorting lines, recent files); Sticky Notes is made new (checklists, pictures, reminders, any size on the desktop, deleted notes kept for 30 days); Camera has zoom, a grid and a pause while recording; Start shows everyday apps first.
- **New in 4.9.4:** Calendar is made new (day, week, month and list, events from plain words, drag and pull, trips over many days, reminders ahead of time, groups); Reminders is made new (My Day, Important, Planned, your own lists, steps, notes, undo); Weather is made new (10 days by the hour, rain and wind, air and UV, what's coming in one sentence); Calculator keeps its history at the side and converts area, data, energy, pressure and more; Paint, Notepad, Calculator and Clock are there from the start.
- **New in 4.9.3:** Paint is made new (zoom, select and move, crop, resize, turn, seven brushes, 21 shapes, text in any font, better layers, take out the background); Clock is made new (cities with day and night, a stopwatch that keeps going with Clock closed, quick timers, focus sessions with breaks and a daily goal, alarms you can change); Snipping Tool is made new (arrows, boxes, text, numbers, a highlighter, hiding what's private, taking one window, your latest screenshots); Voice Recorder is made new (a list of recordings, pause, marks, trim, speeds).
- **New in 4.9.2:** Photos is made new (pictures and videos by day, search, albums, picking many at once, import from a USB drive, a better Edit); Media Player is made new (albums and artists with covers, lyrics, an equalizer, a sleep timer, a small player); Nebulux Routines does things for you at a time or when something happens; Task Manager groups programs and measures the processor right now; File Explorer opens big picture folders faster, shows a picture from inside videos, and has Copy to folder and Move to folder; a clearer light mode.
- **New in 4.9.1:** Nebulux Slides, Write and Sheets are made new and save real .pptx, .docx and .xlsx files (shapes, themes, a speaker view, real pages, 190+ formulas, charts); 26 templates with pictures; Phone Share sends photos and files between a phone and the computer by scanning a code; a Fonts app; the taskbar, Alt + Tab and Task View show pictures of real app windows.
- **New in 4.9.0:** every app stays in view behind Start, Search, quick settings and the other menus; Nebulux OS's own windows float over the web browser, Store apps and Windows programs; clipboard history and symbols are typed straight into the app you're using; the on-screen keyboard types into apps; messages, volume and brightness show in front of apps; the color picker reads any dot on the screen. Comes as an update, or with a new download.
- **New in 4.8.9:** every window works the same: the web browser, Store apps and Windows programs are in Alt + Tab, Task View and Show desktop with Nebulux OS's own windows; drag any app to a side, a corner or the top, or use Nebulux + arrow keys; apps stay side by side with Nebulux OS's own windows; Extend gives a second screen its own background and taskbar; opening Start no longer puts your app away; locking hides every app window until you sign in. Comes as an update, or with a new download.
- **New in 4.8.8:** Windows programs (.exe and .msi) open from File Explorer, with their own icons in Start (many work, not all); about 37 more real apps in the Store that run on the computer instead of as websites, updated every day; every window has a place on the taskbar; printers with a test page; System Information, Device Manager, Disk Cleanup and Character Map; desktop keys and Properties; Google for every search; compressed memory and a guard against running out. Printers and the memory parts need a USB written with 4.8.8 or newer.
- **New in 4.8.7:** Start search finds apps and settings by the words people use (cmd, control panel, screenshot, dark mode, change password); File Explorer selects with a drawn box, has icon sizes (Ctrl + mouse wheel), resizable Details columns and quicker right-click menus with Cut, Copy, Rename and Delete as icons; Paste and Show desktop icons on the desktop menu.
- **New in 4.8.6:** Start shows one page of pinned apps at a time with Recommended always in view; right-click menus have View, Sort by and New submenus and never hide behind the taskbar; File Explorer has a New button with a menu and icon buttons; much less work while idle; the taskbar sits along the bottom edge and windows have tighter corners and quicker animations.
- **New in 4.8.5:** Task Manager has a Startup tab, search and sort for processes, and network and storage graphs; downloads from the web browser say so and open from the message; File Explorer Home shows how much room is left on this computer and each USB drive; a message when the computer is almost full; right-click a picture to set it as the desktop background.
- **New in 4.8.4:** Narrator no longer turns itself on, copying big files no longer freezes the system (with time left and a Stop button), drag and drop files onto folders, USB drives, the Recycle Bin or the desktop, Replace / Skip / Keep both, search in the folders inside, Send to a USB drive, and Shift + Delete.
- **New in 4.8.3:** apps like YouTube and Minecraft Classic use the graphics chip so they do not lag, weather on the taskbar, sharper app icons, files on USB drives open again, Word (.docx), Excel (.xlsx) and PowerPoint (.pptx) files open in Nebulux Write, Sheets and Slides, a video player for AVI, WMV, MPEG and other videos, iPhone photos (.heic) show in Photos, RAR, 7-Zip and TAR files extract like ZIP files, Google is the only search engine, and smoother on every computer: see-through effects start off on computers without a graphics chip, and turn off by themselves if the screen stutters (your choice in Settings always wins).
- **New in 4.8.2:** better icons (files show their type with a colored label, folders show the sheets inside, shaded app icons, new Chess, Snake, Clock, Mines, Notepad, Weather, Get Started, Arcade and Nebulux AI icons) and colored icons in the Store menu, the File Explorer side bar, Settings Home, right-click menus and Widgets.
- **New in 4.8.1:** Nebulux Translate (35 languages, finds the language by itself, swap, read out loud, recent translations, word meanings), Nebulux Radio (thousands of real stations, genres, search, favorites), Nebulux Journal (a page a day, how you felt, a mood calendar, prompts, writing streak, search), Nebulux Study (flashcard decks, study with Again/Good/Easy that brings missed cards back sooner, a typed-answer quiz, paste a whole list), Nebulux Typing (nine lessons, a one-minute test, practice your own words, a keyboard that lights up the next key, words per minute and accuracy), Nebulux Today (world news, most read, on this day, picture of the day and a featured article from Wikipedia), Nebulux Habits (daily habits, streaks, the last 12 weeks), Nebulux Money (spending, what is left this month, budgets, save as a spreadsheet), Nebulux Recipes (thousands of free recipes, search by ingredient, checklists, cook mode, favorites), Nebulux Podcasts (top shows, search, follow, remembers where you stopped, skip and speed), Nebulux Space (rocket launches with live countdowns, the moon tonight, NASA pictures), Nebulux Piano (four sounds, record and play back, learn songs key by key), Nebulux Trivia (ten questions, a timer, streaks and best scores), Nebulux Countdowns (days to birthdays and holidays, a desktop widget), Nebulux Elements (the periodic table, facts from Wikipedia, formula mass, a quiz), Nebulux Word Hunt (word search with themes or your own words), Nebulux Atlas (every country, flags, capitals, quizzes), Nebulux Pairs (a memory game on your own, with a friend or against the computer), Nebulux Four in a Row (against the computer or a friend), Nebulux Math (adding, taking away, times tables, dividing, one-minute challenge), Nebulux Guess the Word (a word of the day, fourteen themes, hints, win streaks, two players), Picture of the day on the lock screen, Study and Journal desktop widgets, and translate, define and radio right from Start. Also new (first planned as 4.8.1): Nebulux Maps (search for places and addresses, directions by car, on foot or by bike, saved places, a dark map), Nebulux Backup (every app's data and setting in one file, every day by itself, restored with Replace or Add), and Read aloud in Write and Notes.
- **New in 4.8:** apps open more reliably (each Store app keeps its own limited cache), and every build is tested by opening Spotify, Discord, Twitch, SoundCloud, Poki and Wikipedia on a test computer. Plus live wallpapers, highlights in Sheets, .ics calendar import and export, vCard import in Contacts, a Notes widget, and Start search that finds people and notes. Everything planned for 4.7.1 (which was never released) is here too: Nebulux Write, Sheets and Slides with templates, Nebulux Code, Clips, Notes and Vault, layers in Paint and albums in Photos.
- **Also new in 4.8 (first planned as 4.7.1):** an office suite comes with Nebulux OS - Nebulux Write (documents with formatting, pictures and tables; find and replace; saves as a web page or a Word file, prints or makes a PDF), Nebulux Sheets (formulas, charts, several sheets, the fill handle, sorting, CSV) and Nebulux Slides (themes, layouts, notes, full-screen presenting), in an Office folder in Start, with New document, spreadsheet and presentation on the right-click menus. Templates for all three (resume, budget, school project and more). New apps: Nebulux Code (a code editor with live Run), Nebulux Clips (trim videos), Nebulux Notes (notes with checklists) and Nebulux Vault (passwords locked with one master password). Also: layers in Paint, albums in Photos, a Media Player library with playlists, Default apps, and pinch to zoom in Whiteboard.
- **New in 4.7:** right-click a Store app on the taskbar to Reload it or open it in Google; an app that takes too long to open offers Open in Google; the Store starts with the games made for Nebulux OS; the two layouts are now called Taskbar and Menu bar; a new start-up look with a starry sky and a progress bar; apps open faster and a better card shows while they do; and a new game, Star Spider.
- **New in 4.6:** new apps (Terminal, Contacts with birthdays in Calendar, Whiteboard) and new games in the Store (Nova Chess, Star Solitaire, Nova Sudoku, Nova Mines); Google opens with an address bar and tabs; bigger title bar buttons; folders in Start; Columns in File Explorer; Camera effects; Quick Search, all your windows and About This PC in the menu bar layout; type a web address in Start to go there.
- **New in 4.5:** the Mac layout (Settings > Personalization > Layout): a menu bar with the Nebulux menu, the app you are using and working File, Edit, View, Window and Help menus; a dock whose icons grow under the pointer and bounce as apps open; the first dock icon opens every app, like Launchpad; red, yellow and green window buttons on the left with the title in the middle. Nebulux + C opens Nebulux AI.
- **New in 4.4:** Ctrl + W closes a tab or window (and can no longer close the whole OS screen), Ctrl + T, N, Shift + T, Tab and 1 to 9 for tabs, Ctrl + Plus, Minus and 0 to zoom a window, Ctrl + / for every shortcut; a bold focus outline and screen flashes for alerts in Accessibility; Narrator (reads the screen out loud), an on-screen keyboard, Sticky Keys, Hover Text, contrast themes, color filters, mono audio, caption styles and Find my pointer in Accessibility; sign in with a PIN; Copy text from screenshots and pictures (offline); Night light and brightness on the whole screen; Screen and sleep; Rename this PC; a volume mixer for each app; processes in Task Manager; the quick link menu (Nebulux + X or right-click Start), Run (Nebulux + R) and Project (Nebulux + P); Nebulux + A, I, N, U and K; Ctrl + Nebulux + C for color filters and Left Alt + Left Shift + Print Screen for a contrast theme; Toggle Keys and Filter Keys; quarters from the keyboard and Nebulux + Shift + Up; a left-handed mouse; Start the week on Monday; jump to a letter in All apps; right-click the taskbar for Task Manager; keyboard menus, arrow keys and type-to-find everywhere; PDF Viewer and Color Picker; Graph and memory in Calculator; Week view in Calendar; reminders and timers from Start; Markdown preview, Read aloud, Go to line and Match case in Notepad; type a place in File Explorer's address bar; keys in Photos; text replacements; the Nebulux Horizon background and a new Settings icon. Also: a Programmer mode in Calculator; ZIP files (Compress and Extract all) in File Explorer; Text size in Accessibility; alarm sounds; record your screen from Snipping Tool; Quick Search finds words inside your text files; reopen your apps when you sign in; a lock screen slideshow; move a window to another desktop; drag Start's pinned apps into your own order; Coming up in Calendar; a battery chart and a 7-day Screen time chart; a temperature line in Weather; playback speed in Media Player; Delete in Photos; Ctrl + Z to undo a delete, and Copy as path, in File Explorer; Storage Sense; accent color on title bars and the taskbar; Notepad asks the file name and F5 adds the date and time; Copy on Settings > About. Fixes: typing in Start works right after using an app, and a web search opens even when Google is already open.
- **New in 4.1:** the update window has Update now, Remind me later and Never, and an update installs by itself the next time the computer starts (or overnight). Apps open like apps, with no web address, and their links stay inside the app. Setup's Sign in with Google brings you back by itself, and setup is livelier. Also: repeating events and reminders, holidays in the calendar, quiet hours, Quick Search answers for money, time in other cities and word meanings, All apps by category, Nebulux + Z, Calculator Dates, a Photos widget, world clocks on the desktop, clipboard search, Media Player keys, and the lock screen shows your next event and waiting notifications.
- **New in 4.0:**
  - **A whole new look:** glass that takes color from your background, a floating taskbar, twinkling stars over the wallpaper, live window pictures in Task View and Alt + Tab, notifications and the calendar as floating cards, colored Settings icons, folder icons, and a new start-up screen.
  - **Themes** (also the last step of setup), **corners** (square, round, extra round), **glass** (clear, frosted, solid), colored-dot **window buttons**, an **Auto** accent color, a **lock screen picture**, **pointer color**, a sign-in **chime**, and seven new backgrounds.
  - A new **update window** (Update now with a live progress bar), the **snap bar** (drag a window to the top), **Snap Assist**, corner snapping, **Stacks** on the desktop, **screen savers**, **Ctrl + Alt + Delete**, **Peek** and **Shake**, **jump lists**, **Edit quick settings**, **Focus** in the calendar flyout, taskbar app names and items, icon sizes, a background for each desktop, and windows that grow from where you click.
  - File Explorer **Gallery** and **Preview pane**, **Back up** to a USB drive, a **Weather** app with an animated sky, music controls on the lock screen, notification icons, Night light strength, and Choose a fit for your own picture.
  - **Quick Search** suggestions before you type, **Settings search** that finds settings by name, your next event and reminders on the **lock screen**, **Update and restart** in Start, a **Text tool** in Paint, taskbar tooltips, Sort by name on the desktop, and backgrounds that fade from one to the next.
  - Snap layouts in **thirds** on wide screens, an **analog clock**, dancing bars in **Media Player**, a tidier **Paint**, **Reminders** with a due count on the taskbar, and **Task Manager** graphs that glow.
  - **Quick Search** (Nebulux + Space): apps, settings, files, Store apps, sums, unit conversions and the weather in one box.
  - **Stage**, **desktop widgets**, **hot corners**, the **App Grid** (Nebulux + G), an auto-hiding taskbar and icons that grow under the pointer.
  - **Calendar**, **Peek** (Space on a file), **color tags** in File Explorer, **Versions** in Notepad, **favorites** in Photos, **picture in picture**, and **Now playing** in quick settings.
  - Screenshots of part of the screen (Nebulux + Shift + S), **Magnifier** (Nebulux + Plus), **Increase contrast**, **Screen time**, and a background that follows the day.
- **Sign-in:** a lock screen with the clock.
  - Accounts with passwords, more than one account, and a 30-second lock after 5 wrong tries.
  - Only a salted, scrambled form of each password is kept.
  - There's no password reset: a forgotten password means making a new account.
- **Home:**
  - the desktop with icons, and a centered taskbar with Start (search, Pinned, Recommended, power);
  - quick settings, a calendar, notifications and right-click menus.
  - Windows drag, snap to the top or sides, resize from any edge, minimize, maximize and close.
- **Settings:**
  - **Wi-Fi:** see the networks near you, connect with a password, and disconnect. A network cable works on its own.
  - **Bluetooth:** Add device finds headphones, mice, keyboards and more; Pair connects them, and Remove forgets them.
  - **Real controls:** brightness, volume, and night light.
  - **Personalization:** wallpapers, dark or light, accent color and taskbar position.
  - **Accounts, Apps, Time & language,** and **About**, which shows the computer's real processor, memory and kernel.
- **File Explorer:**
  - Your folders: Desktop, Documents, Downloads, Pictures, Music and Videos.
  - The Recycle Bin, and plugged-in **USB drives**, which open by themselves; Eject one before you take it out.
  - New folder, New text file, Cut, Copy, Paste, Rename, Delete, Search, and Icons or Details view.
  - Double-click opens a file in the app that fits it. Downloads from Google land in Downloads.
  - The computer's own drive (where Windows is) is never shown or touched.
- **Screens and TV** (Settings > System):
  - **With an HDMI cable:** plug a TV or monitor in, and it shows the same picture by itself. Choose **Duplicate**, **Second screen only** or **This screen only**.
  - **Sound on the TV:** under "Play sound on", pick the TV's speakers.
  - **Wireless display:** cast to a TV that supports Miracast ("screen mirroring" on many Samsung, LG and Roku TVs and Fire TV sticks). Press **Connect** and pick the TV. It needs a computer whose Wi-Fi supports Miracast, and not every Wi-Fi card does.
- **Photos:** see your pictures and screenshots, with zoom and rotate.
- **Media Player:** plays music and videos (MP4, WebM, MP3, WAV, OGG, M4A, FLAC).
- **Snipping Tool:** take a screenshot, with an optional timer. You can also press **Nebulux + Shift + S** or **Print Screen** any time. Screenshots go in Pictures > Screenshots.
- **Notepad** opens and saves real text files (Open, Save to Documents). **Paint** saves into Pictures.
- **Windows 11 look and feel:**
  - The taskbar has Widgets on the left (the weather where you are), Start, a Search box and Task View.
  - **Task View** (the button, or Nebulux + Tab) shows all your open windows.
  - **Snap layouts:** hover over a window's maximize button and pick where it goes: halves, two-thirds, or quarters.
  - **Start** has Pinned, **All apps** (A to Z) and **Recommended**, with the files you opened recently.
  - **Widgets** (Nebulux + W): the weather for your city with the next three days, the date, and recent files. The weather comes from Open-Meteo, a free service.
  - **The desktop** shows the files in your Desktop folder. Right-click it for New folder and New text document.
- **Updates by themselves (3.1):** once you're on Nebulux OS, you never download a new .iso for an update.
  - After you sign in (and every few hours) it checks for an update, reminds you, then asks: **Later** installs it tonight (between 2 and 4 in the morning, with the computer on), **Remind me** asks again in 30 minutes, **Never** skips it.
  - **Settings > Nebulux Update** shows the version, **Check for updates** and **Update now**, even for a skipped update.
  - Only the Nebulux OS part updates (its screens, apps, helper and browser add-on). It's checked against its fingerprint before it's used, and if an update ever doesn't start, Nebulux OS goes back to the version on the USB.
  - On a USB that doesn't save changes, an update lasts until the computer restarts. Settings > System > Storage can turn on saving.
- **What's new:** after an update, everyone sees what was added the first time they sign in.
- **Real apps in the Nebulux Store (3.1):** Steam, Minecraft, Spotify, Discord, Zoom, Slack, Telegram, VLC, OBS Studio, GIMP, Krita, Blender, LibreOffice, Firefox, Google Chrome, Visual Studio Code, Signal and Audacity install as real apps (from Flathub) and open in their own windows. About 70 more open as web apps. Real apps need internet and a USB that saves changes.
- **Window buttons:** app windows and real apps have minimize, maximize/restore and close, with a Nebulux title bar.
- **Pin apps your way:** press the Nebulux key (or use the taskbar Search box), search for an app, and the details on the right have **Pin to taskbar**, **Show on desktop** or **Hide from desktop**, and **Uninstall**. Or right-click an app on the desktop. Apps stay on the desktop unless you hide them.
- **Turn on saving (5.1):** a USB that doesn't save changes can start saving them, from inside Nebulux OS: at the first setup, or in **Settings > System > Storage**. It uses the empty room on the USB, erases nothing, and keeps what you did so far. It only ever changes the USB that Nebulux OS started from. If there are files of your own on that USB, copy them to another drive first, to be safe. Before the computer turns off with things on it that would be lost, Nebulux OS names them and asks.
- **Guest start:** on a USB that doesn't save changes you can also pick **Just try it, without saving**, as Guest.
- **Battery:** the bar inside the battery icon goes down with the charge: green while charging, orange at 20%, red at 10%. **Battery saver** (quick settings, or Settings > System > Power & battery) turns it yellow and turns off effects and animations; it turns on by itself at 20%.
- **Mouse speed:** Settings > Bluetooth & devices > Mouse, from Slower to Faster. The Store's rows have arrow buttons, so you don't need to aim at a thin scroll bar.
- **The Nebulux logo** is the Nebulux nebula, on the Start button, the start-up screen and the sign-in screen.
- **Keyboard shortcuts** with the **Nebulux key**, which is the key with the Windows logo on your keyboard (they work over every window):

  | Keys | What it does |
  |---|---|
  | Nebulux (the key with the Windows logo) | Open Start |
  | Alt + Tab | Switch between open windows |
  | Nebulux + D | Show the desktop (press again to bring the windows back) |
  | Nebulux + Left / Right | Snap the window to half the screen |
  | Nebulux + Up / Down | Maximize, or restore and minimize |
  | Nebulux + L | Lock (your apps stay open) |
  | Nebulux + Tab | Task View |
  | Nebulux + W | Widgets |
  | Nebulux + E | File Explorer |
  | Nebulux + Shift + S, or Print Screen | Screenshot |
  | Ctrl + Shift + Esc | Task Manager |
- **Task Manager:** your open apps, with End task, and live graphs of how busy the processor is and how much memory is in use.
- **Notifications:** click the clock to see recent notifications, with Clear all. **Do not disturb** in quick settings keeps them quiet.
- **Transparency effects** (Settings > Personalization): the frosted-glass look. It's off by default on the USB system, which draws without the graphics chip's help, because the solid look is faster there. Turn it on if your computer is quick.
- **Start-up:** the Nebulux OS logo with a spinner, then straight to the lock screen.
- **A real web browser:** Google, YouTube, Nebulux AI, the Arcade and web searches open in a real browser window, with tabs, Google sign-in, Gmail and YouTube that fully work. It sits above the desktop and stops just above the taskbar. Click Google on the taskbar to hide or show it; Start and the other apps tuck it away by themselves.
- **YouTube** is on the taskbar and the desktop.
- **The Nebulux Store has about 70 well-known apps**, as their web versions (Windows apps can't run here, but these have full web apps):
  - Watch: Netflix, Disney+, Prime Video, Hulu, Max, Twitch, Crunchyroll and Tubi.
  - Listen: Spotify, YouTube Music, SoundCloud and Apple Music.
  - Chat and share: WhatsApp, Instagram, TikTok, Discord, Facebook, Messenger, X, Reddit, Pinterest, Snapchat, Telegram and LinkedIn.
  - Work and school: Microsoft 365, Word, Excel, PowerPoint, Outlook, OneDrive, Teams, Gmail, Google Docs, Sheets, Slides, Drive, Calendar and Meet, plus Zoom, Slack, Notion and Trello.
  - AI: ChatGPT, Microsoft Copilot, Gemini and Claude.
  - Play: Xbox Cloud Gaming, GeForce NOW, Chess.com, Minecraft Classic, Poki and Wordle.
  - Create, shop, learn and tools: Canva, Figma, Photopea, CapCut, Amazon, eBay, Walmart, Etsy, Duolingo, Khan Academy, Wikipedia, Google Classroom, Maps, Translate, Photos and Speedtest.

  **Get** puts an app in Start and on the desktop, and on the USB system it opens in its own app window. The tiles use each app's colors and initials.
- **Settings like Windows 11:** Home (your account, the PC, Wi-Fi and Bluetooth at a glance, recommended settings), System (with About inside), Bluetooth & devices, Network & internet, Personalization, Apps, Accounts, Time & language, Accessibility, Privacy & security and Nebulux Update.
- **Start search** finds apps, settings and your files.
- **Quick settings like Windows 11:** the arrows on Wi-Fi and Bluetooth open their lists right in the panel (connect to a network with its password, see your devices). **Cast** shows Nebulux OS on a TV.
- **Mouse:** a calmer pointer speed by default, tap-to-click on touchpads, and Settings > Bluetooth & devices > Mouse pointer speed.
- **Desktop icons** open with a single click.
- **Google** (inside a plain browser tab, where there's no real browser): real Google in its own window, with its own look and an address bar, Back, Forward, Reload and Home. Links that would open a new tab open in the window instead.
- **Nebulux Store:**
  - Notepad, Calculator, Paint, Clock and Comet Snake;
  - Nebulux AI and Nebulux Arcade, which open in their own windows.
- **Power:** Restart and Shut down really restart and turn off the computer. The power button and closing a laptop lid put it to sleep, with the screen locked. In Settings > System > Power & battery you can choose something else.
- **Battery:** the real battery level shows in the taskbar on laptops.

## How it's built

Nebulux OS is a complete system on one bootable disk image (`.iso`). It has these layers:

| Layer | What it is |
|---|---|
| Bootloader | **GRUB** (UEFI, with Secure Boot) and **ISOLINUX** (older BIOS PCs), with the Nebulux OS menu and picture |
| Kernel | the **Linux** kernel, the same kernel Android and ChromeOS run on, with free and non-free drivers and firmware for Wi-Fi, Bluetooth, graphics and sound |
| System | a small Debian 12 base: NetworkManager (Wi-Fi), BlueZ (Bluetooth), PipeWire (sound), X (the screen) |
| Nebulux OS | the screens you see (`index.html`, `css/`, `js/`), shown full screen by a built-in browser engine. The system helper (`system/helper/`) connects them to the hardware. |

At start-up the computer signs in to its own session, starts the system helper, and opens Nebulux OS full screen. The helper listens on 127.0.0.1 only, so other computers can't reach it. Every call needs a key that's made fresh at each start.

### Files

- `index.html`, `css/`, `js/`: Nebulux OS itself. `js/native.js` is the real-computer part.
- `system/helper/nebulux-helper.js`: the system helper (Wi-Fi, Bluetooth, volume, brightness, battery, power).
- `system/browser-ext/`: lets websites show inside Nebulux OS windows, and keeps pop-ups inside the OS.
- `system/iso/`: the .iso build.
  - `build.sh`: the build itself.
  - `packages.list`: what's installed.
  - `root/`: the system files.
  - `nebulux.hook.chroot`: setup steps.
  - `boot-test.sh`: the virtual-computer test.
  - `make-update.sh`: makes the self-update (`nebulux-update.tar.gz` and `update.json`) that goes in each release.
- `.github/workflows/iso.yml`: builds the .iso on GitHub, boot-tests it, and puts it in Releases.

### Make a new .iso

On GitHub, open **Actions** → **Build Nebulux OS** → **Run workflow**. It takes about 30 to 60 minutes, all on GitHub's own computers. Then:

1. It starts the new .iso in a virtual computer, once the old way (BIOS) and once the new way (UEFI).
2. It makes an account, opens Google and Settings, and saves screenshots under **boot-screens**.
3. Only if that works does it put the .iso in **Releases**, with the self-update files. Computers already on Nebulux OS find the update from `update.json` in the newest release.

The version number is in two places: `NX_VERSION` in `.github/workflows/iso.yml` and `NX.version` in `js/whatsnew.js` (with that version's What's new list). The build stops if they don't match.

### Try it without a USB

Open `index.html` in a browser. That's the same OS in a browser tab; Wi-Fi and Bluetooth there are limited to what a browser allows.

### Tests

- `node tests/e2e.cjs [width height]` and `node tests/files.cjs [width height]` drive the whole OS in a headless browser. It needs Edge or Chrome with `--remote-debugging-port=9333`.
- `node tests/native.cjs` tests real-computer mode against the helper with made-up devices:
  1. Run `NX_FAKE=1 node system/helper/nebulux-helper.js .`.
  2. Start Edge or Chrome with `--remote-debugging-port=9334 --load-extension=system/browser-ext`.
  3. Run the test.

## Open-source software, source code and trademarks

- Nebulux OS is built from **Debian 12 ("bookworm")** and includes open-source software, such as the Linux kernel and Debian's packages, under their own licenses, including the GNU General Public License. Nothing in the Nebulux OS terms limits your rights under those licenses.
- **Source code:** the source of every Debian package is at [sources.debian.org](https://sources.debian.org), and every past version at [snapshot.debian.org](https://snapshot.debian.org). Nebulux OS's own code is in this repo. From 5.0.8 on, each release also lists every package and its exact version in the file `Nebulux-OS-<version>-packages.txt` next to its .iso. For at least three years after each release, Nebulux LLC will also send anyone who asks a copy of the source code for the open-source software in that release, for no more than what it costs to send it. Ask through [nebuluxai.com/contact](https://nebuluxai.com/contact).
- **Trademarks:** Windows and Windows 11 are trademarks of Microsoft Corporation. Nebulux OS is made by Nebulux LLC and isn't affiliated with or endorsed by Microsoft. Other apps, websites, names and logos shown in Nebulux OS belong to their owners. Nebulux OS shows them only to link to those apps and websites, and that doesn't mean their owners are connected to or endorse Nebulux OS.

© Nebulux LLC
