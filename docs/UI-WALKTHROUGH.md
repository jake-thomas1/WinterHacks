# Clear Air Window — how the app works on screen

Clear Air Window is a cricket practice planner for a college team in Delhi. A captain opens the app to decide which ground to use and when to practise over the next two days. The app combines air-quality forecasts with monitor readings, then shows a recommendation, alternatives when available, and the evidence behind each ground's estimate.

Open the [hosted demo](https://main.d2xja52nvbwulp.amplifyapp.com/) or the [local preview](http://localhost:5173/) if the dev server is running. This walkthrough follows the current local app. Values in the examples change when you move the demo clock or simulate a monitor outage.

## First visit and navigation

The app opens on **Today**. The interface uses a dark navy background, lighter navy cards, pale text, and coloured badges. Content sits in a single centred column. The header shows the app icon, **Clear Air Window**, and the subtitle **Smog-aware cricket practice planner**.

On the first visit to Today, a centred **A quick guide** dialog dims the page. It has three steps about finding the recommended time and ground, reading the shaded forecast band, and checking monitor distance and freshness. **Next** advances the guide, and **Done** closes the final step. **Skip** or **Escape** closes it from any step. The browser remembers dismissal.

| Header control | What happens |
| --- | --- |
| App icon and name | Returns to Today. |
| **Today** | Opens the plan, forecast, ground cards, and monitor list. |
| **Accuracy** | Opens the recorded evaluation and the in-browser test. |
| **How it works** | Opens the explanation of the estimation method and AWS pipeline. |
| **India AQI / US AQI** | Switches the scale used for AQI values, category labels, and colours. The PM2.5 measurements and forecast chart use µg/m³ in either mode. |
| **Demo / Live** pill | Shows which data is being used. Open the live URL to request live data. |

The ground detail page is reached through **Ground details** on a ground card. The footer contains a note about estimated air quality, official guidance, and data-source links.

## Today

### 1. Demo replay clock

The first card says **Replaying recorded data** and shows a date and time in IST. The default snapshot opens on Sunday, 15 November at 1:00 pm. The app treats the displayed time as “now” for the demo. The selected time controls which readings are available, how old they are, and where the next 48 hours begin.

- Drag **Replay time** to move through the recorded episode in 30-minute steps.
- Press **−3h** or **+3h** to jump three hours.
- **Back to demo start** appears after moving away from the preset time and returns the clock to that preset.

Changing replay time can change the recommended ground, the forecast, and the monitor freshness labels. The chart's hover readout and ground selector leave the replay time where it is.

### 2. Practice recommendation

The main card opens with **Best time and ground to practise**, a large time range, and an underlined ground name. In the default local replay, the card showed **Today 1:30–3:00 pm**, **North Ground**, **58%**, and **Confidence B**. The sentence beneath gave the expected PM2.5, a higher plausible value, and the threshold used by the app.

- **Ground name** selects that ground in the forecast and scrolls down to the chart.
- The **i** next to the percentage explains the estimated chance of staying below the threshold for the entire session. The **i** next to the grade explains the evidence for that confidence level. An info popover closes when you press the button again, click outside, or press Escape.
- **Send to squad on WhatsApp** opens WhatsApp with a prepared message containing the time, ground, and air-quality estimate. In demo mode the message identifies the replayed data.
- **Add to calendar** downloads an event file for the practice window with a reminder 45 minutes before the session.
- **Copy message** puts the share text on the clipboard and briefly displays **Copied** on success.
- **Other good windows** appears when alternatives are available. Each row shows the ground, time, probability, and grade. Selecting a row focuses that ground's chart. The share actions remain tied to the main recommendation.

The card also has two other layouts. **No clearly safe window** gives the least-bad option, its probability and grade, and a link to official guidance. The ground name still jumps to its chart. The share actions are absent in that state. **No forecast available** displays a short explanation when the app has no estimate to show. A separate amber banner can appear above the recommendation when nearby monitors have gone quiet and estimates rely on the forecast model.

### 3. Next 48 hours

Three pill buttons select **North Ground**, **West Ground**, or **Outer Ground**. The active pill is lighter. Switching grounds redraws the plot and its recommended-window shading. This is a way to compare forecasts while keeping the main recommendation visible on the same page.

The chart shows time along the bottom and PM2.5 in µg/m³ on a logarithmic vertical scale. A line shows the best estimate. The shaded **80% range** around it shows plausible values at each point, with a wider band indicating greater uncertainty. Green shading marks recommended periods for this ground, dark shading marks night, and a dashed line marks the PM2.5 threshold.

Move the chart cursor to a time to see the day and time, estimated PM2.5, likely range, chance of being below the threshold at that point, and confidence grade. This point-in-time probability answers a different question from the main card's whole-session probability.

Directly beneath the chart, **Mixing height** uses a thin colour strip aligned to the same time axis. The readout shows the selected time, height in metres, and mixing description. Moving across the chart updates that readout. Moving directly over the strip also lets you inspect it. The legend goes from slate for low mixing height to pale cyan for high mixing height, with hatching for missing data. The text below explains how winter conditions can trap pollution near the ground.

### 4. The three ground cards

Each card shows the ground name, confidence grade, **Air right now (estimate)**, PM2.5, an AQI pill, the likely range, and the chance of being below the threshold right now. It also shows the nearest monitor, distance, and a **last reported** chip when a monitor is available. The selected forecast ground has a brighter outline.

| Control | What happens |
| --- | --- |
| **What this estimate is based on** | Expands or collapses a list of up to four contributing sources. Each entry shows its share of the estimate and a short reason. |
| **Show 48-hour forecast / Showing forecast** | Selects the ground and scrolls back up to the chart. |
| **Simulate: [monitor] goes quiet** | Simulates losing recent reports from the leading contributing station. The app recalculates estimates, confidence, and recommendations. The effect can appear on more than one ground. |
| **Restore [monitor]** | Clears that nearby monitor's simulated outage and recalculates. |
| **Ground details** | Opens the dedicated page for the ground. |

### 5. Monitors behind these estimates

The final section shows how many nearby monitors reported in the last 12 hours. The list surfaces monitors used in estimates, the nearest monitors, and any simulated-quiet monitors. A row shows the station name, distance from its nearest ground, reference monitor or low-cost sensor, PM2.5 and AQI category when available, and how recently it reported. Use the ground cards or ground detail page to run the outage simulation.

![Today dashboard reference](img/home.png)

## Ground details

Open this page using **Ground details** on any Today card. It keeps the shared header and the replay clock in demo mode. **← Back to today's plan** returns to Today.

1. **Ground summary.** The top card shows the ground name, confidence badge and explanation, current PM2.5 estimate, AQI pill, likely range, and chance of being below the threshold right now. A smaller **Best window here** panel names this ground's best qualifying window and explains why it ranked there, or shows that none qualify in the next 48 hours.
2. **What this estimate is based on.** The full breakdown is already visible. Each contributing source has a percentage bar, PM2.5 value, and explanation. Monitor contributions use blue bars and the forecast model uses grey. A **time-shifted** chip identifies an older reading adjusted using the model's trend.
3. **Monitors around [ground].** A square map centres on the ground with a north marker and rings at 2, 5, and 10 km. Dots show monitors within 12 km by distance and direction. Bigger dots have more weight, faded dots have no current weight, and a dashed outline identifies low-cost sensors. Green, yellow, and orange indicate increasing reading age. Purple marks simulated quiet. Hovering over a marker can show its name, distance, age, and contribution in a browser tooltip. The map has a fixed view.
4. **Next 48 hours at [ground].** The same forecast chart and mixing-height strip as Today, focused on this ground. Use the chart cursor to inspect times.
5. **Nearby monitors.** The list shows up to 12 monitors within 15 km, closest first. Rows give distance, compass direction, sensor type, contribution or **not used**, PM2.5 and AQI when available, and freshness. **Make quiet** appears for a contributing monitor. A simulated row shows **Restore**. The evidence bars, map, and forecast reflect the recalculated state.

![Ground evidence reference](img/ground-evidence.png)

![Ground monitor map reference](img/ground-map.png)

## Accuracy

Open **Accuracy** from the top navigation. The first card, **How accurate are we?**, explains the test in plain language. The app hides a real monitor's reading, estimates it using other sources, and compares its estimate with what the monitor measured during the recorded Delhi episode.

- Two large figures summarise the tuned estimator's results for the current-time test. About **80%** of held-out readings fell within the likely range, and typical error was **36 µg/m³**, compared with **58 µg/m³** for the forecast model alone.
- **Does the range catch the truth 80% of the time?** shows horizontal bars for the tuned estimator, the original hand-set version, and the forecast model. Each has rows for **Right now**, **3 hours ahead**, and **6 hours ahead**. A yellow marker shows the 80% target.
- **Typical error** presents those methods and forecast horizons in a comparison table.
- **Run the test** runs an evaluation using the recorded data in the browser. The button becomes disabled and reads **Running…**. A successful run adds a **Your run** result with elapsed time, coverage bars, and typical errors. If the data fails to load, the page displays a reload message.
- **Limits, honestly** explains that the same week was used for tuning, locations near monitors are easier to estimate, and longer forecasts rely more on the model.

## How it works

Open **How it works** from the top navigation. This is a reading page. The opening section explains how the estimator starts with a forecast, weighs station reports using factors such as freshness and distance, and expresses uncertainty in the result. **Built on AWS** walks through how incoming data reaches the estimator and the web app. **Why each service** explains the backend responsibilities. The page has no replay slider, forecast ground selector, or test button.

## Live data and presentation mode

- [Live mode](https://main.d2xja52nvbwulp.amplifyapp.com/?live=1) requests current data. When available, the status card shows when the forecast was computed and says it refreshes every 15 minutes. Warnings can appear for an old update or a data-feed issue. If live data cannot be loaded, a message explains the fallback to the recorded demo.
- [Presentation mode](https://main.d2xja52nvbwulp.amplifyapp.com/?video=1) enlarges dashboard text and shows a short caption for each scripted step. Press **Right Arrow** to advance through the recommendation, forecast uncertainty, Outer Ground's distant readings, North Ground's simulated outage, and restoration. The normal navigation, AQI selector, share actions, onboarding, and editable replay controls are hidden in this mode.

## A walkthrough to reproduce the main states

1. Open Today in a fresh browser session and advance through the first-run guide.
2. Note the recommended time, ground, percentage, and grade. Open the two **i** buttons to see the explanations in context.
3. Press **+3h**, inspect the updated recommendation, then use **Back to demo start**.
4. Switch to **Outer Ground** above the chart and compare its range with **North Ground**. Move across the chart and the mixing-height strip.
5. Open **Ground details** for North Ground and inspect the evidence bars and map. Use **Make quiet** on a contributing monitor. Return to Today to see whether the recommendation changed, then restore the monitor.
6. Open **Accuracy**, use **Run the test**, and compare the resulting section with the precomputed charts above it. Open **How it works** to see the explanatory page.
