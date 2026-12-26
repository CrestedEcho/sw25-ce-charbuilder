export const RULES_TABLES = {
  "normalCreation": {
    "source": "CR I, pp. 61-84",
    "startingMoney": 1200,
    "startingReputation": 0,
    "startingAbyssShards": 0,
    "featSlotLevels": [
      1,
      3,
      5,
      7,
      9,
      11,
      13,
      15
    ],
    "modifierDivisor": 6
  },
  "expTables": {
    "source": "CR I & sw25-ce module/documents/item.mjs (cumulative XP at level index 0..15)",
    "A": [
      0,
      1000,
      2000,
      3500,
      5000,
      7000,
      9500,
      12500,
      16500,
      21500,
      27500,
      35000,
      44000,
      54500,
      66500,
      80000
    ],
    "B": [
      0,
      500,
      1500,
      2500,
      4000,
      5500,
      7500,
      10000,
      13000,
      17000,
      22000,
      28000,
      35500,
      44500,
      55000,
      67000
    ]
  },
  "pointBuy": {
    "source": "Epic Treasury (ET), p. 64",
    "rule": "Sum of chosen A-F point costs must be <= 0. Human Adventurer starting Skill/Body/Mind 2d rolls have a separate point pool that must also total <= 0.",
    "af1d": {
      "1": -15,
      "2": -10,
      "3": -5,
      "4": 5,
      "5": 10,
      "6": 20
    },
    "af2d": {
      "2": -25,
      "3": -20,
      "4": -15,
      "5": -10,
      "6": -5,
      "7": 0,
      "8": 5,
      "9": 10,
      "10": 20,
      "11": 40,
      "12": 70
    },
    "humanAdventurer2d": {
      "2": -100,
      "3": -80,
      "4": -60,
      "5": -40,
      "6": -20,
      "7": 0,
      "8": 20,
      "9": 40,
      "10": 70,
      "11": 110,
      "12": 160
    }
  },
  "highLevelCreation": {
    "source": "Core Rulebook III (CR III), p. 73",
    "rows": [
      {
        "label": "3-4",
        "growths": 2,
        "additionalXp": 2500,
        "money": 2500,
        "reputation": 30,
        "abyssShards": 1,
        "averageGrowths": {
          "balanced": [
            1,
            1,
            0,
            0,
            0,
            0
          ]
        }
      },
      {
        "label": "4-5",
        "growths": 5,
        "additionalXp": 7000,
        "money": 6000,
        "reputation": 80,
        "abyssShards": 2,
        "averageGrowths": {
          "balanced": [
            1,
            1,
            1,
            1,
            1,
            0
          ]
        }
      },
      {
        "label": "5-6",
        "growths": 9,
        "additionalXp": 13000,
        "money": 14000,
        "reputation": 150,
        "abyssShards": 3,
        "averageGrowths": {
          "balanced": [
            2,
            2,
            2,
            2,
            1,
            0
          ]
        }
      },
      {
        "label": "6-7",
        "growths": 13,
        "additionalXp": 20000,
        "money": 24000,
        "reputation": 250,
        "abyssShards": 5,
        "averageGrowths": {
          "focused": [
            4,
            3,
            3,
            2,
            1,
            0
          ],
          "balanced": [
            3,
            3,
            2,
            2,
            2,
            1
          ]
        }
      },
      {
        "label": "7-8",
        "growths": 17,
        "additionalXp": 27000,
        "money": 36000,
        "reputation": 350,
        "abyssShards": 7,
        "averageGrowths": {
          "focused": [
            5,
            4,
            3,
            3,
            2,
            0
          ],
          "balanced": [
            4,
            3,
            3,
            3,
            2,
            2
          ]
        }
      },
      {
        "label": "8-9",
        "growths": 22,
        "additionalXp": 37000,
        "money": 54000,
        "reputation": 500,
        "abyssShards": 9,
        "averageGrowths": {
          "focused": [
            6,
            5,
            4,
            4,
            2,
            1
          ],
          "balanced": [
            5,
            4,
            4,
            4,
            3,
            2
          ]
        }
      },
      {
        "label": "9-10",
        "growths": 28,
        "additionalXp": 47000,
        "money": 80000,
        "reputation": 700,
        "abyssShards": 12,
        "averageGrowths": {
          "focused": [
            8,
            6,
            5,
            5,
            3,
            1
          ],
          "balanced": [
            6,
            5,
            5,
            5,
            4,
            3
          ]
        }
      },
      {
        "label": "10-11",
        "growths": 34,
        "additionalXp": 62000,
        "money": 120000,
        "reputation": 900,
        "abyssShards": 15,
        "averageGrowths": {
          "focused": [
            9,
            7,
            7,
            6,
            4,
            1
          ],
          "balanced": [
            7,
            6,
            6,
            6,
            5,
            4
          ]
        }
      },
      {
        "label": "11-12",
        "growths": 44,
        "additionalXp": 82000,
        "money": 160000,
        "reputation": 1300,
        "abyssShards": 21,
        "averageGrowths": {
          "focused": [
            12,
            10,
            9,
            7,
            5,
            1
          ],
          "balanced": [
            10,
            9,
            7,
            7,
            6,
            5
          ]
        }
      },
      {
        "label": "12-13",
        "growths": 54,
        "additionalXp": 102000,
        "money": 210000,
        "reputation": 1700,
        "abyssShards": 30,
        "averageGrowths": {
          "focused": [
            15,
            12,
            10,
            9,
            6,
            2
          ],
          "balanced": [
            12,
            10,
            9,
            9,
            8,
            6
          ]
        }
      },
      {
        "label": "13-14",
        "growths": 65,
        "additionalXp": 132000,
        "money": 270000,
        "reputation": 2200,
        "abyssShards": 39,
        "averageGrowths": {
          "focused": [
            18,
            14,
            13,
            11,
            7,
            2
          ],
          "balanced": [
            14,
            13,
            11,
            11,
            9,
            7
          ]
        }
      },
      {
        "label": "14-15",
        "growths": 77,
        "additionalXp": 162000,
        "money": 350000,
        "reputation": 2800,
        "abyssShards": 48,
        "averageGrowths": {
          "focused": [
            21,
            17,
            15,
            13,
            9,
            2
          ],
          "balanced": [
            17,
            15,
            13,
            13,
            11,
            8
          ]
        }
      },
      {
        "label": "15+ A",
        "growths": 90,
        "additionalXp": 197000,
        "money": 450000,
        "reputation": 3500,
        "abyssShards": 57,
        "averageGrowths": {
          "focused": [
            25,
            20,
            17,
            15,
            10,
            3
          ],
          "balanced": [
            20,
            17,
            15,
            15,
            13,
            10
          ]
        }
      },
      {
        "label": "15+ B",
        "growths": 100,
        "additionalXp": 217000,
        "money": 500000,
        "reputation": 4000,
        "abyssShards": 66,
        "averageGrowths": {
          "focused": [
            28,
            22,
            19,
            17,
            11,
            3
          ],
          "balanced": [
            22,
            19,
            17,
            17,
            14,
            11
          ]
        }
      },
      {
        "label": "15+ C",
        "growths": 110,
        "additionalXp": 247000,
        "money": 550000,
        "reputation": 4500,
        "abyssShards": 75,
        "averageGrowths": {
          "focused": [
            31,
            25,
            21,
            18,
            12,
            3
          ],
          "balanced": [
            25,
            22,
            18,
            18,
            15,
            12
          ]
        }
      }
    ]
  },
  "compendiumPacks": {
    "moduleId": "sw25-compendium",
    "races": "sw25-compendium.sw-races",
    "classes": "sw25-compendium.sw-classes",
    "feats": "sw25-compendium.sw-feats",
    "spells": "sw25-compendium.sw-spells",
    "techniques": "sw25-compendium.sw25-class-techniques",
    "items": "sw25-compendium.sw-items"
  }
};
