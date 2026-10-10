---
name: Vehicle currency display
description: How the selected vehicle currency affects historical maintenance and fuel costs.
---

Use the selected vehicle currency when displaying fuel and maintenance history, overview activity, and cost statistics. Changing the setting changes the displayed currency label only; it does not convert the stored numeric amounts or rewrite historical transaction values. Do not imply foreign-exchange conversion unless conversion is explicitly implemented.

**Why:** The currency setting is the logbook currency, and no exchange-rate conversion is part of this app. Historical rows can retain an earlier currency marker, which must not override the currently selected display currency.

**How to apply:** Format car-level history and statistics with the active vehicle's currency. If exchange-rate conversion is requested later, clarify and implement it separately from the display setting.
