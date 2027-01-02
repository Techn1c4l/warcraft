// =============================================================================
// abilities.js — Ability implementations
// =============================================================================
// Abilities grant effects via addEffect/createEffect only. No status flags.
// Numeric values come from data.js: `amount` for single values, `amounts[]`
// for multi-value abilities (positional meaning documented in data.js).
// =============================================================================

'use strict';

function abilityShieldWall({ caster, definition, finish })
{
  addEffect(caster, createEffect('shieldWall', { remaining: scaledAmount(definition.amount, definition) }));
  addLog(L.logs.shieldWall(caster.name, definition.amount));
  finish();
}

function abilityShieldBash({ enemies, selectTarget, finish })
{
  selectTarget(
    L.prompts.shieldBash,
    enemies,
    target =>
    {
      const probe = { type: 'harmful', cancelled: false, target: target };
      dispatchEffects(target, 'beforeHarmful', probe);

      if (!probe.cancelled)
      {
        addEffect(target, createEffect('bash'));
        addLog(L.logs.shieldBash(target.name));
      }

      finish();
    }
  );
}

function abilityExecute({ caster, enemies, selectTarget, definition, finish })
{
  const threshold = unit => unit.hp <= Math.ceil(unit.maxHp * definition.percent);

  selectTarget(
    L.prompts.execute(definition),
    enemies.filter(threshold),
    target =>
    {
      const probe = { type: 'harmful', cancelled: false, target: target };
      dispatchEffects(target, 'beforeHarmful', probe);

      if (!probe.cancelled)
      {
        addLog(L.logs.execute(caster.name, target.name));
        kill(caster.team, target, caster);
      }

      finish();
    },
    null,
    true
  );
}

function abilityRegeneration({ caster, definition, finish })
{
  if (caster.hp >= caster.maxHp) {
    addLog(L.logs.noHealingRequired(caster.name));
    return;
  }

  const restored = restoreHealth(caster, scaledAmount(definition.amount, definition), L.abilities.regeneration.name);

  if(restored > 0)
  {
    addLog(L.logs.regeneration(caster.name, restored));
  }

  finish();
}

function abilityMortalThrow({ caster, enemies, selectTarget, finish })
{
  selectTarget(L.prompts.enemy, enemies, target =>
  {
    const probe = { type: 'harmful', cancelled: false, target: target };
    dispatchEffects(target, 'beforeHarmful', probe);

    if (!probe.cancelled)
    {
      caster.medals.help++;

      addEffect(target, createEffect('healBlock'));
      addLog(L.logs.mortalPenalty(target.name));
    }

    finish();
  });
}

function abilityFirebomb({ caster, enemies, selectTarget, definition, finish })
{
  selectTarget(L.prompts.enemy, enemies, target =>
  {
    const probe = { type: 'harmful', cancelled: false, target: target };
    dispatchEffects(target, 'beforeHarmful', probe);

    if (!probe.cancelled)
    {
      const immediate = scaledAmount(definition.amounts[0], definition);
      const burnAmount = scaledAmount(definition.amounts[1], definition);

      const dealt = hit(target, immediate, caster, 'ability');

      if (dealt > 0 && alive(target))
      {
        caster.medals.help++;

        addEffect(target, createEffect('burn', {
          amount: burnAmount,
          sourceId: caster.id
        }));
        addLog(L.logs.firebomb(target.name));
      }
    }

    finish();
  });
}

function abilityBloodlust({ caster, allies, selectTarget, definition, finish })
{
  selectTarget(L.prompts.ally, allies, target =>
  {
    if(caster.id !== target.id)
    {
      caster.medals.help++;
    }
    
    addEffect(target, createEffect('bloodlust', { amount: definition.amount }));
    addLog(L.logs.bloodlust(target.name));
    finish();
  });
}

function abilityRunes({ caster, allies, selectTarget, definition, finish })
{
  selectTarget(L.prompts.ally, allies, target =>
  {
    if(caster.id !== target.id)
    {
      caster.medals.help++;
    }

    addEffect(target, createEffect('runes', { amount: definition.amount }));
    addLog(L.logs.runesReady(target.name));
    finish();
  });
}

function abilityHaste({ caster, allies, selectTarget, finish })
{
  selectTarget(L.prompts.ally, allies, target =>
  {
    if(caster.id !== target.id)
    {
      caster.medals.help++;
    }
    
    addEffect(target, createEffect('haste'));
    addLog(L.logs.hasteReady(target.name));
    finish();
  });
}

