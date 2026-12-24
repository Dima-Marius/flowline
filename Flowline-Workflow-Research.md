# Flowline 0.5 | What changed in the workflow?

**Product research and working examples · 21 December 2026**

A producer adds a rush teaser option to the film release instructions. The revised diagram looks reasonable. A rush teaser can now go from the editor directly to publication, skipping both music clearance and the director. Only one of those reviews was explicitly required in the original checklist.

Flowline flags the known violation, discovers the second shortcut and shows the editor exactly which instruction introduced it. The producer decides whether a teaser needs both reviews, edits the destination and checks again.

That is the product direction I would pursue. Start with small production teams whose procedures change often, especially when they add a rush, refund or fallback route. The person writing those instructions can review the consequences before sharing the next version. The first team to test would be a video studio or a festival crew. Both have real exceptions that are easy to demonstrate and discuss.

## What competitors already do well

This is a review of public product documentation and vendor descriptions. I did not compare paid accounts, measure accuracy across products or establish that a feature is exclusive to Flowline. The last column gives my product judgment.

| Product | Evidence from the vendor | Implication for Flowline |
| --- | --- | --- |
| Miro | [AI diagrams](https://help.miro.com/hc/en-us/articles/28782102127890-Miro-AI-with-Diagrams-and-mindmaps) and [mapping tools](https://help.miro.com/hc/en-us/articles/4403634496402-Miro-for-mapping-diagramming) cover prompt-based generation and BPMN diagrams with swimlanes. | A text-to-diagram demo is easy for users to find elsewhere. Make the first interaction a question about a real exception. |
| Lucidchart | [AI in Lucid](https://help.lucid.co/hc/en-us/articles/31463501699476-AI-in-Lucid-overview) and [linked data](https://help.lucid.co/hc/en-us/articles/16493391394068-Link-data-to-a-Lucidchart-document) cover diagram generation and connecting data to documents. | Keep editing tied to consequences. A rerouted arrow should immediately tell you which rule changed. |
| SAP Signavio | [BPMN simulation](https://help.sap.com/docs/signavio-process-modeler/user-guide/simulating-bpmn-diagrams) supports evaluating process behavior and costs. [Revision comparison](https://help.sap.com/docs/signavio-process-modeler/user-guide/fa6e1fae6dad1014a4730ff5fb2ca89e.html) highlights changes. | A comparison of shapes is a starting point. Explain which formerly mandatory actions someone can now skip. |
| Camunda | [Token simulation](https://docs.camunda.io/docs/8.8/components/modeler/web-modeler/token-simulation/) supports walking through a model. [Process tests](https://docs.camunda.io/docs/8.9/apis-tools/testing/getting-started/) and [coverage](https://docs.camunda.io/docs/8.9/apis-tools/testing/configuration/) go further for executable process applications. | Keep Flowline accessible to procedure authors. For executing BPMN or validating runtime behavior, a dedicated engine is a better fit. |
| Process Street | [Cora](https://www.process.st/product/cora/) describes building workflows from policy documents and monitoring execution against policy. [SOP software](https://www.process.st/hub/sop-software/ai-sop-software/) includes assignments, conditional logic and approvals. | Test instructions during review, before anyone has run them. Add live integrations only once a team has chosen its rules. |
| ModelGraphX | [Process management](https://www.modelgraphx.com/features/process-management) describes document-grounded BPMN drafting, citations, model validation, approval and work instructions. | This is close to the original document-to-map idea. A source excerpt alone is unlikely to distinguish the product. Show an actual failing route and let the author repair it. |

## Ten working tests

Open **Workflows → 10 examples**. Each example contains an original procedure, a proposed revision and executable checks. The eight failing examples include a hand-written repair you can review and apply. These are fictional test inputs. Some changes also trip secondary checks, such as a refund becoming unreachable.

| # | Workflow | Change being tested | Expected result for the first check | Decision the user can make |
| --- | --- | --- | --- | --- |
| 1 | Short film release | Add rush publication directly from the format decision. | Pass → Fail | Route teasers through clearance. Decide separately whether director review is mandatory. |
| 2 | Festival rain plan | Replace the sold-out indoor fallback with a voucher. | Pass → Fail | Give guests a choice of cash or credit and keep the refund reachable. |
| 3 | Café delivery | Route prepaid cancellations back into packing. | Pass → Fail | Send prepaid cancellations to refunds so that a courier cannot collect them. |
| 4 | Podcast booking | Remove the person responsible for a replacement guest. | Pass → Fail | Assign the replacement search to the host before publishing the run sheet. |
| 5 | Lost baggage | Send unrecognized scans back through the same two steps indefinitely. | Pass → Fail | Add an escalation for a still-unreadable tag. Test the exit separately from delivery. |
| 6 | Merch returns | Refund all sold-out exchanges and leave the credit step disconnected. | Pass → Fail | Decide whether to retire store credit or let the buyer choose. |
| 7 | Photo gallery | Correct a rush route that previously unlocked originals before payment. | Fail → Pass | Verify that the repair works and the rush option survives. |
| 8 | Night train | Introduce a voucher path that issues a seat after a rejected rebooking. | Pass → Fail | Send rejected vouchers to refunds. |
| 9 | Course enrollment | Insert a mentor assignment on the scholarship path. | Pass → Pass | Keep the useful extra step. The first lesson remains reachable. |
| 10 | App rollout | Add an emergency release that skips staging. | Pass → Fail | Preserve the staging test for emergency builds and inspect the rollback loop. |

## A 60-second walkthrough

1. Open **Workflows**. Switch from **Draft** to **Original** on the short film example. The original route passes through clearance and review.
2. Return to **Draft**. Follow steps 1, 2 and 5. The evidence below the diagram shows the exact line with the new rush route.
3. Open **Changes**. The second shortcut bypasses director review. Choose **Track as check** if that review is required. The discovery is factual. Whether it is a problem is a human decision.
4. Return to the draft route, select step 2 and choose **Edit step**. Set destination 2, the rush teaser, to step 3. The preview shows the new result. Apply and retest. Alternatively, **Review fix** inserts a separate trim step and returns the teaser to clearance.
5. Export **Report** for the review record. Save **Project** to reopen both versions and the checks. The report is a readable summary. The project is the editable copy and can include private source text.

## How complex can the documentation be?

The workflow model handles up to 500 numbered steps, 40 checks, multiple owners, named choices, loops and multiple exits. It can import a readable PDF of up to 80 pages, TXT, Markdown, supported BPMN 2.0 XML or the current diagram. File imports are capped at 8 MB and text documents at 300,000 characters. Complex page layout, OCR and general prose remain manual work.

For a new procedure, open **New workflow** and load the original. Use **Draft** to load the revision, or leave it empty to begin with a copy. In numbered text the first step is the start. Give each action a stable positive number. These are valid instructions.

```text
1. Studio | Receive artwork -> 2
2. Printer | Prepare proof -> 3
3. Artist | Review proof -> approved: 4; revise: 2
4. Printer | Print posters -> END
```

- A numbered list without arrows can propose the next listed step and a final exit. Review and insert the proposed arrows before testing. Resolve conditional sentences and unparsed lines explicitly. Lines starting with # are comments.
- A readable PDF is first converted to text. Page and line details point to that text, or to the edited draft after changes. Keep the original unchanged to preserve its evidence. Inserting a new step appends a numbered line to the draft. It does not edit the PDF.
- BPMN import converts one process with ordinary tasks, one start, exclusive decisions, lanes and end events. The sample **print-studio.bpmn** in the source package includes a revision loop. Check the generated numbers before comparing independently exported XML. The parser does not execute scripts, guards, timers, messages, parallel joins or subprocesses. Unsupported control structures require a simplified model.
- A diagram copy treats links as possible routes. Numeric traffic and money do not imply probabilities. Verify the starting step and any generated route labels. Edits to this copy do not overwrite the diagram.
- The model checks what is structurally possible. A condition written as “paid” is a label, not a live payment lookup. Conflicting conditions could make a highlighted route impossible in practice. A loop with an exit could repeat forever. A pass establishes only the selected property on the modeled routes.
- **Before** requires the first action at least once before reaching the destination. It does not require a fresh approval after every retry. **Needs a route** asks whether at least one route exists. **Must never lead to** fails on one possible route. The other checks cover reachable owners, reachability from the start and possible exits.

## What makes the approach useful

The checker searches the route graph directly. For a required review it temporarily excludes that step and searches for the destination from the start. If the destination is still reachable, the shortest remaining route explains the bypass. A reverse search from every end finds steps that cannot get out. Repeated visits do not force the checker to enumerate an infinite number of paths.

The automatic comparison repeats this reasoning for steps in both versions. It groups newly bypassable actions and shows the nearest affected destination with a count of downstream destinations. It requires the same start number and matching action numbers and names. Renumbering or rewriting instructions can hide matches. Reconfirm those rules manually. The comparison may surface intentional shortcuts. Only a reviewer can decide which should be prohibited.

The new workflow checks are deterministic. **Match step names** uses local BM25 text retrieval to propose a pair for a requirement such as “music rights before publish”. A person confirms the pair. The existing Ask AI workspace has separate intent classification, retrieval and optional local model generation. A read-only MCP tool named **check_workflow** lets an assistant request an original and draft check and receive source evidence. The tool does not read the open browser project, change files or call a live workflow.

## What could become defensible

The algorithm and the interface can be reproduced. A more durable advantage would come from a team's reviewed history of exceptions, approved checks and mappings between changing documents. It would take repeated use to establish that value. This release saves one original and one draft per active workflow. It does not yet maintain a shared history.

| Priority | Next experiment | How to decide whether it earns more investment |
| --- | --- | --- |
| 1 | Ask five independent creators to compare a real old and new procedure. Time a manual review and a Flowline review with different comparable changes. | Count correctly identified risks, false alarms and minutes spent preparing input. Include formatting time. Stop if normalization costs more than the review saves. |
| 2 | Keep a versioned register of accepted exceptions, including owner, rationale and expiration. Suggest prior checks on a later revision, with confirmation for renamed steps. | Measure how many checks remain useful on the next revision and how many need rewriting. Verify that an exception for one project never leaks into another. |
| 3 | Let a local model propose structured steps and branch conditions from prose with verbatim spans and an explicit unresolved list. | Use independently annotated documents. Score missed branches and invented links separately. Require a reviewer before any inferred link counts as evidence. |
| 4 | Trigger a read-only comparison from n8n when an approved document changes. Use versioned storage if a team requests it. | Replay the same change twice, confirm duplicate suppression and verify that no source system is changed. Alert only on confirmed rule failures. |

The most important test is whether a reviewer catches a consequential change they would have missed and chooses to reuse the check next time.

## Verification included in the source

The automated suite exercises the ten cases, false passes from incomplete inputs, renamed actions, unreachable rules, project restoration and the MCP interface. A synthetic 500-step procedure across 25 text sections contains one shortcut around step 402. The test expects 98 affected destinations. A separate Chromium test creates a five-page text PDF, imports 100 steps and checks the location of the final step. It also imports the print-studio BPMN example and rejects a parallel gateway. These controlled tests do not establish accuracy on arbitrary real-world documents.
