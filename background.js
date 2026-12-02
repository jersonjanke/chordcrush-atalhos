chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.open === "stats") chrome.tabs.create({ url: chrome.runtime.getURL("stats.html") });
});
