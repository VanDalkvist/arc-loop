---
name: arc-loop
description: Use Arc Loop to develop a product change from an intended outcome, retain its evidence, and revisit a decision. Use when an agent needs to plan or verify work in a project that owns the records.
compatibility: Requires the installed arc-loop CLI or its stdio MCP tools and a trusted local project directory.
license: MIT
---

# Work with Arc Loop

**Start with the change a person should experience.** Identify the project that owns it. Use its working directory, not the Arc Loop installation or an unrelated repository. Loading this skill does not start an inquiry; if the request is read-only or the owner has paused runs, do not create or run anything.

**Guide: frame one arc before changing the product.** Name who opens or uses the product, in what situation, and the one change they should experience. Connect that result to the owning project's ISA. Write observable acceptance criteria in advance and a counterexample that must *not* count as success. For example, “the recipient can read the message” is not demonstrated by a green send request. Split independently useful outcomes into different arcs; changing the implementation or measuring instrument alone does not split an outcome.

For the current loop, choose only the observations that can distinguish the desired result from that counterexample. An executable sensor can collect one of those facts. The gate is the decision about this arc: cite the relevant primary observations for each promised criterion, or state what is still unknown. No unrelated run needs to finish, and a passing run alone cannot make that decision.

**Discover the installed version.** With a shell use `arc-loop --llms`, then `arc-loop <command> --schema --json` for the one operation you need. With MCP, inspect `tools/list` and use the exact advertised name and input schema. For record-shaped operations, send an object in `payload` via MCP; on the CLI pass a JSON string as `--payload`. Do not guess fields or copy schemas from examples.

**Reuse project knowledge.** In the project that owns the change, use `arc-loop memory list` (optionally `--query <text>`) or its advertised MCP tool before planning. It reads active lessons without opening an arc. Weigh their source, applicability and reconsideration condition. When a lesson informs a turn, put its ID in `lessonRefs`; the plan owns its use. A lesson is not a new task, policy or proof of effect.

**Use the project view.** Open the project with `arc-loop` (structured interface: `overview`). For a new arc, declare its own criteria with `criteria` before collecting results. When criteria were already published in a frozen turn, bind the named checks to the exact plan instead of duplicating their wording. When making an arc judgement, use `assess` to name what is established and cite each relevant observation. A missing decision stays visibly unknown.

**Before observing:** recover the relevant question and its history, if they exist. State what should change, an alternative explanation, and what would disprove the current hypothesis. Keep the question when you revise a prediction: this is a new turn, not new history. Start a run only on a real, identifiable target revision. Keep the assignment digest from the start response independently of the return. The target revision describes what is being studied; the instrument identifies what measured it.

**After observing:** report what actually happened for each assigned check. Keep evidence with the project that produced it; link to what can be checked. An unexecuted check is still unexecuted. Repeat an interrupted submission with the same IDs and input; use a new run for a fresh observation. Verify the return against the saved assignment digest. When another instrument reports a historical receipt, read it as history; do not silently rejudge it.

**Keep decisions separate.** A verified run says something about its assigned criteria, not whether the product goal was reached. Record an authorized decision only when there is one. Save a transferable finding with `memory add` only when there is an original source and a reason it may need revision. A local run source is checked against its receipt; an external reference is stored without fetching or certifying it. Archive superseded lessons with a reason; `memory list --archived` reads them without changing past references. Neither a green result nor a recorded decision grants permission to deploy or to act elsewhere.
