# AI Learning Layer

> **Make every AI prompt a better prompt.**

AI Learning Layer is a browser extension designed to improve the prompts you write before they reach an AI assistant. It works as a layer between you and supported AI websites: write your request as usual, let the extension refine it, and then send the improved prompt to the AI website you are already using.

**Project status: Pre-release — not yet published.**  
This project is currently intended for local development and testing. Features and behaviour may change before a public release.

---

## Why AI Learning Layer?

Getting a useful answer from an AI tool often depends on how clearly the request is written. People may know what they want but leave out context, constraints, examples, or the format they expect.

AI Learning Layer aims to help bridge that gap. Instead of asking users to learn complicated prompt-writing techniques, it can improve a prompt automatically when they submit it on a supported AI website.

### The idea in one minute

1. Open a supported AI website.
2. Type your prompt normally.
3. AI Learning Layer sends the prompt to its enhancement service.
4. The service returns a clearer, more structured version of the prompt.
5. The extension places the improved prompt into the website's composer and submits it.
6. The AI website—not AI Learning Layer—generates the final answer.

The goal is to improve the question, while keeping the AI assistant and conversation experience you already use.

---

## Supported websites

The current development build is designed for:

- ChatGPT
- Google Gemini
- Claude

Support is being developed and tested site by site. Website interface changes may affect composer detection or submission, so compatibility should be verified against the current build.

AI Learning Layer is not intended to change prompts on unrelated websites such as Gmail, YouTube, or Google Search.

---

## How it works

```text
You type a prompt on a supported AI website
                    |
                    v
       Extension detects submission
                    |
                    v
       Local backend receives prompt
                    |
                    v
       Prompt enhancement pipeline
                    |
                    v
       Improved prompt returned
                    |
                    v
       Extension updates the website composer
                    |
                    v
       Supported AI website generates the answer
```

### Two separate roles

- **Prompt enhancement:** The connected account/integration used by the Universal Agent backend powers the prompt-improvement step.
- **Final answer:** The website currently open in your browser (ChatGPT, Gemini, or Claude) receives the improved prompt and produces the answer.

AI Learning Layer is not designed to replace those AI websites or provide a separate chatbot.

---

## Main components

The project is organised into three main parts:

| Component | Responsibility |
|---|---|
| Chrome Extension | Detects supported websites, manages Learning Mode, captures prompts, and updates the website composer. |
| Backend API | Receives prompts and runs the enhancement pipeline. |
| Frontend | Provides the Universal Agent web interface used by the project. |

The repository also contains the learning/prompt-enhancement logic and the website-specific extension adapters.

### Prompt enhancement strategies

The enhancement pipeline has been designed with these strategy names:

- `auto` — choose an approach based on the prompt.
- `coding` — add useful technical context and constraints.
- `study` — make learning requests clearer and more structured.
- `research` — clarify the research objective and expected output.
- `writing` — improve writing requests and output requirements.
- `socratic` — encourage guided, question-led learning.

The available strategies and their exact behaviour may evolve during development.

---

## Current development setup

### Requirements

Install the following before starting:

- Node.js and npm
- Google Chrome or a Chromium-based browser that supports unpacked extensions
- Git (if you are cloning the repository)

Use the package manager and Node.js versions expected by the repository if they are specified in its package files or project documentation.

### 1. Get the project

If you already have the project folder, open a terminal in it. Otherwise, clone the repository using its Git URL:

```bash
git clone <YOUR_REPOSITORY_URL>
cd universal-agent
```

Replace `<YOUR_REPOSITORY_URL>` with the actual repository URL.

### 2. Install backend dependencies

```bash
cd backend
npm install
```

If the backend has an `.env.example` file, copy it to `.env` and fill in the required values. Do not commit API keys, OAuth secrets, access tokens, or other credentials.

### 3. Start the backend

```bash
npm start
```

The current local development configuration has used:

```text
http://localhost:3001
```

Check the backend's environment configuration if your local port is different. If available, check the health endpoint in your browser:

```text
http://localhost:3001/api/health
```

A successful health response indicates that the backend is reachable; it does not by itself prove that prompt enhancement or browser submission works end to end.

### 4. Install frontend dependencies and start the frontend

Open a second terminal from the project root:

```bash
cd frontend
npm install
npm run dev
```

The local Vite development server has used:

```text
http://localhost:5173
```

Use the URL printed by Vite if it chooses a different port.

### 5. Load the Chrome extension

1. Open Chrome.
2. Visit `chrome://extensions`.
3. Turn on **Developer mode**.
4. Select **Load unpacked**.
5. Choose the project's `extension` directory.
6. Confirm that **AI Learning Layer** appears in the extensions list.
7. Pin the extension if you want quick access to its popup.

If the extension is already loaded, use the **Reload** button after changing its files. Reload the supported AI website tab as well so the updated content scripts are injected.

### 6. Connect and enable Learning Mode

1. Make sure the backend is running.
2. Open the extension popup.
3. Complete the available account-connection flow, if prompted.
4. Open ChatGPT, Gemini, or Claude.
5. Switch Learning Mode on.
6. Try a short, non-sensitive test prompt.

