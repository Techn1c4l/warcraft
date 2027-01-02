// =============================================================================
// effects.js — Effect definitions, event dispatch, and status rendering
// =============================================================================
//
// A unit stores active effects only as a serialisable array:
//   unit.effects = [ { id: 'dodge', data: {} }, { id: 'shieldWall', data: { remaining: 2 } } ]
//
// There are no parallel status flags (no unit.dodge, unit.shield, etc.).
// All queries go through hasEffect / getEffect / getEffectData.
// Serialization always writes plain { id, data } only.
//
// Effect factories that carry a tunable number read it from `data.amount`
// (or `data.remaining` for absorb effects) with a fallback for restored saves
// that predate the field. The value comes from data.js via the ability handler.
// =============================================================================

'use strict';

const EFFECT_FACTORIES = Object.create(null);

function registerEffect(id, factory)
{
  EFFECT_FACTORIES[id] = factory;
}

function createEffect(id, data)
{
  const factory = EFFECT_FACTORIES[id];

  if (!factory)
  {
    console.warn('Unknown effect id:', id);
    return null;
  }

  return factory(data || {});
}

function hasEffect(unit, effectId)
{
  if (!unit || !Array.isArray(unit.effects))
  {
    return false;
  }

  return unit.effects.some(effect => effect && effect.id === effectId);
}

function hasEffectCategory(unit, category)
{
  if (!unit || !Array.isArray(unit.effects))
  {
    return false;
  }

  return unit.effects.some(effect => effect && effect.category === category);
}

function getEffectName(id)
{
  return L.effectNames[id] || id;
}

function getEffect(unit, effectId)
{
  if (!unit || !Array.isArray(unit.effects))
  {
    return null;
  }

  return unit.effects.find(effect => effect && effect.id === effectId) || null;
}

function getEffectData(unit, effectId)
{
  const effect = getEffect(unit, effectId);
  return effect && effect.data ? effect.data : null;
}

function ensureEffectsArray(unit)
{
  if (!unit)
  {
    return;
  }

  if (!Array.isArray(unit.effects))
  {
    unit.effects = [];
  }
}

function addEffect(unit, effect)
{
  if (!unit || !effect || !effect.id)
  {
    return;
  }

  ensureEffectsArray(unit);
  unit.effects = unit.effects.filter(existing => existing.id !== effect.id);
  unit.effects.push(effect);
}

function removeEffect(unit, effectId)
{
  if (!unit || !Array.isArray(unit.effects))
  {
    return;
  }

  unit.effects = unit.effects.filter(effect => effect.id !== effectId);
}

function clearEffects(unit)
{
  if (!unit)
  {
    return;
  }

  unit.effects = [];
}

function stripEffects(unit)
{
  if (!unit || !Array.isArray(unit.effects))
  {
    return [];
  }

  const removed = unit.effects
    .filter(effect => effect && effect.id)
    .map(effect => effect.id);

  unit.effects = [];
  return removed;
}

function stripEffectsByCategory(unit, category)
{
  if (!unit || !Array.isArray(unit.effects))
  {
    return [];
  }

  const removed = unit.effects
    .filter(effect => effect && effect.category === category)
    .map(effect => effect.id);

  if (removed.length > 0)
  {
    unit.effects = unit.effects.filter(effect => effect.category !== category);
  }

  return removed;
}

function stripOnePositiveEffect(unit)
{
  if (!unit || !Array.isArray(unit.effects))
  {
    return null;
  }

  const index = unit.effects.findIndex(effect => effect && effect.kind === 'positive');

  if (index === -1)
  {
    return null;
  }

  const removed = unit.effects[index];
  unit.effects.splice(index, 1);
  return removed.id;
}

function stripShieldEffects(unit)
{
  return stripEffectsByCategory(unit, 'shield');
}

function serializeEffects(unit)
{
  if (!unit || !Array.isArray(unit.effects))
  {
    return [];
  }

  return unit.effects
    .filter(effect => effect && effect.id)
    .map(effect => ({
      id: effect.id,
      data: effect.data ? Object.assign({}, effect.data) : {}
    }));
}

