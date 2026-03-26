// Background script for PicMark extension
chrome.action.onClicked.addListener((tab) => {
  // Capture the visible area of the currently active tab
  chrome.tabs.captureVisibleTab(null, { format: 'png' }, (dataUrl) => {
    // Store the captured image data in local storage
    chrome.storage.local.set({ 'capturedImage': dataUrl }, () => {
      // Open the extension's index.html
      chrome.tabs.create({
        url: chrome.runtime.getURL('index.html?source=extension')
      });
    });
  });
});
