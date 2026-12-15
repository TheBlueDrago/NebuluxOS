// Real apps (from Flathub, the Linux app store) and the web versions of the apps people know from other app stores: streaming, music, chat, Office, Google, AI, games
// and more. "Get" puts them in Start and on the desktop. On the real Nebulux OS each one opens in its own app window
// (the real web browser, without tabs); in a browser tab it opens in a new tab.
// The tiles are Nebulux-made: the app's colors and initials, not the companies' own logos.
"use strict";
(function () {
  // [id, name, address, category, tile colors, initials, initials color, publisher, rating, description]
  const L = [
    // Entertainment
    ["netflix", "Netflix", "https://www.netflix.com/", "Entertainment", "#e50914,#7a0309", "N", "#fff", "Netflix", "4.6", "Watch TV shows and movies, anime, documentaries and more."],
    ["disneyplus", "Disney+", "https://www.disneyplus.com/", "Entertainment", "#1a3ccc,#071a5c", "D+", "#fff", "Disney", "4.5", "Stream Disney, Pixar, Marvel, Star Wars and National Geographic."],
    ["primevideo", "Prime Video", "https://www.primevideo.com/", "Entertainment", "#1399ff,#0a4c8c", "pv", "#fff", "Amazon", "4.4", "Movies, series and live sports with Prime."],
    ["hulu", "Hulu", "https://www.hulu.com/", "Entertainment", "#1ce783,#0e8a4d", "hulu", "#06240f", "Hulu", "4.3", "Stream hit shows, movies and originals."],
    ["max", "Max", "https://www.max.com/", "Entertainment", "#2f4cff,#0b1a8f", "max", "#fff", "Warner Bros. Discovery", "4.3", "HBO, Warner Bros. movies, series and more."],
    ["twitch", "Twitch", "https://www.twitch.tv/", "Entertainment", "#9146ff,#4b1ea8", "Tw", "#fff", "Twitch", "4.5", "Watch live streams of games, music and creators."],
    ["crunchyroll", "Crunchyroll", "https://www.crunchyroll.com/", "Entertainment", "#f47521,#a3420a", "CR", "#fff", "Crunchyroll", "4.6", "The biggest library of anime, with new episodes after Japan."],
    ["tubi", "Tubi", "https://tubitv.com/", "Entertainment", "#7a24ff,#3a0d8a", "tubi", "#fde047", "Tubi", "4.4", "Free movies and TV, no subscription."],
    // Music
    ["spotify", "Spotify", "https://open.spotify.com/", "Music", "#1ed760,#0b7a35", "S", "#04210f", "Spotify", "4.7", "Music and podcasts: playlists, albums and your library."],
    ["ytmusic", "YouTube Music", "https://music.youtube.com/", "Music", "#ff2a2a,#8a0000", "YM", "#fff", "Google", "4.5", "Songs, albums, live performances and remixes."],
    ["soundcloud", "SoundCloud", "https://soundcloud.com/", "Music", "#ff6a1a,#b33a00", "SC", "#fff", "SoundCloud", "4.4", "Discover new music from creators everywhere."],
    ["applemusic", "Apple Music", "https://music.apple.com/", "Music", "#fa2d48,#9a0a1f", "AM", "#fff", "Apple", "4.4", "Over 100 million songs, curated playlists and radio."],
    // Social
    ["whatsapp", "WhatsApp", "https://web.whatsapp.com/", "Social", "#25d366,#0b7a3a", "W", "#fff", "WhatsApp", "4.6", "Message and call your friends. Link it with the WhatsApp on your phone."],
    ["instagram", "Instagram", "https://www.instagram.com/", "Social", "#fd5949,#d6249f,#285aeb", "IG", "#fff", "Instagram", "4.5", "Photos, reels and stories from friends and creators."],
    ["tiktok", "TikTok", "https://www.tiktok.com/", "Social", "#111111,#2b2b2b", "TT", "#25f4ee", "TikTok", "4.5", "Short videos: dance, comedy, food, sports and more."],
    ["discord", "Discord", "https://discord.com/app", "Social", "#5865f2,#2b33a8", "D", "#fff", "Discord", "4.7", "Talk, chat and hang out with your friends and communities."],
    ["facebook", "Facebook", "https://www.facebook.com/", "Social", "#1877f2,#0a3d8f", "f", "#fff", "Meta", "4.2", "Connect with friends, family and groups."],
    ["messenger", "Messenger", "https://www.messenger.com/", "Social", "#0099ff,#a033ff", "M", "#fff", "Meta", "4.3", "Chat and video call your Facebook friends."],
    ["x", "X", "https://x.com/", "Social", "#111111,#333333", "X", "#fff", "X Corp.", "4.0", "See what's happening in the world right now."],
    ["reddit", "Reddit", "https://www.reddit.com/", "Social", "#ff4500,#a32b00", "r", "#fff", "Reddit", "4.4", "Communities for every interest, with posts and discussions."],
    ["pinterest", "Pinterest", "https://www.pinterest.com/", "Social", "#e60023,#8c0015", "P", "#fff", "Pinterest", "4.5", "Find ideas for recipes, homes, style and more."],
    ["snapchat", "Snapchat", "https://web.snapchat.com/", "Social", "#fffc00,#e8c800", "S", "#111", "Snap", "4.2", "Chat and call your Snapchat friends."],
    ["telegram", "Telegram", "https://web.telegram.org/", "Social", "#2aabee,#1170a8", "T", "#fff", "Telegram", "4.6", "Fast, secure messaging with groups and channels."],
    ["linkedin", "LinkedIn", "https://www.linkedin.com/", "Social", "#0a66c2,#06386b", "in", "#fff", "LinkedIn", "4.3", "Your professional network: jobs, people and news."],
    // Productivity (Microsoft 365 and Google)
    ["m365", "Microsoft 365", "https://www.office.com/", "Productivity", "#f25022,#7fba00,#00a4ef", "365", "#fff", "Microsoft", "4.5", "Word, Excel, PowerPoint and your files in one place."],
    ["word", "Word", "https://www.office.com/launch/word", "Productivity", "#2b7cd3,#103f91", "W", "#fff", "Microsoft", "4.5", "Write and edit documents, on the web."],
    ["excel", "Excel", "https://www.office.com/launch/excel", "Productivity", "#21a366,#0e5c3a", "X", "#fff", "Microsoft", "4.5", "Spreadsheets, charts and formulas, on the web."],
    ["powerpoint", "PowerPoint", "https://www.office.com/launch/powerpoint", "Productivity", "#ed6c47,#a33316", "P", "#fff", "Microsoft", "4.5", "Make slideshows and presentations, on the web."],
    ["outlook", "Outlook", "https://outlook.live.com/", "Productivity", "#1490df,#0a4c8c", "O", "#fff", "Microsoft", "4.4", "Email and calendar for Outlook.com and Hotmail."],
    ["onedrive", "OneDrive", "https://onedrive.live.com/", "Productivity", "#1490df,#0364b8", "OD", "#fff", "Microsoft", "4.4", "Your files and photos in Microsoft's cloud."],
    ["teams", "Microsoft Teams", "https://teams.microsoft.com/", "Productivity", "#7b83eb,#4b53bc", "T", "#fff", "Microsoft", "4.3", "Chat, meet and call with your team or class."],
    ["gmail", "Gmail", "https://mail.google.com/", "Productivity", "#ea4335,#a5241a", "M", "#fff", "Google", "4.6", "Google's email: read, write and search your mail."],
    ["gdocs", "Google Docs", "https://docs.google.com/document/", "Productivity", "#4285f4,#1a53b5", "Docs", "#fff", "Google", "4.6", "Write documents together, in real time."],
    ["gsheets", "Google Sheets", "https://docs.google.com/spreadsheets/", "Productivity", "#0f9d58,#0a6b3c", "Sh", "#fff", "Google", "4.6", "Spreadsheets you can share and edit together."],
    ["gslides", "Google Slides", "https://docs.google.com/presentation/", "Productivity", "#f4b400,#b37f00", "Sl", "#fff", "Google", "4.5", "Make presentations with others."],
    ["gdrive", "Google Drive", "https://drive.google.com/", "Productivity", "#1fa463,#4688f4,#ffd04b", "Dr", "#fff", "Google", "4.6", "Store, share and open your files from anywhere."],
    ["gcalendar", "Google Calendar", "https://calendar.google.com/", "Productivity", "#4285f4,#1a53b5", "31", "#fff", "Google", "4.6", "Your schedule, events and reminders."],
    ["gmeet", "Google Meet", "https://meet.google.com/", "Productivity", "#00897b,#00574b", "Me", "#fff", "Google", "4.4", "Video calls and meetings."],
    ["zoom", "Zoom", "https://app.zoom.us/wc", "Productivity", "#2d8cff,#0b5cce", "Z", "#fff", "Zoom", "4.4", "Join and host video meetings."],
    ["slack", "Slack", "https://app.slack.com/", "Productivity", "#4a154b,#2b0b2c", "S", "#ecb22e", "Slack", "4.5", "Channels and chats for teams."],
    ["notion", "Notion", "https://www.notion.so/", "Productivity", "#f5f5f5,#cfcfcf", "N", "#111", "Notion", "4.6", "Notes, docs, tasks and wikis in one place."],
    ["trello", "Trello", "https://trello.com/", "Productivity", "#0c66e4,#09326c", "Tr", "#fff", "Atlassian", "4.5", "Boards and cards to organize anything."],
    ["gmaps", "Google Maps", "https://www.google.com/maps", "Utilities", "#34a853,#4285f4,#fbbc04", "Map", "#fff", "Google", "4.6", "Maps, directions, places and traffic."],
    ["gtranslate", "Google Translate", "https://translate.google.com/", "Utilities", "#4285f4,#1a53b5", "Aa", "#fff", "Google", "4.6", "Translate words, sentences and pages between 100+ languages."],
    ["gphotos", "Google Photos", "https://photos.google.com/", "Utilities", "#fbbc04,#ea4335,#4285f4", "Ph", "#fff", "Google", "4.6", "Your photo library, backed up and searchable."],
    ["speedtest", "Speedtest", "https://www.speedtest.net/", "Utilities", "#141526,#3a3d5c", "ST", "#00d4ff", "Ookla", "4.6", "Test how fast your internet is."],
    // Creativity
    ["canva", "Canva", "https://www.canva.com/", "Creativity", "#00c4cc,#7d2ae8", "C", "#fff", "Canva", "4.7", "Design posts, videos, presentations and more."],
    ["figma", "Figma", "https://www.figma.com/", "Creativity", "#a259ff,#f24e1e", "F", "#fff", "Figma", "4.6", "Design apps and websites together."],
    ["photopea", "Photopea", "https://www.photopea.com/", "Creativity", "#18a497,#0b5e56", "Pp", "#fff", "Photopea", "4.6", "A full photo editor that opens PSD files."],
    ["capcut", "CapCut", "https://www.capcut.com/editor", "Creativity", "#111111,#333333", "CC", "#fff", "CapCut", "4.4", "Edit videos with effects, captions and music."],
    // AI
    ["chatgpt", "ChatGPT", "https://chatgpt.com/", "AI", "#10a37f,#0a6b53", "GPT", "#fff", "OpenAI", "4.6", "Chat with an AI that writes, explains and brainstorms."],
    ["copilot", "Microsoft Copilot", "https://copilot.microsoft.com/", "AI", "#2870ea,#b146c2", "Co", "#fff", "Microsoft", "4.4", "Microsoft's AI companion."],
    ["gemini", "Gemini", "https://gemini.google.com/", "AI", "#4796e3,#9177c7", "Ge", "#fff", "Google", "4.5", "Google's AI for writing, planning and learning."],
    ["claude", "Claude", "https://claude.ai/", "AI", "#d97757,#8f4527", "Cl", "#fff", "Anthropic", "4.7", "An AI for writing, analysis, coding and more."],
    // Games
    ["xboxcloud", "Xbox Cloud Gaming", "https://www.xbox.com/play", "Games", "#107c10,#064206", "Xbox", "#fff", "Microsoft", "4.4", "Play Xbox games in the cloud with Game Pass Ultimate."],
    ["geforcenow", "GeForce NOW", "https://play.geforcenow.com/", "Games", "#76b900,#3f6300", "GFN", "#fff", "NVIDIA", "4.4", "Play your PC games from Steam and more in the cloud."],
    ["chess", "Chess.com", "https://www.chess.com/", "Games", "#81b64c,#4a7a24", "Ch", "#fff", "Chess.com", "4.7", "Play chess online, solve puzzles and learn."],
    ["mcclassic", "Minecraft Classic", "https://classic.minecraft.net/", "Games", "#62b47a,#795548", "MC", "#fff", "Mojang", "4.3", "The original 2009 Minecraft, free in the browser."],
    ["poki", "Poki", "https://poki.com/", "Games", "#ff5d6a,#3c8dff", "Poki", "#fff", "Poki", "4.5", "Thousands of free browser games."],
    ["wordle", "Wordle", "https://www.nytimes.com/games/wordle/", "Games", "#6aaa64,#3d6b38", "Wd", "#fff", "The New York Times", "4.6", "Guess the five-letter word in six tries."],
    // Shopping and learning
    ["amazon", "Amazon", "https://www.amazon.com/", "Shopping", "#ff9900,#232f3e", "a", "#fff", "Amazon", "4.5", "Shop millions of items with fast delivery."],
    ["ebay", "eBay", "https://www.ebay.com/", "Shopping", "#e53238,#0064d2", "eb", "#fff", "eBay", "4.4", "Buy and sell new and used things."],
    ["walmart", "Walmart", "https://www.walmart.com/", "Shopping", "#0071ce,#003e7e", "W", "#ffc220", "Walmart", "4.3", "Groceries, electronics and everyday low prices."],
    ["etsy", "Etsy", "https://www.etsy.com/", "Shopping", "#f1641e,#a23b06", "E", "#fff", "Etsy", "4.4", "Handmade and one-of-a-kind items."],
    ["duolingo", "Duolingo", "https://www.duolingo.com/", "Education", "#58cc02,#2f7a00", "Du", "#fff", "Duolingo", "4.7", "Learn a language with short, fun lessons."],
    ["khan", "Khan Academy", "https://www.khanacademy.org/", "Education", "#14bf96,#0a6b55", "K", "#fff", "Khan Academy", "4.7", "Free lessons in math, science and more."],
    ["wikipedia", "Wikipedia", "https://www.wikipedia.org/", "Education", "#f5f5f5,#bdbdbd", "W", "#111", "Wikimedia", "4.7", "The free encyclopedia."],
    ["classroom", "Google Classroom", "https://classroom.google.com/", "Education", "#0f9d58,#f4b400", "Cls", "#fff", "Google", "4.4", "Your classes, assignments and grades."],
  ];
  // real apps from Flathub, the Linux app store: [id, name, category, colors, initials, color, publisher, rating, description, Flathub id, window class, web address (optional)]
  const NATIVE = [
    ["steam", "Steam", "Games", "#1b2838,#2a475e", "St", "#66c0f4", "Valve", "4.7", "Thousands of PC games, your library and friends. Many Windows games play on Nebulux OS through Steam's Proton.", "com.valvesoftware.Steam", "steam"],
    ["minecraft", "Minecraft", "Games", "#62b47a,#795548", "MC", "#fff", "Mojang", "4.7", "The full Minecraft: Java Edition launcher (sign in with your Microsoft account).", "com.mojang.Minecraft", "minecraft-launcher"],
    ["vlc", "VLC", "Entertainment", "#ff8800,#c45500", "VLC", "#fff", "VideoLAN", "4.8", "Plays almost every video and music file, DVDs and streams.", "org.videolan.VLC", "vlc"],
    ["obs", "OBS Studio", "Creativity", "#302e31,#5c5a5e", "OBS", "#fff", "OBS Project", "4.7", "Record your screen and stream live.", "com.obsproject.Studio", "obs"],
    ["gimp", "GIMP", "Creativity", "#5c5543,#8a7f62", "Gi", "#fff", "The GIMP team", "4.5", "A powerful photo editor and painting program.", "org.gimp.GIMP", "gimp"],
    ["krita", "Krita", "Creativity", "#3babff,#1a5c99", "Kr", "#fff", "KDE", "4.7", "Digital painting for artists.", "org.kde.krita", "krita"],
    ["blender", "Blender", "Creativity", "#ea7600,#265787", "Bl", "#fff", "Blender Foundation", "4.8", "3D modeling, animation and video editing.", "org.blender.Blender", "blender"],
    ["libreoffice", "LibreOffice", "Productivity", "#18a303,#0d5c02", "LO", "#fff", "The Document Foundation", "4.6", "A free office suite: documents, spreadsheets and slides that open Word, Excel and PowerPoint files.", "org.libreoffice.LibreOffice", "libreoffice"],
    ["firefox", "Firefox", "Utilities", "#ff9500,#e31587", "Fx", "#fff", "Mozilla", "4.6", "The fast, private web browser.", "org.mozilla.firefox", "firefox"],
    ["chrome", "Google Chrome", "Utilities", "#4285f4,#34a853", "Ch", "#fff", "Google", "4.6", "Google's web browser, with your Google account and extensions.", "com.google.Chrome", "google-chrome"],
    ["vscode", "Visual Studio Code", "Productivity", "#23a9f2,#0065a9", "VS", "#fff", "Microsoft", "4.8", "A code editor for every language.", "com.visualstudio.code", "code"],
    ["signal", "Signal", "Social", "#3a76f0,#1d4fb8", "Si", "#fff", "Signal", "4.7", "Private messages and calls. Link it with Signal on your phone.", "org.signal.Signal", "signal"],
    ["audacity", "Audacity", "Music", "#0000cc,#ff6600", "Au", "#fff", "Audacity", "4.6", "Record and edit audio.", "org.audacityteam.Audacity", "audacity"],
    // 4.8.8: many more real apps (each one is installed and opened in a cloud computer by tests/store-apps.cjs)
    ["edge", "Microsoft Edge", "Utilities", "#0c59a4,#35c1b1", "Ed", "#fff", "Microsoft", "4.5", "Microsoft's web browser, with your favorites and passwords from your Microsoft account.", "com.microsoft.Edge", "microsoft-edge"],
    ["thunderbird", "Thunderbird", "Productivity", "#0a84ff,#1f3b8a", "Tb", "#fff", "Mozilla", "4.6", "Email, calendar and contacts in one app. Works with Gmail, Outlook.com, Yahoo, iCloud and others.", "org.mozilla.thunderbird", "thunderbird"],
    ["onlyoffice", "ONLYOFFICE", "Productivity", "#ff6f3d,#446995", "OO", "#fff", "Ascensio System", "4.7", "Documents, spreadsheets and presentations with the familiar tabs at the top. Opens and saves docx, xlsx and pptx files, with no internet needed.", "org.onlyoffice.desktopeditors", "ONLYOFFICE"],
    ["obsidian", "Obsidian", "Productivity", "#7c3aed,#4c1d95", "Ob", "#fff", "Obsidian", "4.8", "Notes that link to each other, kept as plain files on this computer.", "md.obsidian.Obsidian", "obsidian"],
    ["todoist", "Todoist", "Productivity", "#e44332,#b3261e", "To", "#fff", "Doist", "4.6", "To-do lists and reminders that stay the same on your phone.", "com.todoist.Todoist", "todoist"],
    ["githubdesktop", "GitHub Desktop", "Productivity", "#8957e5,#4c2889", "GH", "#fff", "GitHub, kept up for this system by its community", "4.5", "Your code projects and their changes, without typing commands.", "io.github.shiftey.Desktop", "github desktop"],
    ["postman", "Postman", "Productivity", "#ff6c37,#c94a1c", "Pm", "#fff", "Postman", "4.4", "Build and test web services.", "com.getpostman.Postman", "postman"],
    ["calibre", "calibre", "Productivity", "#8b5a2b,#5b3716", "Ca", "#fff", "Kovid Goyal", "4.6", "Your e-book library: read, sort and change books from one format to another.", "com.calibre_ebook.calibre", "calibre-gui"],
    ["dropbox", "Dropbox", "Productivity", "#0061ff,#003d99", "Db", "#fff", "Dropbox", "4.4", "Keeps a folder on this computer the same as your Dropbox.", "com.dropbox.Client", "dropbox"],
    ["kdenlive", "Kdenlive", "Creativity", "#3daee9,#1d4e6b", "Kd", "#fff", "KDE", "4.6", "A full video editor with many tracks, effects, titles and transitions.", "org.kde.kdenlive", "kdenlive"],
    ["inkscape", "Inkscape", "Creativity", "#3a3a3a,#111111", "Ink", "#fff", "Inkscape", "4.6", "Draw logos, icons and posters that stay sharp at any size.", "org.inkscape.Inkscape", "org.inkscape.Inkscape"],
    ["handbrake", "HandBrake", "Creativity", "#d9472b,#7a1f10", "Hb", "#fff", "The HandBrake team", "4.6", "Turn almost any video into an MP4 or a smaller file.", "fr.handbrake.ghb", "ghb"],
    ["darktable", "darktable", "Creativity", "#4b5563,#1f2937", "dt", "#fff", "darktable", "4.5", "Develop and sort photos from a camera, RAW files included.", "org.darktable.Darktable", "darktable"],
    ["musescore", "MuseScore", "Music", "#1a70b8,#0d3f6b", "Mu", "#fff", "MuseScore", "4.6", "Write, play and print sheet music.", "org.musescore.MuseScore", "mscore"],
    ["lmms", "LMMS", "Music", "#1bb06a,#0c5c37", "LM", "#fff", "LMMS", "4.3", "Make beats and songs with built-in instruments.", "io.lmms.LMMS", "lmms"],
    ["freecad", "FreeCAD", "Creativity", "#cb2027,#3d5a98", "FC", "#fff", "FreeCAD", "4.4", "Design 3D parts with exact sizes.", "org.freecad.FreeCAD", "freecad"],
    ["cura", "UltiMaker Cura", "Creativity", "#196ef0,#0d3b85", "Cu", "#fff", "UltiMaker", "4.5", "Get 3D models ready for a 3D printer.", "com.ultimaker.cura", "cura"],
    ["godot", "Godot", "Creativity", "#478cbf,#274f6f", "Go", "#fff", "Godot Engine", "4.8", "Make your own 2D and 3D games.", "org.godotengine.Godot", "godot"],
    ["heroic", "Heroic Games Launcher", "Games", "#1f2937,#0f766e", "He", "#fff", "Heroic Games Launcher", "4.6", "Your Epic Games, GOG and Amazon games in one app. Many Windows games play through it.", "com.heroicgameslauncher.hgl", "heroic"],
    ["lutris", "Lutris", "Games", "#f59e0b,#92400e", "Lu", "#fff", "Lutris", "4.4", "Installs and starts games from many stores, Windows games included.", "net.lutris.Lutris", "lutris"],
    ["roblox", "Roblox (with Sober)", "Games", "#111827,#374151", "Ro", "#fff", "VinegarHQ (not made by Roblox)", "4.5", "Play Roblox with your own account. Sober is a separate app by VinegarHQ that runs Roblox on this system.", "org.vinegarhq.Sober", "sober_services"],
    ["greenlight", "Greenlight for Xbox", "Games", "#107c10,#063906", "Gl", "#fff", "UnknownSKL (not made by Microsoft)", "4.3", "Stream games from your own Xbox, or from the cloud with Game Pass.", "io.github.unknownskl.greenlight", "greenlight-desktop"],
    ["retroarch", "RetroArch", "Games", "#111827,#4b5563", "RA", "#fff", "Libretro", "4.4", "One app for the classic consoles, for game files you own.", "org.libretro.RetroArch", "retroarch"],
    ["supertuxkart", "SuperTuxKart", "Games", "#2563eb,#f97316", "STK", "#fff", "SuperTuxKart", "4.6", "A free 3D kart racing game, alone or with friends.", "net.supertuxkart.SuperTuxKart", "supertuxkart"],
    ["plex", "Plex", "Entertainment", "#e5a00d,#282a2d", "Px", "#fff", "Plex", "4.4", "Free movies and shows, and the videos on your own Plex server.", "tv.plex.PlexDesktop", "plex"],
    ["whatsappapp", "ZapZap for WhatsApp", "Social", "#25d366,#0b7a39", "Zz", "#fff", "Rafael Tosta (not made by WhatsApp)", "4.5", "WhatsApp chats in their own app, with notifications. Link it with WhatsApp on your phone.", "com.rtosta.zapzap", "zapzap"],
    ["teamsapp", "Portal for Teams", "Productivity", "#5059c9,#2f3580", "PT", "#fff", "Ismael Martinez (not made by Microsoft)", "4.3", "Microsoft Teams chats and meetings in their own app, with your work or school account.", "com.github.IsmaelMartinez.teams_for_linux", "teams-for-linux"],
    ["viber", "Viber", "Social", "#7360f2,#4a3bb3", "Vb", "#fff", "Rakuten Viber", "4.2", "Messages and calls, linked with Viber on your phone.", "com.viber.Viber", "viberpc"],
    ["bitwarden", "Bitwarden", "Utilities", "#175ddc,#0b3580", "Bw", "#fff", "Bitwarden", "4.7", "Keeps your passwords safe and the same on every device.", "com.bitwarden.desktop", "bitwarden"],
    ["onepassword", "1Password", "Utilities", "#0572ec,#013d82", "1P", "#fff", "1Password", "4.6", "Your 1Password vaults as an app.", "com.onepassword.OnePassword", "com.onepassword.onepassword"],
    ["remmina", "Remmina Remote Desktop", "Utilities", "#2d7dd2,#153e6b", "Re", "#fff", "Remmina", "4.5", "Connect to a Windows computer with Remote Desktop, or to others with VNC.", "org.remmina.Remmina", "org.remmina.Remmina"],
    ["rustdesk", "RustDesk", "Utilities", "#0071ff,#003e8c", "Rd", "#fff", "RustDesk", "4.5", "See and control another computer, or let someone help you with yours.", "com.rustdesk.RustDesk", "rustdesk"],
    ["brave", "Brave", "Utilities", "#fb542b,#a3270d", "Br", "#fff", "Brave Software", "4.6", "A web browser that blocks ads and trackers.", "com.brave.Browser", "brave-browser"],
    ["opera", "Opera", "Utilities", "#ff1b2d,#a70014", "Op", "#fff", "Opera", "4.4", "A web browser with a sidebar for chats and music.", "com.opera.Opera", "opera"],
    ["scanner", "Document Scanner", "Utilities", "#4a86cf,#1c4f8c", "Sc", "#fff", "The GNOME Project", "4.3", "Scan photos and papers with a scanner, and save them as a PDF.", "org.gnome.SimpleScan", "simple-scan"],
    ["geogebra", "GeoGebra", "Education", "#6557d2,#9999ff", "GG", "#fff", "GeoGebra", "4.5", "Graphs, geometry and algebra for school.", "org.geogebra.GeoGebra", "geogebra"],
    ["scratch", "Scratch", "Education", "#ffab19,#cf8b17", "Sc", "#fff", "MIT Media Lab", "4.6", "Learn to code by making games and stories with blocks.", "edu.mit.Scratch", "scratch"],
    ["stellarium", "Stellarium", "Education", "#1e3a8a,#0b1026", "St", "#fff", "Stellarium", "4.7", "The night sky on your screen: stars, planets and constellations from anywhere on Earth.", "org.stellarium.Stellarium", "stellarium"],
  ];
  // apps above that also have a real app on Flathub (the real app is used on the Nebulux OS USB)
  const ALSO = { spotify: ["com.spotify.Client", "spotify"], discord: ["com.discordapp.Discord", "discord"], zoom: ["us.zoom.Zoom", "zoom"], slack: ["com.slack.Slack", "slack"], telegram: ["org.telegram.desktop", "telegramdesktop"] };
  NX.webApps = [];
  for (const [id, name, url, category, cols, text, fg, publisher, rating, desc] of L) {
    NX.webApps.push(id);
    // its own logo, shipped in img/logos (system/get-logos.sh): the real app's icon when there is one, otherwise the website's own icon on a white tile
    const logo = (ALSO[id] ? "|f:" : "|w:") + id;
    NX.apps[id] = { name, url, category, rating, publisher, webapp: true, size: "Online app", desc, icon: "brand:" + cols + ":" + text + ":" + fg + logo };
    if (id === "mcclassic") NX.apps[id].icon = "mcclassic"; // drawn sharp in icons.js (4.8.3)
    if (ALSO[id]) NX.apps[id].native = { flatpak: ALSO[id][0], wm: ALSO[id][1] };
  }
  // a website's app page also shows the real apps that do the same job on this PC
  NX.realFor = { whatsapp: ["whatsappapp"], teams: ["teamsapp", "zoom"], m365: ["onlyoffice", "libreoffice"], word: ["onlyoffice", "libreoffice"], excel: ["onlyoffice", "libreoffice"], powerpoint: ["onlyoffice", "libreoffice"], gdocs: ["onlyoffice", "libreoffice"], gsheets: ["onlyoffice", "libreoffice"], gslides: ["onlyoffice", "libreoffice"],
    outlook: ["thunderbird"], gmail: ["thunderbird"], gcalendar: ["thunderbird"], onedrive: ["dropbox"], gdrive: ["dropbox"], notion: ["obsidian", "todoist"], trello: ["todoist", "obsidian"], canva: ["inkscape", "gimp"], figma: ["inkscape"], photopea: ["gimp", "krita"], capcut: ["kdenlive"], gphotos: ["darktable"], xboxcloud: ["greenlight", "steam"], mcclassic: ["minecraft"], poki: ["supertuxkart", "steam"], netflix: ["plex"], tubi: ["plex"] };
  NX.apps.wine = { name: "Windows programs", category: "Utilities", rating: "4.4", publisher: "Wine, from WineHQ", size: "About 1 GB to download", native: { flatpak: "org.winehq.Wine", wm: "xw-none" }, icon: "fexe", desc: "Opens Windows programs (.exe and .msi files) with Wine, a free app. Install it, then double-click a program in File Explorer. Many programs work, but not all of them." };
  // how much each real app downloads, in MB (from Flathub; the first app also brings shared parts)
  const MB = Object.fromEntries("spotify:153 discord:241 telegram:121 zoom:297 slack:228 steam:34 minecraft:34 vlc:55 obs:214 gimp:98 krita:257 blender:485 libreoffice:320 firefox:127 chrome:154 vscode:259 signal:150 audacity:46 edge:206 thunderbird:129 onlyoffice:397 obsidian:227 todoist:117 githubdesktop:174 postman:220 calibre:351 dropbox:85 kdenlive:105 inkscape:94 handbrake:42 darktable:79 musescore:104 lmms:46 freecad:361 cura:350 godot:85 heroic:309 lutris:319 roblox:14 greenlight:332 retroarch:397 supertuxkart:707 plex:144 whatsappapp:138 teamsapp:140 viber:145 bitwarden:205 onepassword:235 remmina:13 rustdesk:36 brave:226 opera:194 scanner:19 geogebra:109 scratch:237 stellarium:462".split(" ").map((x) => x.split(":")));
  for (const id of Object.keys(ALSO)) NX.apps[id].realSize = MB[id] + " MB to download";
  for (const [id, name, category, cols, text, fg, publisher, rating, desc, flatpak, wm] of NATIVE)
    NX.apps[id] = { name, category, rating, publisher, desc, native: { flatpak, wm }, size: MB[id] ? MB[id] + " MB to download" : "App", icon: "brand:" + cols + ":" + text + ":" + fg + "|f:" + id };
})();