function abilityCurseOfWeakness({ caster, enemies, selectTarget, definition, finish })
{
  selectTarget(L.prompts.enemy, enemies, target =>
  {
    const probe = { type: 'harmful', cancelled: false, target: target };
    dispatchEffects(target, 'beforeHarmful', probe);

    if (!probe.cancelled)
    {
      caster.medals.help++;

      addEffect(target, createEffect('curseOfWeakness', { amount: definition.amount }));
      addLog(L.logs.curseOfWeakness(caster.name, target.name, definition.amount));
    }

    finish();
  });
}

function abilityUnholyArmor({ caster, allies, selectTarget, definition, finish })
{
  selectTarget(L.prompts.ally, allies, target =>
  {
    if(caster.id !== target.id)
    {
      caster.medals.help++;
    }

    addEffect(target, createEffect('unholyArmor', { remaining: definition.amount }));
    addLog(L.logs.armorReady(target.name, definition.amount));
    finish();
  });
}

function abilityLifeDrain({ caster, enemies, selectTarget, definition, finish })
{
  selectTarget(L.prompts.enemy, enemies, target =>
  {
    const probe = { type: 'harmful', cancelled: false, target: target };
    dispatchEffects(target, 'beforeHarmful', probe);

    if (!probe.cancelled)
    {
      // Life Drain is a transfer, not an attack: it bypasses hit() so shields
      // and damage reactions don't apply. The enemy always loses up to
      // definition.amount HP (never below 1); the DK gains whatever fits
      // under its max HP.
      const drain = Math.max(0, Math.min(scaledAmount(definition.amount, definition), target.hp - 1));

      if (drain > 0)
      {
        target.hp -= drain;

        const healed = restoreHealth(caster, drain, L.abilities.lifeDrain.name);

        if (healed > 0)
        {
          addLog(L.logs.lifeDrain(caster.name, target.name, drain, healed));
        }
        else
        {
          addLog(L.logs.lifeDrainNoHeal(caster.name, target.name, drain));
        }
      }
    }

    finish();
  });
}

function abilityDarkPact({ caster, allies, selectTarget, definition, finish })
{
  const donors = allies.filter(unit => unit.hp > 1);

  selectTarget(L.prompts.donor, donors, donor =>
  {
    const recipients = allies.filter(
      unit => unit.id !== donor.id && unit.hp < unit.maxHp
    );

    selectTarget(
      L.prompts.recipient,
      recipients,
      recipient =>
      {
        const cost = scaledAmount(definition.amounts[0], definition);
        const gain = scaledAmount(definition.amounts[1], definition);

        const amount = transferHealth(donor, recipient, gain, L.abilities.darkPact.name, cost);
        if (amount > 0) {
          caster.medals.help++;
          addLog(L.logs.darkPact(amount, donor.name, recipient.name));
        }
        finish();
      },
      null,
      false,
      { amount: scaledAmount(definition.amounts[1], definition), kind: 'heal' }  // recipient hint
    );
  },
  null,
  false,
  { amount: scaledAmount(definition.amounts[0], definition), kind: 'damage' }    // donor hint
  );
}

function abilityDeathAndDecay({ caster, definition, finish })
{
  const enemies = roster(enemy(caster.team)).filter(alive);

  if (enemies.length === 0)
  {
    finish();
    return;
  }

  const base = scaledAmount(definition.amounts[0], definition);
  const bonus = scaledAmount(definition.amounts[1], definition);

  const strongest = enemies.reduce((best, unit) =>
  {
    if (!best) return unit;
    if (unit.hp > best.hp) return unit;
    if (unit.hp === best.hp && unit.maxHp > best.maxHp) return unit;
    return best;
  }, null);

  for (const target of enemies)
  {
    const amount = target.id === strongest.id ? base + bonus : base;
    hit(target, amount, caster);
  }

  finish();
}

function abilityWhirlwind({ caster, enemies, selectTarget, finish })
{
  selectTarget(L.prompts.enemy, enemies, target =>
  {
    if (!Array.isArray(target.effects) || target.effects.length === 0)
    {
      addLog(L.logs.whirlwindNothing(target.name));
      finish();
      return;
    }

    const removed = target.effects
      .filter(effect => effect.kind === 'positive')
      .map(effect => effect.id);

    if (removed.length === 0)
    {
      addLog(L.logs.whirlwindNothing(target.name));
      finish();
      return;
    }

    target.effects = target.effects.filter(effect => effect.kind !== 'positive');

    if (removed.length > 0)
    {
      caster.medals.help++;

      addLog(L.logs.whirlwind(caster.name, target.name, removed.map(getEffectName)));
    }

    finish();
  });
}