function restoreEffects(unit, savedEffects)
{
  unit.effects = [];

  if(unit._dead)
  {
    return;
  }

  if (!Array.isArray(savedEffects))
  {
    return;
  }

  for (const entry of savedEffects)
  {
    if (!entry || !entry.id)
    {
      continue;
    }

    const effect = createEffect(entry.id, entry.data);

    if (effect)
    {
      unit.effects.push(effect);
    }
  }
}

function dispatchEffects(unit, eventName, context)
{
  if (!unit || !Array.isArray(unit.effects) || unit.effects.length === 0) return context;

  const snapshot = unit.effects.slice();
  const consumed = new Set();

  for (const effect of snapshot)
  {
    const handler = effect.handlers && effect.handlers[eventName];
    if (typeof handler !== 'function') continue;

    const result = handler.call(effect, context, unit) || {};
    if (result.consumeEffect === true) consumed.add(effect);
    for (const key of Object.keys(result))
    {
      if (key !== 'consumeEffect') context[key] = result[key];
    }
  }

  if (consumed.size > 0)
  {
    unit.effects = unit.effects.filter(e => !consumed.has(e));
  }

  return context;
}

function collectEffectRenders(unit)
{
  const chips = [];

  if (!unit || !Array.isArray(unit.effects))
  {
    return chips;
  }

  for (const effect of unit.effects)
  {
    const handler = effect.handlers && effect.handlers.renderEffect;
    if (typeof handler !== 'function') continue;

    const chip = handler.call(effect, unit);

    if (chip && chip.label)
    {
      chip.kind = effect.kind || 'neutral';
      chips.push(chip);
    }
  }

  return chips;
}

function collectDicePreviewLabels(unit, role, state)
{
  const labels = [];

  if (!unit || !Array.isArray(unit.effects))
  {
    return labels;
  }

  const eventName = role === 'attacker'
    ? 'dicePreviewAttacker'
    : 'dicePreviewDefender';

  for (const effect of unit.effects)
  {
    const handler = effect.handlers && effect.handlers[eventName];

    if (typeof handler !== 'function')
    {
      continue;
    }

    const label = handler.call(effect, state, unit);

    if (label)
    {
      labels.push(label);
    }
  }

  if (role === 'defender' && state && state.skipDefense)
  {
    labels.push(L.effects.bash);
  }

  return labels;
}

// -----------------------------------------------------------------------------
// Effect factories — all state lives in effect.data only
// -----------------------------------------------------------------------------

registerEffect('shieldWall', function(data)
{
  const remaining = typeof data.remaining === 'number' ? data.remaining : 2;

  return {
    id: 'shieldWall',
    data: { remaining: remaining },
    kind: 'positive',
    category: 'shield',
    handlers: {
      beforeDamage(context, unit)
      {
        if (context.cancelled || context.bypassShield || this.data.remaining <= 0)
        {
          return {};
        }

        const absorbed = Math.min(context.damage, this.data.remaining);
        this.data.remaining -= absorbed;

        if (absorbed > 0)
        {
          addLog(L.logs.shieldAbsorb(absorbed));
        }

        return {
          damage: context.damage - absorbed,
          consumeEffect: this.data.remaining <= 0
        };
      },

      onActivationStart(context, unit)
      {
        if (this.data.remaining > 0)
        {
          addLog(L.logs.shieldExpires(unit.name));
        }

        return { consumeEffect: true };
      },

      renderEffect(unit)
      {
        return {
          icon: 'shield-wall.png',
          label: L.status.shield(this.data.remaining)
        };
      },

      dicePreviewAttacker(state, unit)
      {
        if (this.data.remaining > 0)
        {
          return L.effects.shield(this.data.remaining);
        }

        return null;
      },

      dicePreviewDefender(state, unit)
      {
        if (this.data.remaining > 0)
        {
          return L.effects.shield(this.data.remaining);
        }

        return null;
      }
    }
  };
});

