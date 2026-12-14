# i Bookmarks for Chrome

Sends your Chrome bookmarks to the Bookmarks page in i. It syncs on install, whenever a bookmark is added, renamed, moved or deleted, and once an hour. Folders become categories. The sync is one-way: Chrome is the source, and the Chrome bookmarks in i are replaced on every sync. Bookmarks you add in i yourself are never touched.

## Set up

1. Put a long random value in `BOOKMARKS_TOKEN` on the server (for example `openssl rand -hex 32`) and restart i.
2. Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick this `extension` folder.
3. The options page opens. Enter the address of i and the token, then **Save and sync**. Chrome asks for permission to reach that address once.

Click the extension icon any time to see the last sync or to sync again.
