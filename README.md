# CodeLens: Visual Dependency Mapping & AI-Powered Code Refactoring

A web tool that reads a JavaScript project, draws how its files depend on each other, lists problems with exact line numbers, estimates what a change could break, and offers advisory AI suggestions.

Stack: React (Vite) + GSAP + Lenis on the front end, Node.js + Express on the back end, MongoDB for saved projects.

## Run it

You need **Node 18 or newer**. MongoDB is needed only for saving projects (see below).

```bash
git clone https://github.com/Waniza-Khan/-CodeLens.git codelens
cd codelens
npm run setup          # installs everything (root, server, client)
cp server/.env.example server/.env     # Windows: copy server\.env.example server\.env
npm run dev            # starts the server (port 5000) and the site (port 5173)
```

Open **http://localhost:5173**.

| What you want | What you need |
|---|---|
| Try the built-in demo, paste code and see errors by line | Nothing else. Works with no database and no AI key |
| Save projects and reopen them later | MongoDB running (default `mongodb://127.0.0.1:27017/codelens`) |
| Real AI suggestions, AI review, screenshot reading | An AI key in `server/.env` (next section) |

The app tells you on screen when MongoDB or AI is not connected.

## Where to put the AI key

Open `server/.env` and fill in these lines. **The key goes only in this file on your own computer.** It is git-ignored, so it never reaches GitHub, and the browser never sees it (all AI calls are made by the server).

```env
AI_PROVIDER=gemini        # anthropic | openai | gemini
AI_API_KEY=paste-your-key-here
AI_MODEL=                 # optional, leave empty for the default
```

| Provider | Where to get a key | Default model used |
|---|---|---|
| `gemini` | Google AI Studio | `gemini-2.0-flash` |
| `openai` | platform.openai.com | `gpt-4o-mini` |
| `anthropic` | console.anthropic.com | `claude-sonnet-5-5` |

Model names change over time. If you see "model was not found", set `AI_MODEL` to a model your key can use. Restart the server after editing `.env`.

**Test your AI connection:** run `npm run ai-check`. It prints your Node version, provider and model, then makes one tiny request and shows the exact reason if it fails.

**Expo fallback:** set `AI_MOCK=true` to run AI in demo mode (simple example answers, no key and no internet). The footer of the site shows whether AI is live, in demo mode or off.

The AI code is in `server/src/services/aiService.js` (one adapter per provider). Settings are read in `server/src/config.js`.

## What it does

- **Issues with lines:** every problem has a file, a line number, a plain explanation and a fix to try. Clicking one opens the code at that line.
- **Checks:** syntax errors, undefined variables, unused imports and variables, `==` instead of `===`, `var`, `eval`, empty `catch`, `console.log`, missing local imports, circular dependencies, and complex functions (measured per function).
- **Constellation graph:** each file is a planet. Size = how many files import it. Colour = worst problem in the file. The number on a planet = its problem count. Red dashed orbits = circular dependency. Zoom, pan, drag and click.
- **Change impact:** pick a file and see the files that import it directly or indirectly.
- **Health score** out of 100 for the whole project.
- **Fix all problems with AI:** one button writes a corrected version of the pasted code (or of a file). CodeLens then re-checks the corrected code with its own analyzer and shows before and after counts, so "no errors" is measured, not promised. You can replace your code with it, copy it, or undo.
- **AI suggestions:** select code, choose clarity / naming / structure, and compare the suggestion beside your original. Nothing is ever changed automatically.
- **Four ways to add code:** paste (checked live as you type), ZIP, several files, or a screenshot (Ctrl+V works).

## Proposal requirements and where they are met

Checked against the proposal "CodeLens: Visual Dependency Mapping & AI-Powered Code Refactoring" (28 November 2026).

