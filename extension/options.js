const form = document.getElementById("form");
const server = document.getElementById("server");
const token = document.getElementById("token");
const status = document.getElementById("status");
const now = document.getElementById("now");

function show(result) {
  if (!result) {
    status.textContent = "";
    status.className = "";
    return;
  }
  const when = result.at
    ? new Date(result.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : "";
  status.textContent = result.ok
    ? `Synced ${result.count} bookmarks${when ? `, ${when}` : ""}.`
    : result.error;
  status.className = result.ok ? "ok" : "bad";
}

async function run() {
  now.disabled = true;
  status.textContent = "Syncing…";
  status.className = "";
  show(await chrome.runtime.sendMessage("sync"));
  now.disabled = false;
}

chrome.storage.sync.get(["server", "token"]).then((saved) => {
  server.value = saved.server ?? "";
  token.value = saved.token ?? "";
});

chrome.storage.local.get("last").then(({ last }) => show(last));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  let origin;
  try {
    origin = new URL(server.value.trim()).origin;
  } catch {
    show({ ok: false, error: "That address doesn't look right." });
    return;
  }
  const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
  if (!granted) {
    show({ ok: false, error: "Chrome needs permission to reach that address." });
    return;
  }
  await chrome.storage.sync.set({ server: origin, token: token.value.trim() });
  server.value = origin;
  await run();
});

now.addEventListener("click", run);
