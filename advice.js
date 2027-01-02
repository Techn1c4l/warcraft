// =============================================================================
// advice.js — Per-unit contextual suggestions shown in the floating bubble
// =============================================================================
// Each unit id maps to a function that inspects the board and returns the
// advice string to show, or null if there's nothing worth suggesting.
// Advice is advisory only — the player can still do anything.
// =============================================================================

'use strict';

const STRIPPABLE_CATEGORIES = ['mitigation', 'shield', 'counter', 'redirect'];

// --- Helpers ----------------------------------------------------------------

function adviceEnemies(unit) {
  return roster(enemy(unit.team)).filter(alive);
}

function adviceAllies(unit) {
  return roster(unit.team).filter(alive);
}

function adviceLowestHp(units) {
  return units.reduce((best, u) => (!best || u.hp < best.hp ? u : best), null);
}

function adviceMostWounded(units) {
  return units.reduce((best, u) => {
    if (!best) return u;
    const a = u.hp / u.maxHp;
    const b = best.hp / best.maxHp;
    return a < b ? u : best;
  }, null);
}

// "Wounded" = below 30% of max HP.
function adviceIsWounded(unit) {
  return unit.hp / unit.maxHp < 0.5;
}

// "Has a buffed attack" = has bloodlust (the only attack-buff in the game).
function adviceHasBuffedAttack(unit) {
  return hasEffectCategory(unit, 'attackBonus');
}

// "Shielded" = has any shield/armor effect that Shield Bash / Exorcism bypass.
function adviceIsShielded(unit) {
  return Array.isArray(unit.effects) &&
    unit.effects.some(effect => effect.category === 'shield');
}

// "Is a healer" = has a heal ability (Paladin's Heal).
function adviceIsHealer(unit) {
  return unit.id === 'paladin';
}

// "Can still use its ability" — for the advice functions to decide whether
// to suggest an ability or an attack.
function adviceCanAbility(unit, definition) {
  if (!activationLocked) return true;
  if (active()?.id !== unit.id) return true;
  return !abilitySlotUsed(unit, definition);
}

function adviceCanAttack(unit) {
  return !(activationLocked && active()?.id === unit.id && unit.usedA);
}

function effectName(id) {
  return (L.effectNames && L.effectNames[id]) || id;
}

// "Is debuffed" = has any effect whose factory declared kind === 'negative'.
// Localized names of the unit's negative effects, in the order they're stored.
function adviceNegativeEffectNames(unit) {
  return adviceNegativeEffects(unit).map(e => effectName(e.id))
}

function adviceNegativeEffects(unit) {
  if (!Array.isArray(unit.effects)) return [];
  return unit.effects.filter(e => e.kind === 'negative');
}

// "Has a strip-worthy buff" = a positive effect worth Whirlwind-ing off.
// (Dodge / shields / stance are the high-value strips.)

function adviceHasStrippableBuff(unit) {
  return Array.isArray(unit.effects) &&
    unit.effects.some(effect => STRIPPABLE_CATEGORIES.includes(effect.category));
}

// Execute's kill threshold, read from data.js so advice stays in sync.
function adviceExecuteThreshold() {
  const grunt = U['grunt'];
  const def = grunt && grunt.abilities.find(a => a.id === 'execute');
  return def && typeof def.percent === 'number' ? def.percent : 0.2;
}

function adviceExecuteCanKill(unit) {
  return unit.hp <= Math.ceil(unit.maxHp * adviceExecuteThreshold());
}

// A target Fireball can actually damage: not Dodging, not Invisible, not shielded.
function adviceFireballCanLand(unit) {
  return !(Array.isArray(unit.effects) &&
    unit.effects.some(effect => effect.category === 'mitigation' || effect.category === 'abilityMitigation'));
}