| Proposal item | Status | Where |
|---|---|---|
| Obj. 1 / "Project upload": ZIP, check type and size, extract source files safely | Done | `server/src/routes/projects.js` (type and size limit), `services/zipService.js` (path-escape guard, size and file-count limits, skips `node_modules` and similar, never executes code) |
| Obj. 2 / "Dependency extraction": parse JS and JSX; `import`, `require`, string-path dynamic import; resolve relative paths; external packages not drawn | Done | `services/parser.js` (Babel AST), `services/graph.js` |
| Obj. 3 / "Interactive graph": zoom, pan, click for details; node size and colour show connectivity or complexity | Done | `client/src/components/GraphView.jsx` |
| Obj. 4 / "Code quality indicators": fan-in, fan-out, LOC, estimated cyclomatic complexity, flags above thresholds, list of circular dependencies; flags are warnings, not proof | Done | `services/analyzer.js`; thresholds in `server/.env`; Files and Loops tabs |
| Obj. 5 / "Change Impact Analysis": select a file, highlight and list files importing it directly or indirectly; static estimate | Done | `client/src/lib/graph.js`, `GET /api/projects/:id/impact`; the note about static estimates is shown on screen |
| Obj. 6 / "AI-assisted code improvement": select code, suggestions for clarity, naming, structure, shown beside the original with a short explanation; review and test before use | Done | `services/aiService.js`, `client/src/components/Drawer.jsx` (side-by-side diff). Called only from the back end; only selected code is sent |
| Obj. 7 / "Saved analysis": store each project and results in MongoDB, reopen without uploading | Done | `server/src/models/`, "Saved projects" list. See `docs/DATABASE.md` |
| System description: analysis by the system's own code; AI never creates the graph or metrics and never changes files | Done | The analyzer has no AI calls. AI endpoints only return text |
| Technologies: MongoDB, Express, React, Node, AI API, Git/GitHub, Postman | Done | `postman/CodeLens.postman_collection.json` |
| Limitations: JS only, TypeScript excluded, file-level analysis, size limits, runtime imports not detected | Respected for the core | See the next section for extras |
| Deliverables: source code, MongoDB design, final report and presentation | Code and DB design done | `docs/DATABASE.md`. The report and presentation are not part of this repository |

### Extras beyond the proposal

These were added for the expo and are outside the proposal's stated scope. If your teacher marks strictly against the proposal, mention them as extensions.

- Pasting code with live checks, uploading loose files, and reading code from screenshots.
- AI review for non-JavaScript text files (for example Python or HTML). These are reviewed by the AI only, not by static analysis, and the AI can be wrong.
- Per-line issue list and health score.

TypeScript projects are still not supported, as the proposal states.

## Troubleshooting

| Message | What to do |
|---|---|
| "Could not reach the AI service (ETIMEDOUT / ENOTFOUND ...)" | Your internet works for the browser but Node.js is blocked or slow. Turn off VPN, try another network (a phone hotspot works), pause antivirus HTTPS scanning. Run `npm run ai-check` and read the reason. |
| "The AI service rejected the API key" | The key is wrong, has spaces, or belongs to another provider. Check `AI_PROVIDER` matches the key. |
| "The AI model ... was not found" | Set `AI_MODEL` in `server/.env` to a model your key can use. |
| "quota is used up" | Wait a minute or use another key. |
| localhost:5000 shows "Not found" | That is the server. Open http://localhost:5173 for the site. |

## Testing

```bash
npm test          # 39 automated tests (parser, graph, cycles, issues, health score, AI adapters, API)
npm run smoke     # end-to-end check against a RUNNING server and a real MongoDB
```

For API testing in Postman, import `postman/CodeLens.postman_collection.json`, run the server, then run **Upload ZIP** first (it stores the project id for the other requests). Use `sample/demo-project.zip`.

**What has and has not been verified.** The 31 tests pass, including the three AI provider adapters (checked against a fake provider that mimics each API's request and response shape). The interface was run in a real browser and checked on desktop and phone width. These have **not** been run against the real services, so please check them on your machine: a real MongoDB (use `npm run smoke`), a real AI key with each provider, and screenshot reading with real photos of code.

## Project structure

```
server/   Express API, analysis engine, AI service, MongoDB models, tests
client/   React site (hero, scroll story, console, report workspace)
docs/     MongoDB design
postman/  API collection
sample/   demo-project.zip for uploads
```

## Notes on limits

- Only `.js`, `.jsx`, `.mjs`, `.cjs` get static analysis. Dependencies built at runtime or through custom path aliases are not detected, so impact analysis is an estimate.
- A file with a syntax error cannot be read further, so its other checks are skipped until the syntax is fixed.
- Upload limits (ZIP 25 MB, single file 1 MB, image 5 MB, 2000 files) can be changed in `server/.env`.

## AI fix: how the full file is kept

"Fix all problems with AI" asks the model for the whole file between plain markers (no JSON escaping), gives it a large output budget based on file size, and rejects any answer that was cut off, contains a "rest of code" placeholder, or lost a function or class. CodeLens then re-checks the corrected file with its own analyzer. Even when the checker finds nothing, the AI still reads the code for logic bugs. A success (no problems, or a verified fix) shows confetti.