function abilityDefensiveStance({ caster, definition, finish })
{
  addEffect(caster, createEffect('defensiveStance', { amount: definition.amount }));
  addLog(L.logs.defensiveStance(caster.name, definition.amount));
  finish();
}

function abilityIntercept({ caster, allies, selectTarget, finish })
{
  const targets = allies.filter(unit => unit.id !== 'footman');

  selectTarget(L.prompts.intercept, targets, target =>
  {
    caster.medals.help++;

    addEffect(target, createEffect('intercept'));
    addLog(L.logs.interceptReady(target.name));
    finish();
  });
}

function abilitySunder({ caster, enemies, selectTarget, definition, finish })
{
  selectTarget(L.prompts.enemy, enemies, target =>
  {
    const dealt = hit(target, scaledAmount(definition.amount, definition), caster, 'ability');

    if (dealt > 0 && alive(target)) 
    {
      const removed = stripOnePositiveEffect(target);

      if (removed)
      {
        addLog(L.logs.sunderStrip(
          target.name,
          L.effectNames[removed] || removed
        ));
      }
    }

    finish();
  });
}

function abilityAimedShot({ caster, enemies, selectTarget, definition, finish })
{
  selectTarget(L.prompts.enemy, enemies, target =>
  {
    const base = scaledAmount(definition.amounts[0], definition);
    const belowHalf = scaledAmount(definition.amounts[1], definition);

    const amount = target.hp * 2 < target.maxHp ? belowHalf : base;
    hit(target, amount, caster);
    finish();
  });
}

function abilitySilencingShot({ caster, enemies, selectTarget, finish })
{
  selectTarget(L.prompts.silence, enemies, target =>
  {
    const probe = { type: 'harmful', cancelled: false, target: target };
    dispatchEffects(target, 'beforeHarmful', probe);

    if (!probe.cancelled)
    {
      caster.medals.help++;

      addEffect(target, createEffect('silence'));
      addLog(L.logs.silenced(target.name));
    }

    finish();
  });
}

function abilityDodge({ caster, finish })
{
  addEffect(caster, createEffect('dodge'));
  addLog(L.logs.dodgeReady(caster.name));
  finish();
}

function abilityExorcism({ caster, enemies, selectTarget, definition, finish })
{
  selectTarget(L.prompts.enemy, enemies, target =>
  {
    hit(target, scaledAmount(definition.amount, definition), caster, 'ability', { bypassShield: true });
    finish();
  });
}

function abilityHeal({ caster, allies, selectTarget, definition, finish })
{
  selectTarget(L.prompts.ally, allies, target =>
  {
    const healing = restoreHealth(target, scaledAmount(definition.amount, definition), L.abilities.heal.name);

    if (healing > 0)
    {
      if(caster.id !== target.id)
      {
        caster.medals.help++;
      }
    
      addLog(L.logs.healing(caster.name, healing, target.name));
    }

    finish();
  });
}

function abilityHolyShock({ caster, enemies, selectTarget, definition, finish })
{
  selectTarget(L.prompts.enemy, enemies, target =>
  {
    const probe = { type: 'harmful', cancelled: false, target: target };
    dispatchEffects(target, 'beforeHarmful', probe);

    if (!probe.cancelled)
    {
      const damageAmount = scaledAmount(definition.amounts[0], definition);
      const healAmount = scaledAmount(definition.amounts[1], definition);

      const dealt = hit(target, damageAmount, caster, 'ability');

      if (dealt > 0)
      {
        const restored = restoreHealth(caster, healAmount, L.abilities.holyShock.name);

        if (restored > 0)
        {
          addLog(L.logs.holyShockHeal(caster.name, restored));
        }
      }
      else
      {
        addLog(L.logs.holyShockFail);
      }
    }

    finish();
  });
}

function abilityCleanse({ caster, allies, selectTarget, finish })
{
  selectTarget(L.prompts.ally, allies, target =>
  {
    if (!Array.isArray(target.effects) || target.effects.length === 0)
    {
      addLog(L.logs.cleanseNothing(target.name));
      finish();
      return;
    }

    const removed = target.effects
      .filter(effect => effect.kind === 'negative')
      .map(effect => effect.id);

    if (removed.length === 0)
    {
      addLog(L.logs.cleanseNothing(target.name));
      finish();
      return;
    }

    target.effects = target.effects.filter(effect => effect.kind !== 'negative');

    if (caster !== target)
    {
      caster.medals.help++;
    }

    addLog(L.logs.cleanse(caster.name, target.name, removed.map(getEffectName)));
    finish();
  });
}

