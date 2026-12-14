# Rules for this repo (public)

This repo and its GitHub Pages site are public. Before every commit:

- No personal data: no names, addresses, home or work locations, schedules, family details, emails or phone numbers
- No secrets: no API keys, tokens or passwords in any file or commit. The phase 2 NJ Transit key lives only on the server (Cloudflare Worker secret), never in this repo or the page
- User data stays on the phone (localStorage). Never send location, rides or usage anywhere
- No analytics, trackers or third party scripts
- GPS is used only on the phone to snap to the nearest station; coordinates are never stored or sent
- New features that would need personal data go in a separate private app, not here
- Flag any change that touches these rules to the owner before merging
