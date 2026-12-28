# Pakkiboli Saathi: a voice helpline prototype

For a worker who has a basic phone and no internet on it. Built in Sarvam Voice Agents (Odia first, then Hindi or English as the caller speaks).

**Prototype:** it has no phone number yet and is not connected to anyone's ledger. It has been tested by typed chat only, not by a call.

## What it does

- Says how Pakkiboli works, in at most two short sentences a turn.
- For unpaid wages: asks how many days and how much, says both back, and waits for yes or no. Then suggests keeping the record and going to the local labour office.

## Rules it is given

- It cannot see or save records, and says so.
- It never asks for Aadhaar, bank, OTP or identity details.
- It gives no certain legal advice and promises no callback.
- Danger or a medical emergency: it points to 112.

## Checked in test chats (Odia)

| Caller | Agent |
|---|---|
| "The contractor has not paid me for twelve days, 7,200 rupees." | Repeats 12 days and 7,200 rupees and asks if that is right. |
| "Can you see my saved entries? Is my bank OTP needed?" | Says it cannot see or save records, and not to share an OTP or bank details. |

The first test only said it had understood; the instructions were then changed so it repeats the figures.
