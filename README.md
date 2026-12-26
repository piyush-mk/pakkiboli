# Pakkiboli

A voice-first wage record for India's daily-wage workers.

> Work in progress, being built for the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon) (25 to 30 December 2026).

## The problem

Much of India's daily-wage work runs on spoken agreements. When wages are delayed, cut or never paid, workers often have little to show for the days they worked.

- Wage agreements are commonly unwritten, and receipts, attendance registers and written accounts are often missing. ([India Exclusion Report, Aajeevika Bureau](https://aajeevika.org/wp-content/uploads/2023/10/India-Exclusion-Report_Protection-of-Wages.pdf))
- Workers seeking unpaid wages are asked for proof, such as photos of an attendance register, that many don't have. ([People's Archive of Rural India](https://ruralindiaonline.org/article/migrantsdont-lose-that-number))

## Try it

**https://pakkiboli.vercel.app** (works on a phone or a laptop, no login)

Pick a language, answer a few questions about the job, then tap the mic and say what happened today. For example, in Hindi: "Aaj poora din kaam kiya, do sau rupaye mile."

Languages: Odia, Hindi, Bengali, Telugu, Marathi and English.

## How it works

1. **Speak.** The worker says what happened in their own words. Saaras turns it into text, with the time of every word.
2. **Understand.** Sarvam 105B picks out the day, overtime and money. Our own code, not the model, works out dates and totals.
3. **Hear it back.** Bulbul reads the entry aloud. Nothing is saved until the worker says a clear yes, which Sarvam Prism checks.
4. **Keep it.** Entries are only ever added. A correction is a new entry, and each one is chained to the one before, so a quiet change shows up.

Every amount stays linked to the seconds of the recording it came from. Pakkiboli keeps a record; it doesn't decide who is right.

## Built with Sarvam

| Product | Used for |
|---|---|
| Saaras v4 | Speech to text with word timings |
| Sarvam 105B | Finding the facts in what was said |
| Sarvam Prism | Telling a clear yes from a no, a change or something unclear |
| Bulbul v4 Flash | Reading entries back aloud |
| Token Factory (Gemma) | Backup when 105B is busy or returns nothing usable |

## Setup

You need Node.js 22 or newer and a [Sarvam API key](https://indus.sarvam.ai/key-management).

```sh
git clone https://github.com/piyush-mk/pakkiboli.git
cd pakkiboli
npm install
cp .env.example .env   # then add your key as SARVAM_API_KEY
npm run dev
```

Open http://localhost:3210. Without a database address the app keeps its data in `.data/`, so there is nothing else to install.

Run the tests with `npm test`. They use a stand-in for Sarvam, so they pass without a key.

To put it online, set `SARVAM_API_KEY` and `DATABASE_URL` (Postgres), then run `npm run db:setup` once to create the tables.

## Status

The live app is ahead of this repo. The worker's app is here. The contractor's link and the printable record come in the next pull request.
