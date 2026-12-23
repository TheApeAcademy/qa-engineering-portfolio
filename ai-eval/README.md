# ai-eval: grading AI models like a QA engineer

This tool puts several Claude models through the same set of tasks and grades them the way I would grade any software: against a written specification, with tests the model never sees, and with the grader itself under test.

It runs two kinds of task:

| Kind | What the model gets | How it is graded |
|---|---|---|
| **Coding** (12 tasks) | A written spec, for example "parse a Nigerian phone number" or "banker's rounding on decimal strings" | Hidden unit tests (65 in total) run against the code it returns, in a separate process with a time limit |
| **Code review** (5 tasks) | Real-looking code with defects planted in it: a missing tenant filter, an unverified payment amount, a reusable password-reset token and others | A judge model compares the review to an answer key of 10 planted defects, and counts false positives. A human then re-grades the judge's calls (`labels.csv`) to measure how far the judge can be trusted |

The tasks deliberately probe what goes wrong in real products: validation, boundary values, money and dates, multi-tenant access and payment security.

## The grader is tested too

An eval is only as good as its tests, so:

- `node src/cli.ts validate`: every task has a reference solution that must pass 100% of its hidden tests, and a stub that always throws must fail them.
- **Mutation tests** (`test/grader.test.ts`): eight plausible wrong solutions must each be caught. Examples are an off-by-one page offset, money formatted through floating-point division, dates in local time instead of UTC, and a Roman numeral parser that converts without validating. Writing these found two gaps in my own hidden tests (a float bug that slipped through, and a local-time bug that only shows outside UTC). Both are now fixed: the grader runs under `TZ=Pacific/Honolulu` so time-zone bugs surface on any machine.
- **Leak tests** (`test/prompts.test.ts`): hidden tests, reference solutions and the review answer key never appear in what a model is shown.
- Unit tests for code extraction, scoring, cost and Cohen's kappa. 28 tests in total.

## Design decisions

- **Same prompt, same settings for every model** (effort `medium`, one attempt), so differences come from the models.
- **No refusal fallback.** The API can re-run a refused request on another model; that would let a different model answer and corrupt the comparison, so a refusal is recorded as its own outcome.
- **Replies are saved** under `results/<run-id>/responses/`, so a re-run only asks for what is missing and every grade can be traced back to the exact reply.
- **The judge uses structured output** (a Zod schema), quotes the sentence that earned each credit, and must return exactly the answer-key ids or its result is rejected.
- **Model-written code is executed.** It runs in a child process with a time limit; run the tool in CI or a container, not on a machine with anything to lose.

## Running it

```bash
npm ci
npm test                       # unit and mutation tests, no API calls
node src/cli.ts validate       # reference solutions vs hidden tests, no API calls
ant auth login                 # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
node src/cli.ts run            # ask every model every task, grade, judge, write results/<date>/report.md
node src/cli.ts labels --run-id <date>      # then fill human_found in labels.csv
node src/cli.ts agreement --run-id <date>   # judge vs human agreement, added to the report
```

A full run of three models is about 51 model calls plus 15 judge calls, a few US dollars at list prices. The report prints the exact spend.

## Results

See [`results/`](results/). Each run folder holds every reply, every grade, the judge's reasoning and `report.md`.
