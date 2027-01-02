// ---------------------------------------------------------------------------
// Russian pluralization helper (used by numeric descriptions)
// ---------------------------------------------------------------------------

// Pick the form for `n` from [one, few, many].
function plural(n, one, few, many) {
  const abs = Math.abs(n) % 100;
  if (abs >= 11 && abs <= 19) return many;
  const last = abs % 10;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

function getAbility(unitId, abilityId) {
  if (typeof GAME_DATA === "undefined" || !GAME_DATA || !GAME_DATA.teams) return null;

  for (const teamId of Object.keys(GAME_DATA.teams)) {
    const team = GAME_DATA.teams[teamId];
    if (!team || !Array.isArray(team.units)) continue;
    const unit = team.units.find(u => u && u.id === unitId);
    if (!unit || !Array.isArray(unit.abilities)) continue;

    const ability = unit.abilities.find(a => a && a.id === abilityId);
    if (ability) return ability;
  }
  return null;
}

const LANGUAGE = {
  ru: {
    documentTitle: "Warcraft II: Схватка",
    teams: { horde: "Орда", alliance: "Альянс" },
    units: {
      grunt: "Бугай",
      troll: "Тролль",
      ogre: "Огр-маг",
      dk: "Рыцарь смерти",
      footman: "Пехотинец",
      archer: "Эльф-лучник",
      paladin: "Паладин",
      mage: "Маг"
    },
    abilities: {
      shieldWall: {
        name: "Глухая оборона",
        desc: definition => {
          const n = scaledAmount(definition.amount, definition);
          return `Поглощает ${n} ${plural(n, 'единицу', 'единицы', 'единиц')} урона.`
        }
      },
      shieldBash: {
        name: "Удар щитом",
        desc: "Цель пропускает бросок защиты, когда по ней следующей атакуют."
      },
      execute: {
        name: "Казнь",
        desc: definition => `Уничтожает цель, у которой осталось не более ${Math.round(definition.percent * 100)}% здоровья. Урон не может быть поглощен.`
      },
      regeneration: {
        name: "Регенерация",
        desc: definition => {
          const n = scaledAmount(definition.amount, definition);
          return `Восстанавливает ${n} ${plural(n, 'единицу', 'единицы', 'единиц')} здоровья.`
        }
      },
      mortalThrow: {
        name: "Смертельный бросок",
        desc: "Блокирует следующее восстановление здоровья любого типа. Эффект не суммируется."
      },
      firebomb: {
        name: "Зажигательная бомба",
        desc: definition => {
          const base = scaledAmount(definition.amounts[0], definition);
          const bonus = scaledAmount(definition.amounts[1], definition);
          return `Наносит ${base} ${plural(base, 'единицу', 'единицы', 'единиц')} урона и ${bonus} ${plural(bonus, 'единицу', 'единицы', 'единиц')} урона при использовании целью способности.`
        }
      },
      bloodlust: {
        name: "Жажда крови",
        desc: definition => {
          const n = scaledAmount(definition.amount, definition);
          return `Следующая обычная атака союзника наносит +${n} ${plural(n, 'единицу', 'единицы', 'единиц')} урона.`;
        }
      },
      runes: {
        name: "Руны",
        desc: definition => {
          const n = scaledAmount(definition.amount, definition);
          return `Следующий враг, ранивший выбранного союзника, получает ${n} ${plural(n, 'единицу', 'единицы', 'единиц')} урона.`;
        }
      },
      haste: {
        name: "Ускорение",
        desc: "Союзник совершает одну дополнительную обычную атаку во время своего следующего хода."
      },
      curseOfWeakness: {
        name: "Проклятие слабости",
        desc: definition => {
          const n = scaledAmount(definition.amount, definition);
          return `Следующая обычная атака цели наносит на ${n} ${plural(n, 'единицу', 'единицы', 'единиц')} меньше урона.`;
        }
      },
      unholyArmor: {
        name: "Нечестивая броня",
        desc: definition => {
          const n = scaledAmount(definition.amount, definition);
          return `Поглощает ${n} ${plural(n, 'единицу', 'единицы', 'единиц')} урона от атак и способностей до следующего хода бойца.`;
        }
      },
      lifeDrain: {
        name: "Вытягивание жизни",
        desc: definition => {
          const n = scaledAmount(definition.amount, definition);
          return `Переносит до ${n} ${plural(n, 'единицы', 'единиц', 'единиц')} здоровья от врага, не снижая его здоровье ниже 1. Урон не может быть поглощен.`
        }
      },
      darkPact: {
        name: "Тёмный союз",
        desc: definition => {
          const cost = scaledAmount(definition.amounts[0], definition);
          const gain = scaledAmount(definition.amounts[1], definition);
          return `Восстанавливает ${gain} ${plural(gain, 'единицу', 'единицы', 'единиц')} здоровья получателю за счет ${cost} ${plural(cost, 'единицы', 'единиц', 'единиц')} здоровья донора. У донора должно остаться минимум 1 единица здоровья.`;
        }
      },
      deathAndDecay: {
        name: "Смерть и разложение",
        desc: definition => {
          const base = scaledAmount(definition.amounts[0], definition);
          const bonus = scaledAmount(definition.amounts[1], definition);
          return `Наносит ${base} ${plural(base, 'единицу', 'единицы', 'единиц')} урона всем вражеским бойцам и ${bonus} ${plural(bonus, 'единицу', 'единицы', 'единиц')} урона дополнительно бойцу с наибольшим количеством единиц здоровья.`;
        }
      },
      whirlwind: {
        name: "Вихрь",
        desc: "Снимает все положительные эффекты с цели."
      },
      defensiveStance: {
        name: "Оборонительная стойка",
        desc: definition => {
          const n = scaledAmount(definition.amount, definition);
          return `Поглощает ${plural(n, 'единицу', 'единицы', 'единиц')} урона от каждой атаки или способности до следующего хода бойца.`
        }
      },
      intercept: {
        name: "Перехват",
        desc: "Следующая обычная атака по союзнику перенаправляется на Пехотинца."
      },
      retaliation: {
        name: "Возмездие",
        desc: definition => {
          const n = scaledAmount(definition.amount, definition);
          return `Наносит ${n} ${plural(n, 'единицу', 'единицы', 'единиц')} урона врагу, атаковавшему Пехотинца, до следующего хода Пехотинца.`;
        }
      },
      sunder: {
        name: "Сокрушение",
        desc: definition => {
          const n = scaledAmount(definition.amount, definition);
          return `Наносит ${n} ${plural(n, 'единицу', 'единицы', 'единиц')} урона врагу и снимает один положительный эффект с цели.`;
        }
      },
      aimedShot: {
        name: "Прицельный выстрел",
        desc: definition => {
          const base = scaledAmount(definition.amounts[0], definition);
          const below = scaledAmount(definition.amounts[1], definition);
          return `Наносит врагу ${base} ${plural(base, 'единицу', 'единицы', 'единиц')} урона, или ${below} ${plural(below, 'единицу', 'единицы', 'единиц')} урона, если у цели меньше половины здоровья.`;
        }
      },
      silencingShot: {
        name: "Глушащий выстрел",
        desc: "Не позволяет цели использовать способности во время её следующего хода."
      },
      dodge: {
        name: "Уклонение",
        desc: "Позволяет избежать следующего вредного эффекта."
      },
      exorcism: {
        name: "Экзорцизм",
        desc: definition => {
          const n = scaledAmount(definition.amount, definition);
          return `Наносит врагу ${n} ${plural(n, 'единицу', 'единицы', 'единиц')} урона. Игнорирует эффекты брони и защиты.`;
        }
      },
      heal: {
        name: "Исцеление",
        desc: definition => {
          const n = scaledAmount(definition.amount, definition);
          return `Восстанавливает союзнику до ${n} ${plural(n, 'единицы', 'единиц', 'единиц')} здоровья.`;
        }
      },
      holyShock: {
        name: "Шок небес",
        desc: definition => {
          const damage = scaledAmount(definition.amounts[0], definition);
          const heal = scaledAmount(definition.amounts[1], definition);
          return `Наносит врагу ${damage} ${plural(damage, 'единицу', 'единицы', 'единиц')} урона и восстанавливает Паладину ${heal} ${plural(heal, 'единицу', 'единицы', 'единиц')} здоровья.`;
        }
      },
      cleanse: {
        name: "Очищение",
        desc: "Снимает негативные эффекты с союзника."
      },
      invisibility: {
        name: "Невидимость",
        desc: "По Магу нельзя попасть обычной атакой до его следующего хода."
      },
      lightningStrike: {
        name: "Удар молнии",
        desc: definition => {
          const primary = scaledAmount(definition.amounts[0], definition);
          const secondary = scaledAmount(definition.amounts[1], definition);
          return `Наносит ${primary} ${plural(primary, 'единицу', 'единицы', 'единиц')} урона одному врагу и ${secondary} ${plural(secondary, 'единицу', 'единицы', 'единиц')} урона другому.`;
        }
      },
      blizzard: {
        name: "Метель",
        desc: definition => {
          const base = scaledAmount(definition.amounts[0], definition);
          const bonus = scaledAmount(definition.amounts[1], definition);
          return `Наносит ${base} ${plural(base, 'единицу', 'единицы', 'единиц')} урона всем вражеским бойцам и ${bonus} ${plural(bonus, 'единицу', 'единицы', 'единиц')} урона дополнительно бойцу с наименьшим количеством единиц здоровья.`;
        }
      },
      slow: {
        name: "Замедление",
        desc: definition => `Атаки замедленного врага получают +${definition.amount} к броску защиты цели.`
      },
      fireball: {
        name: "Огненный шар",
        desc: definition => `Наносит ${definition.amount} урона вражескому бойцу и снимает эффекты защиты с цели.`
      }
    },
    advice: {
      // Grunt
      grunt: {
        execute: name => `${name} еле стоит — Казнь!`,
        shieldWall: `Кровь на тебе, орк. Щит!`,
        shieldBash: `Бей щитом, добей топором!`,
        shieldBashTargeted: name => `Оглуши ${name} и бей!`
      },
      // Troll
      troll: {
        regeneration: "Раны кровоточат — Регенерация...",
        mortalThrow: name => `${name} подранен — бросай топор!`,
        firebomb: "Есть враги — жги!"
      },
      // Ogre
      ogre: {
        runes: name => `${name} подран — Руны на него!`,
        curseOfWeakness: name => `${name} силён — прокляни его!`,
        bloodlust: `Кровь кипит — Жажда крови!`,
        haste: `Ускорение — пусть бьёт дважды!`
      },
      // Death Knight
      dk: {
        unholyArmor: name => `${name} изранен. Нечестивая броня — сейчас.`,
        lifeDrain: `Я истекаю кровью. Вытягивание жизни даст мне силы.`,
        darkPact: `Союзник слаб. Тёмный союз — ценой чужой крови.`,
        deathAndDecay: `Враги стоят. Смерть и разложение — по всем.`,
        whirlwindExecute: (name) => `На ${name} — Уклонение, и он едва держится. Вихрь сорвёт Уклонение; Казнь добьёт.`,
        whirlwind: name => `На ${name} — чужие чары. Вихрь сдует их все.`
      },
      // Footman
      footman: {
        intercept: unit => `Союзник ${unit} ранен - я могу перехватить следующую атаку!`,
        defensiveStance: "Мне нужно прикрыться щитом!",
        // retaliation: "Я применю Возмездие!",
        sunder: name =>`У ${name} есть защита — Сокрушение сорвёт её и нанесёт 2 урона.`,
        sunderPlain: name =>`Сокрушение — надёжный урон по ${name}.`,
      },
      // Archer
      archer: {
        aimedShot: "Прицельный выстрел — лучший выбор!",
        silencingShot: "Я могу обезмолвить их!",
        dodge: "Я лучше уклонюсь..."
      },
      // Paladin
      paladin: {
        heal: unit => `Союзник ${unit} нуждается в исцелении!`,
        exorcism: "Экзорцизм — ничто их не защитит!",
        holyShock: "Шок небес покарает их и исцелит меня!",
        cleanseBurn: (name, names) => `На ${name} ${names} — Очищение снимет горение до того, как оно добьёт.`,
        cleanse: (name, names) => `У ${name} негативные эффекты (${names}) — Очищение снимет их.`
      },
      // Mage
      mage: {
        invisibility: "Невидимость была бы разумна...",
        lightningStrike: "Бей их Молнией!",
        blizzard: "Они не переживут Метель!",
        slow: unit => `${unit} слишком опасен — Замедли его!`,
        fireballStrip: name =>`У ${name} есть защитный эффект — Огненный шар сорвёт его и нанесёт 2 урона.`,
        fireballKill: name => `${name} на грани — Огненный шар добьёт его.`,
        fireball: name => `Огненный шар — пусть ${name} горит.`
      }
    },
    ui: {
      version: (version) => `Версия: ${version}`,
      hpModifierLabel: "Множитель здоровья",
      horde: "Орда",
      alliance: "Альянс",
      turnModeLabel: (modeName) => `Режим: ${modeName}`,
      tabletMode: "Режим планшета",
      adviceToggle: "Советы",
      soundToggle: "Звуки",
      hordeScore: "Орда",
      allianceScore: "Альянс",
      hordeHeading: "Орда",
      allianceHeading: "Альянс",
      instructions: "Выберите активного бойца, затем выполните одну обычную атаку и примените одну способность в любом порядке. Поверженные бойцы возрождаются с полным здоровьем, когда наступает их следующий ход.",
      selectedUnit: "Выбранный боец",
      chooseUnit: "Выберите бойца.",
      actions: "Действия",
      normalAttack: "Обычная атака",
      abilityEffect: "способности",
      cancelAttack: "Отменить атаку",
      endTurn: "Завершить ход",
      chooseAction: "Выберите действие.",
      chooseUnitActivation: "Выберите бойца для этой активации. До первого действия можно сменить выбор.",
      cancelAbility: "Отменить действие",
      unitLockedHint: unitName => `${unitName} выбран до конца активации. Можно выполнить оставшееся действие или завершить ход.`,
      unitUsedThisRound: "Уже действовал в этом раунде",
      combatLog: "Журнал боя",
      openLog: "Открыть журнал боя",
      newGame: "Новая игра",
      rules: "Правила",
      logDialogTitle: "Журнал боя",
      close: "Закрыть",
      diceAttackTitle: "Бросок атаки и защиты",
      diceIntro: "Каждый игрок бросает свой кубик D6.",
      attackRollNote: roll => `(бросок ${roll})`,
      defenseRollNote: roll => `(бросок ${roll})`,
      shieldBashRollInfo: "Удар щитом отменяет бросок защиты. Бросает только атакующий игрок.",
      attacker: "Атакующий игрок",
      defender: "Защищающийся игрок",
      attackLabel: "Атака",
      defenseLabel: "Защита",
      rollAttack: "Бросить кубик атаки",
      rollDefense: "Бросить кубик защиты",
      applyResult: "Применить результат",
      effectsTitle: "Активные эффекты",
      noEffects: "Нет активных эффектов, влияющих на этот бросок.",
      openingTitle: "Определение первого хода",
      openingIntro: "Орда и Альянс бросают по одному кубику D6. Команда с большим результатом ходит первой.",
      openingHorde: "Бросок Орды",
      openingAlliance: "Бросок Альянса",
      rollHorde: "Бросить кубик Орды",
      rollAlliance: "Бросить кубик Альянса",
      rerollOpening: "Ничья — перебросить",
      startWithHorde: "Начать игру: первой ходит Орда",
      startWithAlliance: "Начать игру: первым ходит Альянс",
      openingWaitingHorde: "Ожидается бросок Орды.",
      openingWaitingAlliance: "Ожидается бросок Альянса.",
      openingTie: "Ничья! Оба игрока должны перебросить кубики.",
      openingWinner: teamName => `Первой ходит команда «${teamName}». Подтвердите начало игры.`,
      passPending: "Ожидание броска",
      passOpening: teamName => `Пас — пусть начнет ${teamName}`,
      modeAlternatingLabel: "По очереди",
      modeWholeTeamLabel: "Ход командой",
      modeEliminationLabel: "Битва на смерть",
      rolling: "Кубик вращается…",
      result: value => `Результат: ${value}`,
      rollingFor: teamName => `Бросает ${teamName}`,
      defenseSkipped: "Защита отменена",
      waitingAttack: teamName => `Ожидается бросок атаки: ${teamName}.`,
      waitingDefense: (teamName) => `Ожидается бросок защиты: ${teamName}.`,
      bothRolled: "Оба броска завершены. Проверьте результаты и нажмите «Применить результат».",
      attackDamage: "Атака",
      defenseReduction: "Защита",
      totalDamage: value => `ИТОГ: ${value} урона`,
      beforeArmor: "Предварительный урон до защитных эффектов, щита и брони.",
      restoredDice: "Сохранённый бросок восстановлен. Продолжите, если один из игроков ещё не бросил кубик.",
      skipTarget: "Пропустить",
      chooseHighlightedTarget: "Выберите подсвеченную цель.",
      gameOver: "Игра окончена",
      turnLabel: teamName => `${teamName} — ход`,
      roundLabel: (round, unitName) => `Раунд ${round} · ${unitName}`,
      unitHealth: (teamName, hp, maxHp) => `${teamName} · ${hp}/${maxHp} единиц здоровья`,
      deadUnit: "· повержен",
      hp: "очков здоровья"
    },
    prompts: {
      enemyAttack: "Выберите врага для атаки.",
      shieldBash: "Выберите врага. При его следующей обычной атаке бросок защиты будет пропущен.",
      execute: definition => `Выберите врага ≤${Math.round(definition.percent * 100)}% здоровья или меньше.`,
      enemy: "Выберите врага.",
      ally: "Выберите союзника.",
      donor: "Выберите союзника-донора здоровья.",
      recipient: "Выберите союзника, который получит здоровье.",
      intercept: "Выберите союзника, которого нужно защитить Перехватом.",
      silence: "Выберите врага, которого нужно обезмолвить.",
      primary: "Выберите основную цель.",
      lightningSecondary: amount => `Выберите другого врага, который получит ${amount} ${plural(amount, 'единицу', 'единицы', 'единиц')}.`,
      blizzardSecondary: (current, total) => `Выберите дополнительную цель Метели (${current}/${total})`,
      skipOptional: " (или пропустите).",
      tapTarget: " Нажмите на подходящего бойца."
    },
    effectNames: {
      shieldWall: "Глухая оборона",
      unholyArmor: "Нечестивая броня",
      defensiveStance: "Оборонительная стойка",
      dodge: "Уклонение",
      invisibility: "Невидимость",
      intercept: "Перехват",
      retaliation: "Возмездие",
      runes: "Руны",
      bloodlust: "Жажда крови",
      haste: "Ускорение",
      slow: "Замедление",
      bash: "Удар щитом",
      silence: "Безмолвие",
      healBlock: "Смертельный бросок",
      burn: "Зажигательная бомба",
      curseOfWeakness: "Проклятие слабости"
    },
    effects: {
      shield: value => `Глухая оборона: поглощает до ${value} урона`,
      armor: value => `Нечестивая броня: поглощает до ${value} урона`,
      dodgeAttacker: "Уклонение: может защитить от ответного эффекта",
      invisible: "Невидимость: обычная атака промахнётся",
      stance: value => `Оборонительная стойка: поглощает до ${value} урона`,
      retaliation: amount => `Возмездие: нанесёт ${amount} ${plural(amount, 'единицу', 'единицы', 'единиц')} в ответ при потере единиц здоровья`,
      runesDefender: amount => `Руны: нанесут ${amount} ${plural(amount, 'единицу', 'единицы', 'единиц')} в ответ при потере единиц здоровья`,
      runesAttacker: amount => `Руны: могут сработать от ответного урона (${amount})`,
      slowAttacker: amount => `Замедление: Противник получает +${amount} к броску защиты`,
      haste: "Ускорение: после этой атаки будет дополнительная атака",
      attackBonus: value => `Бонус атаки: +${value}`,
      bash: "Удар щитом: кубик защиты не бросается",
      curseOfWeakness: value => `Снижение атаки: -${value}`
    },
    status: {
      shield: value => `Щит ${value}`,
      dodge: "Уклонение",
      invisible: "Невидимость",
      silenced: "Безмолвие",
      haste: "Ускорение",
      attackBonus: value => `Бонус атаки +${value}`,
      runes: "Руны",
      stance: amount => `Оборонительная стойка ${amount}`,
      intercept: "Перехват",
      retaliation: "Возмездие",
      slow: "Замедление",
      bash: "Отмена защиты",
      healBlocked: "Лечение заблокировано",
      burn: amount => `${amount} ${plural(amount, 'единицу', 'единицы', 'единиц')} при использовании способности`,
      weakness: amount => `Снижение атаки −${amount}`,
    },
    logs: {
      eliminationWin: teamName => `Команда «${teamName}» побеждает!.`,
      newGame: "Новая игра. Определяем первого игрока броском D6.",
      firstTurn: teamName => `По результатам броска первой ходит команда «${teamName}».`,
      respawn: name => `${name} возрождается с полным здоровьем.`,
      noValidTargets: "Нет доступных целей.",
      shieldExpires: name => `Глухая оборона бойца ${name} истекает.`,
      defeated: name => `${name} повержен.`,
      killCount: (teamName, count) => `${teamName} получает убийство (${count}).`,
      dodge: (name, effect) => `${name} уклоняется от эффекта: ${effect}.`,
      invisibleMiss: name => `${name} невидим: обычная атака промахивается.`,
      shieldAbsorb: amount => `Глухая оборона поглощает ${amount}.`,
      armorAbsorb: amount => `Нечестивая броня поглощает ${amount}.`,
      hitDamage: (source, amount, target, hp, maxHp) => `${source} наносит ${amount} ${plural(amount, 'единицу', 'единицы', 'единиц')} бойцу ${target} (${hp}/${maxHp} единиц здоровья).`,
      damage: (amount, target, hp, maxHp) => `${target} получает ${amount} ${plural(amount, 'единицу', 'единицы', 'единиц')} (${hp}/${maxHp} единиц здоровья).`,
      retaliationDamage: (name, amount) => `Возмездие наносит ${amount} ${plural(amount, 'единицу', 'единицы', 'единиц')} бойцу ${name}.`,
      sunderStrip: (targetName, effectName) => `Сокрушение снимает с ${targetName}: ${effectName}.`,
      runes: name => `Руны срабатывают против ${name}.`,
      defensiveStance: (name, amount) => `${name} получает ${amount} ${plural(amount, 'единицу', 'единицы', 'единиц')} Оборонительной стойки.`,
      stanceAbsorb: amount => `Оборонительная стойка поглощает ${amount}.`,
      intercept: "Перехват перенаправляет атаку на Пехотинца.",
      diceRoll: (teamName, rollType, value) => `${teamName} бросает кубик ${rollType}: ${value}.`,
      attackRoll: (name, roll, damage) => `${name}: атака D6 ${roll} (${damage}); `,
      defenseRoll: value => `защита ${value}.`,
      defenseSkipped: "защита пропущена",
      additionalHaste: name => `${name} может выполнить дополнительную атаку благодаря Ускорению.`,
      shieldWall: (name, amount) => `${name} получает ${amount} ${plural(amount, 'единицу', 'единицы', 'единиц')} поглощения от Глухой обороны.`,
      shieldBash: name => `${name} получает эффект Удара щитом.`,
      execute: (caster, target) => `${caster} применяет Казнь к бойцу ${target}!`,
      regeneration: (name, amount) => `${name} восстанавливает ${amount} ${plural(amount, 'единицу', 'единицы', 'единиц')} здоровья.`,
      mortalPenalty: name => `Следующее восстановление здоровья бойца ${name} будет полностью заблокировано.`,
      healingBlocked: (name, source) => `Эффект «${source}» не восстанавливает здоровье бойцу ${name}: лечение поглощено Смертельным броском.`,
      firebomb: name => `${name} получает эффект «Зажигательная бомба».`,
      firebombExpires: name => `Зажигательная бомба бойца ${name} истекает.`,
      burn: name => `Зажигательная бомба срабатывает на ${name}.`,
      dodgeReady: name => `${name} готовится уклониться от следующего вредного эффекта.`,
      bloodlust: name => `${name} получает эффект «Жажда крови».`,
      runesReady: name => `${name} получает эффект «Руны».`,
      hasteReady: name => `${name} получает эффект «Ускорение».`,
      armorReady: (name, amount) => `${name} получает ${amount} ${plural(amount, 'единицу', 'единицы', 'единиц')} Нечестивой брони.`,
      lifeDrain: (caster, target, drained, healed) => `${caster} похищает ${drained} ${plural(drained, 'единицу', 'единицы', 'единиц')} здоровья у ${target} и восстанавливает ${healed} ${plural(healed, 'единицу', 'единицы', 'единиц')} здоровья.`,
      lifeDrainNoHeal: (caster, target, drained) => `${caster} похищает ${drained} ${plural(drained, 'единицу', 'единицы', 'единиц')} здоровья у ${target}. ${caster} не требует лечения.`,
      darkPact: (amount, donor, recipient) => `Тёмный союз: ${amount} ${plural(amount, 'единицу', 'единицы', 'единиц')} здоровья перенесено от ${donor} к ${recipient}.`,
      darkPactNoTransfer: recipient => `Тёмный союз: ${recipient} не требует лечения.`,
      noHealingRequired: name => `${name} не требует лечения.`,
      curseOfWeakness: (casterName, targetName, amount) => `${casterName} накладывает «Проклятие слабости» на ${targetName} (−${amount} к атаке).`,
      whirlwind: (casterName, targetName, names) => `${casterName} применяет «Вихрь» на ${targetName}: снято — ${names.join(", ")}.`,
      whirlwindNothing: targetName => `«Вихрь» на ${targetName}: положительных эффектов нет.`,
      cleanse: (casterName, targetName, names) => `${casterName} применяет «Очищение» на ${targetName}: снято — ${names.join(", ")}.`,
      cleanseNothing: targetName => `«Очищение» на ${targetName}: негативных эффектов нет.`,
      fireball: (casterName, targetName, dealt, effectNames) => `${casterName} бросает «Огненный шар» в ${targetName} (${dealt} урона) и снимает ${effectNames.join(", ")}.`,
      fireballDamageOnly: (casterName, targetName, dealt) => `${casterName} бросает «Огненный шар» в ${targetName} (${dealt} урона).`,
      slow: name => `${name} получает эффект «Замедление».`,
      interceptReady: name => `${name} защищён Перехватом.`,
      retaliationReady: name => `${name} активирует Возмездие.`,
      silenced: name => `${name} будет обезмолвен на следующем ходу.`,
      healing: (caster, amount, target) => `${caster} восстанавливает ${amount} ${plural(amount, 'единицу', 'единицы', 'единиц')} здоровья бойцу ${target}.`,
      holyShockHeal: (name, amount) => `${name} восстанавливает ${amount} ${plural(amount, 'единицу', 'единицы', 'единиц')} здоровья.`,
      holyShockFail: "Шок небес: лечение невозможно, урон поглощен.",
      invisibility: name => `${name} становится невидимым для обычных атак.`,
      abilityMissing: name => `Для способности «${name}» не найден обработчик.`,
      noTargets: "Нет подходящих целей.",
      restored: "Партия восстановлена из локального сохранения."
    },
    modal: {
      newGameTitle: "Начать новую игру?",
      newGameBody: "Текущая партия будет сброшена.",
      cancel: "Отмена",
      start: "Начать",
      rulesTitle: "Правила",
      rulesBody: () => {

        const sw = getAbility("grunt", "shieldWall");
        const ex = getAbility("grunt", "execute");
        const reg = getAbility("troll", "regeneration");
        const fb = getAbility("troll", "firebomb");
        const bl = getAbility("ogre", "bloodlust");
        const ru = getAbility("ogre", "runes");
        const ua = getAbility("dk", "unholyArmor");
        const ld = getAbility("dk", "lifeDrain");
        const dp = getAbility("dk", "darkPact");
        const dd = getAbility("dk", "deathAndDecay");
        const sd = getAbility("footman", "sunder");
        const as = getAbility("archer", "aimedShot");
        const ez = getAbility("paladin", "exorcism");
        const hl = getAbility("paladin", "heal");
        const hs = getAbility("paladin", "holyShock");
        const ls = getAbility("mage", "lightningStrike");
        const bz = getAbility("mage", "blizzard");
        const sl = getAbility("mage", "slow");

        return [
          "Счётчик убийств не имеет ограничения.",
          "Перед началом партии обе команды бросают D6; команда с большим результатом ходит первой.",
          "При ничьей обе команды бросают снова.",
          "Далее команды ходят по очереди.",
          "Режим по очереди: команды ходят по очереди, активируя по одному бойцу за раз.",
          "Режим хода командой: команда активирует всех своих бойцов подряд, затем ход переходит к другой команде.",
          "В начале активации команда выбирает любого бойца, который ещё не действовал в этом раунде.",
          "После первой атаки или способности выбранного бойца сменить нельзя.",
          "Каждый боец может действовать один раз за раунд.",
          "За одну активацию можно выполнить одну обычную атаку и применить одну способность в любом порядке.",
          "Атака D6: 1–2 = 1, 3–4 = 2, 5 = 3, 6 = 4.",
          "Защита D6: 1–2 = снижение на 0, 3–5 = на 1, 6 = на 2.",
          "У способностей фиксированный эффект, бросок защиты не выполняется.",
          "",
          `Глухая оборона поглощает до ${sw.amount} урона, не суммируется и исчезает в начале следующей активации бойца или после полного поглощения.`,
          "Удар щитом отменяет бросок защиты цели на её следующей обычной атаке.",
          `Казнь уничтожает цель с не более чем 20% ${plural(ex.amount, 'единицей', 'единицами', 'единицами')} здоровья; урон не поглощается.`,
          `Регенерация восстанавливает ${reg.amount} ${plural(reg.amount, 'единицу', 'единицы', 'единиц')} здоровья.`,
          "Смертельный бросок блокирует следующее восстановление здоровья любого типа (не суммируется).",
          `Зажигательная бомба наносит ${fb.amounts[0]} ${plural(fb.amounts[0], 'единицу', 'единицы', 'единиц')} немедленно и ${fb.amounts[1]} ${plural(fb.amounts[1], 'единицу', 'единицы', 'единиц')}, если цель применяет способность.`,
          `Жажда крови даёт +${bl.amount} ${plural(bl.amount, 'единицу', 'единицы', 'единиц')} следующей обычной атаке усиленного бойца.`,
          `Руны наносят ${ru.amount} ${plural(ru.amount, 'единицу', 'единицы', 'единиц')} первому врагу, ранившему выбранного союзника (один раз).`,
          "Ускорение даёт одну дополнительную обычную атаку в следующий ход усиленного бойца.",
          `Нечестивая броня поглощает ${ua.amount} ${plural(ua.amount, 'единицу', 'единицы', 'единиц')} от атак и способностей до следующего хода бойца.`,
          `Вытягивание жизни переносит до ${ld.amount} единиц здоровья от врага (не снижая его здоровье ниже 1); урон не поглощается.`,
          `Тёмный союз переносит до ${dp.amount} единиц здоровья между союзниками; у донора должно остаться минимум 1 единица здоровья.`,
          `Смерть и разложение наносит ${dd.amounts[0]} ${plural(dd.amounts[0], 'единицу', 'единицы', 'единиц')} всем вражеским бойцам и ${dd.amounts[1]} ${plural(dd.amounts[1], 'единицу', 'единицы', 'единиц')} дополнительно самому раненому из них.`,
          "Перехват перенаправляет следующую обычную атаку по союзнику на Пехотинца.",
          `Сокрушение наносит ${sd.amount} ${plural(sd.amount, 'единицу', 'единицы', 'единиц')} врагу и снимает один положительный эффект с цели.`,
          `Прицельный выстрел наносит ${as.amounts[0]} ${plural(as.amounts[0], 'единицу', 'единицы', 'единиц')}, и ${as.amounts[1]} ${plural(as.amounts[1], 'единицу', 'единицы', 'единиц')}, если у цели меньше половины здоровья.`,
          "Глушащий выстрел не позволяет цели использовать способности во время её следующего хода.",
          "Уклонение позволяет избежать следующей атаки или вредного эффекта.",
          `Экзорцизм наносит ${ez.amount} ${plural(ez.amount, 'единицу', 'единицы', 'единиц')} и игнорирует эффекты брони и защиты.`,
          `Исцеление восстанавливает союзнику до ${hl.amount} единиц здоровья.`,
          `Шок небес наносит ${hs.amounts[0]} ${plural(hs.amounts[0], 'единицу', 'единицы', 'единиц')} и восстанавливает Паладину ${hs.amounts[1]} ${plural(hs.amounts[1], 'единицу', 'единицы', 'единиц')} здоровья.`,
          "Невидимость: по Магу нельзя попасть обычной атакой до его следующего хода (способности действуют).",
          `Удар молнии наносит ${ls.amounts[0]} ${plural(ls.amounts[0], 'единицу', 'единицы', 'единиц')} одному врагу и ${ls.amounts[1]} ${plural(ls.amounts[1], 'единицу', 'единицы', 'единиц')} другому.`,
          `Метель наносит ${bz.amounts[0]} ${plural(bz.amounts[0], 'единицу', 'единицы', 'единиц')} всем вражеским бойцам и ${bz.amounts[1]} ${plural(bz.amounts[1], 'единицу', 'единицы', 'единиц')} дополнительно самому здоровому из них.`,
          `Замедление: атаки замедленного врага получают +${sl.amount} к броску защиты цели.`,
          "Поверженные бойцы возрождаются с полным здоровьем, когда наступает их следующий ход."
        ].join("\n");
      }
    },
    errors: {
      save: "Не удалось сохранить партию в локальном хранилище.",
      restore: "Не удалось восстановить сохранённую партию.",
      removeSave: "Не удалось удалить повреждённое сохранение."
    }
  }
};
const L = LANGUAGE.ru;