# List recipes
default:
    @just --list

# Check the manifest and the hooks module the way the engine reads them
validate:
    claude plugin validate .

# Type-check (needs .claude-plugin/types, written when Claude Code loads the mod)
typecheck:
    npx -y -p typescript@5.9 tsc -p .

# Run tests/*.test.ts(x) in the plugin test environment
test:
    claude plugin test .

# All checks
check: validate typecheck test

# Start a Claude Code session with the mod loaded from this folder (hot-reloads on save)
dev *args:
    claude --plugin-dir {{justfile_directory()}} {{args}}

# Eval: base vocabulary against a candidate (a ref, or "." for the working tree), on the dev prompts
eval base="HEAD" cand="." runs="5" model="sonnet" *args="":
    npx -y tsx tools/eval.mts --base {{base}} --cand {{cand}} --runs {{runs}} --model {{model}} {{args}}

# Eval: the same vocabulary as both arms, for the noise floor
eval-aa ref="HEAD" runs="5" model="sonnet" *args="":
    npx -y tsx tools/eval.mts --base {{ref}} --aa --runs {{runs}} --model {{model}} {{args}}

# Eval: the holdout prompts, before a change is decided
eval-holdout base="HEAD" cand="." runs="5" model="opus" *args="":
    npx -y tsx tools/eval.mts --base {{base}} --cand {{cand}} --set holdout --runs {{runs}} --model {{model}} {{args}}

# Eval report: metrics, paired differences, noise floor; appends to evals/history.jsonl
eval-report file *args="":
    npx -y tsx tools/eval-report.mts {{file}} {{args}}
