// Let the browser own visibility and the user-gesture requirement. The action
// shortcut and toolbar button use the same native toggle, without tracking a
// second, potentially stale copy of whether the sidebar is open.
function configureSidebar() {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
}

chrome.runtime.onInstalled.addListener(configureSidebar);
chrome.runtime.onStartup.addListener(configureSidebar);
configureSidebar();
