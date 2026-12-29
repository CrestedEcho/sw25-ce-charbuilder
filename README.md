# Sword World 2.5 CE — Character Creator & Level-Up

Standalone Foundry VTT (v14) module for the **Sword World 2.5 (Crested Echo Edition)** (`sw25-ce`) system.

## Release 0.3.0

Uses the native Birth & Backgrounds catalog with CE.45 shared rules and starting XP accounting. Update CE and the matching compendium first. The original wizard and Level-Up workflows are retained.

## Features
- **7-Step Character Creator Wizard:** Start & Creation Rules (Normal CR I & High-Level CR III p.73), Race & Background, Ability Scores (Dice Roll, Roll 3 Sets & Pick, or ET p.64 Point Buy), Classes/Combat Feats/Languages, Equipment Shop, Character Details, and Review & Export.
- **Level-Up & Growth Panel:** Spend XP on existing or new classes, claim newly unlocked odd-level Combat Feat slots, and apply Ability Growths with live HP and Adventurer Level previews.
- **Data-Driven:** Loads races, classes, feats, and equipment dynamically from your world and installed compendiums.

## Install in Foundry VTT
Paste this Manifest URL into Foundry's **Add-on Modules → Install Module** dialog:

```
https://github.com/CrestedEcho/sw25-ce-charbuilder/releases/latest/download/module.json
```

Requires SW25 CE `3.0.0-ce.45-release` or newer. Update the system before installing this module.

### Safe guided workflow (v0.2.0)

Requires the CE character-rules API (runtime feature check, not a standalone replacement rules engine). The candidate has passed automated tests and the Creator and Level Up startup issue was corrected and retested in an isolated Foundry world. Test the workflow in a disposable world before updating an ongoing campaign. The Builder creates **new characters only**; editing an existing actor via the old destructive workflow is disabled. Use Level Up for existing characters. Level Up adjusts only selected progression, checks for stale state, derives spent XP from class documents, and requires an explicit GM reason for manual XP/growth or RAW exceptions. Standard growth claims remain in CE's own Growth Roll. Missing catalog documents stop before committing. Class grants and equipped items use CE APIs. Race language prose is displayed for review, not converted into fake language names; some racial choices and non-structured prerequisites still require GM review. Before deploying to production, verify creation, grants and rollback in an isolated Foundry v14 world.
