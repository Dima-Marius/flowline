# Flowline 0.6

Follow a diagram back to its source rows. Change an assumption, see who wins and run the same check on a new file. This local React and TypeScript app includes an experimental on-device text classifier. The browser does all the calculations. No cloud account or API key is required.

## Add a YouTube video

Open [the timestamped pizza example](http://127.0.0.1:4180/flowline#youtube) while the local server is running. It uses seven hand-written summaries based on the chapter times of [Natashas Kitchen’s pizza dough tutorial](https://www.youtube.com/watch?v=Tkbm-2nbS3c). Choose a step, load the player and press play. Choosing another linked step cues its timestamp. The standalone HTML opens the selected moment directly on YouTube. Both playback options require internet access. Videos can be restricted by their uploader or the viewer’s browser.

1. In **Workflows → YouTube** paste a video URL. With **Link to step**, select a start time and save. Each step can reference a different video. Matching step numbers and action names share a link across versions. A renamed action will need its link reviewed. Select **Edit link** to change the time, replace the video or remove a link.
2. With **Build workflow**, paste timestamped chapters, a transcript with timestamps or an SRT, WebVTT or text file. You can also type your own lines such as `0:16 Prepare ingredients` and `1:07 Knead dough`. A URL on its own produces one editable step. See [YouTube's transcript guide](https://support.google.com/youtube/answer/15930243?hl=en). Flowline does not retrieve the audio or captions automatically. YouTube’s [official caption download API](https://developers.google.com/youtube/v3/docs/captions/download) requires permission to edit captions.
3. **Review steps** groups dense captions by time and uses the opening words for suggested titles. Choose **Each timestamp** to keep cues separate. Edit titles and deselect unwanted sections. A draft can have up to 500 steps. The importer accepts up to 300,000 characters, with at most 10,000 per group. It rounds timestamps down to whole seconds. Grouping and title selection run locally without a language model.
4. **Create workflow** replaces the active workflow. Save your existing project first if needed. The initial workflow follows the selected steps in time order. Review any missing owners and use **Edit step** for exceptions. **All steps** searches included caption text as well as action names. **Report** exports timestamped links. **Project** keeps selected source excerpts, which can include private text.

The app only embeds a video after you select **Load player** in a served preview. It uses YouTube’s [privacy-enhanced player](https://support.google.com/youtube/answer/171780?hl=en). Video playback contacts YouTube. Importing and reviewing text alone requires no external requests.

## Test a workflow revision

Open **dist/Flowline.html** and choose **Workflows**, or visit [the local workspace](http://127.0.0.1:4180/flowline#workflows) with the server running. Choose **10 examples** for the editable cases. See [Flowline-Workflow-Research.md](Flowline-Workflow-Research.md) for the comparison, example outcomes and scope.

1. In **Short film release**, compare Original and Draft. The new rush teaser can skip music clearance. Open **Changes** to find another newly optional step, then decide whether to track it as a check.
2. Select step 2 in the draft route, then choose **Edit step**. Point the rush teaser to step 3. Preview the check totals, apply and retest. Use the plus beside a destination to insert an action. **Review fix** offers a hand-written alternative for the unmodified example.
3. Use **New workflow** to paste numbered instructions, load text, Markdown, a readable PDF, or a supported BPMN file such as **samples/print-studio.bpmn**. Copying a diagram takes only its route structure. Verify the starting step and all branch labels.
4. An example first line is `1. Printer | Prepare proof -> 2`. Follow it with `2. Artist | Review proof -> approved: 3; revise: 1` and `3. Printer | Print posters -> END` on separate lines. The first step starts the process. Preserve the step numbers across revisions. Blank lines and lines beginning with # are ignored. Use **Insert inferred arrows** after verifying list order.
5. Add a check by picking two steps or matching their names using a phrase such as “prepare proof before print posters”. Local term retrieval suggests candidates. Choose **Save check** to confirm. All pass and fail results come from graph traversal.
6. **Report** exports the findings as Markdown. **Project** keeps the two source versions and checks with your other workspace data. Save before closing the page or switching to a new workflow. It can contain private text.

The workflow model is separate from the smaller weighted diagram. It accepts up to 500 numbered actions and 40 checks. Each outgoing route is possible. Conditions, parallel execution, probabilities and timers are outside this model. A possible exit does not establish that a loop terminates. BPMN support is limited to one process with tasks, one start, exclusive decisions, lanes and end events. PDF extraction works on text, not scanned images. Correct skipped lines, inferred arrows and unsupported instructions in the editor before running checks.

## Edit the diagram and its data

Open **dist/Flowline.html** and choose **Diagram → Edit data**, or visit http://127.0.0.1:4180/flowline#edit when the loopback server is running.

1. In **Festival crowd**, type 250 in the Taxi → Main stage amount. The diagram previews the change as you type. Press Enter or leave the field to commit. Escape cancels the entry. You can also drag a number on a ribbon horizontally to change it. One drag makes one undo step.
2. The Main stage now receives 670 people and sends 640 onward. **Balance** offers to allocate 251 to Pizza and 419 to Home. Review those amounts before applying them. A difference may have a real explanation. This action only changes the selected node’s outgoing amounts and can expose a mismatch farther downstream.
3. Use **Undo** to get back to the original. Select Taxi → Main stage, choose **Split**, type New gate and move 40. The diagram keeps 180 on the old connection, adds 40 on the new one and preserves the total of 220.
4. Drag a purple plus from one node to another to start a connection. Click a plus or use **Add route** to type a new endpoint. Select a route to edit its endpoints, swap direction, or remove it. Select a card to rename it. Removing the last connection to a node also removes that node. At least one route must remain.
5. In Flow view, drag a card along its column, or across its row on narrow screens. In Network view, drag freely. Overlapping positions are skipped. The wide and narrow layouts store positions separately. **Auto layout** clears manual placements. Moving a card changes only its position.
6. Compare edits using the change count beneath the table. **Restore original** is undoable. **Done** returns to the source view. New connections are labelled as manual, including in AI evidence. They cannot acquire an invented source row.

**Export CSV** writes the current connections and values as one row per route. Duplicate input rows have already been combined. Extra input columns, manual positions, notes and history are excluded. Formula-like text labels get an apostrophe to keep spreadsheet programs from interpreting them as formulas. Use **Project → Save project** for the editable diagram, layout, original data and history. Input files are never overwritten.

## Start with Ask AI

Open **dist/Flowline.html** in a recent Chromium browser. Click **Ask AI**, or launch the server and open http://127.0.0.1:4180/flowline#ask.

1. Select **What does the rain plan say?**. The first page of the fictional festival plan suggests a 50% drop in Metro traffic. Select **Test this scenario**. The 1,000 people originally flowing through the diagram become 700. Switch between **Baseline** and **Preview**. Each badge is a difference from the current diagram.
2. Select **Find backup routes**. Taxi would need 210 extra arrivals and Bike would need 90. Set Taxi's spare capacity to 80 and leave Bike at 90. The revised diagram ends with 870 people, leaving 130 uncovered. These are amounts you would need to arrange. The model cannot check actual vehicle capacity.
3. Use **Export brief** to download the calculation and source rows. Use **Apply to diagram** to commit a positive-valued preview. Undo reverses it. Zero-weight routes are preview only. Changes to the preview disappear when you leave this tab.
4. Open **Docs** and choose **samples/Field-notes.pdf**. This removes the example plan and scans the extracted text. The weather clause on page two gives a different result of 820 people. Try “What time do doors open?” and compare its answer with the cited passage. Supported English staffing clauses can also be sent to **Automations** for review.
5. In the example picker, select **Creator income**. A 40% cut in sponsorships takes the monthly studio allocation from €4,000 to €3,040. This example assumes a constant allocation split. It would be inappropriate for fixed obligations. Use **Import data** to try your own weighted diagram.

### Questions to try

| Question | What the app does |
| --- | --- |
| What feeds Main stage? | Lists direct inputs, amounts, shares and original rows. |
| Where does Metro go? | Shows the direct destinations of a source. |
| Trace Metro to Pizza | Looks for a shortest directed path. A path alone cannot establish how many individuals traversed it. |
| Which route is busiest? | Ranks up to five recorded links by amount. |
| Do the numbers add up? | Checks intermediate nodes and detects cycles. |
| Ce se întâmplă dacă Metro scade cu 50%? | Proposes a downstream change with editable assumptions. |
| What does the rain plan say? | Retrieves relevant passages with page and sentence references. |

### How the calculations work

Simulation accepts one entry point and a relative change between −100% and +100%. It requires a weighted diagram without loops and refuses to propagate through an affected node with mismatched totals. It adjusts starting volumes and walks nodes in topological order, preserving observed destination shares. Largest remainder allocation keeps recognised discrete units and cents balanced. Counts are rounded per split. Continuous values retain fractions. Final totals count only exits, so multi-stage moves do not double count the same flow.

Backups consider existing direct links from other entry points into the same first destinations. Extra requests are proportional to current traffic. Spare capacity starts at the required amount. Lower the slider to what each alternative can realistically accept. Uncovered volume stays unfilled. These are conditional scenarios. No real-world demand forecast or automatic booking takes place.

### Local AI and retrieval

The browser trains a neural intent classifier using 250 example phrases in English and Romanian. It masks exact node labels, encodes words and word pairs and learns a 24-unit hidden layer and eight output classes. Training uses a fixed random seed. The classifier proposes an analysis, while explicit checks validate the graph, direction, percentages and scenario inputs. The result uses calculated numbers and templates. This is a narrow model. Plain-language requests can be misclassified, so check which tool ran before applying a change.

Run `npm run evaluate` to see the classifier's successes and misses. Initial evaluation produced 34 correct routing decisions out of 40 handwritten questions. After refining the model it reached 38 on the same questions. This is a development check, not an independent accuracy estimate. It does not evaluate projections or generated summaries.

Documents are read on-device using the included Mozilla PDF.js 5.6.205 build. Search ranks sentences using BM25 with small adjustments for headings and time questions. Citations refer to extracted text. The automatic scan checks up to four supported candidate changes using explicit rules. Check any conditions in the original file. Scans without selectable text, unusual encodings, columns or line breaks can hide terms. Use **Paste text instead** when needed. Files are limited to six, with up to 80 pages per PDF, 8 MB each and 300,000 characters in total. The app saves the extracted text with **Project**. Brief exports can contain original rows.

For optional retrieval-augmented generation, start the loopback server and ask a document question. Open **Optional local LLM** and check for Ollama. With an installed compatible local GGUF model, choose **Generate cited summary**. This forwards the question and up to four excerpts to the selected model through the fixed loopback endpoint. The server checks cited indices and rejects numeric tokens absent from the cited passages. It cannot certify meaning. Read the source before acting. Model drafts never apply changes. No models are downloaded by this app. The generation adapter was tested using controlled API responses only. This build environment had no running Ollama model.

### Venue planner walkthrough

1. Open **dist/Flowline.html** and select **Venue planner**. The two rooms have different capacities and rents. At demand of 200 the large room is ahead by €200. At 201 an extra €20 ticket contribution triggers a €300 staffing charge. The small room leads by €80. The large room takes the lead again at 206.
2. Select **Probability** to compare five possible demand levels. The weights are editable assumptions. They add to 100%. The default result favours the large room by €52 on average. Its chance of making a loss is 10% under these assumptions. Do not treat this example as a sales forecast.
3. Choose **Review a new quote** and **Run demo sync**. Moving the first charged ticket from 201 to 200 affects only one weighted outcome. At 30% weight that extra €300 charge costs €90 on average, putting the small room ahead by €38. Review the calculation, then approve or decline. Use **Review prior terms** to propose the reverse change. The demo reads a built-in sample.
4. Choose **Diagram**. Select Taxi to Main stage, then **What if?**. Type 250 and use Metro as the offset. The destination total remains 640. Use **Reuse this change** to save it as Evening service. Discard the preview to keep the original diagram.
5. In **Automations**, load **samples/festival-update.csv** as a replacement. Scroll to **Saved scenarios**. The same +30 now takes Taxi from 250 to 280 and Metro from 390 to 360. Apply the replacement, return to **Automations** and preview the scenario on the new diagram. It only changes the diagram if you apply it.
6. Use **Project** to save a JSON copy before closing. Reopen it from the same menu. This includes the raw input, up to 30 diagram revisions, up to 12 saved scenarios, the current plan and up to 40 quote approvals. Earlier private data can be present in history. Drafts are excluded. There is no automatic cloud backup.

The diagram treats weights as observed amounts. A scenario changes one connection and optionally offsets it using another incoming connection. It preserves downstream observations. Saved changes use fixed amounts, including changes initially set with a percentage button. Replays match labels and units and block conflicting edits. Check that the time period and meaning of the columns still agree. Replacing a file rebuilds the graph and can be undone.

## Guided lessons

Open **dist/Flowline.html** in a browser. The file includes the app and its runtime. It works offline. Click **Learn** and choose **Follow the festival crowd**.

1. Find the link from Taxi to Main stage. The highlighted fourth line gives you 220 arrivals.
2. Change that value to 250. Select Main stage and compare the totals. There are now 670 incoming and 640 outgoing. A discrepancy could mean people stayed at the stage or the data is incomplete. The diagram does not invent an explanation.
3. Check that the source still says 220. Undo your change. The totals agree again.
4. Try the café exercise. Identify the missing fact before calculating a fee change.

### What this teaches you about AI

An **entity** such as Taxi becomes a node. A **relationship** such as people travelling to the Main stage becomes an edge. A model can propose these relationships when the input is prose. The UI needs to keep the evidence behind every proposal.

The café exercise uses a hand-labelled example. Its note gives €15,000 in total sales, across three channels. Applying a change of ten percentage points to all €15,000 would give €1,500. Only Glovo orders are subject to this specific fee. The application needs to ask for that channel's sales. If the answer is €4,500, the extra charge is €450. That conditional answer is part of the exercise. There is no general fee simulator yet.

**Try explaining it aloud.** How could a language model return valid JSON, quote a real sentence and still be wrong? Find the sentence that tells you which sales amount the fee applies to.

## Try your own data

Select **Import data**. Enter a title and paste one of the following samples, or choose a CSV, TSV, text or flat JSON file. For a table, verify the header and column choices before drawing.

A process with a loop

```text
Camera crew -> Editor -> Director
Director -> Editor
Editor -> Sound engineer
```

A table with duplicate rows

```csv
From,To,People
Train,Beach,150
Train,Beach,50
Bus,Beach,90
Beach,Campsite,200
```

A weighted route

```text
Cluj -> Vienna: 40
Iași -> Vienna: 20
Vienna -> Rome: 60
```

A JSON array of records

```json
[
  { "from": "Studio", "to": "Streaming", "count": 20 },
  { "from": "Studio", "to": "Vinyl", "count": 8 }
]
```

- Select a row to inspect the corresponding link. Select it repeatedly to cycle through links from the same path. Click a node to inspect all of its connections.
- Double-click a node or link to edit it. Use the controls in the details panel on touchscreens. You can rename a node, change a link's endpoints or correct a positive weight.
- Drag empty space to pan. Zoom with the toolbar and use **Fit diagram** to reset. Network view handles loops automatically.
- Use Ctrl+Z to undo and Ctrl+Y or Ctrl+Shift+Z to redo. On macOS, use Command instead of Ctrl. The app keeps the last 30 revisions in memory. Refreshing or closing the page clears your work.
- Use **Download SVG** to keep an image. Exported images include the displayed names and quantities. A diagram image does not save the editable project.
- A number on a ribbon is its value. Unweighted arrows describe relationships only. A title like 4 links is a connection count. Use a single compatible unit and time period in each weighted import.

### Limits

Up to 100,000 characters, 1,500 data rows, 50 table columns, 32 nodes and 55 unique links. Duplicate directed routes are combined. Separate directions remain separate links. Self-loops, negative values and zero weights are rejected. Labels are matched exactly after trimming. The layout is designed for small graphs. Dense or very long inputs may have overlapping labels and may require zooming. Editing the input rebuilds the graph and discards diagram overrides for that revision. Undo restores the previous version.

## Development

Use Node.js 22 or later with npm. From the project root run the following commands.

```sh
npm ci
npm test
npm start
```

The server listens on the loopback interface at http://127.0.0.1:4180/flowline. Append `#venues` to open the venue planner. Set PORT to use another port. Run `npm run build` after source changes to regenerate the portable HTML. The build uses installed dependencies and no CDN. The packaged source includes the compiled files. You can also start a prebuilt copy with `node scripts/serve.cjs` from the project directory.

The optional browser tests require Playwright. You can install it locally without changing project dependencies.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run test:ui
```

Set CHROME to the full executable path if you already have a compatible Chromium browser. Browser tests open the portable file, check offline operation and exercise responsive layouts. The analyst suite tests six widths. For the live local watcher and model discovery tests, start the server separately and set FLOWLINE_TEST_SERVER to http://127.0.0.1:4180/flowline with the sample inbox enabled.

### Integrations

**Watch local inbox** is available on the loopback server. By default it checks **samples/revised-quote.txt** every ten seconds while Automations is open. To use your own inbox set FLOWLINE_QUOTE_FILE to the absolute path of a dedicated plain text file before starting the server. The file is exposed to local processes through the server. Use only a single supported paid-ticket clause of up to 1,200 characters. The reader accepts forms such as “A €300 charge applies at 200 or more paid tickets.” and “A single €300 staffing charge applies when paid ticket sales exceed 200 for this show.” It rejects ambiguous conditions. Nothing is approved automatically.

**Run demo sync** simulates an n8n and Google Sheets update in memory. A real Google or AWS account is never contacted. There is no configured background scheduler, hosted language model, retrieval service or LangGraph process in this release.

**MCP** is implemented as a read-only local stdio server. The included compiled modules let a client launch it directly with Node. Adapt **samples/mcp-config.example.json** to the absolute location of scripts/mcp.cjs in your client. The app does not change your client settings. To test the protocol without connecting a client, use `npm test`. The test starts the server, negotiates, lists tools and exercises valid and invalid arguments.

| Tool | Inputs and output |
| --- | --- |
| ask_flowline | Pass raw flow rows, a question and an optional document. Returns the selected analysis, numbers, backup requirements and supporting records. |
| check_workflow | Supply original and draft numbered text and a kind of before, avoid, reach, exit, coverage or owner. For pair checks include distinct step numbers a and b. Returns both results and route evidence. |
| summarize_flows | Pass raw tabular or arrow text to get node totals and source row references. |
| suggest_handoffs | Pass text to get suggested contacts, their sentences and any reasons for skipping a sentence. |
| compare_venues | Pass optional plan overrides to get the point result, weighted results and all ranges of winners. Use integer euro cents for money. |
| check_quote | Pass a quote and optional plan to compare approved and revised outcomes and inspect contributions. No state is written. |

Tools use only the supplied arguments and the default example. An external MCP client cannot read the browser's current project through these tools.

### Code tour

| File | Responsibility |
| --- | --- |
| src/graph.ts | Parse rows, assign stable IDs, preserve evidence and manage undoable changes |
| src/editor.tsx and src/manipulate.ts | Edit route totals, split, balance, add, remove, position and export routes |
| tests/editor.test.cjs and tests/editor-browser.cjs | Exercise route edits, source integrity, drag controls and older projects |
| src/layout.ts | Order nodes, detect cycles and compute paths for wide and narrow screens |
| src/diagram.tsx | Render the graph as SVG, respond to selection and export a copy |
| src/inspector.tsx | Show the evidence behind a selected node or edge |
| src/dialogs.tsx | Review column mapping, validate input and apply corrections |
| src/index.tsx | Coordinate the workspace and lessons |
| src/model.ts and src/planner.tsx | Evaluate all ticket counts up to capacity, weight cases and explain one-time charges |
| src/project.ts and src/actions.tsx | Save, restore, compare files, replay scenarios and review new terms |
| src/extract.ts | Train the local handoff classifier on 30 synthetic sentences and extract name spans |
| src/intent.ts and scripts/evaluate.cjs | Train and evaluate the neural question classifier |
| src/analyst.ts and src/assistant.tsx | Inspect routes, compute impacts, explore capacity limits and export evidence |
| src/retrieve.ts and src/documents.ts | Read attachments and retrieve evidence |
| scripts/ollama.cjs | Validate responses from an optional local language model |
| scripts/mcp.cjs | Expose the local calculators and parsers as six read-only tools |
| src/workflow.ts, src/workflowCases.ts and src/processImport.ts | Parse and compare instructions, discover shortcuts and convert BPMN |
| src/workflows.tsx and src/workflowForms.tsx | Display traces, edit routes and review evidence |
| tests/workflow.test.cjs and tests/workflows-browser.cjs | Test all ten cases, a 500-step process, PDF import, BPMN and responsive controls |
| tests/analyst.test.cjs and tests/analyst-browser.cjs | Run impact, citation, document, model and browser checks |
| tests/decision.test.cjs and tests/decision-browser.cjs | Verify the planner, automation, projects, scenarios and tool calls |
| tests/graph.test.cjs | Exercise the graph model and layout with Node's test runner |
| tests/browser.cjs | Exercise the interface, export and offline mode with Chromium |

## How to describe the AI honestly

**Read note** uses a small multinomial Naive Bayes classifier to flag likely English handoffs. A grammar extracts the sender and recipient as literal spans. Conservative rules skip several kinds of ambiguity, including common pronouns and negation. Review proposals before drawing. The classifier can both miss and misread statements. It has no measured production accuracy. The venue clause reader is a separate deterministic parser.

For a next experiment, label unseen examples of accepted and rejected handoffs and compare the local classifier with a model that must quote its evidence. Score missing links, unsupported links and misidentified names separately. Keep the financial arithmetic independent of the model.
