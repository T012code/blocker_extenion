# Privacy Policy for Layo's Advanced Blocker

Last updated: 31 December 2026

Layo's Advanced Blocker is a browser extension for Microsoft Edge and Google Chrome that blocks ads, trackers and dangerous websites. This policy explains what the extension does with your information. The short version is that it collects nothing and sends nothing anywhere.

## What we collect

Nothing. The extension does not collect, store on any server, sell, share or transfer any personal information or browsing data. There is no account, no analytics, no crash reporting and no tracking of any kind. The extension has no servers, so there is nowhere for your data to go.

## What stays on your device

To work, the extension keeps a few things in your browser's own extension storage, on your computer only:

- Your settings (which protections are switched on or off)
- The sites you've marked as trusted, where blocking is turned off
- The page elements you chose to hide with "Hide an element", saved per website
- A count of blocked pop-ups for each open tab, which is deleted when the browser closes

This information never leaves your device. You can view it in the extension's settings page, export it to a file yourself, or delete all of it with "Reset everything". Uninstalling the extension removes it completely.

## How blocking works

Ad and tracker blocking uses the browser's built-in request filtering. The browser compares each web request against the block lists that ship inside the extension and stops the ones that match. The extension does not read, record or send the addresses you visit. The block lists are only updated when the extension itself is updated through the store. The extension never downloads lists or anything else from the internet while you browse.

## Why the extension asks for its permissions

- **Read and change data on all websites**: needed to block ads and trackers on every site, hide leftover ad spaces, remove YouTube ads and stop pop-up and click-hijacking ads. The extension changes pages only to remove ads. It does not read or collect page content.
- **Block content on any page** (declarativeNetRequest) and **see which requests were blocked** (declarativeNetRequestFeedback): used to block requests and to show the "blocked on this page" count in the toolbar. The count is worked out on your device and is never sent anywhere.
- **Storage**: saves your settings on your device.
- **Scripting**: applies ad hiding to pages and runs the "Hide an element" tool when you ask for it.
- **Web navigation**: detects pop-up ad tabs that a page opens so they can be closed straight away.
- **Privacy**: changes the browser privacy settings you switch on in the extension (WebRTC IP leak protection, hyperlink auditing, third-party cookies, network prediction).
- **Context menus**: adds "Hide an element on this page" to the right-click menu.

## Children's privacy

The extension collects no information from anyone, including children under 13.

## Changes to this policy

If this policy changes, the new version will be published at this address with a new "Last updated" date. Because the extension collects no data, any change will never make it start collecting your data without your clear agreement first.

## Contact

Questions about this policy can be raised on the project's GitHub page: https://github.com/T012code/blocker_extenion/issues
