# Pakkiboli

A voice-first wage record for India's daily-wage workers.

> Work in progress, being built for the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon) (25 to 30 December 2026).

## The problem

Much of India's daily-wage work runs on spoken agreements. When wages are delayed, cut or never paid, workers often have little to show for the days they worked.

- Wage agreements are commonly unwritten, and receipts, attendance registers and written accounts are often missing. ([India Exclusion Report, Aajeevika Bureau](https://aajeevika.org/wp-content/uploads/2023/10/India-Exclusion-Report_Protection-of-Wages.pdf))
- Workers seeking unpaid wages are asked for proof, such as photos of an attendance register, that many don't have. ([People's Archive of Rural India](https://ruralindiaonline.org/article/migrantsdont-lose-that-number))

## Try it

**https://pakkiboli.vercel.app** (works on a phone or a laptop, no login)

**Demo video:** https://youtu.be/6HygQdj66rk (a walkthrough of the features; the narration and the voices are computer-made)

Pick a language, answer a few questions about the job, then tap the mic and say what happened today. For example, in Hindi: "Aaj poora din kaam kiya, aadha paisa mila."

Languages: Odia, Hindi, Bengali, Telugu, Marathi, Tamil, Kannada, Malayalam, Gujarati, Punjabi and English.

## What it does

**For the worker**
- Logs full and half days, overtime, wages and advances by voice, including "got half my pay", "all cleared" and "300 more".
- Shows which days are still unpaid, week by week, and answers "which days are pending?" aloud.
- Keeps a separate record for each contractor, with pay changes and money owed from before.
- Reads old days from a photo of a notebook page. Nothing is written until the worker checks each row.
- Records "what happened" in their own words, translated for a helpline, with a second model checking the meaning.
- Opens on a new phone with a secret number, reminds them each evening, and deletes everything if asked.

**For the contractor**
- A private link, no app or login: agree with each day or say what was different. Both versions stay.
- "My workers" lists everyone who sent a link, and attendance can be spoken for the whole crew, then checked before sending.

## How it works

1. **Speak.** The worker says what happened in their own words. Saaras turns it into text, with the time of every word.
2. **Understand.** Sarvam 105B picks out the day, overtime and money. Our own code, not the model, works out dates and totals.
3. **Hear it back.** Sarvam's latest TTS model reads the entry aloud. Nothing is saved until the worker says a clear yes, which Sarvam Prism checks.
4. **Keep it.** Entries are only ever added. A correction is a new entry, and each one is chained to the one before, so a quiet change shows up.

Every amount stays linked to the seconds of the recording it came from. Pakkiboli keeps a record; it doesn't decide who is right.

## Built with Sarvam

| Product | Used for |
|---|---|
| Saaras v4 | Speech to text with word timings |
| Sarvam 105B | Finding the facts in what was said, and translating statements |
| Sarvam Prism | Telling a clear yes from anything else, and checking translations |
| Sarvam's latest TTS model | Reading entries back aloud |
| Sarvam Translate | Turning a translated statement back, so the worker can check it |
| Voice Agents | [A helpline prototype](docs/voice-helpline.md) for workers with basic phones |
| Content Studio | [An Odia dub](https://youtube.com/shorts/elWirWPxke0) of the one-minute walkthrough |
| Cowork | Drafting the [worker's one-page guide](docs/worker-guide.md) |
| Dictate | Clean text of a worker's statement |
| Document AI | Reading a page of an old notebook |
| Token Factory (Gemma) | Backup when 105B is busy or returns nothing usable |

## Setup

You need Node.js 22 or newer and a [Sarvam API key](https://indus.sarvam.ai/key-management).

```sh
git clone https://github.com/piyush-mk/pakkiboli.git
cd pakkiboli
npm install
cp .env.example .env   # then add your key as SARVAM_API_KEY and a voice model as TTS_MODEL
npm run dev
```

Open http://localhost:3210. Without a database address the app keeps its data in `.data/`, so there is nothing else to install.

Run the tests with `npm test`. They use a stand-in for Sarvam, so they pass without a key.

To put it online, set `SARVAM_API_KEY`, `TTS_MODEL` and `DATABASE_URL` (Postgres), then run `npm run db:setup` once to create the tables.

## Status

Built during the hackathon and tested with computer-made voices and pages. Real voices, real handwriting and a native check of the newer languages are still to come. The record isn't a legal ruling.