// Return the "best" target id from the list, or null if there's no clear best.
// Used to add the targetable-best class (brighter glow) during target selection.
function getBestTarget(abilityId, targets) {
  if (!targets || targets.length === 0) return null;
  if (targets.length === 1) return targets[0].id;

  switch (abilityId) {
    case 'execute':
      // Lowest HP — easiest kill.
      return targets.reduce((best, t) => t.hp < best.hp ? t : best).id;
    case 'heal':
    case 'regeneration':
      // Most wounded ally.
      return targets.reduce((best, t) => {
        const a = t.hp / t.maxHp, b = best.hp / best.maxHp;
        return a < b ? t : best;
      }).id;
    case 'firebomb':
    case 'aimedShot':
    case 'silencingShot':
    case 'slow':
    case 'mortalThrow':
      // Lowest HP enemy — most likely to be finished / most valuable to control.
      return targets.reduce((best, t) => t.hp < best.hp ? t : best).id;
    case 'shieldBash':
      // An enemy with high HP (bash guarantees the attack lands — best on a healthy target).
      // Or the lowest HP — for "finish" combos. Let's say lowest HP.
      return targets.reduce((best, t) => t.hp < best.hp ? t : best).id;
    case 'bloodlust':
    case 'haste':
    case 'unholyArmor':
    case 'intercept':
      // A non-self ally — usually the one with the most HP (best to buff) or
      // the most wounded (best to protect). For buffs: highest HP; for
      // protection: lowest HP.
      if (abilityId === 'intercept' || abilityId === 'unholyArmor') {
        return targets.reduce((best, t) => t.hp < best.hp ? t : best).id;
      }
      return targets.reduce((best, t) => t.hp > best.hp ? t : best).id;
    case 'runes':
      // An ally under attack (lowest HP).
      return targets.reduce((best, t) => t.hp < best.hp ? t : best).id;
    case 'curseOfWeakness':
      // Highest-HP enemy — the biggest attacker to debuff.
      return targets.reduce((best, t) => t.hp > best.hp ? t : best).id;
    case 'whirlwind':
      return targets.reduce((best, t) => {
        const a = adviceHasStrippableBuff(t).length;
        const b = adviceHasStrippableBuff(best).length;
        return a > b ? t : best;
      }).id;
    case 'cleanse':
      // Most negative effects — best cleanse value.
      return targets.reduce((best, t) => {
        const a = adviceNegativeEffects(t).length;
        const b = adviceNegativeEffects(best).length;
        return a > b ? t : best;
      }).id;
    case 'fireball':
      // Lowest HP clean target — most likely a kill.
      return targets
        .filter(adviceFireballCanLand)
        .reduce((best, t) => (!best || t.hp < best.hp ? t : best), null)?.id || null;
    default:
      return null;   // no clear best
  }
}

// Return the id of the "best" target from a list of valid ids — the lowest-HP
// unit. Returns null if there's no clear best (empty list or only one option).
function getBestTargetId(validIds) {
  if (!validIds || validIds.length === 0) return null;
  const units = validIds.map(id => U[id]).filter(Boolean);
  if (units.length === 0) return null;
  return units.reduce((best, u) => u.hp < best.hp ? u : best).id;
}

// --- Per-unit advice --------------------------------------------------------

