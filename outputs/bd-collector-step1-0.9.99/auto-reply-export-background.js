// Open a local extension page: no chat is passed through messages or sent over the network.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type !== 'BD_AUTO_REPLY_EXPORT_OPEN') return;
  if (sender.id !== chrome.runtime.id) { reply({ ok: false }); return; }
  chrome.tabs.create({ url: chrome.runtime.getURL('auto-reply-export.html') })
    .then(() => reply({ ok: true }), () => reply({ ok: false }));
  return true;
});