The exact popup labels may change as the interface is developed.

---

## How to test the app

The project is not published yet, so testing is performed locally with the unpacked extension and the local backend.

### Basic manual test

Run the backend, frontend, and extension using the steps above. Then test the following:

| Test | What to do | Expected behaviour |
|---|---|---|
| Backend availability | Open the backend health endpoint. | The backend responds successfully. |
| Extension installation | Open `chrome://extensions`. | AI Learning Layer is listed without a manifest error. |
| Website detection | Open ChatGPT, Gemini, and Claude one at a time. | The popup identifies the supported website. |
| Learning Mode off | Turn Learning Mode off and submit a normal prompt. | The website behaves normally; the prompt is not enhanced. |
| Learning Mode on | Turn Learning Mode on and submit a test prompt. | The extension requests an enhancement from the backend. |
| Prompt replacement | Inspect the prompt in the website composer after enhancement. | The enhanced text—not the original text—is present. |
| Final submission | Check the message that appears in the conversation. | The submitted user message matches the enhanced prompt. |
| Unsupported website | Open an unrelated website. | The extension does not interfere with its input fields. |
| Keyboard behaviour | Use Shift+Enter in a supported composer. | A new line is inserted rather than triggering submission. |
| Enhancement failure | Temporarily make the backend unavailable and test while Learning Mode is on. | The original prompt should be preserved and should not be silently submitted as if enhancement succeeded. |

### Important end-to-end check

Do not treat a changed composer or a successful API response as proof that the feature works. The most important check is the **actual user message displayed in the AI conversation after submission**.

Compare these three values:

1. The original prompt you typed.
2. The enhanced prompt returned by the backend.
3. The message actually submitted to the AI website.

The third value should match the second value. If the website receives the original prompt, the test has failed even if the extension briefly displayed the enhanced text.

### Useful debugging locations

- **Backend terminal:** Look for API requests and enhancement errors.
- **Extension popup:** Check backend connection, detected website, and Learning Mode status.
- **Website DevTools Console:** Look for logs beginning with `[AI LEARNING LAYER]` and any content-script errors.
- **Extension service worker:** In `chrome://extensions`, open the extension's service-worker inspection link to inspect background errors.

When reporting a bug, include the website, whether Learning Mode was on, the browser console error, and the relevant backend log. Do not share access tokens, API keys, cookies, or private prompts.

---

## Privacy and security principles

The intended design follows these principles:

- Only supported AI websites should be handled by the extension.
- Learning Mode should be switchable on and off.
- When Learning Mode is off, normal website submission should remain unchanged.
- The extension should not need to read or store website login passwords.
- Do not expose API keys, OAuth secrets, or access tokens in source control or screenshots.
- Use HTTPS and review data handling before any public release.

Before publishing, the project should have a clear privacy policy explaining what prompt text is sent to the backend, how it is processed, whether it is stored, and how users can disconnect their account. Do not assume that prompts are never stored unless the backend implementation has been checked and verified.

---

## Known pre-release limitations

This is an unpublished development build. In particular:

- Compatibility with AI websites can change when their composer or page behaviour changes.
- Each website adapter needs independent end-to-end testing.
- A working backend connection does not guarantee that the enhanced prompt is the text ultimately submitted.
- Production hosting, HTTPS configuration, production OAuth callback configuration, and deployment settings are still required before public use.
- Privacy, security, and Chrome Web Store review requirements must be completed before release.

Do not use this README as a claim that the extension is already available in the Chrome Web Store.

---

## Before public release

- [ ] Verify prompt enhancement and final submission on ChatGPT.
- [ ] Verify prompt enhancement and final submission on Gemini.
- [ ] Verify prompt enhancement and final submission on Claude.
- [ ] Confirm Learning Mode off leaves normal submission unchanged.
- [ ] Confirm enhancement failures do not silently submit the original prompt.
- [ ] Test Shift+Enter, duplicate-send prevention, and rapid submissions.
- [ ] Deploy the backend to a stable HTTPS host.
- [ ] Configure production environment variables and OAuth callbacks.
- [ ] Update extension backend URLs and host permissions for production.
- [ ] Review authentication, permissions, and prompt-data handling.
- [ ] Publish a privacy policy and accurate store listing.
- [ ] Test the packaged extension in a clean Chrome profile.
- [ ] Complete Chrome Web Store developer registration and review requirements.

---

## Contributing and feedback

AI Learning Layer is still under development. Bug reports and suggestions are useful, especially when they include reproducible steps and relevant error messages.

Before opening an issue, please remove personal information, prompts containing private data, and all credentials from logs or screenshots.

---

## The vision

AI Learning Layer aims to make better prompting feel natural. You should be able to keep using the AI tools you already know while getting help turning rough requests into clearer instructions—without changing your normal workflow.

**Write naturally. Get a clearer prompt. Let your AI assistant do the rest.**

---

*AI Learning Layer — pre-release development project.*
