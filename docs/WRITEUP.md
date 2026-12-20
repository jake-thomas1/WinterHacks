# Clear Air Window

*Pick a smog-safe time and ground for cricket practice, and see how far to trust the answer.*

**Try it:** <https://main.d2xja52nvbwulp.amplifyapp.com> (a recorded real smog episode; add `?live=1` for today's Delhi data).

## Idea and impact

Every December, Delhi's air can swing from "satisfactory" to "very poor" within a few hours. For a
college cricket captain, that turns one question into a daily headache: **do we practise today, and
where?** Air-quality apps show the nearest monitor's number. But the nearest monitor may be 10 km
away, or it may have stopped reporting three hours ago. A single number hides that.

Clear Air Window gives the captain one clear answer: *"Today 1:30–3:00 pm, North Ground: 58% chance
the air stays under the safe limit for the whole session, confidence B."* Behind it, every number
shows **how fresh and how close its source is**. One tap sends the plan to the squad's WhatsApp group
or adds it to their calendars with a reminder.

It's built for this season: winter smog sits under a lid of warm air that usually lifts in the early
afternoon, and the app shows that "mixing height" under every forecast. The same approach works for
any outdoor team or school sports day in a smoggy city.

## The hard part, and how we solved it

The challenge card asked: *how do you compare a ground with a monitor next door to one with only a
distant reading from hours ago?* Our answer is to treat every source as evidence with a known
reliability:

- **Combine, don't pick.** For each ground we fuse every monitor within 25 km with the CAMS forecast
  model (bias-corrected against recent readings). Each source is weighted by distance, age, sensor
  quality (reference monitor vs low-cost sensor, with the US EPA humidity correction) and whether the
  wind blows from it towards the ground.
- **Shift stale data, don't discard it.** An old reading is moved forward by the model's trend.
- **Report a range and a grade.** The result is a median, an 80% range that widens when evidence is
  weak, and a confidence grade A–D with a plain-English reason ("based mostly on a station 324 m away
  that reported 2 h ago").
- **Decide by chance of safe air.** Practice windows are ranked by the probability PM2.5 stays under
  60 µg/m³ for the whole session, times daylight, comfort and fog.

We checked it honestly: hiding each real Delhi monitor in turn and predicting it from the rest, our
80% range contained the truth **80%** of the time now and **77–79%** up to six hours ahead (our first
guess: 38%). Typical error was **36 µg/m³**, against 58 for the forecast model alone.

## Built on AWS

The whole product is defined in one TypeScript repository with **AWS Amplify Gen 2**, and a push to
`main` deploys both the site and the backend.

- **Amazon EventBridge** rules run ingestion every 15 minutes (monitors) and hourly (forecast). A
  **custom event bus** carries `airdata.ingested` and `windows.updated`, so recomputing and future
  features such as alerts are decoupled from collection.
- **AWS Lambda** runs four small functions: two ingesters (OpenAQ and Open-Meteo), `compute-windows`
  (our estimator) and the API resolver.
- **Amazon DynamoDB** holds a single time-series table. Readings are keyed by the time *the station
  reported them*, never the ingest time, and expire after 14 days via TTL.
- **AWS AppSync** with **Amazon Cognito** guest access serves the latest snapshot to anyone without
  sign-up or API keys in the browser.
- **AWS Amplify Hosting** builds and serves the web app.

The browser runs the same estimator package as the Lambda, so live and demo can't disagree. Every
external call has timeouts, retries and a fallback: if the monitor feed fails, the app says so and
drops to model-only, grade D. It costs about a dollar a month.

## Design and usability

The home screen answers the question in one card. Every number has a unit, an AQI colour and a "last
reported" age; every grade and range has a plain-English ⓘ explainer, and a three-step guide greets
first-time users. It's built for a phone at the ground: large tap targets, high contrast, and colour is
never the only signal. When the air is bad everywhere, the app offers a least-bad option with
lighter-session advice instead of an empty screen. Health wording stays general and links to official
CPCB and US EPA guidance.

## Execution

The core loop works end to end on real data:
- a recorded real Delhi smog episode (13–19 Nov 2026, 64 monitors) for the demo
- live Delhi data from the deployed AWS pipeline via `?live=1` (<https://main.d2xja52nvbwulp.amplifyapp.com/?live=1>)
- 47 automated tests covering the estimator, backend pipeline and share features
- an offline dry run of the full AWS pipeline on live data
- every feature checked in a real browser at phone size

We cut what wasn't solid: email alerts and an AI assistant stayed off the screen rather than shipping
half-built.

## Limits

Ground coordinates are realistic placeholders positioned against Delhi's real monitor network, not
our real campus. Parameters were tuned on one week of data. Beyond about six hours, estimates lean on
the forecast model, so tomorrow's grades are usually C or D, and the app says so. It is general
information, not medical advice.
