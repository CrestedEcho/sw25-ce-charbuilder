# Sword World 2.5 CE Testing — Character Creator & Level-Up

Standalone Foundry VTT v14 testing companion for the separate Sword World 2.5 CE Testing system (`sw25-ce-test`). The module package ID is `sw25-ce-charbuilder-test`. It does not replace, update, or run in stable CE.

## Installation and updates

1. Install **CE Testing**, version 3.0.0-testing.15 or later, as a separate Foundry system.
2. Paste this manifest URL into **Add-on Modules → Install Module**:

   https://raw.githubusercontent.com/CrestedEcho/sw25-ce-charbuilder/testing-manifest/module.json

3. Enable the **Testing** Character Creator only in a disposable CE Testing world. If using compendium content, use the matching CE Testing compendium.
4. Update Testing independently in Foundry Setup. Stable CE and stable modules retain their package IDs, current versions, and update URLs.

Includes the baseline seven-step Character Creator and safe Level-Up workflow from stable Character Creator 0.2.0, with no new game rules. It uses the core CE character-rules API. Standard growth remains in the core Growth Roll. Test real character creation, class grants, Level Up and equipment eligibility in your testing world before promoting changes.

## Testing release maintenance

Ordinary source retains stable namespaces so changes can be promoted cleanly. The separate testing workflow on every push to branch `testing` generates a test-only package with transformed runtime IDs, flags, paths, compendium references, and a runtime system guard. It runs original and transformed tests and syntax checks, packages the transformed files, creates an immutable versioned GitHub prerelease (not the latest stable release), and advances the `testing-manifest` branch only after the release is published.

Never merge test-only workflow or tooling changes blindly into main. Promote approved game improvements by cherry-picking their source commits; retain the existing production release workflow.

## Native Birth & Background compendium

When the matching content module's **Birth & Backgrounds** pack is available,
the creator reads the native Background items instead of its bundled data.
Only exact race keys match (including explicitly catalogued ancestry aliases).
World Background items with the same exact birth ID replace the compendium row.
A missing race in the installed pack offers a GM-approved custom option, not a
silently substituted race. The historical bundled catalog remains available
only when no native Background compendium is accessible.

Each starting-class alternative is a separate choice pointing at one source
Background document. Missing class links block selection. Legacy/reference and
unverified rows require a recorded GM override. At creation the chosen document,
source values, race and class alternative are checked again, and the native item
is embedded as an already-applied reference. The existing wizard calculates the
base scores, starting class levels and XP once; it does not apply them again when
the reference item is embedded. Existing actors and Level-Up remain unchanged.
