const DELAY = 2000;
let timer = null;

async function saved() {
  const local = await chrome.storage.local.get(["server", "token"]);
  if (local.token) return local;
  const synced = await chrome.storage.sync.get(["server", "token"]);
  if (!synced.token) return local;
  await chrome.storage.local.set({ server: synced.server, token: synced.token });
  await chrome.storage.sync.remove(["server", "token"]);
  return synced;
}

async function settings() {
  const { server, token } = await saved();
  return server && token ? { server: server.replace(/\/+$/, ""), token } : null;
}

async function sync() {
  const config = await settings();
  if (!config) return { ok: false, error: "Add your i address and token first." };
  let result;
  try {
    const tree = await chrome.bookmarks.getTree();
    const response = await fetch(`${config.server}/api/v1/bookmarks/chrome`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.token}`,
      },
      body: JSON.stringify({ tree }),
    });
    const body = await response.json().catch(() => ({}));
    result = response.ok
      ? { ok: true, count: body.count }
      : { ok: false, error: body.error || `The server answered ${response.status}.` };
  } catch {
    result = { ok: false, error: "Could not reach i." };
  }
  result.at = new Date().toISOString();
  await chrome.storage.local.set({ last: result });
  return result;
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(sync, DELAY);
}

for (const event of [
  chrome.bookmarks.onCreated,
  chrome.bookmarks.onRemoved,
  chrome.bookmarks.onChanged,
  chrome.bookmarks.onMoved,
  chrome.bookmarks.onChildrenReordered,
  chrome.bookmarks.onImportEnded,
]) {
  event.addListener(schedule);
}

chrome.runtime.onInstalled.addListener((details) => {
  chrome.alarms.create("sync", { periodInMinutes: 60 });
  if (details.reason === "install") chrome.runtime.openOptionsPage();
  schedule();
});

chrome.runtime.onStartup.addListener(schedule);

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "sync") sync();
});

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message === "settings") {
    saved().then(reply);
    return true;
  }
  if (message !== "sync") return false;
  sync().then(reply);
  return true;
});
