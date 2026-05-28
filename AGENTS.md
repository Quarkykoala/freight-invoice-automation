# Project Agent Contract & Guidelines (AGENTS.md)

This document establishes the execution protocols, agent roles, task sizes, and verification rules for all AI agents contributing to this repository.

## 1. Multi-Agent Orchestration & Roles

*   **Gemini (Primary Interactive Builder)**: Responsible for planning, repository analysis, bounded implementation slices, first-pass tests, and interactive building.
*   **Jules (Async Bounded Worker)**: Dedicated to boring, repetitive, parallelizable, or overnight tasks. *Must not* handle high-risk business logic, architecture decisions, or final verification.
*   **ChatGPT / Strongest Reasoning Model (Planner, Reviewer & Judge)**: Owns planning, debugging, architectural review, and final verification before merges.

## 2. Permanent Tool Selection & Behavioral Policies

*   **Planning Mode**: Expansive and creative—propose viable options, tradeoffs, and innovative but practical ideas.
*   **Implementation Mode**: Grounded and conservative—no architectural drift unless explicitly requested. Stay strictly within the approved slice and follow existing patterns.
*   **Verification Mode**: Hostile and skeptical—assume code is incorrect until tests, build, and lint checks explicitly prove success.

## 3. Work Sizing & Delegation Rules

*   **One Bounded Slice at a Time**: Implement incrementally (e.g., interfaces/types, adapters, one route, one test file) rather than massive multi-file overhauls. Keep Gemini runs small and avoid back-to-back large implementation turns.
*   **Jules Handoff Briefs**: Jules briefs must be repo-grounded, specify file ownership, clear acceptance criteria, and exact verification commands. Warn if uncommitted local changes exist.
*   **Minimal Hooks**: Avoid synchronous pre-commit or pre-push hooks unless strictly necessary to prevent slow workflows.
*   **Bounded Subagents**: Use subagents only for isolated sidecar analyses, keeping the critical path unified.

## 4. Anti-Drift & Strict Tool Adherence

*   **Only call declared tools**: Inspect the available tools for the current environment. Do not invent shell helpers, internal-doc tools, or subagent tasks that are not explicitly defined.
*   **No fake completions**: If test runners or compilers are unavailable, state this clearly in the final response. Do not simulate or guess check outcomes.

## 5. Verification & Review Packets

*   **No Verification, No Success**: Never claim a task is complete without successfully running and passing relevant tests, builds, and lint checks.
*   **Audit Packets**: Before requesting a merge, always generate a concise audit packet outlining:
    1. What changed.
    2. What was verified (with exact commands/outputs).
    3. What remains risky.
    4. What was intentionally deferred.

## 6. General Execution Protocols

*   **First Plan, Then Code**: For any non-trivial coding task, plan first, then implement, then verify.
*   **Documentation vs. Memory**: Prefer official documentation over memory when frameworks, libraries, or tools could have changed.
*   **Explicit Mocking/Config**: Be explicit when behavior is mocked, adapter-backed, config-gated, or not yet live.
*   **Direct File Edits**: In constrained environments, prefer direct file edits over orchestration theatrics.
*   **Be Concise**: Do not spend tokens narrating every trivial read or edit step; summarize progress after meaningful milestones.
*   **Smallest Real Change**: Default to making the smallest real change that moves the system forward, then let the orchestrator decide the next slice.
*   **GEMINI.md Precedence**: When a local `.gemini/GEMINI.md` exists, follow its protocol blocks over these defaults.

