# My Train

Personal phone web app for NJ Transit trains: upcoming trains for saved routes, any date and time, every stop, current stop and stops left.

- Data: NJ Transit rail GTFS (`rail_data.zip`), trimmed by `tools/extract.py` to the Northeast Corridor plus every train serving New York Penn and Secaucus
- Refresh: `.github/workflows/refresh.yml` runs every Monday and commits `data.json` only when the timetable changes
- Offline: service worker caches the app and timetable
- Not an official NJ Transit app. Scheduled times, not live

Data source: NJ Transit developer data, used under the NJ Transit developer terms.
