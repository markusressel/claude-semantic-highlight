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