registerEffect('unholyArmor', function(data)
{
  const remaining = typeof data.remaining === 'number' ? data.remaining : 2;

  return {
    id: 'unholyArmor',
    data: { remaining: remaining },
    kind: 'positive',
    category: 'shield',
    handlers: {
      beforeDamage(context, unit)
      {
        if (context.cancelled || this.data.remaining <= 0)
        {
          return {};
        }

        const absorbed = Math.min(context.damage, this.data.remaining);
        this.data.remaining -= absorbed;

        if (absorbed > 0)
        {
          addLog(L.logs.armorAbsorb(absorbed));
        }

        return {
          damage: context.damage - absorbed,
          consumeEffect: this.data.remaining <= 0
        };
      },

      onActivationStart(context, unit)
      {
        return { consumeEffect: true };
      },

      renderEffect()
      {
        return {
          icon: 'unholy-armor.png',
          label: L.status.shield(remaining)
        };
      },

      dicePreviewAttacker(state, unit)
      {
        if (this.data.remaining > 0)
        {
          return L.effects.armor(this.data.remaining);
        }

        return null;
      },

      dicePreviewDefender(state, unit)
      {
        if (this.data.remaining > 0)
        {
          return L.effects.armor(this.data.remaining);
        }

        return null;
      }
    }
  };
});

registerEffect('dodge', function(data)
{
  return {
    id: 'dodge',
    data: {},
    kind: 'positive',
    category: 'abilityMitigation',
    handlers: {
      // beforeDamage(context, unit)
      // {
      //   addLog(L.logs.dodge(
      //     unit.name,
      //     context.kind === 'attack' ? L.ui.normalAttack : L.ui.abilityEffect
      //   ));
      //   return { cancelled: true, consumeEffect: true };
      // },

      beforeHarmful(context, unit)
      {
        addLog(L.logs.dodge(unit.name, L.ui.abilityEffect));
        return { cancelled: true, consumeEffect: true };
      },

      renderEffect(unit)
      {
        return {
          icon: 'dodge.png',
          label: L.status.dodge
        };
      },

      dicePreviewAttacker()
      {
        return L.effects.dodgeAttacker;
      },

      // dicePreviewDefender()
      // {
      //   return L.effects.dodgeDefender;
      // }
    }
  };
});

registerEffect('invisibility', function(data)
{
  return {
    id: 'invisibility',
    data: {},
    kind: 'positive',
    category: 'attackMitigation',
    handlers: {
      beforeDamage(context, unit)
      {
        if (context.kind === 'attack')
        {
          addLog(L.logs.invisibleMiss(unit.name));
          return { cancelled: true };   // no consumeEffect → persists
        }
        return {};
      },

      // Still expire at the start of the Mage's next activation, in case the
      // enemy never attacked and the Mage's turn comes around. Without this,
      // an unattacked invisibility would carry over into the next round.
      onActivationStart(context, unit)
      {
        return { consumeEffect: true };
      },

      renderEffect()
      {
        return {
          icon: 'invisibility.png',
          label: L.status.invisible
        };
      },

      dicePreviewDefender()
      {
        return L.effects.invisible;
      }
    }
  };
});

registerEffect('defensiveStance', function(data)
{
  const amount = typeof data.amount === 'number' ? data.amount : 1;

  return {
    id: 'defensiveStance',
    data: { amount: amount },
    kind: 'positive',
    category: 'shield',
    handlers: {
      beforeDamage(context, unit)
      {
        if (context.cancelled || context.bypassShield)
        {
          return {};
        }

        const absorbed = Math.min(context.damage, this.data.amount);

        if (absorbed > 0)
        {
          addLog(L.logs.stanceAbsorb(absorbed));
        }

        return {
          damage: context.damage - absorbed
          // No consumeEffect — the stance persists for every hit until the next activation.
        };
      },

      onActivationStart(context, unit)
      {
        return { consumeEffect: true };   // expires at the next activation
      },

      renderEffect()
      {
        return {
          icon: 'defensive-stance.png',
          label: L.status.stance(this.data.amount)
        };
      },

      dicePreviewAttacker(state, unit)
      {
        return L.effects.stance(this.data.amount);
      },

      dicePreviewDefender(state, unit)
      {
        return L.effects.stance(this.data.amount);
      }
    }
  };
});