const UNIT_ADVICE = {
  grunt: (unit) => {
    const canAbility = adviceCanAbility(unit);
    const canAttack  = adviceCanAttack(unit);
    const enemies    = adviceEnemies(unit);

    // 1. Execute — a target at ≤20% HP is a guaranteed kill.
    if (canAbility) {
      const executeTarget = enemies.find(adviceExecuteCanKill);
      if (executeTarget) {
        return L.advice.grunt.execute(executeTarget.name);
      }
    }

    // 2. Shield Wall — HP < 30%.
    if (canAbility && adviceIsWounded(unit)) {
      return L.advice.grunt.shieldWall;
    }

    // 3. Shield Bash — an enemy at 3–4 HP: Bash + attack guarantees the
    //    attack lands for full damage (up to 4), likely killing the target.
    if (canAbility && canAttack) {
      const bashTarget = enemies
        .filter(e => e.hp >= 3 && e.hp <= 4)
        .sort((a, b) => a.hp - b.hp)[0];
      if (bashTarget) {
        return L.advice.grunt.shieldBashTargeted(bashTarget.name);
      }
    }

    // 4. Shield Bash — fallback: the safest option when nothing more
    //    specific applies. Guarantees the attack lands.
    // if (canAbility && enemies.length) {
    //   const fallbackTarget = enemies.sort((a, b) => a.hp - b.hp)[0];
    //   return L.advice.grunt.shieldBashFallback(fallbackTarget.name);
    // }

    return L.advice.grunt.shieldBash;
  },

  troll: (unit) => {
    const canAbility = adviceCanAbility(unit);
    const enemies    = adviceEnemies(unit);
    const allies     = adviceAllies(unit);

    if (!canAbility) return null;

    // 1. Regeneration — HP < 30%.
    if (adviceIsWounded(unit)) {
        return L.advice.troll.regeneration;
    }

    // 2. Mortal Throw — a wounded enemy that the enemy Paladin could heal,
    //    and the Paladin hasn't acted yet this round (so it's likely to heal
    //    the wounded unit on its activation).
    const paladin = enemies.find(e => e.id === 'paladin');
    const paladinActed = paladin && activatedThisRound[paladin.team].includes('paladin');
    const woundedEnemy = enemies.find(e => adviceIsWounded(e));

    if (paladin && !paladinActed && woundedEnemy) {
        return L.advice.troll.mortalThrow(woundedEnemy.name);
    }

    // 3. Firebomb — any enemy (always useful chip).
    if (enemies.length) {
        return L.advice.troll.firebomb;
    }

    return null;
    },

  ogre: (unit) => {
    const canAbility = adviceCanAbility(unit);
    const canAttack  = adviceCanAttack(unit);
    const allies     = adviceAllies(unit);
    const enemies    = adviceEnemies(unit);

    if (!canAbility) return null;

    // 1. Runes — a wounded ally.
    const woundedAlly = allies.find(a => a.id !== unit.id && adviceIsWounded(a));
    if (woundedAlly) {
        return L.advice.ogre.runes(woundedAlly.name);
    }

    // 2. Curse of Weakness — the highest-HP enemy that isn't already cursed.
    //    (Cursing the biggest attacker is the best attack-debuff value.)
    const curseTarget = enemies
        .filter(e => !hasEffect(e, 'curseOfWeakness'))
        .sort((a, b) => b.hp - a.hp)[0];
    if (curseTarget) {
        return L.advice.ogre.curseOfWeakness(curseTarget.name);
    }

    // 3. Bloodlust — an ally without Bloodlust.
    const unbuffedAlly = allies.find(a => !hasEffectCategory(a, 'attackBonus'));
    if (unbuffedAlly) {
        return L.advice.ogre.bloodlust;
    }

    // 4. Haste — fallback.
    return L.advice.ogre.haste;
    },

  dk: (unit) => {
    const canAbility = adviceCanAbility(unit);
    const allies     = adviceAllies(unit);
    const enemies    = adviceEnemies(unit);

    if (!canAbility) return null;

    // 1. Unholy Armor — a wounded ally.
    const woundedAlly = allies.find(a => a.id !== unit.id && adviceIsWounded(a));
    if (woundedAlly) {
        return L.advice.dk.unholyArmor(woundedAlly.name);
    }

    // 2. Whirlwind — an enemy with Dodge at or below the Execute threshold is
    //    the highest-value strip (it opens the Grunt's Execute).
    const threshold = adviceExecuteThreshold();
    const dodgeExecuteTarget = enemies.find(
        e => (hasEffectCategory(e, 'mitigation') || hasEffectCategory(e, 'abilityMitigation')) && e.hp <= threshold
    );
    if (dodgeExecuteTarget) {
        return L.advice.dk.whirlwindExecute(dodgeExecuteTarget.name, threshold);
    }

    // 3. Life Drain — DK is wounded and there's an enemy to drain.
    if (adviceIsWounded(unit) && enemies.length) {
        return L.advice.dk.lifeDrain;
    }

    // 4. Whirlwind — the enemy with the most strippable buffs.
    const stripTarget = enemies
        .filter(adviceHasStrippableBuff)
        .sort((a, b) => b.effects.length - a.effects.length)[0];
    if (stripTarget) {
        return L.advice.dk.whirlwind(stripTarget.name);
    }

    // 5. Dark Pact — a wounded ally + a donor with >1 HP.
    // Dark Pact — transfer HP from a donor to a wounded recipient.
    const pactPairs = allies.some(donor =>
    {
        if (donor.hp <= 1)
        {
          return false;
        }

        return allies.some(recipient =>
        {
          if (recipient.id === donor.id)
          {
              return false;
          }

          if (recipient.hp >= recipient.maxHp)
          {
              return false;
          }

          if (hasEffect(recipient, 'healBlock'))
          {
              return false;
          }

          return true;
        });
    });

    if(pactPairs)
    {
      return L.advice.dk.darkPact;
    }

    // 6. Death and Decay — fallback.
    if (enemies.length) {
        return L.advice.dk.deathAndDecay;
    }

    return null;
  },

  footman: (unit) => {
    const canAbility = adviceCanAbility(unit);
    const allies     = adviceAllies(unit);
    const enemies    = adviceEnemies(unit);

    if (!canAbility) return null;

    // 1. Intercept — a wounded ally.
    const woundedAlly = allies.find(a => a.id !== unit.id && adviceIsWounded(a));
    if (woundedAlly) {
      return L.advice.footman.intercept(woundedAlly.name);
    }

    // 2. Sunder — an enemy with a positive effect the Footman can strip
    //    (only when Stance is up; otherwise it's just 2 damage).
    const stanceUp = hasEffect(unit, 'defensiveStance');
    if (stanceUp && enemies.length) {
      const buffed = enemies.find(e =>
        Array.isArray(e.effects) && e.effects.some(eff => eff.kind === 'positive')
      );
      if (buffed) {
        return L.advice.footman.sunder(buffed.name);
      }
    }

    // 3. Defensive Stance — Footman is wounded (or about to be).
    if (adviceIsWounded(unit)) {
      return L.advice.footman.defensiveStance;
    }

    // 4. Sunder — fallback damage (any enemy).
    if (enemies.length) {
      const target = enemies.sort((a, b) => a.hp - b.hp)[0];
      return L.advice.footman.sunderPlain(target.name);
    }

    return L.advice.sunderPlain;
  },

  archer: (unit) => {
    const canAbility = adviceCanAbility(unit);
    const enemies    = adviceEnemies(unit);

    if (!canAbility) return null;

    // 1. Aimed Shot — an enemy below half HP (3 damage).
    const belowHalf = enemies.find(e => e.hp * 2 < e.maxHp);
    if (belowHalf) {
      return L.advice.archer.aimedShot;
    }

    // 2. Silencing Shot — any enemy.
    if (enemies.length) {
      return L.advice.archer.silencingShot;
    }

    // 3. Dodge — Archer is wounded.
    if (adviceIsWounded(unit)) {
      return L.advice.archer.dodge;
    }

    return null;
  },

  paladin: (unit) => {
    const canAbility = adviceCanAbility(unit);
    const allies     = adviceAllies(unit);
    const enemies    = adviceEnemies(unit);

    if (!canAbility) return null;

    // 1. Heal — a wounded ally.
    const woundedAlly = allies.find(a => a.id !== unit.id && adviceIsWounded(a));
    if (woundedAlly) {
        return L.advice.paladin.heal(woundedAlly.name);
    }

    // 2. Cleanse — an ally carrying negative effects (Burn first: it can kill).
    const debuffedAllies = allies
        .filter(a => adviceNegativeEffects(a).length > 0)
        .sort((a, b) => adviceNegativeEffects(b).length - adviceNegativeEffects(a).length);

    if (debuffedAllies.length > 0) {
      const worst = debuffedAllies[0];
      const names = adviceNegativeEffectNames(worst);

      if (hasEffectCategory(worst, 'damage')) {
        return L.advice.paladin.cleanseBurn(worst.name, names.join(', '));
      }
      return L.advice.paladin.cleanse(worst.name, names.join(', '));
    }

    // 3. Holy Shock — Paladin is wounded and there's an enemy.
    if (adviceIsWounded(unit) && enemies.length) {
        return L.advice.paladin.holyShock;
    }

    // 4. Exorcism — an armored enemy (bypasses shields).
    const armoredEnemy = enemies.find(adviceIsShielded);
    if (armoredEnemy) {
        return L.advice.paladin.exorcism;
    }

    return null;
  },

  mage: (unit) => {
    const canAbility = adviceCanAbility(unit);
    const enemies    = adviceEnemies(unit);

    if (!canAbility) return null;

    const fireballDef = unit.abilities.find(a => a.id === 'fireball');
    const fireballAmount = fireballDef ? fireballDef.amount : 2;

    // 1. Invisibility — Mage is wounded.
    if (adviceIsWounded(unit)) {
      return L.advice.mage.invisibility;
    }

    // 2. Fireball — lethal: a clean target at or below Fireball's damage.
    //    (Fireball strips shields first, so a shielded target at ≤ amount is
    //    also lethal — the shield is gone before the 2 lands.)
    if (fireballDef) {
      const lethal = enemies.find(e => e.hp <= fireballAmount && adviceFireballCanLand(e));
      if (lethal) {
        return L.advice.mage.fireballKill(lethal.name);
      }
    }

    // 3. Fireball — strip a shield: an enemy with a shield effect is the
    //    highest-value Fireball target (strips the shield for the team).
    if (fireballDef) {
      const shielded = enemies.find(e =>
        Array.isArray(e.effects) && e.effects.some(eff => eff.category === 'shield')
      );
      if (shielded) {
        return L.advice.mage.fireballStrip(shielded.name);
      }
    }

    // 4. Slow — an enemy with a buffed attack.
    const dangerousEnemy = enemies.find(adviceHasBuffedAttack);
    if (dangerousEnemy) {
      return L.advice.mage.slow(dangerousEnemy.name);
    }

    // 5. Blizzard — 3+ enemies.
    if (enemies.length >= 3) {
      return L.advice.mage.blizzard;
    }

    // 6. Fireball — generic damage fallback, if there's a clean target.
    if (fireballDef) {
      const cleanEnemies = enemies.filter(adviceFireballCanLand);
      const best = cleanEnemies.sort((a, b) => a.hp - b.hp)[0];
      if (best) {
        return L.advice.mage.fireball(best.name);
      }
    }

    // 7. Lightning Strike — fallback (any enemy).
    if (enemies.length) {
      return L.advice.mage.lightningStrike;
    }

    return null;
  }
};

// --- Entry point ------------------------------------------------------------

function getAdvice(unit) {
  try {
    if (!unit || !alive(unit)) return null;
    if (over) return null;
    const fn = UNIT_ADVICE[unit.id];
    if (!fn) return null;
  
    return fn(unit);
  } catch (e) {
    return null;
  }
}