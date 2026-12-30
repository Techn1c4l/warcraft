const GAME_DATA = {
  settings: {
    attack: {
      1: 1,
      2: 1,
      3: 2,
      4: 2,
      5: 3,
      6: 4
    },
    defense: {
      1: 0,
      2: 0,
      3: 1,
      4: 1,
      5: 1,
      6: 2
    },
    soundVolume: 0.4
  },
  teams: {
    horde: {
      name: L.teams.horde,
      units: [{
          id: "grunt",
          name: L.units.grunt,
          hp: 10,
          icon: "grunt.png",
          attackSound: "sword.wav",
          abilities: [{
              id: "shieldWall",
              name: L.abilities.shieldWall.name,
              icon: "shield-wall.png",
              sound: "shield-wall.wav",
              desc: L.abilities.shieldWall.desc,
              type: "shield",
              amount: 2
            },
            {
              id: "shieldBash",
              name: L.abilities.shieldBash.name,
              icon: "shield-bash.png",
              sound: "shield-bash.wav",
              desc: L.abilities.shieldBash.desc,
              type: "bash"
            },
            {
              id: "execute",
              name: L.abilities.execute.name,
              icon: "execute.png",
              sound: "execute.wav",
              desc: L.abilities.execute.desc,
              type: "execute",
              amount: 2
            }
          ]
        },
        {
          id: "troll",
          name: L.units.troll,
          hp: 8,
          icon: "troll-axethrower.png",
          attackSound: "axe.wav",
          abilities: [{
              id: "regeneration",
              name: L.abilities.regeneration.name,
              icon: "regeneration.png",
              sound: "regeneration.wav",
              desc: L.abilities.regeneration.desc,
              type: "regen",
              amount: 2
            },
            {
              id: "mortalThrow",
              name: L.abilities.mortalThrow.name,
              icon: "mortal-throw.png",
              sound: "axe.wav",
              desc: L.abilities.mortalThrow.desc,
              type: "mortal"
            },
            {
              id: "firebomb",
              name: L.abilities.firebomb.name,
              icon: "firebomb.png",
              sound: "firebomb.wav",
              desc: L.abilities.firebomb.desc,
              type: "firebomb",
              amounts: [1, 2]
            }
          ]
        },
        {
          id: "ogre",
          name: L.units.ogre,
          hp: 9,
          icon: "ogre-mage.png",
          attackSound: "punch.wav",
          abilities: [{
              id: "bloodlust",
              name: L.abilities.bloodlust.name,
              icon: "bloodlust.png",
              sound: "bloodlust.wav",
              desc: L.abilities.bloodlust.desc,
              type: "bloodlust",
              amount: 2
            },
            {
              id: "runes",
              name: L.abilities.runes.name,
              icon: "runes.png",
              sound: "runes.wav",
              desc: L.abilities.runes.desc,
              type: "runes",
              amount: 2
            },
            {
              id: "haste",
              name: L.abilities.haste.name,
              icon: "haste.png",
              sound: "haste.wav",
              desc: L.abilities.haste.desc,
              type: "haste"
            },
            {
              id: "curseOfWeakness",
              name: L.abilities.curseOfWeakness.name,
              icon: "curse-of-weakness.png",
              sound: "curse-of-weakness.wav",
              desc: L.abilities.curseOfWeakness.desc,
              type: "weakness",
              amount: 2
            }
          ]
        },
        {
          id: "dk",
          name: L.units.dk,
          hp: 8,
          icon: "death-knight.png",
          attackSound: "dark-spell.wav",
          abilities: [{
              id: "unholyArmor",
              name: L.abilities.unholyArmor.name,
              icon: "unholy-armor.png",
              sound: "unholy-armor.wav",
              desc: L.abilities.unholyArmor.desc,
              type: "armor",
              amount: 2
            },
            {
              id: "lifeDrain",
              name: L.abilities.lifeDrain.name,
              icon: "life-drain.png",
              sound: "life-drain.wav",
              desc: L.abilities.lifeDrain.desc,
              type: "drain",
              amount: 2,
            },
            {
              id: "darkPact",
              name: L.abilities.darkPact.name,
              icon: "dark-pact.png",
              sound: "dark-pact.wav",
              desc: L.abilities.darkPact.desc,
              type: "pact",
              amounts: [1, 2]
            },
            {
              id: "deathAndDecay",
              name: L.abilities.deathAndDecay.name,
              icon: "death-and-decay.png",
              sound: "death-and-decay.wav",
              desc: L.abilities.deathAndDecay.desc,
              type: "damage",
              amounts: [1, 1]
            },
            {
              id: "whirlwind",
              name: L.abilities.whirlwind.name,
              icon: "whirlwind.png",
              sound: "whirlwind.wav",
              desc: L.abilities.whirlwind.desc,
              type: "whirlwind"
            }
          ]
        },
      ]
    },
    alliance: {
      name: L.teams.alliance,
      units: [{
          id: "footman",
          name: L.units.footman,
          hp: 10,
          icon: "footman.png",
          attackSound: "sword.wav",
          abilities: [{
              id: "intercept",
              name: L.abilities.intercept.name,
              icon: "intercept.png",
              sound: "intercept.wav",
              desc: L.abilities.intercept.desc,
              type: "intercept"
            },
            {
              id: "defensiveStance",
              name: L.abilities.defensiveStance.name,
              icon: "defensive-stance.png",
              sound: "defensive-stance.wav",
              desc: L.abilities.defensiveStance.desc,
              type: "stance",
              amount: 1
            },
            {
              id: "retaliation",
              name: L.abilities.retaliation.name,
              icon: "retaliation.png",
              sound: "retaliation.wav",
              desc: L.abilities.retaliation.desc,
              type: "retaliation",
              amount: 2
            }
          ]
        },
        {
          id: "archer",
          name: L.units.archer,
          hp: 8,
          icon: "elven-archer.png",
          attackSound: "bow.wav",
          abilities: [{
              id: "aimedShot",
              name: L.abilities.aimedShot.name,
              icon: "aimed-shot.png",
              sound: "shot.wav",
              desc: L.abilities.aimedShot.desc,
              type: "damage",
              amounts: [2, 3]
            },
            {
              id: "silencingShot",
              name: L.abilities.silencingShot.name,
              icon: "silencing-shot.png",
              sound: "shot.wav",
              desc: L.abilities.silencingShot.desc,
              type: "silence"
            },
            {
              id: "dodge",
              name: L.abilities.dodge.name,
              icon: "dodge.png",
              sound: "dodge.wav",
              desc: L.abilities.dodge.desc,
              type: "dodge"
            }
          ]
        },
        {
          id: "paladin",
          name: L.units.paladin,
          hp: 9,
          icon: "paladin.png",
          attackSound: "sword.wav",
          abilities: [{
              id: "exorcism",
              name: L.abilities.exorcism.name,
              icon: "exorcism.png",
              sound: "exorcism.wav",
              desc: L.abilities.exorcism.desc,
              type: "damage",
              amount: 2
            },
            {
              id: "heal",
              name: L.abilities.heal.name,
              icon: "heal.png",
              sound: "heal.wav",
              desc: L.abilities.heal.desc,
              type: "heal",
              amount: 2
            },
            {
              id: "holyShock",
              name: L.abilities.holyShock.name,
              icon: "holy-shock.png",
              sound: "holy-shock.wav",
              desc: L.abilities.holyShock.desc,
              type: "shock",
              amounts: [2, 2]
            },
            {
              id: "cleanse",
              name: L.abilities.cleanse.name,
              icon: "cleanse.png",
              sound: "cleanse.wav",
              desc: L.abilities.cleanse.desc,
              type: "cleanse"
            }
          ]
        },
        {
          id: "mage",
          name: L.units.mage,
          hp: 8,
          icon: "mage.png",
          attackSound: "spell.wav",
          abilities: [{
              id: "invisibility",
              name: L.abilities.invisibility.name,
              icon: "invisibility.png",
              sound: "invisibility.wav",
              desc: L.abilities.invisibility.desc,
              type: "invisibility"
            },
            {
              id: "lightningStrike",
              name: L.abilities.lightningStrike.name,
              icon: "lightning-strike.png",
              sound: "lightning-strike.wav",
              desc: L.abilities.lightningStrike.desc,
              type: "lightning",
              amounts: [2, 1]
            },
            {
              id: "blizzard",
              name: L.abilities.blizzard.name,
              icon: "blizzard.png",
              sound: "blizzard.wav",
              desc: L.abilities.blizzard.desc,
              type: "blizzard",
              amounts: [1, 1]
            },
            {
              id: "slow",
              name: L.abilities.slow.name,
              icon: "slow.png",
              sound: "slow.wav",
              desc: L.abilities.slow.desc,
              type: "slow",
              amount: 2
            },
            {
              id: "fireball",
              name: L.abilities.fireball.name,
              icon: "fireball.png",
              sound: "fireball.wav",
              desc: L.abilities.fireball.desc,
              type: "damage",
              amount: 2
            }
          ]
        },
      ]
    }
  }
};