registerEffect('intercept', function(data)
{
  return {
    id: 'intercept',
    data: {},
    kind: 'positive',
    category: 'redirect',
    handlers: {
      beforeAttackTarget(context, unit)
      {
        const footman = roster(unit.team).find(candidate =>
          candidate.id === 'footman' && alive(candidate)
        );

        if (!footman)
        {
          return {};
        }

        addLog(L.logs.intercept);
        return {
          target: footman,
          redirected: true,
          consumeEffect: true
        };
      },

      onActivationStart(context, unit)
      {
        return { consumeEffect: true };
      },

      renderEffect()
      {
        return {
          icon: 'intercept.png',
          label: L.status.intercept
        };
      }
    }
  };
});

// registerEffect('retaliation', function(data)
// {
//   const amount = typeof data.amount === 'number' ? data.amount : 2;

//   return {
//     id: 'retaliation',
//     data: { amount: amount },
//     kind: 'positive',
//     category: 'counter',
//     handlers: {
//       afterDamage(context, unit)
//       {
//         const source = context.source;

//         if (!source || source.team === unit.team || context.dealt <= 0)
//         {
//           return {};
//         }

//         // Suppress hit()'s generic log and print the retaliation-specific
//         // message ourselves, using the amount that actually landed.
//         const dealt = hit(source, this.data.amount, unit, 'ability', {
//           skipReactions: true,
//           silent: true
//         });

//         if (dealt > 0)
//         {
//           addLog(L.logs.retaliationDamage(source.name, dealt));
//         }

//         return { consumeEffect: true };
//       },

//       onActivationStart(context, unit)
//       {
//         return { consumeEffect: true };
//       },

//       renderEffect()
//       {
//         return {
//           icon: 'retaliation.png',
//           label: L.status.retaliation
//         };
//       },

//       dicePreviewDefender()
//       {
//         return L.effects.retaliation(this.data.amount);
//       }
//     }
//   };
// });

registerEffect('runes', function(data)
{
  const amount = typeof data.amount === 'number' ? data.amount : 2;

  return {
    id: 'runes',
    data: { amount: amount },
    kind: 'positive',
    category: 'counter',
    handlers: {
      afterDamage(context, unit)
      {
        const source = context.source;

        if (!source || source.team === unit.team || context.dealt <= 0)
        {
          return {};
        }

        addLog(L.logs.runes(source.name));
        hit(source, this.data.amount, unit, 'ability', { skipReactions: true, silent: true });

        return { consumeEffect: true };
      },

      renderEffect()
      {
        return {
          icon: 'runes.png',
          label: L.status.runes
        };
      },

      dicePreviewAttacker()
      {
        return L.effects.runesAttacker(this.data.amount);
      },

      dicePreviewDefender()
      {
        return L.effects.runesDefender(this.data.amount);
      }
    }
  };
});

registerEffect('bloodlust', function(data)
{
  const amount = typeof data.amount === 'number' ? data.amount : 1;

  return {
    id: 'bloodlust',
    data: { amount: amount },
    kind: 'positive',
    category: 'attackBonus',
    handlers: {
      modifyAttack(context, unit)
      {
        return {
          attackBonus: (context.attackBonus || 0) + this.data.amount
        };
      },

      afterAttack(context, unit)
      {
        return { consumeEffect: true };
      },

      onActivationEnd(context, unit)
      {
        return { consumeEffect: true };
      },

      renderEffect()
      {
        return {
          icon: 'bloodlust.png',
          label: L.status.attackBonus(this.data.amount)
        };
      },

      dicePreviewAttacker(state)
      {
        return L.effects.attackBonus(this.data.amount);
      }
    }
  };
});

registerEffect('haste', function(data)
{
  return {
    id: 'haste',
    data: {},
    kind: 'positive',
    category: 'actionBonus',
    handlers: {
      afterAttack(context, unit)
      {
        unit.usedA = false;
        addLog(L.logs.additionalHaste(unit.name));
        return { consumeEffect: true };
      },

      onActivationEnd(context, unit)
      {
        return { consumeEffect: true };
      },

      renderEffect()
      {
        return {
          icon: 'haste.png',
          label: L.status.haste
        };
      },

      dicePreviewAttacker()
      {
        return L.effects.haste;
      }
    }
  };
});