function abilityInvisibility({ caster, finish })
{
  addEffect(caster, createEffect('invisibility'));
  addLog(L.logs.invisibility(caster.name));
  finish();
}

function abilityLightningStrike({ caster, enemies, selectTarget, definition, finish })
{
  selectTarget(L.prompts.primary, enemies, primaryTarget =>
  {
    const primary = scaledAmount(definition.amounts[0], definition);
    const secondary = scaledAmount(definition.amounts[1], definition);

    hit(primaryTarget, primary, caster, 'ability');

    const remainingEnemies = roster(enemy(caster.team)).filter(
      target => alive(target) && target.id !== primaryTarget.id
    );

    if (remainingEnemies.length === 0)
    {
      finish();
      return;
    }

    selectTarget(
      L.prompts.lightningSecondary,
      remainingEnemies,
      secondaryTarget => {
        hit(secondaryTarget, secondary, caster, 'ability');
        finish();
      },
      null,      // onSkip
      false,     // allowEmpty
      { amount: secondary }   // hint
    );
  });
}

function abilityBlizzard({ caster, definition, finish })
{
  const enemies = roster(enemy(caster.team)).filter(alive);

  if (enemies.length === 0)
  {
    finish();
    return;
  }

  const base = scaledAmount(definition.amounts[0], definition);
  const bonus = scaledAmount(definition.amounts[1], definition);

  const weakest = enemies.reduce((best, unit) =>
  {
    if (!best) return unit;
    if (unit.hp < best.hp) return unit;
    if (unit.hp === best.hp && unit.maxHp < best.maxHp) return unit;
    return best;
  }, null);

  for (const target of enemies)
  {
    const amount = target.id === weakest.id ? base + bonus : base;
    hit(target, amount, caster);
  }

  finish();
}

function abilitySlow({ caster, enemies, selectTarget, definition, finish })
{
  selectTarget(L.prompts.enemy, enemies, target =>
  {
    const probe = { type: 'harmful', cancelled: false, target: target };
    dispatchEffects(target, 'beforeHarmful', probe);

    if (!probe.cancelled)
    {
      caster.medals.help++;

      addEffect(target, createEffect('slow', { amount: scaledAmount(definition.amount, definition) }));
      addLog(L.logs.slow(target.name));
    }

    finish();
  });
}

function abilityFireball({ caster, enemies, selectTarget, definition, finish })
{
  selectTarget(L.prompts.enemy, enemies, target =>
  {
    const stripped = stripShieldEffects(target);
    const dealt = hit(target, scaledAmount(definition.amount, definition), caster, 'ability');

    if(stripped.length > 0)
    {
      caster.medals.help++;
      
      addLog(L.logs.fireball(caster.name,
        target.name,
        dealt,
        stripped.map(id => L.effectNames[id] || id)
      ));
    } else if(dealt > 0) {
      addLog(L.logs.fireballDamageOnly(caster.name, target.name, dealt));
    }
    
    finish();
  });
}

const ABILITY_HANDLERS = Object.freeze({
  shieldWall: abilityShieldWall,
  shieldBash: abilityShieldBash,
  execute: abilityExecute,
  regeneration: abilityRegeneration,
  mortalThrow: abilityMortalThrow,
  firebomb: abilityFirebomb,
  bloodlust: abilityBloodlust,
  runes: abilityRunes,
  haste: abilityHaste,
  unholyArmor: abilityUnholyArmor,
  curseOfWeakness: abilityCurseOfWeakness,
  lifeDrain: abilityLifeDrain,
  darkPact: abilityDarkPact,
  deathAndDecay: abilityDeathAndDecay,
  whirlwind: abilityWhirlwind,
  defensiveStance: abilityDefensiveStance,
  intercept: abilityIntercept,
  // retaliation: abilityRetaliation,
  sunder: abilitySunder,
  aimedShot: abilityAimedShot,
  silencingShot: abilitySilencingShot,
  dodge: abilityDodge,
  exorcism: abilityExorcism,
  heal: abilityHeal,
  holyShock: abilityHolyShock,
  cleanse: abilityCleanse,
  invisibility: abilityInvisibility,
  lightningStrike: abilityLightningStrike,
  blizzard: abilityBlizzard,
  slow: abilitySlow,
  fireball: abilityFireball
});