# AI assistant: setup

The assistant answers students about their own courses, deadlines, grades and risk.
It works in two modes and never breaks the page:

| Mode | When | Answers from |
|---|---|---|
| AI | `AI_PROVIDER` and `AI_API_KEY` are set on the server | The provider's model, with the student's data in the prompt |
| Rules | no key, provider error, timeout | Fixed templates filled from the same data |

## Turn the AI on (Render, no code change)

Render → the web service → **Environment** → add:

| Variable | Value |
|---|---|
| `AI_PROVIDER` | `gemini`, `anthropic` or `openai` |
| `AI_API_KEY` | the key from the provider's console |
| `AI_MODEL` | optional; defaults: `gemini-2.5-flash`, `claude-haiku-5-5`, `gpt-4o-mini` |

Save, wait for the redeploy. To turn it off, delete `AI_API_KEY`. The key lives only in Render, never in the repository.

## What leaves the server

First name, course codes and names, current percent and letter, risk level and percent, the top three risk factors, the next eight deadlines.
Not sent: student ID, e-mail, surname, passwords, other students' data.

## Safety rules in the prompt

Answers use only the data block; risk is a signal, not a verdict; short answers in the student's language; off-topic requests are declined; the student's text is treated as data, not instructions.
Limit: 20 messages per 10 minutes per user, 500 characters per message, last 6 turns of history.

## Check

`GET /api/assistant/status` (signed in) returns `{"provider": "gemini"}` when the AI mode is on and `{"provider": null}` otherwise.