registerEffect('curseOfWeakness', function(data)
{
  const amount = typeof data.amount === 'number' ? data.amount : 2;

  return {
    id: 'curseOfWeakness',
    data: { amount: amount },
    kind: 'negative',
    category: 'attackPenalty',
    handlers: {
      modifyAttack(context, unit)
      {
        return {
          attackBonus: (context.attackBonus || 0) - this.data.amount
        };
      },

      afterAttack(context, unit)
      {
        return { consumeEffect: true };
      },

      onActivationEnd(context, unit)
      {
        return { consumeEffect: true };
      },

      renderEffect()
      {
        return {
          icon: 'curse-of-weakness.png',
          label: L.status.weakness(this.data.amount)
        };
      },

      dicePreviewAttacker()
      {
        return L.effects.curseOfWeakness(this.data.amount);
      }
    }
  };
});

registerEffect('slow', function(data)
{
  const amount = typeof data.amount === 'number' ? data.amount : 2;

  return {
    id: 'slow',
    data: { amount: amount },
    kind: 'negative',
    category: 'attackPenalty',
    handlers: {
      modifyAttack(context, unit)
      {
        return {
          defenseBonus: (context.defenseBonus || 0) + this.data.amount
        };
      },

      afterAttack(context, unit)
      {
        return { consumeEffect: true };
      },

      onActivationEnd(context, unit)
      {
        return { consumeEffect: true };
      },

      renderEffect()
      {
        return {
          icon: 'slow.png',
          label: L.status.slow
        };
      },

      dicePreviewAttacker()
      {
        return L.effects.slowAttacker(this.data.amount);
      }
    }
  };
});

registerEffect('bash', function(data)
{
  return {
    id: 'bash',
    data: {},
    kind: 'negative',
    category: 'defenseNegation',
    handlers: {
      afterDefenseSkipped(context, unit)
      {
        return { consumeEffect: true };
      },

      onActivationStart(context, unit)
      {
        return { consumeEffect: true };
      },

      renderEffect()
      {
        return {
          icon: 'shield-bash.png',
          label: L.status.bash
        };
      }
    }
  };
});

registerEffect('silence', function(data)
{
  return {
    id: 'silence',
    data: {},
    kind: 'negative',
    category: 'abilityNegation',
    handlers: {
      onActivationEnd(context, unit)
      {
        return { consumeEffect: true };
      },

      renderEffect()
      {
        return {
          icon: 'silencing-shot.png',
          label: L.status.silenced
        };
      }
    }
  };
});

registerEffect('healBlock', function(data)
{
  return {
    id: 'healBlock',
    data: {},
    kind: 'negative',
    category: 'healNegation',
    handlers: {
      beforeHeal(context, unit)
      {
        addLog(L.logs.healingBlocked(unit.name, context.sourceName || ''));
        return { cancelled: true, consumeEffect: true };
      },

      renderEffect()
      {
        return {
          icon: 'mortal-throw.png',
          label: L.status.healBlocked
        };
      }
    }
  };
});

registerEffect('burn', function(data)
{
  const amount = typeof data.amount === 'number' ? data.amount : 2;
  const sourceId = typeof data.sourceId === 'string' ? data.sourceId : null;

  return {
    id: 'burn',
    data: { amount: amount, sourceId: sourceId },
    kind: 'negative',
    category: 'damage',
    handlers: {
      onAbilityUse(context, unit)
      {
        addLog(L.logs.burn(unit.name));

        const source = this.data.sourceId ? U[this.data.sourceId] : null;
        damage(unit, this.data.amount, source);
        return { consumeEffect: true };
      },

      onActivationEnd(context, unit)
      {
        addLog(L.logs.firebombExpires(unit.name));
        return { consumeEffect: true };
      },

      renderEffect(unit)
      {
        return {
          icon: 'firebomb.png',
          label: L.status.burn(this.data.amount)
        };
      }
    }
  };
});