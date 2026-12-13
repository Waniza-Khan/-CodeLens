# CodeLens MongoDB design

Database: `codelens` (Mongoose models in `server/src/models`). Two collections.

## `projects`
One document per analysed project. Everything the UI needs to reopen a project is stored here.

| Field | Type | Meaning |
|---|---|---|
| `name` | String | Project name shown in the saved list |
| `source` | `zip` \| `files` | How it was uploaded |
| `originalFileName` | String | Uploaded ZIP name |
| `nodes[]` | path, loc, complexity, fanIn, fanOut, flags[], parseError, unresolvedImports[], functions[] | One entry per JavaScript file (graph nodes and per-file metrics) |
| `edges[]` | source, target, kind, line | One entry per dependency (graph edges); `line` is the import line |
| `cycles[][]` | arrays of file paths | Each inner array is one circular dependency |
| `issues[]` | id, file, line, column, severity, rule, category, title, message, fix | Every finding with its exact line and a plain-language explanation |
| `summary` | files, edges, totalLoc, avgComplexity, cycleCount, flaggedFiles, parseErrors, healthScore, issueCounts, thresholds | Totals shown at the top of the workspace |
| `otherFiles[]` | path | Non-JavaScript files kept for viewing and AI review |
| `files[]` | path, content | Source text (not returned by default, loaded per file) |
| `createdAt`, `updatedAt` | Date | Added by Mongoose |

## `suggestions`
AI suggestion history, one document per request.

| Field | Type | Meaning |
|---|---|---|
| `project` | ObjectId → `projects` (indexed) | Owning project |
| `filePath` | String | File the code came from |
| `originalCode` | String | The selected code sent to the AI |
| `suggestedCode` | String | The AI's suggestion (never applied automatically) |
| `explanation` | String | Short reason for the change |
| `focus` | `clarity` \| `naming` \| `structure` \| `all` | What the user asked for |
| `mock` | Boolean | True if produced by demo mode |

Deleting a project also deletes its suggestions.

## Relationship
`projects 1 ───── * suggestions`

## Notes
- Analysis (nodes, edges, cycles, issues, summary) is produced by CodeLens' own static analysis. The AI never creates or changes these.
- Pasted-code checks and screenshot checks are not stored. Only ZIP and multi-file uploads are saved.
