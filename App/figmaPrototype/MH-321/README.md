# MH-321 · Employee homepage

The selected desktop design puts **Nuova prenotazione** next to the upcoming service. The four tiles below open bookings, time slots, weekly schedule copy, and menus.

![Desktop preview of the employee homepage](homepage.svg)

## Open in Figma Desktop

1. Download this folder and open a blank Figma Design file or page.
2. Select **Plugins → Development → Import plugin from manifest** and choose [manifest.json](manifest.json).
3. Run **Mountain Hut · MH-321** and select **Present**. The plugin adds an editable homepage and seven destination frames to the current page. Each destination links back to the homepage.

The prototype uses sample data. The destination frames show the first screen of each flow.

| Homepage element | Existing route |
| --- | --- |
| Nuova prenotazione | `/staff/reserve` |
| Prossimo servizio · Vedi occupazione | `/staff/occupancy` |
| Prenotazioni | `/staff/bookings` |
| Fasce orarie | `/staff/slots` |
| Copia settimana | `/staff/slots?mode=copy` |
| Menu | `/staff/menus` |
| Account | `/change-password` |
