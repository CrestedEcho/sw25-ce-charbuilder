# Sword World 2.5 CE — Character Creator & Level-Up

Standalone Foundry VTT (v14) module for the **Sword World 2.5 (Crested Echo Edition)** (`sw25-ce`) system.

## Release 0.3.0

The stable release includes the tested native Birth & Backgrounds integration and the CE.45 shared character-rules workflow.

- Loads 570 native background records from the matching compendium, with ancestry filtering, starting Technique/Body/Mind, legal class options, starting XP and provenance. Legacy/reference-only and unresolved choices are clearly distinguished.
- Shared system APIs calculate class XP, vitals and feat eligibility. Character creation previews and explicit final commit preserve RAW choices; the wizard creates new characters only.
- Level-Up writes selected progression rather than replacing the existing actor or equipment. Stale state and missing source entries are checked before saving; manual GM exceptions are explicit.
- Retains all seven creation steps, dice/point-buy methods, equipment and languages, live previews, feat slots, and existing Growth workflow.
- 26 automated tests and stable manifest/ZIP checks passed. Test a backed-up world before upgrading live.

Update [CE.45](https://github.com/CrestedEcho/sw25-ce/releases/tag/v3.0.0-ce.45-release) and [Compendium 0.4.0](https://github.com/CrestedEcho/sw25-ce-content-installer/releases/tag/v0.4.0) first.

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

### Safe guided workflow

Requires the CE character-rules API (runtime feature check, not a standalone replacement rules engine). The release has passed automated tests and the Creator and Level Up startup issue was corrected and retested in an isolated Foundry world. Test the workflow in a disposable world before updating an ongoing campaign. The Builder creates **new characters only**; editing an existing actor via the old destructive workflow is disabled. Use Level Up for existing characters. Level Up adjusts only selected progression, checks for stale state, derives spent XP from class documents, and requires an explicit GM reason for manual XP/growth or RAW exceptions. Standard growth claims remain in CE's own Growth Roll. Missing catalog documents stop before committing. Class grants and equipped items use CE APIs. Race language prose is displayed for review, not converted into fake language names; some racial choices and non-structured prerequisites still require GM review. Before deploying to production, verify creation, grants and rollback in an isolated Foundry v14 world.
